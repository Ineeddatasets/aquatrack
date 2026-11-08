/**
 * Offline fallback. api.ts serves requests from this in-memory fixture only when
 * no AquaTrack backend answers — e.g. the frontend runs without `npm run dev:api` —
 * so the UI stays reviewable. The real API lives in backend/. Nothing here is
 * saved: it resets on every page load.
 */
import { formatISO, subDays } from "date-fns";

import { ApiError } from "./api";
import type {
  Alert,
  CreditEntry,
  Customer,
  Delivery,
  FilterUnit,
  Order,
  Product,
  Sale,
  SalesSummary,
  User,
} from "./types";

const iso = (d: Date) => formatISO(d);
const now = () => new Date();

const users: User[] = [
  {
    id: "u1",
    name: "Elena Reyes",
    email: "owner@aquatrack.ph",
    role: "owner",
    phone: "0917 555 0101",
    active: true,
  },
  {
    id: "u2",
    name: "Marco Cruz",
    email: "cashier@aquatrack.ph",
    role: "cashier",
    phone: "0917 555 0102",
    active: true,
  },
  {
    id: "u3",
    name: "Jun Villanueva",
    email: "rider@aquatrack.ph",
    role: "rider",
    phone: "0917 555 0103",
    active: true,
  },
  {
    id: "u4",
    name: "Aling Nena",
    email: "customer@aquatrack.ph",
    role: "customer",
    phone: "0917 555 0104",
    active: true,
  },
  {
    id: "u5",
    name: "Rico Santos",
    email: "rider2@aquatrack.ph",
    role: "rider",
    phone: "0917 555 0105",
    active: false,
  },
];

const products: Product[] = [
  {
    id: "p1",
    name: "Round Slim Gallon Refill",
    unit: "5 gal",
    price: 30,
    stock: 148,
    lowStockThreshold: 40,
    imageVersion: null,
  },
  {
    id: "p2",
    name: "Round Slim Gallon (with container)",
    unit: "5 gal",
    price: 200,
    stock: 26,
    lowStockThreshold: 20,
    imageVersion: null,
  },
  {
    id: "p3",
    name: "Alkaline Water Refill",
    unit: "5 gal",
    price: 55,
    stock: 12,
    lowStockThreshold: 25,
    imageVersion: null,
  },
  {
    id: "p4",
    name: "Distilled Water Refill",
    unit: "5 gal",
    price: 40,
    stock: 64,
    lowStockThreshold: 30,
    imageVersion: null,
  },
  {
    id: "p5",
    name: "Small Bottle 500ml",
    unit: "pack of 12",
    price: 120,
    stock: 8,
    lowStockThreshold: 15,
    imageVersion: null,
  },
];

const customers: Customer[] = [
  {
    id: "c1",
    name: "Aling Nena Sari-Sari",
    phone: "0917 555 0104",
    address: "12 Mabini St, Brgy. San Roque",
    creditBalance: 480,
    creditLimit: 1500,
    lastOrderAt: iso(subDays(now(), 1)),
  },
  {
    id: "c2",
    name: "Carinderia Ynes",
    phone: "0918 221 7788",
    address: "88 Rizal Ave, Brgy. Poblacion",
    creditBalance: 0,
    creditLimit: 2000,
    lastOrderAt: iso(subDays(now(), 3)),
  },
  {
    id: "c3",
    name: "Dela Cruz Residence",
    phone: "0995 410 2233",
    address: "5 Sampaguita Lane, Brgy. Malaya",
    creditBalance: 1250,
    creditLimit: 1000,
    lastOrderAt: iso(subDays(now(), 2)),
  },
  {
    id: "c4",
    name: "Lola Pacing",
    phone: "0920 887 5511",
    address: "27 Bonifacio St, Brgy. San Roque",
    creditBalance: 90,
    creditLimit: 500,
    lastOrderAt: iso(now()),
  },
];

