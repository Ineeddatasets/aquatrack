import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";

import { createApp, type App } from "../src/app.ts";
import { DEFAULT_DATABASE_URL, isAllowedOrigin, loadConfig } from "../src/config.ts";
import { connectDatabase, dropDatabase, nextCounter, run, type Database } from "../src/db/index.ts";
import { DEMO_PASSWORD, seedIfEmpty, seedStarter } from "../src/db/seed.ts";

const OWNER = "owner@aquatrack.ph";
const CASHIER = "cashier@aquatrack.ph";
const RIDER = "rider@aquatrack.ph";
const CUSTOMER = "customer@aquatrack.ph";

/** Each run gets its own throwaway database on the same server, dropped afterwards. */
function testDatabaseUrl(): string {
  const url = new URL(
    process.env["TEST_DATABASE_URL"] ?? process.env["DATABASE_URL"] ?? DEFAULT_DATABASE_URL,
  );
  url.pathname = `/aquatrack_test_${process.pid}`;
  return url.toString();
}
const TEST_DB_URL = testDatabaseUrl();
/** TEST_DATABASE_SSL=true runs the suite against a server that needs TLS, e.g. TiDB Cloud. */
const TEST_DB_OPTIONS = { ssl: process.env["TEST_DATABASE_SSL"] === "true" };

/** Children before parents, so rows can be cleared without tripping foreign keys. */
const TABLES = [
  "alert_acks",
  "credit_entries",
  "sale_items",
  "sales",
  "deliveries",
  "order_items",
  "order_cancellations",
  "orders",
  "stock_movements",
  "customers",
  "product_images",
  "products",
  "filters",
  "counters",
  "station_settings",
  "users",
];

let database: Database | undefined;
let app: App;

before(async () => {
  try {
    database = await connectDatabase(TEST_DB_URL, TEST_DB_OPTIONS);
  } catch (err) {
    throw new Error(
      `The API tests need MySQL (tried ${new URL(TEST_DB_URL).host}). Start MySQL in XAMPP and run npm run test:api again. ${String(err)}`,
    );
  }
  app = createApp({
    db: database,
    config: loadConfig({ databaseUrl: TEST_DB_URL, jwtSecret: "t".repeat(32) }),
  });
});

beforeEach(async () => {
  await database!.transaction(async (tx) => {
    for (const table of TABLES) await run(tx, `DELETE FROM ${table}`);
  });
  await seedIfEmpty(database!, { history: false });
});

