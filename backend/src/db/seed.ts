/**
 * Demo data for a fresh database. Ids match the old frontend mock (u1, p1, c1…)
 * so product photos keyed by id keep working, but everything is internally
 * consistent: utang balances equal their ledgers, every order has a delivery,
 * and delivered orders are recorded as sales.
 *
 * Every demo account's password is DEMO_PASSWORD.
 */
import type { OwnerBootstrap } from "../config.ts";
import { hashPassword } from "../lib/auth.ts";
import { localDate, shiftDay, startOfLocalDay } from "../lib/time.ts";
import { insertMany, newId, one, type Db, type Param } from "./index.ts";

export const DEMO_PASSWORD = "password";

export type SeedOptions = {
  timeZone?: string;
  /** Generate years of past sales so reports have trends. Tests turn this off. */
  history?: boolean;
};

/** Seeds demo data when the database has no users. Returns whether it seeded. */
export async function seedIfEmpty(db: Db, options: SeedOptions = {}): Promise<boolean> {
  if (await one(db, "SELECT 1 AS found FROM users LIMIT 1")) return false;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.transaction((tx) => seed(tx, passwordHash, options));
  return true;
}

/**
 * A real station's first start: the owner's account (from OWNER_EMAIL and
 * OWNER_PASSWORD), the product catalogue with no stock counted yet, and the
 * filters as freshly installed. No demo accounts, customers or sales: the owner
 * sets prices, counts stock and adds staff from the app. Ids match the demo
 * catalogue so the product photos still apply.
 */
export async function seedStarter(db: Db, owner: OwnerBootstrap): Promise<boolean> {
  if (await one(db, "SELECT 1 AS found FROM users LIMIT 1")) return false;
  const passwordHash = await hashPassword(owner.password);
  const now = new Date();
  await db.transaction(async (tx) => {
    await insertMany(tx, "users", [
      {
        id: newId(),
        name: owner.name,
        email: owner.email,
        role: "owner",
        phone: "",
        active: 1,
        password_hash: passwordHash,
        token_version: 0,
        created_at: now,
      },
    ]);
    await insertMany(
      tx,
      "products",
      Object.entries(PRODUCTS).map(([id, p]) => ({
        id,
        name: p.name,
        unit: p.unit,
        price_cents: Math.round(p.price * 100),
        stock: 0,
        low_stock_threshold: p.threshold,
        created_at: now,
      })),
    );
    await insertMany(
      tx,
      "filters",
      STARTER_FILTERS.map(([id, name, lifespan]) => ({
        id,
        name,
        installed_at: now,
        liters_processed: 0,
        lifespan_liters: lifespan,
      })),
    );
  });
  return true;
}

const STARTER_FILTERS = [
  ["f1", "Sediment Filter, Stage 1", 10000],
  ["f2", "Carbon Block, Stage 2", 12000],
  ["f3", "RO Membrane, Stage 3", 30000],
] as const;

type Row = Record<string, Param>;
type Line = [productId: string, qty: number];
type Method = "cash" | "gcash_manual" | "utang";

type SeedSale = {
  key?: string;
  createdAt: Date;
  cashier: [id: string, name: string];
  customer: [id: string | null, name: string];
  lines: Line[];
  /** Pesos received; omitted means exactly the total. */
  amountPaid?: number;
  method: Method;
  channel: "walk_in" | "delivery";
  orderId?: string;
};

/** Parents before children, so foreign keys are satisfied as rows go in. */
const TABLES = [
  "users",
  "products",
  "stock_movements",
  "customers",
  "orders",
  "order_items",
  "deliveries",
  "sales",
  "sale_items",
  "credit_entries",
  "filters",
  "counters",
] as const;
type Table = (typeof TABLES)[number];

const PRODUCTS: Record<
  string,
  { name: string; unit: string; price: number; stock: number; threshold: number }
