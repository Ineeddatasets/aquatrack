import type { Role } from "../../src/lib/roles.ts";
import { isAllowedOrigin } from "./config.ts";
import type { Deps, RouteModule } from "./context.ts";
import { MYSQL_ERRORS, errno, one, type Db } from "./db/index.ts";
import { verifyToken } from "./lib/auth.ts";
import {
  API_MARKER_HEADER,
  HttpError,
  Router,
  forbidden,
  json,
  readJsonBody,
  unauthorized,
  type Access,
  type AuthUser,
} from "./lib/http.ts";
import { topicsForChange } from "./realtime.ts";
import { authRoutes } from "./routes/auth.ts";
import { customerRoutes } from "./routes/customers.ts";
import { inventoryRoutes } from "./routes/inventory.ts";
import { orderRoutes } from "./routes/orders.ts";
import { salesRoutes } from "./routes/sales.ts";
import { stationRoutes } from "./routes/station.ts";
import { userRoutes } from "./routes/users.ts";

const API_PREFIX = "/api";

const MODULES: readonly RouteModule[] = [
  authRoutes,
  inventoryRoutes,
  customerRoutes,
  salesRoutes,
  orderRoutes,
  userRoutes,
  stationRoutes,
];

/** What the server knows about a request beyond the request itself. */
export type RequestInfo = {
  /** The caller's IP address, as worked out by the server (see TRUST_PROXY). */
  clientIp?: string;
};

/** The whole API as a Web-standard handler: the Node server and the tests both call `fetch`. */
export type App = { fetch: (request: Request, info?: RequestInfo) => Promise<Response> };

/**
 * Fixed-window counter per key, kept in memory. Enough for a single API server;
 * several servers would each keep their own count.
 */
function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; since: number }>();
  return {
    /** Counts one attempt. Returns the seconds to wait when over the limit, else 0. */
    hit(key: string): number {
      const now = Date.now();
      if (hits.size > 10_000) {
        for (const [k, entry] of hits) if (now - entry.since > windowMs) hits.delete(k);
      }
      const entry = hits.get(key);
      if (!entry || now - entry.since > windowMs) {
        hits.set(key, { count: 1, since: now });
        return 0;
      }
      entry.count += 1;
      return entry.count > max ? Math.ceil((entry.since + windowMs - now) / 1000) : 0;
    },
  };
}

const DATABASE_UNAVAILABLE = {
  message: "The database is unavailable right now. Please try again in a moment.",
};

/** Turns a database error into a response the user can act on, or null if it isn't one. */
function databaseErrorResponse(err: unknown): Response | null {
  switch (errno(err)) {
    case MYSQL_ERRORS.duplicateEntry:
      return json(409, { message: "That already exists." });
    case MYSQL_ERRORS.rowReferenced:
      return json(409, { message: "This record is still in use, so it can't be removed." });
    // A database rule caught something validation missed; the write never happened.
    case MYSQL_ERRORS.noReferencedRow:
    case MYSQL_ERRORS.checkViolatedMysql:
    case MYSQL_ERRORS.checkViolatedMariadb:
      return json(409, { message: "That change conflicts with existing data." });
    case MYSQL_ERRORS.accessDenied:
      return json(503, DATABASE_UNAVAILABLE);
  }
  const code = (err as { code?: unknown } | null)?.code;
  if (
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "PROTOCOL_CONNECTION_LOST"
  ) {
    return json(503, DATABASE_UNAVAILABLE);
  }
  return null;
}

/**
 * Resolves a token to a live user. The token alone isn't trusted: the account
 * must still exist, be active, and match the token version, so sign-out,
 * disabling and role changes end sessions immediately. Shared by API requests
 * and the realtime socket.
 */
export async function resolveSession(
  db: Db,
  jwtSecret: string,
  token: string,
): Promise<{ user: AuthUser; expiresAt: number } | "expired" | null> {
  const claims = verifyToken(token, jwtSecret);
  if (!claims) return "expired";
  const user = await one<{
    id: string;
    name: string;
    role: Role;
    active: number;
    token_version: number;
  }>(db, "SELECT id, name, role, active, token_version FROM users WHERE id = ?", claims.sub);
  if (!user || user.active !== 1 || user.token_version !== claims.tv) return null;
  return { user: { id: user.id, name: user.name, role: user.role }, expiresAt: claims.exp };
}