after(async () => {
  await database?.close();
  await dropDatabase(TEST_DB_URL, TEST_DB_OPTIONS).catch(() => undefined);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
) {
  const response = await app.fetch(
    new Request(`http://test/api${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    }),
  );
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Json,
    headers: response.headers,
  };
}

async function login(email: string): Promise<string> {
  const res = await call("POST", "/auth/login", { body: { email, password: DEMO_PASSWORD } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.token;
}

const stockOf = async (productId: string) =>
  (await call("GET", "/products")).body.find((p: Json) => p.id === productId).stock as number;

describe("auth", () => {
  test("signs in with the demo password", async () => {
    const res = await call("POST", "/auth/login", {
      body: { email: OWNER, password: DEMO_PASSWORD },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, "owner");
    assert.equal(typeof res.body.token, "string");
    assert.equal(res.headers.get("x-aquatrack-api"), "1");
  });

  test("rejects a wrong password with a readable message", async () => {
    const res = await call("POST", "/auth/login", { body: { email: OWNER, password: "nope" } });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, "Invalid email or password.");
  });

  test("refuses disabled accounts", async () => {
    const res = await call("POST", "/auth/login", {
      body: { email: "rider2@aquatrack.ph", password: DEMO_PASSWORD },
    });
    assert.equal(res.status, 403);
  });

  test("signing out ends the session", async () => {
    const token = await login(CASHIER);
    assert.equal((await call("GET", "/auth/me", { token })).status, 200);
    assert.equal((await call("POST", "/auth/logout", { token })).status, 204);
    assert.equal((await call("GET", "/auth/me", { token })).status, 401);
  });
});

describe("sign-up", () => {
  test("creates a customer account that can order right away", async () => {
    const res = await call("POST", "/auth/register", {
      body: {
        name: "Maria Santos",
        email: "Maria@Example.com",
        phone: "0918 123 4567",
        password: "longenough",
        address: "12 Mabini St, Brgy. Poblacion",
        role: "owner", // ignored: sign-up only ever creates customers
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.user.role, "customer");
    assert.equal(res.body.user.email, "maria@example.com");

    const again = await call("POST", "/auth/login", {
      body: { email: "maria@example.com", password: "longenough" },
    });
    assert.equal(again.status, 200, "the new account can sign in");

    const token = res.body.token;
    assert.deepEqual((await call("GET", "/orders/mine", { token })).body, []);
    const badPhone = await call("POST", "/orders", {
      token,
      body: {
        items: [{ productId: "p4", qty: 1 }],
        address: "9 Luna St, Brgy. Malaya",
        phone: "12",
        paymentMethod: "cash",
      },
    });
    assert.equal(badPhone.status, 400, "an order needs a contact number the rider can call");
    assert.equal(badPhone.body.message, "Enter a contact number, e.g. 0917 555 0104.");

    const order = await call("POST", "/orders", {
      token,
      body: {
        items: [{ productId: "p4", qty: 1 }],
        address: "9 Luna St, Brgy. Malaya",
        phone: "0918 765 4321",
        paymentMethod: "cash",
      },
    });
    assert.equal(order.status, 200, JSON.stringify(order.body));
    assert.equal(order.body.customerName, "Maria Santos");
    assert.equal(order.body.contactPhone, "0918 765 4321");

    const owner = await login(OWNER);
    const stop = (await call("GET", "/deliveries", { token: owner })).body.find(
      (d: Json) => d.orderId === order.body.id,
    );
    assert.equal(stop.phone, "0918 765 4321", "the rider gets the order's contact number");

    const saved = (await call("GET", "/customers?q=Maria", { token: owner })).body.find(
      (c: Json) => c.name === "Maria Santos",
    );
    assert.equal(saved.address, "12 Mabini St, Brgy. Poblacion", "the sign-up address is saved");
  });

  test("rejects a taken email and a weak password", async () => {
    const taken = await call("POST", "/auth/register", {
      body: { name: "Someone", email: CASHIER, phone: "09171234567", password: "longenough" },
    });
    assert.equal(taken.status, 409);

    const weak = await call("POST", "/auth/register", {
      body: { name: "Someone", email: "new@example.com", phone: "09171234567", password: "short" },
    });
    assert.equal(weak.status, 400);
    assert.equal(weak.body.message, "Use a password of at least 8 characters.");
  });
});

describe("station contact details", () => {
  test("start empty, and only the owner can change them", async () => {
    const empty = await call("GET", "/station");
    assert.equal(empty.status, 200, "the storefront reads them without signing in");
    assert.deepEqual(empty.body, { phone: "", email: "", address: "", hours: "" });

    const details = {
      phone: "(02) 8123 4567",
      email: "hello@station.ph",
      address: "12 Mabini St, Brgy. San Roque",
      hours: "Mon to Sat, 7:00 AM to 7:00 PM",
    };
    const cashier = await call("PATCH", "/station", { token: await login(CASHIER), body: details });
    assert.equal(cashier.status, 403);
    assert.equal((await call("PATCH", "/station", { body: details })).status, 401);

    const owner = await login(OWNER);
    const saved = await call("PATCH", "/station", { token: owner, body: details });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.deepEqual(saved.body, details);
    assert.deepEqual((await call("GET", "/station")).body, details);

    // Clearing a field hides it; saving again updates the same single row.
    const cleared = await call("PATCH", "/station", {
      token: owner,
      body: { ...details, hours: "" },
    });
    assert.equal(cleared.body.hours, "");
    assert.equal(cleared.body.phone, details.phone);
  });

  test("reject a bad phone number or email", async () => {
    const owner = await login(OWNER);
    const badPhone = await call("PATCH", "/station", { token: owner, body: { phone: "123" } });
    assert.equal(badPhone.status, 400);
    assert.equal(badPhone.body.message, "Enter a phone number, e.g. 0917 555 0104.");

    const badEmail = await call("PATCH", "/station", {
      token: owner,
      body: { email: "not-an-email" },
    });
    assert.equal(badEmail.status, 400);
    assert.equal(badEmail.body.message, "Enter a valid email address.");
  });
});

describe("modules stay connected", () => {
  test("water sold at the POS counts toward filter life", async () => {
    const owner = await login(OWNER);
    const before = (await call("GET", "/filters", { token: owner })).body as Json[];
    const sale = await call("POST", "/sales", {
      token: await login(CASHIER),
      body: { items: [{ productId: "p1", qty: 2 }], paymentMethod: "cash", amountPaid: 60 },
    });
    assert.equal(sale.status, 200, JSON.stringify(sale.body));

    const after = (await call("GET", "/filters", { token: owner })).body as Json[];
    assert.ok(after.length > 0);
    for (const filter of after) {
      const was = before.find((f) => f.id === filter.id);
      // Two 5-gallon refills: 2 x 5 x 3.785 L, rounded.
      assert.equal(filter.litersProcessed - was.litersProcessed, 38, filter.name);
    }
  });

  test("disabling a rider returns their open stops to the unassigned pool", async () => {
    const owner = await login(OWNER);
    const openStops = async (riderId: string | null) =>
      (await call("GET", "/deliveries", { token: owner })).body.filter(
        (d: Json) =>
          d.riderId === riderId && (d.status === "assigned" || d.status === "in_transit"),
      ) as Json[];

    const theirs = await openStops("u3");
    assert.ok(theirs.length > 0, "the demo rider starts with open stops");

    const disabled = await call("PATCH", "/users/u3", { token: owner, body: { active: false } });
    assert.equal(disabled.status, 200, JSON.stringify(disabled.body));

    assert.equal((await openStops("u3")).length, 0);
    const pool = (await openStops(null)).map((d) => d.id);
    for (const stop of theirs) assert.ok(pool.includes(stop.id), `${stop.reference} is unassigned`);
  });
});

describe("order numbers", () => {
  test("numbers taken at the same moment are all different and consecutive", async () => {
    const taken = await Promise.all(
      Array.from({ length: 20 }, () => nextCounter(database!, "concurrency-check", 1000)),
    );
    assert.equal(new Set(taken).size, 20, "no number is handed out twice");
    assert.deepEqual(
      [...taken].sort((a, b) => a - b),
      Array.from({ length: 20 }, (_, i) => 1000 + i),
    );
  });
});

describe("customer cancellations", () => {
  const placeOrder = async (token: string) => {
    const res = await call("POST", "/orders", {
      token,
      body: {
        items: [{ productId: "p1", qty: 3 }],
        address: "12 Mabini St, Brgy. San Roque",
        phone: "0917 555 0104",
        paymentMethod: "cash",
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body;
  };

  test("a customer cancels before the rider sets off: stock returns and the stop leaves the route", async () => {
    const customer = await login(CUSTOMER);
    const owner = await login(OWNER);
    const before = await stockOf("p1");
    const order = await placeOrder(customer);
    assert.equal(order.canCancel, true);
    assert.equal(await stockOf("p1"), before - 3, "placing the order reserves stock");

    // Even with a rider assigned, it can be cancelled until they set off.
    const stop = (await call("GET", "/deliveries?status=assigned", { token: owner })).body.find(
      (d: Json) => d.orderId === order.id,
    );
    const assigned = await call("POST", `/deliveries/${stop.id}/assign`, {
      token: owner,
      body: { riderId: "u3" },
    });
    assert.equal(assigned.status, 200);

    const cancelled = await call("POST", `/orders/${order.id}/cancel`, {
      token: customer,
      body: { reason: "Ordered by mistake" },
    });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.status, "cancelled");
    assert.equal(cancelled.body.canCancel, false);
    assert.equal(cancelled.body.cancellation.reason, "Ordered by mistake");
    assert.equal(await stockOf("p1"), before, "the reserved stock is back on the shelf");

    const rider = await login(RIDER);
    const route = (await call("GET", "/deliveries?status=assigned,in_transit", { token: rider }))
      .body as Json[];
    assert.ok(!route.some((d) => d.orderId === order.id), "the stop left the rider's route");

    const ownerView = (await call("GET", "/deliveries?status=cancelled", { token: owner }))
      .body as Json[];
    const record = ownerView.find((d) => d.orderId === order.id);
    assert.equal(record.status, "cancelled");
    assert.equal(record.cancelReason, "Ordered by mistake");

    // A second tap changes nothing, and the rider can't bring the stop back.
    const again = await call("POST", `/orders/${order.id}/cancel`, { token: customer });
    assert.equal(again.status, 200);
    assert.equal(await stockOf("p1"), before, "stock isn't released twice");
    const revive = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "in_transit" },
    });
    assert.equal(revive.status, 409);
  });

  test("once the rider is on the way, or for another customer's order, it can't be cancelled", async () => {
    const customer = await login(CUSTOMER);
    const owner = await login(OWNER);
    const rider = await login(RIDER);
    const order = await placeOrder(customer);
    const stop = (await call("GET", "/deliveries?status=assigned", { token: owner })).body.find(
      (d: Json) => d.orderId === order.id,
    );
    await call("POST", `/deliveries/${stop.id}/assign`, { token: owner, body: { riderId: "u3" } });
    await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "in_transit" },
    });

    const late = await call("POST", `/orders/${order.id}/cancel`, { token: customer });
    assert.equal(late.status, 409);
    assert.match(late.body.message, /already on the way/);
    const seen = await call("GET", `/orders/${order.id}`, { token: customer });
    assert.equal(seen.body.canCancel, false);

    // Riders can never set "cancelled" themselves.
    const byRider = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "cancelled" },
    });
    assert.equal(byRider.status, 400);

    // Another customer's order looks like it doesn't exist.
    const signup = await call("POST", "/auth/register", {
      body: {
        name: "Rhea Manalo",
        email: "rhea@example.com",
        phone: "0918 222 3344",
        password: "a-long-password",
      },
    });
    assert.equal(signup.status, 200, JSON.stringify(signup.body));
    const other = await call("POST", `/orders/${order.id}/cancel`, { token: signup.body.token });
    assert.equal(other.status, 404);
  });
});

describe("sales list controls", () => {
  test("pages, filters and sorts on the server, with totals for everything that matches", async () => {
    const owner = await login(OWNER);
    const cashier = await login(CASHIER);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    const page = (query: string) =>
      call("GET", `/sales/page?from=${today}&to=${today}&${query}`, { token: owner });
    // The demo data may already have sales today; measure the change from there.
    const before = (await page("size=5")).body;
    const cashBefore = (await page("method=cash")).body.total as number;

    // Three more sales today: two cash (one big), one GCash.
    const sell = (qty: number, paymentMethod: string) =>
      call("POST", "/sales", {
        token: cashier,
        body: { items: [{ productId: "p1", qty }], paymentMethod, amountPaid: qty * 30 },
      });
    for (const [qty, method] of [
      [1, "cash"],
      [9, "cash"],
      [2, "gcash_manual"],
    ] as const) {
      assert.equal((await sell(qty, method)).status, 200);
    }

    const firstPage = await page("size=2");
    assert.equal(firstPage.status, 200, JSON.stringify(firstPage.body));
    const total = before.total + 3;
    assert.equal(firstPage.body.total, total, "counts every match, not just the page");
    assert.equal(firstPage.body.amount, before.amount + 360, "plus 1 + 9 + 2 refills at 30 pesos");
    assert.equal(firstPage.body.rows.length, 2);
    const lastPage = Math.ceil(total / 2);
    assert.equal((await page(`size=2&page=${lastPage}`)).body.rows.length, total % 2 || 2);

    const cashOnly = await page("method=cash");
    assert.equal(cashOnly.body.total, cashBefore + 2);
    assert.ok(cashOnly.body.rows.every((s: Json) => s.paymentMethod === "cash"));

    const totals = (res: Json) => (res.body.rows as Json[]).map((r) => r.total as number);
    const biggestFirst = totals(await page("sort=highest&size=100"));
    assert.deepEqual(
      biggestFirst,
      [...biggestFirst].sort((a, b) => b - a),
    );
    assert.ok(biggestFirst[0]! >= 270);
    const smallestFirst = totals(await page("sort=lowest&size=100"));
    assert.deepEqual(
      smallestFirst,
      [...smallestFirst].sort((a, b) => a - b),
    );

    // Search covers the cashier too.
    assert.ok((await page("q=Marco")).body.total >= 3);
    assert.equal((await page("q=nobody-by-this-name")).body.total, 0);

    // Anything else is refused rather than reaching the SQL.
    assert.equal((await page("sort=id;DROP")).status, 400);
    assert.equal((await page("method=bitcoin")).status, 400);
    assert.equal((await call("GET", "/sales/page", { token: cashier })).status, 403);
  });
});

describe("rider assignment", () => {
  test("a rider is final once assigned, until that rider is disabled", async () => {
    const owner = await login(OWNER);
    const unassigned = (await call("GET", "/deliveries", { token: owner })).body.find(
      (d: Json) => d.riderId === null && d.status === "assigned",
    );
    assert.ok(unassigned, "the demo data has a stop waiting for a rider");

    const first = await call("POST", `/deliveries/${unassigned.id}/assign`, {
      token: owner,
      body: { riderId: "u3" },
    });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.riderId, "u3");

    // Choosing the same rider again is harmless.
    const same = await call("POST", `/deliveries/${unassigned.id}/assign`, {
      token: owner,
      body: { riderId: "u3" },
    });
    assert.equal(same.status, 200);

    // Another rider is refused, and the stop keeps its rider. (u5 is the demo's
    // disabled rider; re-enable them so only the lock can refuse.)
    await call("PATCH", "/users/u5", { token: owner, body: { active: true } });
    const swap = await call("POST", `/deliveries/${unassigned.id}/assign`, {
      token: owner,
      body: { riderId: "u5" },
    });
    assert.equal(swap.status, 409);
    assert.match(swap.body.message, /can't be changed once assigned/);
    const after = await call("GET", `/deliveries/${unassigned.id}`, { token: owner });
    assert.equal(after.body.riderId, "u3");

    // The way out: disabling the rider returns the stop, which can then be reassigned.
    await call("PATCH", "/users/u3", { token: owner, body: { active: false } });
    const reassigned = await call("POST", `/deliveries/${unassigned.id}/assign`, {
      token: owner,
      body: { riderId: "u5" },
    });
    assert.equal(reassigned.status, 200, JSON.stringify(reassigned.body));
    assert.equal(reassigned.body.riderId, "u5");
  });
});

describe("releasing a stop", () => {
  test("the owner can take a stop off a rider's route and give it to someone else", async () => {
    const owner = await login(OWNER);
    const rider = await login(RIDER);
    const stop = (await call("GET", "/deliveries?status=in_transit", { token: rider })).body[0];
    assert.ok(stop, "the demo rider has a stop on the way");
    assert.equal(stop.collected, 0);

    // Riders can't release their own stops; that's the owner's call.
    const byRider = await call("POST", `/deliveries/${stop.id}/release`, { token: rider });
    assert.equal(byRider.status, 403);

    const released = await call("POST", `/deliveries/${stop.id}/release`, { token: owner });
    assert.equal(released.status, 200, JSON.stringify(released.body));
    assert.equal(released.body.riderId, null);
    assert.equal(released.body.status, "assigned");

    // Gone from the rider's route, and the customer no longer sees "Out for delivery".
    const route = (await call("GET", "/deliveries", { token: rider })).body as Json[];
    assert.ok(!route.some((d) => d.id === stop.id));
    const order = await call("GET", `/orders/${stop.orderId}`, { token: owner });
    assert.equal(order.body.status, "preparing");

    // Releasing again is harmless; then another rider can take it.
    assert.equal(
      (await call("POST", `/deliveries/${stop.id}/release`, { token: owner })).status,
      200,
    );
    await call("PATCH", "/users/u5", { token: owner, body: { active: true } });
    const reassigned = await call("POST", `/deliveries/${stop.id}/assign`, {
      token: owner,
      body: { riderId: "u5" },
    });
    assert.equal(reassigned.status, 200, JSON.stringify(reassigned.body));
    assert.equal(reassigned.body.riderId, "u5");
  });

  test("a stop with cash already collected, or already finished, stays put", async () => {
    const owner = await login(OWNER);
    const rider = await login(RIDER);
    const stops = (await call("GET", "/deliveries?status=assigned,in_transit", { token: rider }))
      .body as Json[];
    const cashStop = stops.find((d) => d.paymentMethod !== "utang");
    assert.ok(cashStop);
    const paid = await call("POST", `/deliveries/${cashStop.id}/collect`, {
      token: rider,
      body: { amount: 10, method: "cash" },
    });
    assert.equal(paid.status, 200, JSON.stringify(paid.body));

    const refused = await call("POST", `/deliveries/${cashStop.id}/release`, { token: owner });
    assert.equal(refused.status, 409);
    assert.match(refused.body.message, /already collected ₱10.00/);

    const finished = (await call("GET", "/deliveries?status=delivered", { token: owner })).body[0];
    assert.ok(finished);
    const late = await call("POST", `/deliveries/${finished.id}/release`, { token: owner });
    assert.equal(late.status, 409);
  });
});

describe("product photos", () => {
  // A real 1x1 PNG.
  const PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

  test("the owner uploads a photo, everyone can see it, and it can be removed", async () => {
    const owner = await login(OWNER);
    const created = await call("POST", "/products", {
      token: owner,
      body: {
        name: "Mineral Water Refill",
        unit: "5 gal",
        price: 35,
        stock: 10,
        lowStockThreshold: 5,
      },
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal(created.body.imageVersion, null, "a new product starts without a photo");
    const id = created.body.id as string;

    const uploaded = await call("PUT", `/products/${id}/image`, {
      token: owner,
      body: { image: PNG },
    });
    assert.equal(uploaded.status, 200, JSON.stringify(uploaded.body));
    assert.equal(typeof uploaded.body.imageVersion, "number");
    const listed = (await call("GET", "/products")).body.find((p: Json) => p.id === id);
    assert.equal(listed.imageVersion, uploaded.body.imageVersion);

    // Anyone can load it, with exactly the type it was checked to be, cached for good.
    const photo = await app.fetch(
      new Request(`http://test/api/products/${id}/image?v=${listed.imageVersion}`),
    );
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/png");
    assert.match(photo.headers.get("cache-control") ?? "", /immutable/);
    const bytes = new Uint8Array(await photo.arrayBuffer());
    assert.deepEqual([...bytes.slice(1, 4)], [0x50, 0x4e, 0x47]); // "PNG"

    const removed = await call("DELETE", `/products/${id}/image`, { token: owner });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.imageVersion, null);
    const gone = await app.fetch(new Request(`http://test/api/products/${id}/image`));
    assert.equal(gone.status, 404);
  });

  test("only real photos are accepted, and only from the owner", async () => {
    const owner = await login(OWNER);
    const cashier = await login(CASHIER);
    const upload = (token: string, image: string) =>
      call("PUT", "/products/p1/image", { token, body: { image } });

    assert.equal((await upload(cashier, PNG)).status, 403);

    // A web page dressed up as a PNG is refused, so it can never be served from here.
    const html = `data:image/png;base64,${Buffer.from("<html><script>alert(1)</script></html>").toString("base64")}`;
    const disguised = await upload(owner, html);
    assert.equal(disguised.status, 400);
    assert.match(disguised.body.message, /isn't a JPG, PNG or WebP/);

    // Claiming one type while being another is refused too.
    const mismatched = await upload(owner, PNG.replace("image/png", "image/jpeg"));
    assert.equal(mismatched.status, 400);

    const missing = await call("PUT", "/products/nope/image", {
      token: owner,
      body: { image: PNG },
    });
    assert.equal(missing.status, 404);
  });
});

