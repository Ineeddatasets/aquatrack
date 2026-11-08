import type { Alert } from "../../../src/services/types.ts";
import { all, newId, run, type Db } from "../db/index.ts";
import { conflict, notFound } from "../lib/http.ts";
import { getProduct, iso, type FilterRow, type ProductRow } from "./repo.ts";

export type StockMove = {
  productId: string;
  /** Positive adds stock, negative removes it. */
  delta: number;
  reason: string;
  userId: string | null;
  refType?: "sale" | "order" | "adjustment";
  refId?: string;
};

/**
 * Changes stock on hand and records why. The product row stays locked until the
 * transaction commits, so two sales can't both take the last units, and stock
 * never goes negative. Call inside a transaction.
 */
export async function moveStock(db: Db, move: StockMove): Promise<ProductRow> {
  const product = await getProduct(db, move.productId, true);
  const next = product.stock + move.delta;
  if (next < 0) {
    throw conflict(`Not enough stock for ${product.name} — only ${product.stock} on hand.`);
  }
  await run(db, "UPDATE products SET stock = ? WHERE id = ?", next, product.id);
  await run(
    db,
    `INSERT INTO stock_movements (id, product_id, delta, reason, ref_type, ref_id, user_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    newId(),
    product.id,
    move.delta,
    move.reason,
    move.refType ?? null,
    move.refId ?? null,
    move.userId,
    new Date(),
  );
  return { ...product, stock: next };
}

/**
 * Moves stock for several products, locking them in a fixed order so two
 * transactions touching the same products can't deadlock each other.
 */
export async function moveStockMany(db: Db, moves: readonly StockMove[]): Promise<void> {
  const ordered = [...moves].sort((a, b) => a.productId.localeCompare(b.productId));
  for (const move of ordered) await moveStock(db, move);
}

// --- alerts ----------------------------------------------------------------

/** Share of rated filter life at which a filter warns, and turns critical. */
const FILTER_WARN = 0.8;
const FILTER_CRITICAL = 0.92;

/** Every alert condition that currently holds, critical first. */
export async function activeAlerts(db: Db): Promise<Alert[]> {
  const alerts: Alert[] = [];

  const low = await all<ProductRow & { last_moved_at: Date | null }>(
    db,
    `SELECT p.*, (SELECT MAX(m.created_at) FROM stock_movements m WHERE m.product_id = p.id) AS last_moved_at
       FROM products p
      WHERE p.stock <= p.low_stock_threshold
      ORDER BY p.name`,
  );
  for (const p of low) {
    alerts.push({
      id: `a-${p.id}`,
      kind: "low_stock",
      severity: p.stock <= p.low_stock_threshold / 2 ? "critical" : "low",
      title: `${p.name} is low`,
      detail: `${p.stock} left (threshold ${p.low_stock_threshold})`,
      createdAt: iso(p.last_moved_at ?? p.created_at),
    });
  }

  for (const f of await all<FilterRow>(db, "SELECT * FROM filters ORDER BY name")) {
    const used = f.liters_processed / f.lifespan_liters;
    if (used < FILTER_WARN) continue;
    alerts.push({
      id: `a-${f.id}`,
      kind: "filter",
      severity: used >= FILTER_CRITICAL ? "critical" : "low",
      title: `${f.name} needs replacement`,
      detail: `${Math.round(used * 100)}% of rated life used`,
      createdAt: iso(f.installed_at),
    });
  }

  return alerts.sort(
    (a, b) => Number(b.severity === "critical") - Number(a.severity === "critical"),
  );
}

/** Keyed by severity too, so an alert that escalates to critical shows again. */
const ackKey = (alert: Alert) => `${alert.id}:${alert.severity}`;

/** Active alerts the owner hasn't acknowledged yet. */
export async function visibleAlerts(db: Db): Promise<Alert[]> {
  const acked = new Set(
    (await all<{ alert_key: string }>(db, "SELECT alert_key FROM alert_acks")).map(
      (r) => r.alert_key,
    ),
  );
  return (await activeAlerts(db)).filter((a) => !acked.has(ackKey(a)));
}

export async function acknowledgeAlert(db: Db, alertId: string, userId: string): Promise<void> {
  const alert = (await activeAlerts(db)).find((a) => a.id === alertId);
  if (!alert) throw notFound("This alert is no longer active.");
  await run(
    db,
    `INSERT INTO alert_acks (alert_key, acked_at, acked_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE acked_at = VALUES(acked_at), acked_by = VALUES(acked_by)`,
    ackKey(alert),
    new Date(),
    userId,
  );
}

/**
 * Forgets acknowledgements whose condition has cleared or changed severity, so
 * the next time stock runs low the alert fires again. Call after stock or
 * filter changes.
 */
export async function pruneAlertAcks(db: Db): Promise<void> {
  const live = (await activeAlerts(db)).map(ackKey);
  if (live.length === 0) {
    await run(db, "DELETE FROM alert_acks");
    return;
  }
  await run(
    db,
    `DELETE FROM alert_acks WHERE alert_key NOT IN (${live.map(() => "?").join(", ")})`,
    ...live,
  );
}

// --- water usage -------------------------------------------------------------

const LITERS_PER: Record<string, number> = {
  gal: 3.78541,
  gallon: 3.78541,
  gallons: 3.78541,
  l: 1,
  liter: 1,
  liters: 1,
  litre: 1,
  litres: 1,
  ml: 0.001,
};

/**
 * Litres of treated water in one unit of a product, read from its unit and name:
 * "5 gal" is 18.9 L, and a "Small Bottle 500ml" sold as a "pack of 12" is 6 L.
 * A product without a readable volume counts as zero, so it never skews filter life.
 */
export function litersPerUnit(product: { name: string; unit: string }): number {
  const text = `${product.unit} ${product.name}`;
  const volume = /(\d+(?:\.\d+)?)\s*(gallons?|gal|litres?|liters?|ml|l)\b/i.exec(text);
  if (!volume) return 0;
  const liters = Number(volume[1]) * (LITERS_PER[volume[2]!.toLowerCase()] ?? 0);
  const pack = /pack of (\d+)/i.exec(text);
  return liters * (pack ? Number(pack[1]) : 1);
}

/**
 * Adds the water in sold items to every filter's usage, since all treated water
 * passes through each stage. This is what moves filters toward their replacement
 * alerts. Call inside the transaction that records the sale.
 */
export async function recordWaterUsage(
  db: Db,
  items: readonly { productId: string; qty: number }[],
): Promise<void> {
  if (items.length === 0) return;
  const ids = [...new Set(items.map((item) => item.productId))];
  const products = await all<Pick<ProductRow, "id" | "name" | "unit">>(
    db,
    `SELECT id, name, unit FROM products WHERE id IN (${ids.map(() => "?").join(", ")})`,
    ...ids,
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  const liters = Math.round(
    items.reduce((sum, item) => {
      const product = byId.get(item.productId);
      return sum + (product ? litersPerUnit(product) * item.qty : 0);
    }, 0),
  );
  if (liters <= 0) return;
  await run(db, "UPDATE filters SET liters_processed = liters_processed + ?", liters);
}