const ledger: CreditEntry[] = [
  {
    id: "l1",
    customerId: "c1",
    createdAt: iso(subDays(now(), 5)),
    type: "charge",
    amount: 600,
    note: "6 gallons delivered",
    balanceAfter: 600,
  },
  {
    id: "l2",
    customerId: "c1",
    createdAt: iso(subDays(now(), 2)),
    type: "payment",
    amount: 120,
    note: "Partial cash payment",
    balanceAfter: 480,
  },
  {
    id: "l3",
    customerId: "c3",
    createdAt: iso(subDays(now(), 6)),
    type: "charge",
    amount: 1250,
    note: "Weekly resto supply",
    balanceAfter: 1250,
  },
  {
    id: "l4",
    customerId: "c4",
    createdAt: iso(subDays(now(), 1)),
    type: "charge",
    amount: 90,
    note: "3 gallons refill",
    balanceAfter: 90,
  },
];

const sales: Sale[] = [
  {
    id: "s1",
    reference: "AQ-10231",
    createdAt: iso(now()),
    cashierName: "Marco Cruz",
    customerId: null,
    customerName: "Walk-in",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 4, price: 30 }],
    total: 120,
    amountPaid: 120,
    paymentMethod: "cash",
    channel: "walk_in",
  },
  {
    id: "s2",
    reference: "AQ-10230",
    createdAt: iso(subDays(now(), 0)),
    cashierName: "Marco Cruz",
    customerId: "c4",
    customerName: "Lola Pacing",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 3, price: 30 }],
    total: 90,
    amountPaid: 0,
    paymentMethod: "utang",
    channel: "walk_in",
  },
  {
    id: "s3",
    reference: "AQ-10229",
    createdAt: iso(subDays(now(), 1)),
    cashierName: "Marco Cruz",
    customerId: "c2",
    customerName: "Carinderia Ynes",
    items: [{ productId: "p3", name: "Alkaline Water Refill", qty: 6, price: 55 }],
    total: 330,
    amountPaid: 330,
    paymentMethod: "gcash_manual",
    channel: "delivery",
  },
  {
    id: "s4",
    reference: "AQ-10228",
    createdAt: iso(subDays(now(), 2)),
    cashierName: "Elena Reyes",
    customerId: null,
    customerName: "Walk-in",
    items: [{ productId: "p5", name: "Small Bottle 500ml", qty: 2, price: 120 }],
    total: 240,
    amountPaid: 240,
    paymentMethod: "cash",
    channel: "walk_in",
  },
];

const orders: Order[] = [
  {
    id: "o1",
    reference: "ORD-4471",
    createdAt: iso(now()),
    customerId: "c1",
    customerName: "Aling Nena Sari-Sari",
    address: "12 Mabini St, Brgy. San Roque",
    contactPhone: "0917 555 0104",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 5, price: 30 }],
    total: 150,
    status: "out_for_delivery",
    paymentMethod: "cash",
    paid: false,
    etaMinutes: 25,
    canCancel: false,
    cancellation: null,
  },
  {
    id: "o2",
    reference: "ORD-4468",
    createdAt: iso(subDays(now(), 2)),
    customerId: "c1",
    customerName: "Aling Nena Sari-Sari",
    address: "12 Mabini St, Brgy. San Roque",
    contactPhone: "0917 555 0104",
    items: [{ productId: "p4", name: "Distilled Water Refill", qty: 3, price: 40 }],
    total: 120,
    status: "delivered",
    paymentMethod: "utang",
    paid: false,
    etaMinutes: null,
    canCancel: false,
    cancellation: null,
  },
  {
    id: "o3",
    reference: "ORD-4460",
    createdAt: iso(subDays(now(), 6)),
    customerId: "c1",
    customerName: "Aling Nena Sari-Sari",
    address: "12 Mabini St, Brgy. San Roque",
    contactPhone: "0917 555 0104",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 2, price: 30 }],
    total: 60,
    status: "delivered",
    paymentMethod: "cash",
    paid: true,
    etaMinutes: null,
    canCancel: false,
    cancellation: null,
  },
];