describe("delivery history", () => {
  test("a finished stop leaves the route and stays in the completed list", async () => {
    const owner = await login(OWNER);
    const rider = await login(RIDER);

    const open = (await call("GET", "/deliveries?status=assigned,in_transit", { token: rider }))
      .body as Json[];
    const stop = open[0];
    assert.ok(stop, "the demo rider starts with open stops");

    const done = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "delivered" },
    });
    assert.equal(done.status, 200, JSON.stringify(done.body));

    const stillOpen = (
      await call("GET", "/deliveries?status=assigned,in_transit", { token: rider })
    ).body as Json[];
    assert.ok(!stillOpen.some((d) => d.id === stop.id), "it's gone from the open route");

    const history = (await call("GET", "/deliveries?status=delivered,failed", { token: owner }))
      .body as Json[];
    const listed = history.find((d) => d.id === stop.id);
    assert.ok(listed, "the owner still sees it under completed");
    assert.equal(typeof listed.updatedAt, "string", "with the time it was completed");
    assert.ok(history.every((d) => d.status === "delivered" || d.status === "failed"));
  });

  test("rejects a status that isn't a delivery status", async () => {
    const owner = await login(OWNER);
    const res = await call("GET", "/deliveries?status=delivered,nonsense", { token: owner });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Unknown delivery status.");
  });
});

