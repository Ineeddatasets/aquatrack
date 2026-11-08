/**
 * Row shapes and row → API mappers. The API types come straight from the
 * frontend (src/services/types.ts), so a response that drifts from what the UI
 * expects fails the backend typecheck.
 */
import type { DeliveryStatus, OrderStatus, PaymentMethod } from "../../../src/lib/constants.ts";
import type { Role } from "../../../src/lib/roles.ts";
import type {
  CreditEntry,
  Customer,
  Delivery,
  FilterUnit,
  Order,
  Product,
  Sale,
  SaleItem,
  User,
} from "../../../src/services/types.ts";
import { all, one, type Db } from "../db/index.ts";
import { notFound } from "../lib/http.ts";
import { toPesos } from "../lib/money.ts";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone: string;
  active: number;
  password_hash: string;
  token_version: number;
  created_at: Date;
};

export type ProductRow = {
  id: string;
  name: string;
  unit: string;
  price_cents: number;
  stock: number;
  low_stock_threshold: number;
  created_at: Date;
};

export type CustomerRow = {
  id: string;
  user_id: string | null;
  name: string;
  phone: string;
  address: string;
  credit_balance_cents: number;
  credit_limit_cents: number;
  last_order_at: Date | null;
  created_at: Date;
};

export type CreditRow = {
  id: string;
  customer_id: string;
  created_at: Date;
  type: "charge" | "payment";
  amount_cents: number;
  note: string;
  balance_after_cents: number;
  created_by: string | null;
};

export type SaleRow = {
  id: string;
  reference: string;
  created_at: Date;
  cashier_id: string | null;
  cashier_name: string;
  customer_id: string | null;
  customer_name: string;
  total_cents: number;
  amount_paid_cents: number;
  payment_method: PaymentMethod;
  channel: "walk_in" | "delivery";
  order_id: string | null;
};

export type OrderRow = {
  id: string;
  reference: string;
  created_at: Date;
  customer_id: string;
  customer_name: string;
  address: string;
  notes: string;
  total_cents: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  paid: number;
  eta_minutes: number | null;
};

/** A delivery joined with its order and rider (see DELIVERY_SELECT). */
export type DeliveryRow = {
  id: string;
  order_id: string;
  sequence: number;
  phone: string;
  landmark: string | null;
  status: DeliveryStatus;
  rider_id: string | null;
  scheduled_for: Date;
  collected_cents: number;
  collection_method: string | null;
  updated_at: Date;
  reference: string;
  customer_name: string;
  customer_id: string;
  address: string;
  total_cents: number;
  payment_method: PaymentMethod;
  order_status: OrderStatus;
  rider_name: string | null;
  /** Set when the customer cancelled the order (from order_cancellations). */
  cancel_reason: string | null;
};

export type FilterRow = {
  id: string;
  name: string;
  installed_at: Date;
  liters_processed: number;
  lifespan_liters: number;
};

/** ISO-8601 UTC string for a DATETIME value. */
export const iso = (value: Date | string): string => new Date(value).toISOString();

// --- mappers ---------------------------------------------------------------

export const toUser = (r: UserRow): User => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role,
  phone: r.phone,
  active: r.active === 1,
});

/** `imageAt`: when the owner last uploaded a photo for it, if ever. */
export const toProduct = (r: ProductRow, imageAt: Date | null = null): Product => ({
  id: r.id,
  name: r.name,
  unit: r.unit,
  price: toPesos(r.price_cents),
  stock: r.stock,
  lowStockThreshold: r.low_stock_threshold,
  // Changes with every upload, so a new photo gets a new URL and is never served stale.
  imageVersion: imageAt ? imageAt.getTime() : null,
});

export const toCustomer = (r: CustomerRow): Customer => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  address: r.address,
  creditBalance: toPesos(r.credit_balance_cents),
  creditLimit: toPesos(r.credit_limit_cents),
  lastOrderAt: r.last_order_at ? iso(r.last_order_at) : null,
});