> = {
  p1: { name: "Round Slim Gallon Refill", unit: "5 gal", price: 30, stock: 148, threshold: 40 },
  p2: {
    name: "Round Slim Gallon (with container)",
    unit: "5 gal",
    price: 200,
    stock: 26,
    threshold: 20,
  },
  p3: { name: "Alkaline Water Refill", unit: "5 gal", price: 55, stock: 12, threshold: 25 },
  p4: { name: "Distilled Water Refill", unit: "5 gal", price: 40, stock: 64, threshold: 30 },
  p5: { name: "Small Bottle 500ml", unit: "pack of 12", price: 120, stock: 8, threshold: 15 },
};

const MARCO: [string, string] = ["u2", "Marco Cruz"];
const ELENA: [string, string] = ["u1", "Elena Reyes"];
const JUN: [string, string] = ["u3", "Jun Villanueva"];

async function seed(
  db: Db,
  passwordHash: string,
  { timeZone = "Asia/Manila", history = true }: SeedOptions,
): Promise<void> {
  const rows = Object.fromEntries(TABLES.map((table) => [table, [] as Row[]])) as Record<
    Table,
    Row[]
  >;

  const nowMs = Date.now();
  const ago = (days: number, hours = 0) => new Date(nowMs - days * 86_400_000 - hours * 3_600_000);
  const cents = (pesos: number) => Math.round(pesos * 100);
  const priceOf = (productId: string) => cents(PRODUCTS[productId]!.price);
  const lineTotal = (lines: Line[]) =>
    lines.reduce((sum, [productId, qty]) => sum + priceOf(productId) * qty, 0);
  const itemRows = (column: "order_id" | "sale_id", parentId: string, lines: Line[]): Row[] =>
    lines.map(([productId, qty], position) => ({
      [column]: parentId,
      position,
      product_id: productId,
      name: PRODUCTS[productId]!.name,
      qty,
      price_cents: priceOf(productId),
    }));

  // --- users ---------------------------------------------------------------
  const users = [
    ["u1", "Elena Reyes", "owner@aquatrack.ph", "owner", "0917 555 0101", 1],
    ["u2", "Marco Cruz", "cashier@aquatrack.ph", "cashier", "0917 555 0102", 1],
    ["u3", "Jun Villanueva", "rider@aquatrack.ph", "rider", "0917 555 0103", 1],
    ["u4", "Aling Nena", "customer@aquatrack.ph", "customer", "0917 555 0104", 1],
    ["u5", "Rico Santos", "rider2@aquatrack.ph", "rider", "0917 555 0105", 0],
  ] as const;
  for (const [id, name, email, role, phone, active] of users) {
    rows.users.push({
      id,
      name,
      email,
      role,
      phone,
      active,
      password_hash: passwordHash,
      token_version: 0,
      created_at: ago(900),
    });
  }

  // --- products ------------------------------------------------------------
  for (const [id, p] of Object.entries(PRODUCTS)) {
    rows.products.push({
      id,
      name: p.name,
      unit: p.unit,
      price_cents: cents(p.price),
      stock: p.stock,
      low_stock_threshold: p.threshold,
      created_at: ago(900),
    });
    rows.stock_movements.push({
      id: `sm-${id}`,
      product_id: id,
      delta: p.stock,
      reason: "Stock count",
      ref_type: "adjustment",
      ref_id: null,
      user_id: "u1",
      created_at: ago(2, 3),
    });
  }

  // --- orders and their deliveries ------------------------------------------
  const customers = [
    ["c1", "u4", "Aling Nena Sari-Sari", "0917 555 0104", "12 Mabini St, Brgy. San Roque", 1500],
    ["c2", null, "Carinderia Ynes", "0918 221 7788", "88 Rizal Ave, Brgy. Poblacion", 2000],
    ["c3", null, "Dela Cruz Residence", "0995 410 2233", "5 Sampaguita Lane, Brgy. Malaya", 1000],
    ["c4", null, "Lola Pacing", "0920 887 5511", "27 Bonifacio St, Brgy. San Roque", 500],
    ["c5", null, "Sari-Sari ni Ka Tino", "0917 300 1122", "44 Aguinaldo St, Brgy. Malaya", 800],
  ] as const;
  const customerById = new Map(customers.map((c) => [c[0] as string, c]));
  const lastOrderAt = new Map<string, Date>();

  type SeedOrder = {
    id: string;
    reference: string;
    at: Date;
    customerId: string;
    lines: Line[];
    status: string;
    method: Method;
    paid: 0 | 1;
    eta: number | null;
    delivery: {
      id: string;
      status: string;
      riderId: string | null;
      sequence: number;
      collected: number;
      landmark?: string;
    };
  };
  const orders: SeedOrder[] = [
    {
      id: "o3",
      reference: "ORD-4460",
      at: ago(6, 4),
      customerId: "c1",
      lines: [["p1", 2]],
      status: "delivered",
      method: "cash",
      paid: 1,
      eta: null,
      delivery: { id: "d7", status: "delivered", riderId: "u3", sequence: 1, collected: 60 },
    },
    {
      id: "o2",
      reference: "ORD-4468",
      at: ago(2, 5),
      customerId: "c1",
      lines: [["p4", 3]],
      status: "delivered",
      method: "utang",
      paid: 0,
      eta: null,
      delivery: { id: "d6", status: "delivered", riderId: "u3", sequence: 1, collected: 0 },
    },
    {
      id: "o6",
      reference: "ORD-4469",
      at: ago(1, 4),
      customerId: "c3",
      lines: [["p4", 4]],
      status: "delivered",
      method: "cash",
      paid: 1,
      eta: null,
      delivery: { id: "d4", status: "delivered", riderId: "u3", sequence: 1, collected: 160 },
    },
    {
      id: "o1",
      reference: "ORD-4471",
      at: ago(0, 3),
      customerId: "c1",
      lines: [["p1", 5]],
      status: "out_for_delivery",
      method: "cash",
      paid: 0,
      eta: 25,
      delivery: {
        id: "d1",
        status: "in_transit",
        riderId: "u3",
        sequence: 1,
        collected: 0,
        landmark: "Beside the blue gate",
      },
    },
    {
      id: "o4",
      reference: "ORD-4472",
      at: ago(0, 3),
      customerId: "c2",
      lines: [["p3", 6]],
      status: "preparing",
      method: "utang",
      paid: 0,
      eta: 45,
      delivery: { id: "d2", status: "assigned", riderId: "u3", sequence: 2, collected: 0 },
    },
    {
      id: "o5",
      reference: "ORD-4473",
      at: ago(0, 2),
      customerId: "c4",
      lines: [["p1", 2]],
      status: "preparing",
      method: "cash",
      paid: 0,
      eta: 45,
      delivery: { id: "d3", status: "assigned", riderId: "u3", sequence: 3, collected: 0 },
    },
    {
      id: "o7",
      reference: "ORD-4474",
      at: ago(0, 1),
      customerId: "c5",
      lines: [["p1", 8]],
      status: "pending",
      method: "cash",
      paid: 0,
      eta: 45,
      delivery: { id: "d5", status: "assigned", riderId: null, sequence: 0, collected: 0 },
    },
  ];
  for (const o of orders) {
    const customer = customerById.get(o.customerId)!;
    rows.orders.push({
      id: o.id,
      reference: o.reference,
      created_at: o.at,
      customer_id: o.customerId,
      customer_name: customer[2],
      address: customer[4],
      notes: o.delivery.landmark ?? "",
      total_cents: lineTotal(o.lines),
      status: o.status,
      payment_method: o.method,
      paid: o.paid,
      eta_minutes: o.eta,
    });
    rows.order_items.push(...itemRows("order_id", o.id, o.lines));
    rows.deliveries.push({
      id: o.delivery.id,
      order_id: o.id,
      sequence: o.delivery.sequence,
      phone: customer[3],
      landmark: o.delivery.landmark ?? null,
      status: o.delivery.status,
      rider_id: o.delivery.riderId,
      scheduled_for: o.at,
      collected_cents: cents(o.delivery.collected),
      collection_method: o.delivery.collected > 0 ? "cash" : null,
      updated_at: o.at,
    });
    const previous = lastOrderAt.get(o.customerId);
    if (!previous || previous < o.at) lastOrderAt.set(o.customerId, o.at);
  }

  // --- sales: recent hand-written ones, delivered orders, and history --------
  const sales: SeedSale[] = [
    {
      createdAt: ago(0, 1),
      cashier: MARCO,
      customer: [null, "Walk-in"],
      lines: [["p1", 4]],
      method: "cash",
      channel: "walk_in",
    },
    {
      key: "lola-utang",
      createdAt: ago(0, 2),
      cashier: MARCO,
      customer: ["c4", "Lola Pacing"],
      lines: [["p1", 3]],
      amountPaid: 0,
      method: "utang",
      channel: "walk_in",
    },
    {
      createdAt: ago(1, 4),
      cashier: MARCO,
      customer: ["c2", "Carinderia Ynes"],
      lines: [["p3", 6]],
      method: "gcash_manual",
      channel: "walk_in",
    },
    {
      createdAt: ago(2, 5),
      cashier: ELENA,
      customer: [null, "Walk-in"],
      lines: [["p5", 2]],
      method: "cash",
      channel: "walk_in",
    },
    {
      createdAt: ago(6, 2),
      cashier: JUN,
      customer: ["c1", "Aling Nena Sari-Sari"],
      lines: [["p1", 2]],
      method: "cash",
      channel: "delivery",
      orderId: "o3",
    },
    {
      key: "o2",
      createdAt: ago(2, 3),
      cashier: JUN,
      customer: ["c1", "Aling Nena Sari-Sari"],
      lines: [["p4", 3]],
      amountPaid: 0,
      method: "utang",
      channel: "delivery",
      orderId: "o2",
    },
    {
      createdAt: ago(1, 2),
      cashier: JUN,
      customer: ["c3", "Dela Cruz Residence"],
      lines: [["p4", 4]],
      method: "cash",
      channel: "delivery",
      orderId: "o6",
    },
  ];
  if (history) sales.push(...generateHistory(nowMs, timeZone));

  sales.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const references = new Map<string, string>();
  sales.forEach((sale, index) => {
    const id = `s${index + 1}`;
    const reference = `AQ-${10001 + index}`;
    if (sale.key) references.set(sale.key, reference);
    const total = lineTotal(sale.lines);
    rows.sales.push({
      id,
      reference,
      created_at: sale.createdAt,
      cashier_id: sale.cashier[0],
      cashier_name: sale.cashier[1],
      customer_id: sale.customer[0],
      customer_name: sale.customer[1],
      total_cents: total,
      amount_paid_cents: sale.amountPaid === undefined ? total : cents(sale.amountPaid),
      payment_method: sale.method,
      channel: sale.channel,
      order_id: sale.orderId ?? null,
    });
    rows.sale_items.push(...itemRows("sale_id", id, sale.lines));
  });
  rows.counters.push({ name: "sale", value: 10000 + sales.length });
  rows.counters.push({ name: "order", value: 4474 });

  // --- utang ledger: balances follow from these entries ----------------------
  const ledger: [
    customerId: string,
    days: number,
    type: "charge" | "payment",
    pesos: number,
    note: string,
  ][] = [
    ["c1", 5, "charge", 480, "Weekly sari-sari restock"],
    ["c1", 3, "payment", 120, "Partial cash payment"],
    ["c1", 2, "charge", 120, `Delivery ORD-4468 (${references.get("o2")})`],
    ["c3", 6, "charge", 1250, "Weekly resto supply"],
    ["c4", 0, "charge", 90, `POS sale ${references.get("lola-utang")}`],
  ];
  const balances = new Map<string, number>();
  ledger.forEach(([customerId, days, type, pesos, note], index) => {
    const balance = (balances.get(customerId) ?? 0) + (type === "charge" ? 1 : -1) * cents(pesos);
    balances.set(customerId, balance);
    rows.credit_entries.push({
      id: `l${index + 1}`,
      customer_id: customerId,
      created_at: ago(days, 2),
      type,
      amount_cents: cents(pesos),
      note,
      balance_after_cents: balance,
      created_by: "u1",
    });
  });

  // --- customers, now that balances and last orders are known ---------------
  for (const [id, userId, name, phone, address, limit] of customers) {
    rows.customers.push({
      id,
      user_id: userId,
      name,
      phone,
      address,
      credit_balance_cents: balances.get(id) ?? 0,
      credit_limit_cents: cents(limit),
      last_order_at: lastOrderAt.get(id) ?? null,
      created_at: ago(700),
    });
  }

  // --- water filters -------------------------------------------------------
  const filters = [
    ["f1", "Sediment Filter — Stage 1", 70, 9200, 10000],
    ["f2", "Carbon Block — Stage 2", 40, 4100, 12000],
    ["f3", "RO Membrane — Stage 3", 200, 28800, 30000],
  ] as const;
  for (const [id, name, days, used, lifespan] of filters) {
    rows.filters.push({
      id,
      name,
      installed_at: ago(days),
      liters_processed: used,
      lifespan_liters: lifespan,
    });
  }

  for (const table of TABLES) await insertMany(db, table, rows[table]);
}

