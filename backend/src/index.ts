/**
 * AquaTrack API server. Run with `npm run dev:api` (restarts on change) or
 * `npm run start:api`. It needs a MySQL server — XAMPP's works as-is. Settings
 * come from environment variables or backend/.env; see backend/README.md.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import { createApp, resolveSession, type App } from "./app.ts";
import { isAllowedOrigin, loadConfig, redactUrl, usingDevSecret } from "./config.ts";
import { MYSQL_ERRORS, connectDatabase, errno, one, type Database } from "./db/index.ts";
import { seedIfEmpty, seedStarter } from "./db/seed.ts";
import { API_MARKER_HEADER } from "./lib/http.ts";
import { RealtimeHub, attachRealtime, type RealtimeServer } from "./realtime.ts";
import { loadWebApp } from "./web.ts";

const MAX_BODY_BYTES = 1_000_000;
const RETRY_MS = 2000;

const config = loadConfig();
const where = redactUrl(config.databaseUrl);

/** MySQL isn't accepting connections yet — worth waiting for. */
function isServerDown(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ECONNRESET";
}

/**
 * Opens the database, creating and migrating it if needed. In development a
 * MySQL server that isn't running yet is waited for, so it doesn't matter
 * whether XAMPP or `npm run dev:all` is started first.
 */
async function openDatabase(): Promise<Database> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await connectDatabase(config.databaseUrl, {
        poolSize: config.dbPoolSize,
        ssl: config.databaseSsl,
      });
    } catch (err) {
      if (errno(err) === MYSQL_ERRORS.accessDenied) {
        console.error(
          `MySQL rejected the username or password in DATABASE_URL (${where}). Set the right one in backend/.env.`,
        );
        process.exit(1);
      }
      // Production waits about a minute (the database may still be booting), then
      // exits so the host restarts it; development waits as long as it takes.
      if (!isServerDown(err) || (config.isProduction && attempt >= 30)) throw err;
      if (attempt === 1) {
        console.warn(
          config.isProduction
            ? `Can't reach MySQL at ${where} yet. Retrying for up to a minute…`
            : `Can't reach MySQL at ${where}. Start MySQL in the XAMPP Control Panel — waiting for it…`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
}

/**
 * Fills an empty database. Development gets the demo data; a production database
 * starts with the owner from OWNER_EMAIL and OWNER_PASSWORD and the bare catalogue,
 * never the demo accounts (their shared password is published in the README).
 */
async function seedEmptyDatabase(db: Database): Promise<string | null> {
  if (config.seedDemo) {
    return (await seedIfEmpty(db, { timeZone: config.timeZone })) ? "seeded with demo data" : null;
  }
  if (await one(db, "SELECT 1 AS found FROM users LIMIT 1")) return null;
  if (!config.owner) {
    console.error(
      "The database has no accounts yet. Set OWNER_EMAIL and OWNER_PASSWORD (12+ characters) " +
        "to create the station owner on first start, or SEED_DEMO_DATA=true for a demo.",
    );
    process.exit(1);
  }
  await seedStarter(db, config.owner);
  return `created owner account ${config.owner.email}`;
}

/**
 * Filled in once MySQL is ready. Until then the server is already listening and
 * answers every request with a clear 503 "database not ready", rather than leaving
 * the port closed (which made the web app's dev proxy flood the terminal with
 * connection errors, and the app show a misleading message).
 */
let db: Database | null = null;
let app: App | null = null;
let realtime: RealtimeServer | null = null;
const hub = new RealtimeHub();

const NOT_READY = config.isProduction
  ? "The database is unavailable right now. Please try again in a moment."
  : "AquaTrack's database isn't running. Start MySQL in the XAMPP Control Panel; the API picks it up by itself.";

/** The answer while MySQL is still coming up. Marked as AquaTrack's, so the web app trusts and shows it. */
function sendNotReady(req: IncomingMessage, res: ServerResponse): void {
  res.statusCode = 503;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(API_MARKER_HEADER, "1");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Retry-After", "5");
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(config, origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Expose-Headers", API_MARKER_HEADER);
  }
  const isHealth = (req.url ?? "").split("?")[0] === "/api/health";
  res.end(
    JSON.stringify(isHealth ? { ok: false, database: "unavailable" } : { message: NOT_READY }),
  );
}

/**
 * The caller's IP. Behind a reverse proxy the socket address is the proxy's, so
 * with TRUST_PROXY on we take the client the proxy reports. Without a proxy that
 * header is set by the caller and can't be trusted, so it's ignored.
 */
function clientIp(req: IncomingMessage): string {
  if (config.trustProxy) {
    const forwarded = req.headers["x-forwarded-for"];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? "unknown";
}

class BodyTooLarge extends Error {}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const method = req.method ?? "GET";
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }

  let body: Uint8Array | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MAX_BODY_BYTES) throw new BodyTooLarge();
      chunks.push(chunk as Buffer);
    }
    body = new Uint8Array(Buffer.concat(chunks));
  }

  return new Request(`http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`, {
    method,
    headers,
    ...(body ? { body } : {}),
  });
}

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