export const toCreditEntry = (r: CreditRow): CreditEntry => ({
  id: r.id,
  customerId: r.customer_id,
  createdAt: iso(r.created_at),
  type: r.type,
  amount: toPesos(r.amount_cents),
  note: r.note,
  balanceAfter: toPesos(r.balance_after_cents),
});

export const toFilter = (r: FilterRow): FilterUnit => ({
  id: r.id,
  name: r.name,
  installedAt: iso(r.installed_at),
  litersProcessed: r.liters_processed,
  lifespanLiters: r.lifespan_liters,
});

type ItemRow = {
  parent_id: string;
  product_id: string;
  name: string;
  qty: number;
  price_cents: number;
};

/** Line items for many sales or orders in one query, keyed by parent id. */
async function itemsByParent(
  db: Db,
  table: "sale_items" | "order_items",
  column: "sale_id" | "order_id",
  ids: string[],
): Promise<Map<string, SaleItem[]>> {
  const byParent = new Map<string, SaleItem[]>();
  if (ids.length === 0) return byParent;
  const rows = await all<ItemRow>(
    db,
    `SELECT ${column} AS parent_id, product_id, name, qty, price_cents
       FROM ${table} WHERE ${column} IN (${ids.map(() => "?").join(", ")})
      ORDER BY ${column}, position`,
    ...ids,
  );
  for (const r of rows) {
    const list = byParent.get(r.parent_id) ?? [];
    list.push({ productId: r.product_id, name: r.name, qty: r.qty, price: toPesos(r.price_cents) });
    byParent.set(r.parent_id, list);
  }
  return byParent;
}

export async function toSales(db: Db, rows: SaleRow[]): Promise<Sale[]> {
  const items = await itemsByParent(
    db,
    "sale_items",
    "sale_id",
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    reference: r.reference,
    createdAt: iso(r.created_at),
    cashierName: r.cashier_name,
    customerId: r.customer_id,
    customerName: r.customer_name,
    items: items.get(r.id) ?? [],
    total: toPesos(r.total_cents),
    amountPaid: toPesos(r.amount_paid_cents),
    paymentMethod: r.payment_method,
    channel: r.channel,
  }));
}

export async function toOrders(db: Db, rows: OrderRow[]): Promise<Order[]> {
  const ids = rows.map((r) => r.id);
  const items = await itemsByParent(db, "order_items", "order_id", ids);

  // The contact number lives on the order's delivery stop, where the rider reads it;
  // the stop also says whether the customer can still cancel.
  const stopsByOrder = new Map<
    string,
    { phone: string; status: string; collected_cents: number }
  >();
  const cancellations = new Map<string, { reason: string; cancelled_at: Date }>();
  if (ids.length > 0) {
    const list = ids.map(() => "?").join(", ");
    const stops = await all<{
      order_id: string;
      phone: string;
      status: string;
      collected_cents: number;
    }>(
      db,
      `SELECT order_id, phone, status, collected_cents FROM deliveries WHERE order_id IN (${list})`,
      ...ids,
    );
    for (const stop of stops) stopsByOrder.set(stop.order_id, stop);
    const cancelled = await all<{ order_id: string; reason: string; cancelled_at: Date }>(
      db,
      `SELECT order_id, reason, cancelled_at FROM order_cancellations WHERE order_id IN (${list})`,
      ...ids,
    );
    for (const c of cancelled) cancellations.set(c.order_id, c);
  }

  return rows.map((r) => {
    const stop = stopsByOrder.get(r.id);
    const cancelled = cancellations.get(r.id);
    return {
      contactPhone: stop?.phone ?? "",
      id: r.id,
      reference: r.reference,
      createdAt: iso(r.created_at),
      customerId: r.customer_id,
      customerName: r.customer_name,
      address: r.address,
      items: items.get(r.id) ?? [],
      total: toPesos(r.total_cents),
      status: r.status,
      paymentMethod: r.payment_method,
      paid: r.paid === 1,
      etaMinutes: r.eta_minutes,
      // Until the rider sets off, with nothing paid yet. The cancel endpoint checks the same.
      canCancel: stop?.status === "assigned" && stop.collected_cents === 0,
      cancellation: cancelled
        ? { at: iso(cancelled.cancelled_at), reason: cancelled.reason }
        : null,
    };
  });
}

