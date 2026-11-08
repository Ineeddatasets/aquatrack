import { z } from "zod";

import {
  DELIVERY_STATUS,
  RIDER_SETTABLE_STATUS,
  type DeliveryStatus,
  type OrderStatus,
} from "../../../src/lib/constants.ts";
import { OWNER, currentUser, param, type RouteModule } from "../context.ts";
import {
  all,
  newId,
  nextCounter,
  one,
  run,
  transaction,
  type Db,
  type Param,
} from "../db/index.ts";
import { customerForUser, ensureCustomerRecord } from "../domain/accounts.ts";
import { postCredit } from "../domain/credit.ts";
import { moveStockMany, pruneAlertAcks, type StockMove } from "../domain/inventory.ts";
import {
  DELIVERY_SELECT,
  getDelivery,
  getDeliveryRow,
  getOrder,
  getOrderRow,
  getUserRow,
  toDeliveries,
  toOrders,
  type DeliveryRow,
  type OrderRow,
  type UserRow,
} from "../domain/repo.ts";
import {
  insertItems,
  insertSale,
  priceItems,
  totalCents,
  type PricedItem,
} from "../domain/sales.ts";
import { badRequest, conflict, notFound, parse, type AuthUser } from "../lib/http.ts";
import { formatCents, toCents } from "../lib/money.ts";
import { localDayRange } from "../lib/time.ts";
import { PaymentMethodSchema, PhoneSchema, itemLines, localDayQuery } from "./schemas.ts";

const CUSTOMER = ["customer"] as const;
const RIDER_OR_OWNER = ["owner", "rider"] as const;
const OPEN_STATUSES = "('assigned', 'in_transit')";
const DEFAULT_ETA_MINUTES = 45;
/** Most stops a delivery listing returns; completed history is the long one. */
const LIST_LIMIT = 200;
/** Finished stops (delivered, failed, cancelled) are history: the owner searches and pages them. */
const HISTORY_LIMIT = 1000;

const OrderBody = z.object({
  items: itemLines("Add at least one item to your order."),
  address: z.string().trim().min(5, "Enter your full delivery address.").max(300),
  /** The number the rider calls for this delivery. May differ from the account's. */
  phone: PhoneSchema,
  paymentMethod: PaymentMethodSchema,
  notes: z.string().trim().max(500).default(""),
});

/** Why the customer cancelled: optional, picked from a short list in the app or typed. */
const CancelBody = z.object({
  reason: z.string().trim().max(200, "Keep the reason under 200 characters.").default(""),
});

const StatusBody = z.object({
  // Riders and the owner move a stop along; "cancelled" is only the customer's to set.
  status: z.enum(RIDER_SETTABLE_STATUS, {
    errorMap: () => ({ message: "Choose a delivery status." }),
  }),
});

const CollectBody = z.object({
  amount: z
    .number({ invalid_type_error: "Enter the amount received." })
    .positive("Enter an amount greater than zero.")
    .max(10_000_000),
  method: PaymentMethodSchema,
});

const AssignBody = z.object({ riderId: z.string().min(1, "Choose a rider.") });

// --- helpers ---------------------------------------------------------------

async function orderItems(db: Db, orderId: string): Promise<PricedItem[]> {
  const rows = await all<{ product_id: string; name: string; qty: number; price_cents: number }>(
    db,
    "SELECT product_id, name, qty, price_cents FROM order_items WHERE order_id = ? ORDER BY position",
    orderId,
  );
  return rows.map((r) => ({
    productId: r.product_id,
    name: r.name,
    qty: r.qty,
    priceCents: r.price_cents,
  }));
}

/** Loads a delivery the caller may act on; riders only see stops assigned to them. */
async function deliveryFor(db: Db, user: AuthUser, id: string, lock = false): Promise<DeliveryRow> {
  const delivery = await getDeliveryRow(db, id, lock);
  if (user.role === "rider" && delivery.rider_id !== user.id) {
    throw notFound("Delivery not found.");
  }
  return delivery;
}

