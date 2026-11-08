import { z } from "zod";

import { PAYMENT_METHODS, type PaymentMethod } from "../../../src/lib/constants.ts";
import type { SalesSummary } from "../../../src/services/types.ts";
import { OWNER, STAFF, currentUser, param, type RouteModule } from "../context.ts";
import { all, escapeLike, one, run, transaction, type Param } from "../db/index.ts";
import { formatPeso, postCredit } from "../domain/credit.ts";
import { moveStockMany, pruneAlertAcks, type StockMove } from "../domain/inventory.ts";
import { getCustomer, getSale, toSales, type SaleRow } from "../domain/repo.ts";
import { insertSale, priceItems, totalCents } from "../domain/sales.ts";
import { badRequest, parse } from "../lib/http.ts";
import { toCents, toPesos } from "../lib/money.ts";
import { localDate, localDayRange, shiftDay, startOfLocalDay } from "../lib/time.ts";
import { PaymentMethodSchema, itemLines, localDayQuery } from "./schemas.ts";

const SaleBody = z.object({
  customerId: z.string().min(1).nullable().default(null),
  items: itemLines("Add at least one item to the sale."),
  paymentMethod: PaymentMethodSchema,
  amountPaid: z
    .number({ invalid_type_error: "Enter the amount received." })
    .min(0, "Amount received can't be negative.")
    .max(10_000_000)
    .default(0),
  channel: z.enum(["walk_in", "delivery"]).default("walk_in"),
});

/** Most rows a sales listing returns; the dashboard shows the newest few. */
const LIST_LIMIT = 500;

/** Sort orders the Transactions list offers. Only these strings ever reach the SQL. */
const SALE_SORTS: Record<string, string> = {
  newest: "created_at DESC, reference DESC",
  oldest: "created_at ASC, reference ASC",
  highest: "total_cents DESC, created_at DESC",
  lowest: "total_cents ASC, created_at DESC",
};

