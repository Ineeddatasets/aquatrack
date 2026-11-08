import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

import WebSocket from "ws";

import { createApp, resolveSession, type App } from "../src/app.ts";
import { DEFAULT_DATABASE_URL, loadConfig } from "../src/config.ts";
import { connectDatabase, dropDatabase, type Database } from "../src/db/index.ts";
import { DEMO_PASSWORD, seedIfEmpty } from "../src/db/seed.ts";
import {
  REALTIME_PATH,
  RealtimeHub,
  attachRealtime,
  topicsForChange,
  type RealtimeServer,
} from "../src/realtime.ts";

const ORIGIN = "http://localhost:8080";

function testDatabaseUrl(): string {
  const url = new URL(
    process.env["TEST_DATABASE_URL"] ?? process.env["DATABASE_URL"] ?? DEFAULT_DATABASE_URL,
  );
  url.pathname = `/aquatrack_rt_test_${process.pid}`;
  return url.toString();
}
const TEST_DB_URL = testDatabaseUrl();
/** TEST_DATABASE_SSL=true runs the suite against a server that needs TLS, e.g. TiDB Cloud. */
const TEST_DB_OPTIONS = { ssl: process.env["TEST_DATABASE_SSL"] === "true" };

let database: Database;
let app: App;
let server: Server;
let realtime: RealtimeServer;
let socketUrl: string;

before(async () => {
  database = await connectDatabase(TEST_DB_URL, TEST_DB_OPTIONS);
  await seedIfEmpty(database, { history: false });
  const config = loadConfig({
    databaseUrl: TEST_DB_URL,
    jwtSecret: "t".repeat(32),
    corsOrigins: [ORIGIN],
  });
  const hub = new RealtimeHub();
  app = createApp({ db: database, config, hub });
  server = createServer((_req, res) => res.end());
  realtime = attachRealtime(server, {
    hub,
    config,
    clientIp: (req) => req.socket.remoteAddress ?? "unknown",
    async resolveSession(token) {
      const s = await resolveSession(database, config.jwtSecret, token);
      if (!s || s === "expired") return null;
      return { userId: s.user.id, role: s.user.role, expiresAt: s.expiresAt };
    },
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  socketUrl = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${REALTIME_PATH}`;
});

after(async () => {
  await realtime?.close();
  await new Promise((resolve) => server?.close(resolve));
  await database?.close();
  await dropDatabase(TEST_DB_URL, TEST_DB_OPTIONS).catch(() => undefined);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function call(method: string, path: string, token?: string, body?: unknown) {
  const response = await app.fetch(
    new Request(`http://test/api${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : undefined) as Json };
}

async function login(email: string): Promise<string> {
  const res = await call("POST", "/auth/login", undefined, { email, password: DEMO_PASSWORD });
  assert.equal(res.status, 200);
  return res.body.token as string;
}

/** A connected socket that records what it hears. */
async function listen(token?: string) {
  const ws = new WebSocket(socketUrl, { origin: ORIGIN });
  const messages: Json[] = [];
  const waiters: Array<() => void> = [];
  ws.on("message", (raw) => {
    messages.push(JSON.parse(raw.toString()));
    for (const wake of waiters.splice(0)) wake();
  });
  const next = (predicate: (m: Json) => boolean, ms = 2000) =>
    new Promise<Json>((resolve, reject) => {
      const check = () => {
        const found = messages.find(predicate);
        if (found) {
          messages.splice(messages.indexOf(found), 1);
          resolve(found);
          return true;
        }
        return false;
      };
      if (check()) return;
      const timer = setTimeout(() => reject(new Error("timed out waiting for a message")), ms);
      const wait = () => {
        if (check()) clearTimeout(timer);
        else waiters.push(wait);
      };
      waiters.push(wait);
    });
  await next((m) => m.type === "ready"); // every socket starts as a visitor
  if (token) {
    ws.send(JSON.stringify({ type: "auth", token }));
    await next((m) => m.type === "ready" && m.role !== null);
  }
  /** Lets in-flight messages land, then returns everything heard since the last check. */
  const drain = async () => {
    await new Promise((resolve) => setTimeout(resolve, 150));
    return messages.splice(0);
  };
  return { ws, next, drain };
}

const changedTopics = (messages: Json[]) =>
  messages.filter((m) => m.type === "changed").flatMap((m) => m.topics as string[]);

describe("instant updates", () => {
  test("a POS sale reaches staff at once, and visitors only hear about stock", async () => {
    const cashier = await login("cashier@aquatrack.ph");
    const owner = await listen(await login("owner@aquatrack.ph"));
    const visitor = await listen();

    const sale = await call("POST", "/sales", cashier, {
      items: [{ productId: "p1", qty: 1 }],
      paymentMethod: "cash",
      amountPaid: 30,
    });
    assert.equal(sale.status, 200, JSON.stringify(sale.body));

    const heard = await owner.next((m) => m.type === "changed");
    assert.ok(heard.topics.includes("sales"));
    assert.ok(heard.topics.includes("products"));

    const visitorHeard = changedTopics(await visitor.drain());
    assert.deepEqual(visitorHeard, ["products"], "visitors never hear about sales or customers");
    owner.ws.close();
    visitor.ws.close();
  });

  test("a rider's update reaches the owner and the customer, and a rejected one reaches no one", async () => {
    const rider = await login("rider@aquatrack.ph");
    const owner = await listen(await login("owner@aquatrack.ph"));
    const customer = await listen(await login("customer@aquatrack.ph"));

    const stops = (await call("GET", "/deliveries?status=assigned", rider)).body as Json[];
    const stop = stops[0];
    assert.ok(stop, "the demo rider has an assigned stop");

    const bad = await call("POST", `/deliveries/${stop.id}/status`, rider, { status: "nonsense" });
    assert.equal(bad.status, 400);
    assert.deepEqual(changedTopics(await owner.drain()), [], "a failed write announces nothing");

    const ok = await call("POST", `/deliveries/${stop.id}/status`, rider, {
      status: "in_transit",
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const ownerHeard = await owner.next((m) => m.type === "changed");
    assert.ok(ownerHeard.topics.includes("deliveries"));
    const customerHeard = await customer.next((m) => m.type === "changed");
    assert.ok(customerHeard.topics.includes("orders"));
    assert.ok(!customerHeard.topics.includes("deliveries"), "route details are staff-only");
    owner.ws.close();
    customer.ws.close();
  });

  test("signing out stops staff updates on the open socket", async () => {
    const token = await login("owner@aquatrack.ph");
    const owner = await listen(token);
    assert.equal((await call("POST", "/auth/logout", token)).status, 204);
    const downgraded = await owner.next((m) => m.type === "ready");
    assert.equal(downgraded.role, null);
    owner.ws.close();
  });

  test("other websites can't open a socket", async () => {
    const ws = new WebSocket(socketUrl, { origin: "https://evil.example" });
    const status = await new Promise<number>((resolve) => {
      ws.on("unexpected-response", (_req, res) => resolve(res.statusCode ?? 0));
      ws.on("open", () => resolve(101));
      ws.on("error", () => undefined);
    });
    assert.equal(status, 403);
  });

  test("each write maps to what it changes", () => {
    assert.deepEqual(topicsForChange("/station").topics, ["station"]);
    assert.equal(topicsForChange("/auth/login").topics.length, 0);
    assert.equal(topicsForChange("/users/u3").sessionsChanged, true);
    assert.ok(topicsForChange("/deliveries/d1/status").topics.includes("sales"));
  });
});