async function moveOrderStock(
  db: Db,
  d: DeliveryRow,
  direction: 1 | -1,
  reason: string,
  userId: string,
): Promise<void> {
  const items = await orderItems(db, d.order_id);
  await moveStockMany(
    db,
    items.map((item): StockMove => ({
      productId: item.productId,
      delta: direction * item.qty,
      reason,
      userId,
      refType: "order",
      refId: d.order_id,
    })),
  );
}

/** Records the delivered order as a sale, and charges whatever is still owed on utang terms. */
async function completeDelivery(db: Db, d: DeliveryRow, actor: AuthUser, at: Date): Promise<void> {
  if (await one(db, "SELECT 1 AS found FROM sales WHERE order_id = ?", d.order_id)) return;
  const sale = await insertSale(db, {
    items: await orderItems(db, d.order_id),
    cashierId: d.rider_id ?? actor.id,
    cashierName: d.rider_name ?? actor.name,
    customerId: d.customer_id,
    customerName: d.customer_name,
    amountPaidCents: d.collected_cents,
    paymentMethod: d.payment_method,
    channel: "delivery",
    orderId: d.order_id,
    createdAt: at,
  });
  const owed = d.total_cents - d.collected_cents;
  if (d.payment_method === "utang" && owed > 0) {
    await postCredit(db, {
      customerId: d.customer_id,
      type: "charge",
      amountCents: owed,
      note: `Delivery ${d.reference} (${sale.reference})`,
      userId: actor.id,
    });
  }
}

// --- routes ----------------------------------------------------------------