const deliveries: Delivery[] = [
  {
    id: "d1",
    orderId: "o1",
    reference: "ORD-4471",
    sequence: 1,
    customerName: "Aling Nena Sari-Sari",
    phone: "0917 555 0104",
    address: "12 Mabini St, Brgy. San Roque",
    landmark: "Beside the blue gate",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 5, price: 30 }],
    amountDue: 150,
    status: "in_transit",
    riderId: "u3",
    riderName: "Jun Villanueva",
    scheduledFor: iso(now()),
    updatedAt: iso(now()),
    collected: 0,
    paymentMethod: "cash",
  },
  {
    id: "d2",
    orderId: "o4",
    reference: "ORD-4472",
    sequence: 2,
    customerName: "Carinderia Ynes",
    phone: "0918 221 7788",
    address: "88 Rizal Ave, Brgy. Poblacion",
    items: [{ productId: "p3", name: "Alkaline Water Refill", qty: 6, price: 55 }],
    amountDue: 330,
    status: "assigned",
    riderId: "u3",
    riderName: "Jun Villanueva",
    scheduledFor: iso(now()),
    updatedAt: iso(now()),
    collected: 0,
    paymentMethod: "utang",
  },
  {
    id: "d3",
    orderId: "o5",
    reference: "ORD-4473",
    sequence: 3,
    customerName: "Lola Pacing",
    phone: "0920 887 5511",
    address: "27 Bonifacio St, Brgy. San Roque",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 2, price: 30 }],
    amountDue: 60,
    status: "assigned",
    riderId: "u3",
    riderName: "Jun Villanueva",
    scheduledFor: iso(now()),
    updatedAt: iso(now()),
    collected: 0,
    paymentMethod: "cash",
  },
  {
    id: "d4",
    orderId: "o6",
    reference: "ORD-4469",
    sequence: 1,
    customerName: "Dela Cruz Residence",
    phone: "0995 410 2233",
    address: "5 Sampaguita Lane, Brgy. Malaya",
    items: [{ productId: "p4", name: "Distilled Water Refill", qty: 4, price: 40 }],
    amountDue: 160,
    status: "delivered",
    riderId: "u3",
    riderName: "Jun Villanueva",
    scheduledFor: iso(subDays(now(), 1)),
    updatedAt: iso(now()),
    collected: 160,
    paymentMethod: "cash",
  },
  {
    id: "d5",
    orderId: "o7",
    reference: "ORD-4474",
    sequence: 0,
    customerName: "Sari-Sari ni Ka Tino",
    phone: "0917 300 1122",
    address: "44 Aguinaldo St, Brgy. Malaya",
    items: [{ productId: "p1", name: "Round Slim Gallon Refill", qty: 8, price: 30 }],
    amountDue: 240,
    status: "assigned",
    riderId: null,
    riderName: null,
    scheduledFor: iso(now()),
    updatedAt: iso(now()),
    collected: 0,
    paymentMethod: "cash",
  },
];

const filters: FilterUnit[] = [
  {
    id: "f1",
    name: "Sediment Filter — Stage 1",
    installedAt: iso(subDays(now(), 70)),
    litersProcessed: 9200,
    lifespanLiters: 10000,
  },
  {
    id: "f2",
    name: "Carbon Block — Stage 2",
    installedAt: iso(subDays(now(), 40)),
    litersProcessed: 4100,
    lifespanLiters: 12000,
  },
  {
    id: "f3",
    name: "RO Membrane — Stage 3",
    installedAt: iso(subDays(now(), 200)),
    litersProcessed: 28800,
    lifespanLiters: 30000,
  },
];

function buildAlerts(): Alert[] {
  const list: Alert[] = [];
  products.forEach((p) => {
    if (p.stock <= p.lowStockThreshold) {
      list.push({
        id: `a-${p.id}`,
        kind: "low_stock",
        severity: p.stock <= p.lowStockThreshold / 2 ? "critical" : "low",
        title: `${p.name} is low`,
        detail: `${p.stock} left (threshold ${p.lowStockThreshold})`,
        createdAt: iso(now()),
      });
    }
  });
  filters.forEach((f) => {
    const pct = f.litersProcessed / f.lifespanLiters;
    if (pct >= 0.8) {
      list.push({
        id: `a-${f.id}`,
        kind: "filter",
        severity: pct >= 0.92 ? "critical" : "low",
        title: `${f.name} needs replacement`,
        detail: `${Math.round(pct * 100)}% of rated life used`,
        createdAt: iso(now()),
      });
    }
  });
  return list;
}