export const salesRoutes: RouteModule = (router, { db, config }) => {
  const tz = config.timeZone;

  router.post("/sales", STAFF, async (ctx) => {
    const me = currentUser(ctx);
    const body = parse(SaleBody, ctx.body);
    if (body.channel === "delivery") {
      throw badRequest("Delivery sales are recorded automatically when the order is delivered.");
    }

    return transaction(db, async (tx) => {
      const items = await priceItems(tx, body.items);
      const total = totalCents(items);
      const customer = body.customerId ? await getCustomer(tx, body.customerId) : null;
      if (body.paymentMethod === "utang" && !customer) {
        throw badRequest("Choose a customer to charge utang.");
      }

      // Cash and GCash must cover the total; anything over is change handed back,
      // and is kept so the receipt can show it. Utang collects nothing now.
      const amountPaidCents = body.paymentMethod === "utang" ? 0 : toCents(body.amountPaid);
      if (body.paymentMethod !== "utang" && amountPaidCents < total) {
        throw badRequest(`Amount received is less than the total of ${formatPeso(total)}.`);
      }

      const createdAt = new Date();
      const sale = await insertSale(tx, {
        items,
        cashierId: me.id,
        cashierName: me.name,
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? "Walk-in",
        amountPaidCents,
        paymentMethod: body.paymentMethod,
        channel: "walk_in",
        orderId: null,
        createdAt,
      });

      await moveStockMany(
        tx,
        items.map((item): StockMove => ({
          productId: item.productId,
          delta: -item.qty,
          reason: `POS sale ${sale.reference}`,
          userId: me.id,
          refType: "sale",
          refId: sale.id,
        })),
      );
      if (customer) {
        if (body.paymentMethod === "utang" && total > 0) {
          await postCredit(tx, {
            customerId: customer.id,
            type: "charge",
            amountCents: total,
            note: `POS sale ${sale.reference}`,
            userId: me.id,
          });
        }
        await run(
          tx,
          "UPDATE customers SET last_order_at = ? WHERE id = ?",
          createdAt,
          customer.id,
        );
      }
      await pruneAlertAcks(tx);
      return getSale(tx, sale.id);
    });
  });

  router.get("/sales", OWNER, async (ctx) => {
    const search = ctx.url.searchParams;
    const from = localDayQuery(search.get("from"), "from");
    const to = localDayQuery(search.get("to"), "to");
    const q = (search.get("q") ?? "").trim();

    const where: string[] = [];
    const params: Param[] = [];
    if (from) {
      where.push("created_at >= ?");
      params.push(new Date(localDayRange(from, from, tz).start));
    }
    if (to) {
      where.push("created_at < ?");
      params.push(new Date(localDayRange(to, to, tz).end));
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push("(reference LIKE ? ESCAPE '!' OR customer_name LIKE ? ESCAPE '!')");
      params.push(like, like);
    }
    const rows = await all<SaleRow>(
      db,
      `SELECT * FROM sales ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY created_at DESC, reference DESC LIMIT ${LIST_LIMIT}`,
      ...params,
    );
    return toSales(db, rows);
  });

  /**
   * One page of sales for the owner's Transactions list, with the count and peso total
   * of everything that matches, so years of history never load at once.
   */
  router.get("/sales/page", OWNER, async (ctx) => {
    const search = ctx.url.searchParams;
    const from = localDayQuery(search.get("from"), "from");
    const to = localDayQuery(search.get("to"), "to");
    const q = (search.get("q") ?? "").trim().slice(0, 100);
    const method = search.get("method");
    const channel = search.get("channel");
    const sort = SALE_SORTS[search.get("sort") ?? "newest"];
    if (!sort) throw badRequest("Unknown sort order.");
    const page = Math.max(1, Math.floor(Number(search.get("page") ?? 1)) || 1);
    const size = Math.min(100, Math.max(1, Math.floor(Number(search.get("size") ?? 20)) || 20));

    const where: string[] = [];
    const params: Param[] = [];
    if (from) {
      where.push("created_at >= ?");
      params.push(new Date(localDayRange(from, from, tz).start));
    }
    if (to) {
      where.push("created_at < ?");
      params.push(new Date(localDayRange(to, to, tz).end));
    }
    if (q) {
      const like = `%${escapeLike(q)}%`;
      where.push(
        "(reference LIKE ? ESCAPE '!' OR customer_name LIKE ? ESCAPE '!' OR cashier_name LIKE ? ESCAPE '!')",
      );
      params.push(like, like, like);
    }
    if (method) {
      if (!PAYMENT_METHODS.includes(method as PaymentMethod)) {
        throw badRequest("Unknown payment method.");
      }
      where.push("payment_method = ?");
      params.push(method);
    }
    if (channel) {
      if (channel !== "walk_in" && channel !== "delivery") throw badRequest("Unknown channel.");
      where.push("channel = ?");
      params.push(channel);
    }
    const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const totals = await one<{ n: number; amount: number | null }>(
      db,
      `SELECT COUNT(*) AS n, SUM(total_cents) AS amount FROM sales ${filter}`,
      ...params,
    );
    const rows = await all<SaleRow>(
      db,
      `SELECT * FROM sales ${filter} ORDER BY ${sort} LIMIT ${size} OFFSET ${(page - 1) * size}`,
      ...params,
    );
    return {
      rows: await toSales(db, rows),
      total: Number(totals?.n ?? 0),
      amount: toPesos(Number(totals?.amount ?? 0)),
      page,
      pageSize: size,
    };
  });

  router.get("/sales/:id", OWNER, (ctx) => getSale(db, param(ctx, "id")));

  router.get("/reports/summary", OWNER, async (): Promise<SalesSummary> => {
    const today = localDate(new Date(), tz);
    const [year, month, day] = today.split("-").map(Number) as [number, number, number];

    const days = Array.from({ length: 7 }, (_, i) => shiftDay(today, 6 - i));
    const months = Array.from({ length: 12 }, (_, i) =>
      new Date(Date.UTC(year, month - 1 - (11 - i), 1)).toISOString().slice(0, 7),
    );
    const years = Array.from({ length: 5 }, (_, i) => String(year - (4 - i)));

    const byDay = new Map(days.map((d) => [d, 0]));
    const byMonth = new Map(months.map((m) => [m, 0]));
    const byYear = new Map(years.map((y) => [y, 0]));
    const add = (bucket: Map<string, number>, key: string, cents: number) => {
      const current = bucket.get(key);
      if (current !== undefined) bucket.set(key, current + cents);
    };

    // Totals per station-local day, computed in MySQL. The zone's current UTC
    // offset is applied across the whole range — exact for zones without
    // daylight saving, such as Asia/Manila.
    const offsetMinutes = Math.round(
      (Date.UTC(year, month - 1, day) - startOfLocalDay(today, tz).getTime()) / 60000,
    );
    const since = new Date(localDayRange(`${years[0]}-01-01`, `${years[0]}-01-01`, tz).start);
    const daily = await all<{ local_day: string; sales: number; cents: number }>(
      db,
      `SELECT DATE_FORMAT(created_at + INTERVAL ? MINUTE, '%Y-%m-%d') AS local_day,
              COUNT(*) AS sales, SUM(total_cents) AS cents
         FROM sales
        WHERE created_at >= ?
        GROUP BY local_day`,
      offsetMinutes,
      since,
    );

    let todayCount = 0;
    for (const row of daily) {
      add(byDay, row.local_day, row.cents);
      add(byMonth, row.local_day.slice(0, 7), row.cents);
      add(byYear, row.local_day.slice(0, 4), row.cents);
      if (row.local_day === today) todayCount = row.sales;
    }

    const weekStart = new Date(localDayRange(days[0]!, days[0]!, tz).start);
    const topProducts = await all<{ name: string; qty: number; total_cents: number }>(
      db,
      `SELECT MAX(COALESCE(p.name, si.name)) AS name, SUM(si.qty) AS qty,
              SUM(si.qty * si.price_cents) AS total_cents
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         LEFT JOIN products p ON p.id = si.product_id
        WHERE s.created_at >= ?
        GROUP BY si.product_id
        ORDER BY total_cents DESC
        LIMIT 3`,
      weekStart,
    );

    const series = (bucket: Map<string, number>) =>
      [...bucket].map(([date, cents]) => ({ date, total: toPesos(cents) }));
    const sum = (bucket: Map<string, number>) => [...bucket.values()].reduce((a, b) => a + b, 0);

    const credit = await one<{ cents: number }>(
      db,
      "SELECT COALESCE(SUM(credit_balance_cents), 0) AS cents FROM customers",
    );
    const pending = await one<{ n: number }>(
      db,
      "SELECT COUNT(*) AS n FROM deliveries WHERE status IN ('assigned', 'in_transit')",
    );

    return {
      todayTotal: toPesos(byDay.get(today) ?? 0),
      todayCount,
      weekTotal: toPesos(sum(byDay)),
      outstandingCredit: toPesos(credit?.cents ?? 0),
      pendingDeliveries: pending?.n ?? 0,
      byDay: series(byDay),
      byMonth: series(byMonth),
      byYear: series(byYear),
      topProducts: topProducts.map((p) => ({
        name: p.name,
        qty: p.qty,
        total: toPesos(p.total_cents),
      })),
    };
  });
};