export const orderRoutes: RouteModule = (router, { db, config }) => {
  router.post("/orders", CUSTOMER, async (ctx) => {
    const me = currentUser(ctx);
    const body = parse(OrderBody, ctx.body);

    return transaction(db, async (tx) => {
      const account: UserRow = await getUserRow(tx, me.id);
      const customer = await ensureCustomerRecord(tx, account, body.address);
      const items = await priceItems(tx, body.items);
      const now = new Date();
      const orderId = newId();
      const reference = `ORD-${await nextCounter(tx, "order", 4475)}`;

      await run(
        tx,
        `INSERT INTO orders (id, reference, created_at, customer_id, customer_name, address, notes,
                             total_cents, status, payment_method, paid, eta_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)`,
        orderId,
        reference,
        now,
        customer.id,
        customer.name,
        body.address,
        body.notes,
        totalCents(items),
        body.paymentMethod,
        DEFAULT_ETA_MINUTES,
      );
      await insertItems(tx, "order_items", "order_id", orderId, items);

      // Reserve stock at order time so the storefront never sells what's already promised.
      await moveStockMany(
        tx,
        items.map((item): StockMove => ({
          productId: item.productId,
          delta: -item.qty,
          reason: `Reserved for order ${reference}`,
          userId: me.id,
          refType: "order",
          refId: orderId,
        })),
      );

      // Every order becomes a delivery stop, unassigned until the owner picks a rider.
      await run(
        tx,
        `INSERT INTO deliveries (id, order_id, sequence, phone, landmark, status, rider_id,
                                 scheduled_for, collected_cents, updated_at)
         VALUES (?, ?, 0, ?, ?, 'assigned', NULL, ?, 0, ?)`,
        newId(),
        orderId,
        body.phone,
        body.notes || null,
        now,
        now,
      );
      // Fill in the customer record's address and phone the first time we learn them.
      await run(
        tx,
        `UPDATE customers
            SET last_order_at = ?,
                address = CASE WHEN address = '' THEN ? ELSE address END,
                phone = CASE WHEN phone = '' THEN ? ELSE phone END
          WHERE id = ?`,
        now,
        body.address,
        body.phone,
        customer.id,
      );
      await pruneAlertAcks(tx);
      return getOrder(tx, orderId);
    });
  });

  router.get("/orders/mine", CUSTOMER, async (ctx) => {
    const customer = await customerForUser(db, currentUser(ctx).id);
    if (!customer) return [];
    const rows = await all<OrderRow>(
      db,
      "SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC",
      customer.id,
    );
    return toOrders(db, rows);
  });

  router.get("/orders/:id", ["customer", "owner", "cashier"], async (ctx) => {
    const me = currentUser(ctx);
    const order = await getOrderRow(db, param(ctx, "id"));
    if (me.role === "customer" && (await customerForUser(db, me.id))?.id !== order.customer_id) {
      throw notFound("Order not found.");
    }
    return (await toOrders(db, [order]))[0];
  });

  /**
   * A customer cancels their own order, as long as the rider hasn't set off and nothing
   * has been paid. The stop leaves any rider's route, its reserved stock goes back on
   * the shelf, and the reason is kept for the owner.
   */
  router.post("/orders/:id/cancel", CUSTOMER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { reason } = parse(CancelBody, ctx.body);

    return transaction(db, async (tx) => {
      const order = await getOrderRow(tx, id, true);
      if ((await customerForUser(tx, me.id))?.id !== order.customer_id) {
        throw notFound("Order not found.");
      }
      const stop = await one<{ id: string }>(
        tx,
        "SELECT id FROM deliveries WHERE order_id = ?",
        order.id,
      );
      if (!stop) throw notFound("Order not found.");
      const d = await getDeliveryRow(tx, stop.id, true);

      if (d.status === "cancelled") return getOrder(tx, order.id); // a second tap changes nothing
      if (d.status === "delivered") {
        throw conflict("This order was already delivered, so it can't be cancelled.");
      }
      if (d.status === "failed") throw conflict("This order is already closed.");
      if (d.status === "in_transit") {
        const station = await one<{ phone: string }>(
          tx,
          "SELECT phone FROM station_settings WHERE id = 1",
        );
        throw conflict(
          `Your rider is already on the way, so the order can't be cancelled here. ${
            station?.phone ? `Call the station on ${station.phone}.` : "Please call the station."
          }`,
        );
      }
      if (d.collected_cents > 0) {
        throw conflict("A payment was already taken for this order. Please call the station.");
      }

      const now = new Date();
      await moveOrderStock(tx, d, 1, `Released from cancelled order ${d.reference}`, me.id);
      await run(
        tx,
        "UPDATE deliveries SET status = 'cancelled', sequence = 0, updated_at = ? WHERE id = ?",
        now,
        d.id,
      );
      await run(
        tx,
        "UPDATE orders SET status = 'cancelled', eta_minutes = NULL WHERE id = ?",
        order.id,
      );
      await run(
        tx,
        `INSERT INTO order_cancellations (order_id, reason, cancelled_at, cancelled_by)
         VALUES (?, ?, ?, ?)`,
        order.id,
        reason,
        now,
        me.id,
      );
      await pruneAlertAcks(tx);
      return getOrder(tx, order.id);
    });
  });

  // --- deliveries ----------------------------------------------------------

  router.get("/deliveries", RIDER_OR_OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const search = ctx.url.searchParams;
    const where: string[] = [];
    const params: Param[] = [];

    // Riders only ever see their own route, whatever they ask for.
    const riderId = me.role === "rider" ? me.id : search.get("riderId");
    if (riderId) {
      where.push("d.rider_id = ?");
      params.push(riderId);
    }

    // A day's schedule also carries forward stops still open from earlier days,
    // so an undelivered order never drops off the board at midnight.
    const date = localDayQuery(search.get("date"), "date");
    if (date) {
      const range = localDayRange(date, date, config.timeZone);
      const start = new Date(range.start);
      where.push(
        `((d.scheduled_for >= ? AND d.scheduled_for < ?) OR (d.status IN ${OPEN_STATUSES} AND d.scheduled_for < ?))`,
      );
      params.push(start, new Date(range.end), start);
    }

    // One status, or several: "delivered,failed" lists everything already finished.
    const status = search.get("status");
    const wanted = (status ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (wanted.length > 0) {
      if (!wanted.every((value) => DELIVERY_STATUS.includes(value as DeliveryStatus))) {
        throw badRequest("Unknown delivery status.");
      }
      where.push(`d.status IN (${wanted.map(() => "?").join(", ")})`);
      params.push(...wanted);
    }

    // Finished stops read as history, newest first; an open route reads as a run sheet.
    const finishedOnly =
      wanted.length > 0 &&
      wanted.every((value) => value === "delivered" || value === "failed" || value === "cancelled");
    const order = finishedOnly
      ? "d.updated_at DESC"
      : "(d.rider_id IS NULL) DESC, d.sequence, d.scheduled_for";

    const rows = await all<DeliveryRow>(
      db,
      `${DELIVERY_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY ${order} LIMIT ${finishedOnly ? HISTORY_LIMIT : LIST_LIMIT}`,
      ...params,
    );
    return toDeliveries(db, rows);
  });

  router.get("/deliveries/:id", RIDER_OR_OWNER, async (ctx) => {
    const delivery = await deliveryFor(db, currentUser(ctx), param(ctx, "id"));
    return (await toDeliveries(db, [delivery]))[0];
  });

  router.post("/deliveries/:id/status", RIDER_OR_OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { status: next } = parse(StatusBody, ctx.body);

    return transaction(db, async (tx) => {
      const d = await deliveryFor(tx, me, id, true);
      if (next === d.status) return getDelivery(tx, d.id);
      if (d.status === "delivered") {
        throw conflict("This delivery is already completed and recorded as a sale.");
      }
      if (d.status === "cancelled") {
        throw conflict("The customer cancelled this order, so it won't be delivered.");
      }
      if (next !== "failed" && !d.rider_id) {
        throw conflict("Assign a rider before updating this delivery.");
      }

      const now = new Date();
      if (d.status === "failed") {
        await moveOrderStock(tx, d, -1, `Re-reserved for order ${d.reference}`, me.id);
      }
      if (next === "failed") {
        await moveOrderStock(tx, d, 1, `Released from failed delivery ${d.reference}`, me.id);
      }
      if (next === "delivered") await completeDelivery(tx, d, me, now);

      const orderStatus: OrderStatus =
        next === "failed"
          ? "cancelled"
          : next === "delivered"
            ? "delivered"
            : next === "in_transit"
              ? "out_for_delivery"
              : "preparing";
      await run(
        tx,
        "UPDATE deliveries SET status = ?, updated_at = ? WHERE id = ?",
        next,
        now,
        d.id,
      );
      await run(
        tx,
        `UPDATE orders
            SET status = ?,
                eta_minutes = CASE WHEN ? IN ('delivered', 'cancelled') THEN NULL ELSE eta_minutes END
          WHERE id = ?`,
        orderStatus,
        orderStatus,
        d.order_id,
      );
      await pruneAlertAcks(tx);
      return getDelivery(tx, d.id);
    });
  });

  router.post("/deliveries/:id/collect", RIDER_OR_OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { amount, method } = parse(CollectBody, ctx.body);
    if (method === "utang") {
      throw badRequest("Utang isn't collected on delivery — it stays on the customer's account.");
    }

    return transaction(db, async (tx) => {
      const d = await deliveryFor(tx, me, id, true);
      if (d.status === "failed" || d.status === "cancelled") {
        throw conflict(
          d.status === "failed"
            ? "This delivery failed, so there's nothing to collect."
            : "The customer cancelled this order, so there's nothing to collect.",
        );
      }
      if (d.status === "delivered" && d.payment_method === "utang") {
        throw conflict("This order is on the customer's utang account — record the payment there.");
      }
      const remaining = d.total_cents - d.collected_cents;
      if (remaining <= 0) throw conflict("This delivery is already fully paid.");

      // Cash over the amount due is change handed back, not an overpayment.
      const applied = Math.min(toCents(amount), remaining);
      await run(
        tx,
        `UPDATE deliveries
            SET collected_cents = collected_cents + ?, collection_method = ?, updated_at = ?
          WHERE id = ?`,
        applied,
        method,
        new Date(),
        d.id,
      );
      if (applied >= remaining) {
        await run(tx, "UPDATE orders SET paid = 1 WHERE id = ?", d.order_id);
      }
      // Already delivered: keep the recorded sale's amount paid in step.
      await run(
        tx,
        "UPDATE sales SET amount_paid_cents = amount_paid_cents + ? WHERE order_id = ?",
        applied,
        d.order_id,
      );
      return getDelivery(tx, d.id);
    });
  });

  /**
   * Takes a stop off its rider's route and back to Unassigned, for when that rider
   * can't do it (sick, bike broke down). The owner then assigns someone else.
   */
  router.post("/deliveries/:id/release", OWNER, async (ctx) => {
    const id = param(ctx, "id");
    return transaction(db, async (tx) => {
      const d = await getDeliveryRow(tx, id, true);
      if (d.status === "delivered" || d.status === "failed" || d.status === "cancelled") {
        throw conflict("This delivery is already finished, so it can't be released.");
      }
      if (!d.rider_id) return getDelivery(tx, d.id); // already unassigned
      // Cash taken on this stop is the current rider's to hand in; moving the stop
      // would credit it to whoever delivers next.
      if (d.collected_cents > 0) {
        throw conflict(
          `${d.rider_name ?? "The rider"} already collected ${formatCents(d.collected_cents)} on ${d.reference}. Settle that with them before releasing the stop.`,
        );
      }
      await run(
        tx,
        `UPDATE deliveries SET rider_id = NULL, sequence = 0, status = 'assigned', updated_at = ?
          WHERE id = ?`,
        new Date(),
        d.id,
      );
      // The customer sees "Preparing" again rather than a rider who isn't coming.
      await run(
        tx,
        "UPDATE orders SET status = 'preparing' WHERE id = ? AND status = 'out_for_delivery'",
        d.order_id,
      );
      return getDelivery(tx, d.id);
    });
  });

  router.post("/deliveries/:id/assign", OWNER, async (ctx) => {
    const id = param(ctx, "id");
    const { riderId } = parse(AssignBody, ctx.body);

    return transaction(db, async (tx) => {
      const d = await getDeliveryRow(tx, id, true);
      if (d.status === "delivered" || d.status === "failed" || d.status === "cancelled") {
        throw conflict("Only open deliveries can be assigned to a rider.");
      }
      const rider = await one<UserRow>(tx, "SELECT * FROM users WHERE id = ?", riderId);
      if (!rider || rider.role !== "rider") throw badRequest("Choose a rider.");
      if (d.rider_id === rider.id) return getDelivery(tx, d.id);
      // A stop's rider is final once set: the rider has it on their route and may
      // already be on the way. If a rider can't do their run, disabling their
      // account (Users) hands their open stops back for reassignment.
      if (d.rider_id) {
        throw conflict(
          `${d.reference} is already assigned to ${d.rider_name ?? "a rider"}. A rider can't be changed once assigned.`,
        );
      }
      if (rider.active !== 1) throw conflict(`${rider.name}'s account is disabled.`);

      // Joins the end of the rider's open route.
      const route = await one<{ next_sequence: number }>(
        tx,
        `SELECT COALESCE(MAX(sequence), 0) + 1 AS next_sequence
           FROM deliveries WHERE rider_id = ? AND status IN ${OPEN_STATUSES}`,
        rider.id,
      );
      await run(
        tx,
        `UPDATE deliveries
            SET rider_id = ?, sequence = ?, status = 'assigned', updated_at = ?
          WHERE id = ?`,
        rider.id,
        route?.next_sequence ?? 1,
        new Date(),
        d.id,
      );
      await run(
        tx,
        "UPDATE orders SET status = 'preparing' WHERE id = ? AND status IN ('pending', 'out_for_delivery')",
        d.order_id,
      );
      return getDelivery(tx, d.id);
    });
  });
};