describe("access control", () => {
  test("the storefront product list is public, even with a stale token", async () => {
    const anonymous = await call("GET", "/products");
    assert.equal(anonymous.status, 200);
    assert.equal(anonymous.body.length, 5);
    assert.equal(anonymous.body[0].price, 30);
    assert.equal((await call("GET", "/products", { token: "stale.token.value" })).status, 200);
  });

  test("roles are enforced", async () => {
    assert.equal((await call("GET", "/customers")).status, 401);
    assert.equal((await call("GET", "/users", { token: await login(RIDER) })).status, 403);
    assert.equal(
      (await call("GET", "/reports/summary", { token: await login(CASHIER) })).status,
      403,
    );
  });

  test("riders only see their own stops", async () => {
    const res = await call("GET", "/deliveries?riderId=anyone", { token: await login(RIDER) });
    assert.equal(res.status, 200);
    assert.ok(res.body.length > 0);
    assert.ok(res.body.every((d: Json) => d.riderId === "u3"));
  });

  test("customers can't open someone else's order", async () => {
    const token = await login(CUSTOMER);
    assert.equal((await call("GET", "/orders/o1", { token })).status, 200);
    assert.equal((await call("GET", "/orders/o4", { token })).status, 404);
  });

  test("unknown API routes return a marked JSON 404, so the client never swaps in mock data", async () => {
    const res = await call("GET", "/nope");
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("x-aquatrack-api"), "1");
  });
});