/** Writes that change data; reads and preflights never announce anything. */
const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function createApp(deps: Deps): App {
  const { db, config } = deps;
  const router = new Router();
  // For uptime monitors and platform health checks: 200 only when MySQL answers too.
  router.get("/health", "public", async () => {
    try {
      await db.query("SELECT 1", []);
    } catch {
      throw new HttpError(503, DATABASE_UNAVAILABLE.message);
    }
    return { ok: true, database: "ok" };
  });
  for (const register of MODULES) register(router, deps);

  // Each sign-up runs a deliberately slow password hash, so a flood of them would
  // tie up the server. Sign-in has its own per-email lockout in routes/auth.ts.
  const signUps = rateLimiter(10, 60 * 60 * 1000);

  const commonHeaders: Record<string, string> = {
    [API_MARKER_HEADER]: "1",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": API_MARKER_HEADER,
    Vary: "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  async function authenticate(request: Request): Promise<AuthUser | null> {
    const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
    if (!match) return null;
    const session = await resolveSession(db, config.jwtSecret, match[1]!);
    if (session === "expired") throw unauthorized("Your session expired. Please sign in again.");
    if (!session) throw unauthorized("Your session has ended. Please sign in again.");
    return session.user;
  }

  async function authorize(access: Access, request: Request): Promise<AuthUser | null> {
    if (access === "public") {
      // A stale token must never break public pages like the storefront.
      try {
        return await authenticate(request);
      } catch {
        return null;
      }
    }
    const user = await authenticate(request);
    if (!user) throw unauthorized();
    if (access !== "signed-in" && !access.includes(user.role)) throw forbidden();
    return user;
  }

  async function handle(request: Request, info: RequestInfo): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Access-Control-Max-Age": "600" } });
    }

    const url = new URL(request.url);
    if (url.pathname !== API_PREFIX && !url.pathname.startsWith(`${API_PREFIX}/`)) {
      throw new HttpError(404, "Not found.");
    }
    const path = url.pathname.slice(API_PREFIX.length) || "/";
    const match = router.match(request.method, path);
    if (match.kind === "not-found") throw new HttpError(404, "Not found.");
    if (match.kind === "method-not-allowed") throw new HttpError(405, "Method not allowed.");

    if (request.method === "POST" && path === "/auth/register") {
      const wait = signUps.hit(info.clientIp ?? "unknown");
      if (wait > 0) {
        return json(
          429,
          { message: "Too many new accounts from this connection. Please try again later." },
          { "Retry-After": String(wait) },
        );
      }
    }

    const user = await authorize(match.route.access, request);
    const body = await readJsonBody(request);
    const result = await match.route.handler({ request, url, params: match.params, body, user });
    // A route may answer with a ready-made response, e.g. a product photo.
    if (result instanceof Response) return result;
    return result === undefined ? new Response(null, { status: 204 }) : json(200, result);
  }

  return {
    async fetch(request, info = {}) {
      let response: Response;
      try {
        response = await handle(request, info);
      } catch (err) {
        if (err instanceof HttpError) {
          response = json(err.status, { message: err.message });
        } else {
          const fromDatabase = databaseErrorResponse(err);
          if (!fromDatabase) console.error("[api] Unhandled error:", err);
          response =
            fromDatabase ??
            json(500, { message: "Something went wrong on the server. Please try again." });
        }
      }
      for (const [name, value] of Object.entries(commonHeaders)) {
        // A route that chose its own caching (photos) keeps it; everything else is no-store.
        if (name === "Cache-Control" && response.headers.has(name)) continue;
        response.headers.set(name, value);
      }
      // Only listed sites may read responses from the browser. Requests from
      // elsewhere still reach the API (CORS isn't access control); auth is.
      const origin = request.headers.get("origin");
      if (origin && isAllowedOrigin(config, origin)) {
        response.headers.set("Access-Control-Allow-Origin", origin);
      }
      // A saved change: tell open screens right away. Only after success, so a
      // rejected write (validation, permissions, conflicts) never wakes anyone.
      if (deps.hub && WRITE_METHODS.has(request.method) && response.ok) {
        const path = new URL(request.url).pathname.slice(API_PREFIX.length);
        deps.hub.publish(topicsForChange(path));
      }
      return response;
    },
  };
}