// The built web app, when there is one (production). Pages load even while the
// database is still starting; their API calls get the 503 above until it's ready.
const web = await loadWebApp();

const isApiPath = (url: string | undefined) => {
  const path = (url ?? "/").split("?")[0] ?? "/";
  return path === "/api" || path.startsWith("/api/");
};

function sendNotFound(res: ServerResponse): void {
  res.statusCode = 404;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end("Not found. This is the AquaTrack API; its routes are under /api.");
}

async function serveWeb(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!web) return sendNotFound(res);
  try {
    await web.handle(req, res);
  } catch (err) {
    console.error("[web] Failed to render page:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
    }
    res.end("Something went wrong loading this page. Please refresh.");
  }
}

const server = createServer(async (req, res) => {
  if (!isApiPath(req.url)) return serveWeb(req, res);
  if (!app) return sendNotReady(req, res);
  const started = performance.now();
  try {
    await send(res, await app.fetch(await toRequest(req), { clientIp: clientIp(req) }));
  } catch (err) {
    const tooLarge = err instanceof BodyTooLarge;
    if (!tooLarge) console.error("[api] Failed to handle request:", err);
    res.statusCode = tooLarge ? 413 : 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        message: tooLarge ? "Request body is too large." : "Something went wrong on the server.",
      }),
    );
  } finally {
    // Production logs only server errors and slow requests, to keep hosted logs useful.
    const ms = Math.round(performance.now() - started);
    if (!config.isProduction || res.statusCode >= 500 || ms > 2000) {
      console.log(`${req.method} ${req.url} → ${res.statusCode} (${ms}ms)`);
    }
  }
});

// Until the database is ready, live-update sockets are turned away politely; the
// web app retries them on its own (and polls meanwhile).
server.on("upgrade", (_req, socket) => {
  if (realtime) return; // the realtime server handles it
  socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
});

// Longer than a typical load balancer's idle timeout, so it never reuses a
// connection Node has already closed (which shows up as random 502s).
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

// Another app on this port would otherwise answer the web app's requests in our place.
server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `Port ${config.port} is already in use by another program, so the AquaTrack API can't start. ` +
        `Stop that program, or set PORT to a free port in backend/.env ` +
        `(and API_PORT to the same number when running the web app).`,
    );
    process.exit(1);
  }
  throw err;
});

await new Promise<void>((resolve) => server.listen(config.port, resolve));
console.log(
  `AquaTrack API listening on port ${config.port} (${config.isProduction ? "production" : "development"})` +
    (web ? `, serving the web app from ${web.dir}` : ""),
);

const database = await openDatabase();
db = database;
const seeded = await seedEmptyDatabase(database);
app = createApp({ db: database, config, hub });
// Instant updates over WebSocket, on the same port as the API.
realtime = attachRealtime(server, {
  hub,
  config,
  clientIp,
  async resolveSession(token) {
    const session = await resolveSession(database, config.jwtSecret, token);
    if (!session || session === "expired") return null;
    return { userId: session.user.id, role: session.user.role, expiresAt: session.expiresAt };
  },
});
{
  console.log(`Database ready: ${where}${seeded ? ` (${seeded})` : ""}`);
  if (usingDevSecret(config)) {
    console.warn("Using the built-in development JWT secret. Set JWT_SECRET before deploying.");
  }
  // Not needed when this server hosts the web app itself: same address, no CORS.
  if (config.isProduction && config.corsOrigins.length === 0 && !web) {
    console.warn(
      "CORS_ORIGIN is not set, so browsers only reach this API from its own domain. " +
        "If the web app is hosted elsewhere, set CORS_ORIGIN to its address.",
    );
  }
}

// A stray rejected promise shouldn't take the station offline; log it loudly instead.
process.on("unhandledRejection", (reason) => {
  console.error("[api] Unhandled promise rejection:", reason);
});

function shutdown(): void {
  void realtime?.close();
  server.close(() => {
    void (db?.close() ?? Promise.resolve()).finally(() => process.exit(0));
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