describe("POS sales", () => {
  test("uses catalogue prices, keeps change, and draws down stock", async () => {
    const token = await login(CASHIER);
    const res = await call("POST", "/sales", {
      token,
      body: {
        customerId: null,
        items: [{ productId: "p1", qty: 4, price: 1 }],
        paymentMethod: "cash",
        amountPaid: 200,
        channel: "walk_in",
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.total, 120);
    assert.equal(res.body.amountPaid, 200);
    assert.equal(res.body.cashierName, "Marco Cruz");
    assert.equal(await stockOf("p1"), 144);
  });

  test("utang sales charge the customer's ledger", async () => {
    const token = await login(CASHIER);
    const sale = await call("POST", "/sales", {
      token,
      body: {
        customerId: "c2",
        items: [{ productId: "p3", qty: 2 }],
        paymentMethod: "utang",
        amountPaid: 0,
      },
    });
    assert.equal(sale.status, 200, JSON.stringify(sale.body));
    const customer = await call("GET", "/customers/c2", { token });
    assert.equal(customer.body.creditBalance, 110);
    const ledger = await call("GET", "/customers/c2/credit", { token });
    assert.equal(ledger.body[0].type, "charge");
    assert.equal(ledger.body[0].amount, 110);
  });

  test("rejects utang without a customer, and cash short of the total", async () => {
    const token = await login(CASHIER);
    const noCustomer = await call("POST", "/sales", {
      token,
      body: { items: [{ productId: "p1", qty: 1 }], paymentMethod: "utang" },
    });
    assert.equal(noCustomer.status, 400);
    const short = await call("POST", "/sales", {
      token,
      body: { items: [{ productId: "p1", qty: 2 }], paymentMethod: "cash", amountPaid: 10 },
    });
    assert.equal(short.status, 400);
  });

  test("never oversells: insufficient stock fails the whole sale", async () => {
    const token = await login(CASHIER);
    const res = await call("POST", "/sales", {
      token,
      body: {
        items: [
          { productId: "p1", qty: 1 },
          { productId: "p5", qty: 9 },
        ],
        paymentMethod: "cash",
        amountPaid: 10_000,
      },
    });
    assert.equal(res.status, 409);
    assert.equal(await stockOf("p5"), 8);
    assert.equal(await stockOf("p1"), 148); // the first line rolled back too
  });

  test("two cashiers selling the last stock at the same moment can't both succeed", async () => {
    const token = await login(CASHIER);
    const sell = () =>
      call("POST", "/sales", {
        token,
        body: { items: [{ productId: "p5", qty: 5 }], paymentMethod: "cash", amountPaid: 600 },
      });
    const results = await Promise.all([sell(), sell()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await stockOf("p5"), 3);
  });
});

describe("orders and deliveries", () => {
  test("an order flows from storefront to delivered sale", async () => {
    const customer = await login(CUSTOMER);
    const owner = await login(OWNER);
    const rider = await login(RIDER);

    const order = await call("POST", "/orders", {
      token: customer,
      body: {
        items: [{ productId: "p1", qty: 2 }],
        address: "12 Mabini St, Brgy. San Roque",
        phone: "0917 555 0104",
        paymentMethod: "cash",
      },
    });
    assert.equal(order.status, 200, JSON.stringify(order.body));
    assert.equal(order.body.status, "pending");
    assert.equal(await stockOf("p1"), 146); // reserved at order time

    const board = await call("GET", "/deliveries", { token: owner });
    const stop = board.body.find((d: Json) => d.orderId === order.body.id);
    assert.equal(stop.riderId, null);

    const assigned = await call("POST", `/deliveries/${stop.id}/assign`, {
      token: owner,
      body: { riderId: "u3" },
    });
    assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
    const moving = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "in_transit" },
    });
    assert.equal(moving.status, 200, JSON.stringify(moving.body));
    assert.equal(
      (await call("GET", `/orders/${order.body.id}`, { token: customer })).body.status,
      "out_for_delivery",
    );

    const collected = await call("POST", `/deliveries/${stop.id}/collect`, {
      token: rider,
      body: { amount: 100, method: "cash" },
    });
    assert.equal(collected.body.collected, 60); // the extra ₱40 was change

    const delivered = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "delivered" },
    });
    assert.equal(delivered.status, 200, JSON.stringify(delivered.body));
    const final = await call("GET", `/orders/${order.body.id}`, { token: customer });
    assert.equal(final.body.status, "delivered");
    assert.equal(final.body.paid, true);

    const sales = await call("GET", "/sales", { token: owner });
    const sale = sales.body.find(
      (s: Json) => s.channel === "delivery" && s.total === 60 && s.amountPaid === 60,
    );
    assert.ok(sale, "delivered order is recorded as a sale");
    assert.equal(await stockOf("p1"), 146); // not deducted twice

    const reopen = await call("POST", `/deliveries/${stop.id}/status`, {
      token: rider,
      body: { status: "in_transit" },
    });
    assert.equal(reopen.status, 409);
  });

  test("a failed delivery releases its reserved stock", async () => {
    const customer = await login(CUSTOMER);
    const owner = await login(OWNER);
    const order = await call("POST", "/orders", {
      token: customer,
      body: {
        items: [{ productId: "p3", qty: 2 }],
        address: "12 Mabini St, Brgy. San Roque",
        phone: "0917 555 0104",
        paymentMethod: "cash",
      },
    });
    assert.equal(await stockOf("p3"), 10);
    const stop = (await call("GET", "/deliveries", { token: owner })).body.find(
      (d: Json) => d.orderId === order.body.id,
    );
    const failed = await call("POST", `/deliveries/${stop.id}/status`, {
      token: owner,
      body: { status: "failed" },
    });
    assert.equal(failed.status, 200, JSON.stringify(failed.body));
    assert.equal(await stockOf("p3"), 12);
    assert.equal(
      (await call("GET", `/orders/${order.body.id}`, { token: customer })).body.status,
      "cancelled",
    );
  });

  test("a rider can't act on another rider's stop", async () => {
    const owner = await login(OWNER);
    const created = await call("POST", "/users", {
      token: owner,
      body: {
        name: "Second Rider",
        email: "second@aquatrack.ph",
        role: "rider",
        password: DEMO_PASSWORD,
      },
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const other = await login("second@aquatrack.ph");
    assert.equal((await call("GET", "/deliveries/d1", { token: other })).status, 404);
    const attempt = await call("POST", "/deliveries/d1/status", {
      token: other,
      body: { status: "delivered" },
    });
    assert.equal(attempt.status, 404);
  });
});