export const DELIVERY_SELECT = `
  SELECT d.*, o.reference, o.customer_name, o.customer_id, o.address, o.total_cents,
         o.payment_method, o.status AS order_status, u.name AS rider_name,
         oc.reason AS cancel_reason
    FROM deliveries d
    JOIN orders o ON o.id = d.order_id
    LEFT JOIN users u ON u.id = d.rider_id
    LEFT JOIN order_cancellations oc ON oc.order_id = d.order_id`;

export async function toDeliveries(db: Db, rows: DeliveryRow[]): Promise<Delivery[]> {
  const items = await itemsByParent(
    db,
    "order_items",
    "order_id",
    rows.map((r) => r.order_id),
  );
  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    reference: r.reference,
    sequence: r.sequence,
    customerName: r.customer_name,
    phone: r.phone,
    address: r.address,
    ...(r.landmark ? { landmark: r.landmark } : {}),
    items: items.get(r.order_id) ?? [],
    amountDue: toPesos(r.total_cents),
    status: r.status,
    riderId: r.rider_id,
    riderName: r.rider_name,
    scheduledFor: iso(r.scheduled_for),
    updatedAt: iso(r.updated_at),
    collected: toPesos(r.collected_cents),
    paymentMethod: r.payment_method,
    ...(r.status === "cancelled" ? { cancelReason: r.cancel_reason ?? "" } : {}),
  }));
}

// --- loaders that 404 ------------------------------------------------------
// Pass `lock` inside a transaction to hold the row (SELECT … FOR UPDATE) until it commits.

async function required<T>(row: Promise<T | undefined>, message: string): Promise<T> {
  const found = await row;
  if (found === undefined) throw notFound(message);
  return found;
}

const forUpdate = (lock: boolean) => (lock ? " FOR UPDATE" : "");

export const getUserRow = (db: Db, id: string, lock = false) =>
  required(
    one<UserRow>(db, `SELECT * FROM users WHERE id = ?${forUpdate(lock)}`, id),
    "User not found.",
  );

export const getProduct = (db: Db, id: string, lock = false) =>
  required(
    one<ProductRow>(db, `SELECT * FROM products WHERE id = ?${forUpdate(lock)}`, id),
    "Product not found.",
  );

export const getCustomer = (db: Db, id: string, lock = false) =>
  required(
    one<CustomerRow>(db, `SELECT * FROM customers WHERE id = ?${forUpdate(lock)}`, id),
    "Customer not found.",
  );

export const getOrderRow = (db: Db, id: string, lock = false) =>
  required(
    one<OrderRow>(db, `SELECT * FROM orders WHERE id = ?${forUpdate(lock)}`, id),
    "Order not found.",
  );

export const getDeliveryRow = (db: Db, id: string, lock = false) =>
  required(
    one<DeliveryRow>(db, `${DELIVERY_SELECT} WHERE d.id = ?${forUpdate(lock)}`, id),
    "Delivery not found.",
  );

export async function getSale(db: Db, id: string): Promise<Sale> {
  const row = await required(
    one<SaleRow>(db, "SELECT * FROM sales WHERE id = ?", id),
    "Sale not found.",
  );
  return (await toSales(db, [row]))[0]!;
}

export async function getOrder(db: Db, id: string): Promise<Order> {
  return (await toOrders(db, [await getOrderRow(db, id)]))[0]!;
}

export async function getDelivery(db: Db, id: string): Promise<Delivery> {
  return (await toDeliveries(db, [await getDeliveryRow(db, id)]))[0]!;
}