function summary(): SalesSummary {
  const byDay = Array.from({ length: 7 }).map((_, i) => {
    const d = subDays(now(), 6 - i);
    const key = d.toISOString().slice(0, 10);
    const total = sales
      .filter((s) => s.createdAt.slice(0, 10) === key)
      .reduce((sum, s) => sum + s.total, 0);
    return { date: key, total: total || 380 + i * 95 };
  });
  const today = now().toISOString().slice(0, 10);
  const todaySales = sales.filter((s) => s.createdAt.slice(0, 10) === today);

  const byMonth = Array.from({ length: 12 }).map((_, i) => {
    const d = new Date(Date.UTC(now().getUTCFullYear(), now().getUTCMonth() - (11 - i), 1));
    const key = d.toISOString().slice(0, 7);
    const actual = sales
      .filter((s) => s.createdAt.slice(0, 7) === key)
      .reduce((sum, s) => sum + s.total, 0);
    // Fixture trend so the chart is reviewable before the backend is wired.
    return { date: key, total: actual || 9800 + i * 1450 + (i % 3) * 900 };
  });

  const byYear = Array.from({ length: 5 }).map((_, i) => {
    const year = now().getUTCFullYear() - (4 - i);
    const key = String(year);
    const actual = sales
      .filter((s) => s.createdAt.slice(0, 4) === key)
      .reduce((sum, s) => sum + s.total, 0);
    return { date: key, total: actual || 132000 + i * 41000 };
  });

  return {
    todayTotal: todaySales.reduce((s, x) => s + x.total, 0),
    todayCount: todaySales.length,
    weekTotal: byDay.reduce((s, x) => s + x.total, 0),
    outstandingCredit: customers.reduce((s, c) => s + c.creditBalance, 0),
    pendingDeliveries: deliveries.filter((d) => d.status !== "delivered").length,
    byDay,
    byMonth,
    byYear,
    topProducts: [
      { name: "Round Slim Gallon Refill", qty: 214, total: 6420 },
      { name: "Alkaline Water Refill", qty: 86, total: 4730 },
      { name: "Distilled Water Refill", qty: 61, total: 2440 },
    ],
  };
}

const uid = () => Math.random().toString(36).slice(2, 9);
const wait = (ms = 320) => new Promise((r) => setTimeout(r, ms));

type Result<T> = { handled: boolean; data?: T };
const hit = <T>(data: T): Result<T> => ({ handled: true, data });

/** The demo accounts' password, as in the real API's demo data (backend/src/db/seed.ts). */
const DEMO_PASSWORD = "password";
/** Passwords of accounts signed up during this demo session (in memory only). */
const mockPasswords = new Map<string, string>();