describe("utang payments", () => {
  test("payments reduce the balance and can't exceed it", async () => {
    const token = await login(CASHIER);
    const over = await call("POST", "/customers/c4/credit/payments", {
      token,
      body: { amount: 100, note: "Cash" },
    });
    assert.equal(over.status, 409);
    const ok = await call("POST", "/customers/c4/credit/payments", {
      token,
      body: { amount: 50, note: "Cash" },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.balanceAfter, 40);
  });
});

describe("alerts", () => {
  test("an acknowledged alert stays quiet until the problem comes back", async () => {
    const owner = await login(OWNER);
    const visible = async () =>
      (await call("GET", "/alerts", { token: owner })).body.map((a: Json) => a.id) as string[];

    assert.ok((await visible()).includes("a-p3"));
    assert.equal((await call("POST", "/alerts/a-p3/ack", { token: owner })).status, 204);
    assert.ok(!(await visible()).includes("a-p3"));

    await call("POST", "/products/p3/adjust", {
      token: owner,
      body: { delta: 50, reason: "Restock" },
    });
    await call("POST", "/products/p3/adjust", {
      token: owner,
      body: { delta: -56, reason: "Spoilage" },
    });
    assert.ok((await visible()).includes("a-p3"), "running low again re-raises the alert");
  });
});

describe("users", () => {
  test("owners can't lock themselves out", async () => {
    const owner = await login(OWNER);
    const demote = await call("PATCH", "/users/u1", { token: owner, body: { role: "cashier" } });
    assert.equal(demote.status, 409);
    assert.equal((await call("DELETE", "/users/u1", { token: owner })).status, 409);
  });

  test("disabling an account ends its live session", async () => {
    const owner = await login(OWNER);
    const cashier = await login(CASHIER);
    const disabled = await call("PATCH", "/users/u2", { token: owner, body: { active: false } });
    assert.equal(disabled.status, 200, JSON.stringify(disabled.body));
    assert.equal((await call("GET", "/auth/me", { token: cashier })).status, 401);
  });
});

describe("reports and validation", () => {
  test("the summary counts a new sale today", async () => {
    const owner = await login(OWNER);
    const before = (await call("GET", "/reports/summary", { token: owner })).body;
    assert.equal(before.byDay.length, 7);
    assert.equal(before.byMonth.length, 12);
    assert.equal(before.byYear.length, 5);

    await call("POST", "/sales", {
      token: owner,
      body: { items: [{ productId: "p4", qty: 1 }], paymentMethod: "cash", amountPaid: 40 },
    });
    const after = (await call("GET", "/reports/summary", { token: owner })).body;
    assert.equal(after.todayCount, before.todayCount + 1);
    assert.equal(after.todayTotal, before.todayTotal + 40);
  });

  test("validation errors are written for people", async () => {
    const owner = await login(OWNER);
    const res = await call("POST", "/products", {
      token: owner,
      body: { name: "Test", unit: "5 gal", price: -1, stock: 0, lowStockThreshold: 0 },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Price can't be negative.");
  });
});

describe("deployment", () => {
  test("a production start creates only the owner and the catalogue, no demo accounts", async () => {
    await database!.transaction(async (tx) => {
      for (const table of TABLES) await run(tx, `DELETE FROM ${table}`);
    });
    const owner = { name: "Rosa Lim", email: "rosa@station.ph", password: "a-real-long-password" };
    assert.equal(await seedStarter(database!, owner), true);
    // A second start leaves the database alone.
    assert.equal(await seedStarter(database!, owner), false);

    const demo = await call("POST", "/auth/login", {
      body: { email: OWNER, password: DEMO_PASSWORD },
    });
    assert.equal(demo.status, 401, "demo accounts must not exist in production");

    const signedIn = await call("POST", "/auth/login", {
      body: { email: owner.email, password: owner.password },
    });
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
    assert.equal(signedIn.body.user.role, "owner");
    const token = signedIn.body.token as string;

    const users = await call("GET", "/users", { token });
    assert.equal(users.body.length, 1);
    const products = await call("GET", "/products");
    assert.ok(products.body.length > 0);
    assert.ok(
      products.body.every((p: Json) => p.stock === 0),
      "no stock until it's counted",
    );
    assert.equal((await call("GET", "/sales", { token })).body.length, 0);
    assert.equal((await call("GET", "/customers", { token })).body.length, 0);
  });

  test("health reports the database", async () => {
    const res = await call("GET", "/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true, database: "ok" });
  });

  test("CORS only answers listed sites", async () => {
    const corsApp = createApp({
      db: database!,
      config: loadConfig({
        databaseUrl: TEST_DB_URL,
        jwtSecret: "t".repeat(32),
        corsOrigins: ["https://aquatrack.example", "https://www.aquatrack.example"],
      }),
    });
    const from = (origin: string) =>
      corsApp.fetch(new Request("http://test/api/products", { headers: { Origin: origin } }));
    const allowed = await from("https://www.aquatrack.example");
    assert.equal(
      allowed.headers.get("access-control-allow-origin"),
      "https://www.aquatrack.example",
    );
    const other = await from("https://evil.example");
    assert.equal(other.headers.get("access-control-allow-origin"), null);
  });

  test("development trusts the web app on any local port; production only its listed sites", () => {
    const dev = { corsOrigins: [], isProduction: false };
    assert.equal(isAllowedOrigin(dev, "http://localhost:8081"), true);
    assert.equal(isAllowedOrigin(dev, "http://127.0.0.1:5173"), true);
    assert.equal(isAllowedOrigin(dev, "https://evil.example"), false);
    assert.equal(isAllowedOrigin(dev, "http://localhost.evil.example"), false);

    const prod = { corsOrigins: ["https://aquatrack.example"], isProduction: true };
    assert.equal(isAllowedOrigin(prod, "https://aquatrack.example"), true);
    assert.equal(isAllowedOrigin(prod, "http://localhost:8080"), false);
  });

  test("sign-ups are limited per connection", async () => {
    const limited = createApp({
      db: database!,
      config: loadConfig({ databaseUrl: TEST_DB_URL, jwtSecret: "t".repeat(32) }),
    });
    const signUp = (n: number, clientIp: string) =>
      limited.fetch(
        new Request("http://test/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Invalid on purpose: the limit counts attempts, and this skips the slow hash.
          body: JSON.stringify({ email: `spam${n}@example.com` }),
        }),
        { clientIp },
      );
    for (let n = 0; n < 10; n++) assert.equal((await signUp(n, "203.0.113.7")).status, 400);
    const blocked = await signUp(10, "203.0.113.7");
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    // Someone else is unaffected.
    assert.equal((await signUp(11, "198.51.100.2")).status, 400);
  });
});