/** Deterministic walk-in sales from four years back to yesterday, growing over time. */
function generateHistory(nowMs: number, timeZone: string): SeedSale[] {
  const random = mulberry32(20260914);
  const pick = <T>(weighted: [T, number][]): T => {
    let roll = random() * weighted.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [value, weight] of weighted) if ((roll -= weight) <= 0) return value;
    return weighted[weighted.length - 1]![0];
  };

  const today = localDate(new Date(nowMs), timeZone);
  const yesterday = shiftDay(today, 1);
  const first = `${Number(today.slice(0, 4)) - 4}-01-01`;
  const totalDays = Math.round((Date.parse(yesterday) - Date.parse(first)) / 86_400_000) || 1;

  const sales: SeedSale[] = [];
  for (let day = first, index = 0; day <= yesterday; day = shiftDay(day, -1), index++) {
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    const perDay = (5 + (index / totalDays) * 9) * (weekend ? 1.3 : 1) * (0.7 + random() * 0.6);
    const opensAt = startOfLocalDay(day, timeZone).getTime();

    for (let i = 0, count = Math.max(1, Math.round(perDay)); i < count; i++) {
      const lines = new Map<string, number>();
      const lineCount = random() < 0.2 ? 2 : 1;
      while (lines.size < lineCount) {
        const productId = pick([
          ["p1", 55],
          ["p4", 15],
          ["p3", 14],
          ["p5", 10],
          ["p2", 6],
        ]);
        lines.set(
          productId,
          productId === "p1" ? 1 + Math.floor(random() * 6) : 1 + Math.floor(random() * 3),
        );
      }
      sales.push({
        createdAt: new Date(opensAt + (7 + random() * 12) * 3_600_000),
        cashier: random() < 0.75 ? MARCO : ELENA,
        customer: [null, "Walk-in"],
        lines: [...lines],
        method: random() < 0.8 ? "cash" : "gcash_manual",
        channel: "walk_in",
      });
    }
  }
  return sales;
}

function mulberry32(seedValue: number): () => number {
  let state = seedValue >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