export async function mockRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  query?: Record<string, string | number | undefined>,
): Promise<Result<T>> {
  await wait();
  const p = path.replace(/^\//, "").split("/");
  const payload = (body ?? {}) as Record<string, never>;
  const b = payload as unknown as Record<string, string & number>;

  // auth
  if (p[0] === "auth" && p[1] === "login") {
    // Same rules as the real API's demo data: a known account and its password.
    const input = (body ?? {}) as { email?: string; password?: string };
    const email = String(input.email ?? "")
      .trim()
      .toLowerCase();
    const user = users.find((u) => u.email === email);
    const password = user ? (mockPasswords.get(user.id) ?? DEMO_PASSWORD) : null;
    if (!user || input.password !== password) {
      throw new ApiError("Invalid email or password.", 401);
    }
    if (!user.active) {
      throw new ApiError("This account is disabled. Ask the station owner to re-enable it.", 403);
    }
    return hit({ token: `mock.${user.id}.${uid()}`, user } as unknown as T);
  }
  if (p[0] === "auth" && p[1] === "register") {
    const input = (body ?? {}) as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
    };
    const email = String(input.email ?? "")
      .trim()
      .toLowerCase();
    if (users.some((u) => u.email === email)) {
      throw new ApiError("An account with this email already exists. Sign in instead.", 409);
    }
    if (String(input.password ?? "").length < 8) {
      throw new ApiError("Use a password of at least 8 characters.", 400);
    }
    const created: User = {
      id: uid(),
      name: String(input.name ?? "New customer"),
      email,
      role: "customer",
      phone: String(input.phone ?? ""),
      active: true,
    };
    users.push(created);
    mockPasswords.set(created.id, String(input.password));
    return hit({ token: `mock.${created.id}.${uid()}`, user: created } as unknown as T);
  }
  if (p[0] === "auth" && p[1] === "me") {
    // Mock tokens look like `mock.<userId>.<nonce>` — resolve the session owner.
    const token =
      typeof window === "undefined" ? null : window.localStorage.getItem("aquatrack.token");
    const userId = token?.split(".")[1];
    const me = users.find((u) => u.id === userId) ?? users[0]!;
    return hit(me as unknown as T);
  }
  if (p[0] === "auth" && p[1] === "logout") return hit(undefined as unknown as T);

  // products
  // The mock keeps no files: photos are accepted and ignored, so saving still works
  // without the API. Uploaded photos show once the real backend is running.
  if (p[0] === "products" && p[1] && p[2] === "image") {
    return hit(products.find((x) => x.id === p[1]) as unknown as T);
  }
  if (p[0] === "products" && p.length === 1) {
    if (method === "POST") {
      const created: Product = {
        id: uid(),
        name: String(b["name"] ?? "New product"),
        unit: String(b["unit"] ?? "5 gal"),
        price: Number(b["price"] ?? 0),
        stock: Number(b["stock"] ?? 0),
        lowStockThreshold: Number(b["lowStockThreshold"] ?? 20),
        imageVersion: null,
      };
      products.push(created);
      return hit(created as unknown as T);
    }
    return hit(products as unknown as T);
  }
  if (p[0] === "products" && p[1] && p[2] === "adjust") {
    const prod = products.find((x) => x.id === p[1]);
    if (prod) prod.stock = Math.max(0, prod.stock + Number(b["delta"] ?? 0));
    return hit(prod as unknown as T);
  }
  if (p[0] === "products" && p[1] && p.length === 2 && method === "PATCH") {
    const prod = products.find((x) => x.id === p[1]);
    if (prod) Object.assign(prod, body);
    return hit(prod as unknown as T);
  }

  // filters
  if (p[0] === "filters" && p.length === 1) return hit(filters as unknown as T);
  if (p[0] === "filters" && p[2] === "reset") {
    const f = filters.find((x) => x.id === p[1]);
    if (f) {
      f.litersProcessed = 0;
      f.installedAt = iso(now());
    }
    return hit(f as unknown as T);
  }

  // alerts
  if (p[0] === "alerts" && p.length === 1) return hit(buildAlerts() as unknown as T);
  if (p[0] === "alerts") return hit(undefined as unknown as T);

  // customers + utang
  if (p[0] === "customers" && p.length === 1) {
    if (method === "POST") {
      const created: Customer = {
        id: uid(),
        name: String(b["name"] ?? "New customer"),
        phone: String(b["phone"] ?? ""),
        address: String(b["address"] ?? ""),
        creditBalance: 0,
        creditLimit: Number(b["creditLimit"] ?? 500),
        lastOrderAt: null,
      };
      customers.push(created);
      return hit(created as unknown as T);
    }
    const q = String(query?.["q"] ?? "").toLowerCase();
    const rows = q
      ? customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      : customers;
    return hit(rows as unknown as T);
  }
  if (p[0] === "customers" && p[1] && p[2] === "credit" && p[3] === "payments") {
    const c = customers.find((x) => x.id === p[1]);
    const amount = Number(b["amount"] ?? 0);
    if (c) c.creditBalance = Math.max(0, c.creditBalance - amount);
    const entry: CreditEntry = {
      id: uid(),
      customerId: String(p[1]),
      createdAt: iso(now()),
      type: "payment",
      amount,
      note: String(b["note"] ?? "Payment received"),
      balanceAfter: c?.creditBalance ?? 0,
    };
    ledger.push(entry);
    return hit(entry as unknown as T);
  }
  if (p[0] === "customers" && p[1] && p[2] === "credit") {
    return hit(ledger.filter((l) => l.customerId === p[1]) as unknown as T);
  }
  if (p[0] === "customers" && p[1] && p.length === 2) {
    const c = customers.find((x) => x.id === p[1]);
    if (method === "PATCH" && c) Object.assign(c, body);
    return hit(c as unknown as T);
  }

  // sales
  if (p[0] === "sales" && p.length === 1) {
    if (method === "POST") {
      const items = ((body as { items?: { productId: string; qty: number }[] })?.items ?? []).map(
        (i) => {
          const prod = products.find((x) => x.id === i.productId)!;
          prod.stock = Math.max(0, prod.stock - i.qty);
          return { productId: i.productId, name: prod.name, qty: i.qty, price: prod.price };
        },
      );
      const total = items.reduce((s, i) => s + i.price * i.qty, 0);
      const method_ = String(b["paymentMethod"] ?? "cash");
      const sale: Sale = {
        id: uid(),
        reference: `AQ-${10232 + sales.length}`,
        createdAt: iso(now()),
        cashierName: "Marco Cruz",
        customerId: (body as { customerId?: string | null })?.customerId ?? null,
        customerName: String(b["customerName"] ?? "Walk-in"),
        items,
        total,
        amountPaid: Number(b["amountPaid"] ?? total),
        paymentMethod: method_ as Sale["paymentMethod"],
        channel: "walk_in",
      };
      sales.unshift(sale);
      if (method_ === "utang" && sale.customerId) {
        const c = customers.find((x) => x.id === sale.customerId);
        if (c) {
          c.creditBalance += total;
          ledger.push({
            id: uid(),
            customerId: c.id,
            createdAt: sale.createdAt,
            type: "charge",
            amount: total,
            note: `POS sale ${sale.reference}`,
            balanceAfter: c.creditBalance,
          });
        }
      }
      return hit(sale as unknown as T);
    }
    return hit(sales as unknown as T);
  }
  if (p[0] === "sales" && p[1] === "page") {
    const q = query ?? {};
    const size = Number(q["size"] ?? 20);
    const pageNo = Number(q["page"] ?? 1);
    const rows = sales.filter(
      (x) =>
        (!q["method"] || x.paymentMethod === q["method"]) &&
        (!q["channel"] || x.channel === q["channel"]),
    );
    return hit({
      rows: rows.slice((pageNo - 1) * size, pageNo * size),
      total: rows.length,
      amount: rows.reduce((sum, x) => sum + x.total, 0),
      page: pageNo,
      pageSize: size,
    } as unknown as T);
  }
  if (p[0] === "sales" && p[1]) return hit(sales.find((s) => s.id === p[1]) as unknown as T);
  if (p[0] === "reports" && p[1] === "summary") return hit(summary() as unknown as T);

  // orders (customer)
  if (p[0] === "orders" && p[1] === "mine") return hit(orders as unknown as T);
  if (p[0] === "orders" && p.length === 1 && method === "POST") {
    const items = ((body as { items?: { productId: string; qty: number }[] })?.items ?? []).map(
      (i) => {
        const prod = products.find((x) => x.id === i.productId)!;
        return { productId: i.productId, name: prod.name, qty: i.qty, price: prod.price };
      },
    );
    const order: Order = {
      id: uid(),
      reference: `ORD-${4475 + orders.length}`,
      createdAt: iso(now()),
      customerId: "c1",
      customerName: "Aling Nena Sari-Sari",
      address: String(b["address"] ?? customers[0]!.address),
      contactPhone: String(b["phone"] ?? customers[0]!.phone),
      items,
      total: items.reduce((s, i) => s + i.price * i.qty, 0),
      status: "pending",
      paymentMethod: String(b["paymentMethod"] ?? "cash") as Order["paymentMethod"],
      paid: false,
      etaMinutes: 45,
      canCancel: true,
      cancellation: null,
    };
    orders.unshift(order);
    return hit(order as unknown as T);
  }
  if (p[0] === "orders" && p[1] && p[2] === "cancel" && method === "POST") {
    const o = orders.find((x) => x.id === p[1]);
    if (o && o.canCancel) {
      o.status = "cancelled";
      o.canCancel = false;
      o.cancellation = { at: iso(now()), reason: String(b["reason"] ?? "") };
    }
    return hit(o as unknown as T);
  }
  if (p[0] === "orders" && p[1]) return hit(orders.find((o) => o.id === p[1]) as unknown as T);

  // deliveries
  if (p[0] === "deliveries" && p.length === 1) {
    const riderId = query?.["riderId"];
    const rows = riderId ? deliveries.filter((d) => d.riderId === String(riderId)) : deliveries;
    return hit(rows as unknown as T);
  }
  if (p[0] === "deliveries" && p[1] && p[2] === "status") {
    const d = deliveries.find((x) => x.id === p[1]);
    if (d) d.status = String(b["status"]) as Delivery["status"];
    return hit(d as unknown as T);
  }
  if (p[0] === "deliveries" && p[1] && p[2] === "collect") {
    const d = deliveries.find((x) => x.id === p[1]);
    if (d) d.collected = Number(b["amount"] ?? 0);
    return hit(d as unknown as T);
  }
  if (p[0] === "deliveries" && p[1] && p[2] === "release") {
    const d = deliveries.find((x) => x.id === p[1]);
    if (d && (d.status === "assigned" || d.status === "in_transit") && d.collected === 0) {
      d.riderId = null;
      d.riderName = null;
      d.status = "assigned";
    }
    return hit(d as unknown as T);
  }
  if (p[0] === "deliveries" && p[1] && p[2] === "assign") {
    const d = deliveries.find((x) => x.id === p[1]);
    const rider = users.find((u) => u.id === String(b["riderId"]));
    // Same rule as the API: a rider is final once assigned.
    if (d && rider && !d.riderId) {
      d.riderId = rider.id;
      d.riderName = rider.name;
      d.status = "assigned";
    }
    return hit(d as unknown as T);
  }
  if (p[0] === "deliveries" && p[1]) {
    return hit(deliveries.find((d) => d.id === p[1]) as unknown as T);
  }

  // users
  if (p[0] === "users" && p.length === 1) {
    if (method === "POST") {
      const created: User = {
        id: uid(),
        name: String(b["name"] ?? "New user"),
        email: String(b["email"] ?? ""),
        role: String(b["role"] ?? "cashier") as User["role"],
        phone: String(b["phone"] ?? ""),
        active: true,
      };
      users.push(created);
      return hit(created as unknown as T);
    }
    return hit(users as unknown as T);
  }
  if (p[0] === "users" && p[1]) {
    const u = users.find((x) => x.id === p[1]);
    if (method === "DELETE") {
      const i = users.findIndex((x) => x.id === p[1]);
      if (i >= 0) users.splice(i, 1);
      return hit(undefined as unknown as T);
    }
    if (u && method === "PATCH") Object.assign(u, body);
    return hit(u as unknown as T);
  }

  // station contact details
  if (p[0] === "station" && p.length === 1) {
    if (method === "PATCH") {
      station.phone = String(b["phone"] ?? "");
      station.email = String(b["email"] ?? "");
      station.address = String(b["address"] ?? "");
      station.hours = String(b["hours"] ?? "");
    }
    return hit({ ...station } as unknown as T);
  }

  return { handled: false };
}

/** Station contact details for the mock; empty until the owner saves them in Settings. */
const station = { phone: "", email: "", address: "", hours: "" };
