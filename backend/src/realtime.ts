/**
 * Instant updates. When a change is saved, every open screen that cares is told
 * at once over a WebSocket, and refreshes itself through the normal API.
 *
 * Messages carry only *what kind* of thing changed ("deliveries", "products"),
 * never data, so nothing leaks over the socket: the follow-up API calls do their
 * usual permission checks. Each topic still only goes to the roles that can see
 * it, so a customer isn't told when a sale is rung up at the counter.
 *
 * Protocol (JSON text frames):
 *   client → server  { "type": "auth", "token": "<jwt>" | null }   sign in or out, any time
 *   server → client  { "type": "ready", "role": "owner" | null }    after connecting or auth
 *   server → client  { "type": "changed", "topics": ["deliveries", …] }
 *
 * The hub lives in memory, so this suits one API server (as do the rate limits).
 */
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";

import { WebSocketServer, type WebSocket } from "ws";

import type { Role } from "../../src/lib/roles.ts";
import { isAllowedOrigin, type Config } from "./config.ts";

export const REALTIME_PATH = "/api/realtime";

export const TOPICS = [
  "products",
  "station",
  "orders",
  "deliveries",
  "sales",
  "customers",
  "alerts",
  "filters",
  "users",
] as const;
export type Topic = (typeof TOPICS)[number];

/** Who hears each topic. "everyone" includes visitors who aren't signed in (the storefront). */
const AUDIENCE: Record<Topic, "everyone" | readonly Role[]> = {
  products: "everyone",
  station: "everyone",
  orders: ["owner", "rider", "customer"],
  deliveries: ["owner", "rider"],
  sales: ["owner", "cashier"],
  customers: ["owner", "cashier"],
  alerts: ["owner", "cashier"],
  filters: ["owner"],
  users: ["owner"],
};

export function canHear(role: Role | null, topic: Topic): boolean {
  const audience = AUDIENCE[topic];
  return audience === "everyone" || (role !== null && audience.includes(role));
}

/**
 * What a successful write touches, by the API path it went to. Broad on purpose:
 * one delivery update moves the order, the stop, a sale, stock, alerts, a
 * customer's utang and filter life all at once.
 */
export function topicsForChange(path: string): { topics: Topic[]; sessionsChanged: boolean } {
  const [area, , action] = path.split("/").filter(Boolean);
  switch (area) {
    case "auth":
      // A sign-up adds a customer; a sign-out ends sessions.
      if (path === "/auth/register")
        return { topics: ["customers", "users"], sessionsChanged: false };
      return { topics: [], sessionsChanged: path === "/auth/logout" };
    case "products":
      return { topics: ["products", "alerts"], sessionsChanged: false };
    case "sales":
      return {
        topics: ["sales", "products", "alerts", "customers", "filters"],
        sessionsChanged: false,
      };
    case "orders":
      return {
        topics: ["orders", "deliveries", "products", "alerts", "customers"],
        sessionsChanged: false,
      };
    case "deliveries":
      return {
        topics:
          action === "assign" || action === "release"
            ? ["deliveries", "orders"]
            : ["deliveries", "orders", "sales", "products", "alerts", "customers", "filters"],
        sessionsChanged: false,
      };
    case "customers":
      return { topics: ["customers"], sessionsChanged: false };
    case "users":
      // Disabling a rider hands their open stops back, and ends their sessions.
      return { topics: ["users", "deliveries", "orders"], sessionsChanged: true };
    case "alerts":
      return { topics: ["alerts"], sessionsChanged: false };
    case "filters":
      return { topics: ["filters", "alerts"], sessionsChanged: false };
    case "station":
      return { topics: ["station"], sessionsChanged: false };
    default:
      return { topics: [], sessionsChanged: false };
  }
}

/** A signed-in user behind a socket, and when their token stops being valid (epoch seconds). */
export type SocketSession = { userId: string; role: Role; expiresAt: number };

/** Turns a token into a live session, with the same checks as an API request. */
export type ResolveSession = (token: string) => Promise<SocketSession | null>;

export type ChangeListener = (change: { topics: Topic[]; sessionsChanged: boolean }) => void;

/** Where saved changes are announced. The API publishes; the socket server listens. */
export class RealtimeHub {
  private readonly listeners = new Set<ChangeListener>();

  publish(change: { topics: Topic[]; sessionsChanged: boolean }): void {
    if (change.topics.length === 0 && !change.sessionsChanged) return;
    for (const listener of this.listeners) listener(change);
  }

  subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

const MAX_SOCKETS = 2000;
const MAX_SOCKETS_PER_IP = 30;
const HEARTBEAT_MS = 30_000;

type Client = {
  socket: WebSocket;
  ip: string;
  session: SocketSession | null;
  /** The token the client last signed in with, re-checked when sessions change. */
  token: string | null;
  /** Bumped on every auth message, so a slow, older check can't overwrite a newer one. */
  authSeq: number;
  alive: boolean;
};

export type RealtimeServer = { close(): Promise<void>; readonly clientCount: number };

/**
 * Serves WebSockets at REALTIME_PATH on the API's own HTTP server, so no extra
 * port or host is needed.
 */
export function attachRealtime(
  server: Server,
  options: {
    hub: RealtimeHub;
    config: Pick<Config, "corsOrigins" | "isProduction">;
    resolveSession: ResolveSession;
    clientIp: (req: IncomingMessage) => string;
  },
): RealtimeServer {
  const { hub, config, resolveSession, clientIp } = options;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const clients = new Set<Client>();
  const perIp = new Map<string, number>();

  /**
   * Browsers send Origin with every WebSocket handshake and, unlike fetch, don't
   * enforce CORS on sockets, so the server must: only the web app's own sites
   * (CORS_ORIGIN, or the API's own domain) may connect.
   */
  function originAllowed(req: IncomingMessage): boolean {
    const origin = req.headers.origin;
    if (!origin) return true; // not a browser
    if (isAllowedOrigin(config, origin)) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  }

  function reject(socket: Duplex, status: number, reason: string): void {
    socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }

  function send(client: Client, message: unknown): void {
    if (client.socket.readyState === client.socket.OPEN) {
      client.socket.send(JSON.stringify(message));
    }
  }

  function setSession(client: Client, session: SocketSession | null): void {
    client.session = session;
    send(client, { type: "ready", role: session?.role ?? null });
  }

  async function authenticate(client: Client, token: unknown): Promise<void> {
    const seq = ++client.authSeq;
    let session: SocketSession | null = null;
    client.token = typeof token === "string" && token.length < 4096 ? token : null;
    if (client.token) {
      try {
        session = await resolveSession(client.token);
      } catch {
        session = null; // database hiccup: stay anonymous, the client retries on reconnect
      }
    }
    if (seq === client.authSeq) setSession(client, session);
  }

  server.on("upgrade", (req, socket, head) => {
    const { pathname } = new URL(req.url ?? "/", "http://localhost");
    if (pathname !== REALTIME_PATH) return reject(socket, 404, "Not Found");
    if (!originAllowed(req)) return reject(socket, 403, "Forbidden");
    const ip = clientIp(req);
    if (clients.size >= MAX_SOCKETS || (perIp.get(ip) ?? 0) >= MAX_SOCKETS_PER_IP) {
      return reject(socket, 503, "Service Unavailable");
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client: Client = {
        socket: ws,
        ip,
        session: null,
        token: null,
        authSeq: 0,
        alive: true,
      };
      clients.add(client);
      perIp.set(ip, (perIp.get(ip) ?? 0) + 1);

      ws.on("pong", () => {
        client.alive = true;
      });
      ws.on("message", (raw, isBinary) => {
        if (isBinary) return;
        let message: { type?: unknown; token?: unknown };
        try {
          message = JSON.parse(raw.toString()) as typeof message;
        } catch {
          return;
        }
        if (message.type === "auth") void authenticate(client, message.token);
      });
      ws.on("close", () => {
        clients.delete(client);
        const left = (perIp.get(ip) ?? 1) - 1;
        if (left > 0) perIp.set(ip, left);
        else perIp.delete(ip);
      });
      ws.on("error", () => ws.terminate());

      setSession(client, null);
    });
  });

  /** Signed-out, disabled or role-changed users stop hearing staff topics at once. */
  async function recheckSessions(): Promise<void> {
    for (const client of clients) {
      if (!client.session || !client.token) continue;
      const seq = client.authSeq;
      const previous = client.session;
      let current: SocketSession | null;
      try {
        current = await resolveSession(client.token);
      } catch {
        continue; // database hiccup: check again on the next change
      }
      if (seq !== client.authSeq) continue;
      if (!current) setSession(client, null);
      else if (current.role !== previous.role) setSession(client, current);
    }
  }

  const unsubscribe = hub.subscribe(({ topics, sessionsChanged }) => {
    const now = Math.floor(Date.now() / 1000);
    for (const client of clients) {
      // An expired token quietly becomes a visitor's connection.
      if (client.session && client.session.expiresAt <= now) setSession(client, null);
      const role = client.session?.role ?? null;
      const heard = topics.filter((topic) => canHear(role, topic));
      if (heard.length > 0) send(client, { type: "changed", topics: heard });
    }
    if (sessionsChanged) void recheckSessions();
  });

  // Drops connections that died without saying goodbye, and keeps proxies from
  // closing quiet ones (most cut idle connections after about a minute).
  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.alive) {
        client.socket.terminate();
        continue;
      }
      client.alive = false;
      client.socket.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  return {
    get clientCount() {
      return clients.size;
    },
    close() {
      clearInterval(heartbeat);
      unsubscribe();
      for (const client of clients) client.socket.close(1001, "Server shutting down");
      return new Promise((resolve) => wss.close(() => resolve()));
    },
  };
}
