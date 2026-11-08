import type { PaymentMethod } from "../../../src/lib/constants.ts";
import { all, insertMany, newId, nextCounter, run, type Db } from "../db/index.ts";
import { badRequest } from "../lib/http.ts";
import { recordWaterUsage } from "./inventory.ts";
import type { ProductRow } from "./repo.ts";

export type PricedItem = { productId: string; name: string; qty: number; priceCents: number };

/**
 * Resolves requested lines against the catalogue. Prices always come from the
 * database, never the client; repeated lines for one product are merged.
 */
export async function priceItems(
  db: Db,
  lines: readonly { productId: string; qty: number }[],
): Promise<PricedItem[]> {
  if (lines.length === 0) throw badRequest("Add at least one item.");
  const merged = new Map<string, number>();
  for (const line of lines) {
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.qty);
  }

  const ids = [...merged.keys()];
  const products = await all<Pick<ProductRow, "id" | "name" | "price_cents">>(
    db,
    `SELECT id, name, price_cents FROM products WHERE id IN (${ids.map(() => "?").join(", ")})`,
    ...ids,
  );
  const byId = new Map(products.map((p) => [p.id, p]));

  return [...merged].map(([productId, qty]) => {
    const product = byId.get(productId);
    if (!product) throw badRequest(`Unknown product: ${productId}`);
    return { productId, name: product.name, qty, priceCents: product.price_cents };
  });
}

export const totalCents = (items: readonly PricedItem[]): number =>
  items.reduce((sum, item) => sum + item.qty * item.priceCents, 0);

export function insertItems(
  db: Db,
  table: "sale_items" | "order_items",
  column: "sale_id" | "order_id",
  parentId: string,
  items: readonly PricedItem[],
): Promise<void> {
  return insertMany(
    db,
    table,
    items.map((item, position) => ({
      [column]: parentId,
      position,
      product_id: item.productId,
      name: item.name,
      qty: item.qty,
      price_cents: item.priceCents,
    })),
  );
}

export type SaleRecord = {
  items: readonly PricedItem[];
  cashierId: string | null;
  cashierName: string;
  customerId: string | null;
  customerName: string;
  amountPaidCents: number;
  paymentMethod: PaymentMethod;
  channel: "walk_in" | "delivery";
  orderId: string | null;
  createdAt: Date;
};

/**
 * Records a completed transaction and its lines, and counts the water it
 * dispensed toward filter life (POS sales and delivered orders alike). Stock and
 * utang are the caller's job, because the two channels handle them differently.
 * Call inside a transaction.
 */
export async function insertSale(
  db: Db,
  sale: SaleRecord,
): Promise<{ id: string; reference: string }> {
  const id = newId();
  const reference = `AQ-${await nextCounter(db, "sale", 10232)}`;
  await run(
    db,
    `INSERT INTO sales (id, reference, created_at, cashier_id, cashier_name, customer_id, customer_name,
                        total_cents, amount_paid_cents, payment_method, channel, order_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    reference,
    sale.createdAt,
    sale.cashierId,
    sale.cashierName,
    sale.customerId,
    sale.customerName,
    totalCents(sale.items),
    sale.amountPaidCents,
    sale.paymentMethod,
    sale.channel,
    sale.orderId,
  );
  await insertItems(db, "sale_items", "sale_id", id, sale.items);
  await recordWaterUsage(db, sale.items);
  return { id, reference };
}
