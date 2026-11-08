import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Settings can live in backend/.env (see .env.example). Real environment
// variables win over the file.
const ENV_FILE = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const env = process.env;
const isProduction = env["NODE_ENV"] === "production";

const DEV_JWT_SECRET = "aquatrack-dev-secret-change-me";

/** XAMPP's MySQL out of the box: user root, no password, port 3306. */
export const DEFAULT_DATABASE_URL = "mysql://root@127.0.0.1:3306/aquatrack";

function jwtSecret(): string {
  const secret = env["JWT_SECRET"];
  if (secret && secret.length >= 32) return secret;
  if (isProduction) {
    throw new Error("JWT_SECRET must be set to at least 32 characters in production.");
  }
  return DEV_JWT_SECRET;
}

function databaseUrl(): string {
  const url = env["DATABASE_URL"];
  if (url) return url;
  if (isProduction) throw new Error("DATABASE_URL must be set in production.");
  return DEFAULT_DATABASE_URL;
}

/** First owner account, created on an empty production database (see seed.ts). */
export type OwnerBootstrap = { name: string; email: string; password: string };

function ownerBootstrap(): OwnerBootstrap | null {
  const email = env["OWNER_EMAIL"]?.trim().toLowerCase();
  const password = env["OWNER_PASSWORD"];
  if (!email || !password) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`OWNER_EMAIL is not a valid email address (got "${email}").`);
  }
  if (password.length < 12) {
    throw new Error("OWNER_PASSWORD must be at least 12 characters.");
  }
  return { name: env["OWNER_NAME"]?.trim() || "Station Owner", email, password };
}

/** "1", "true", "yes" and "on" switch a flag on. */
function flag(name: string): boolean {
  return /^(1|true|yes|on)$/i.test(env[name]?.trim() ?? "");
}

function positiveInt(name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a whole number above 0 (got "${raw}").`);
  }
  return value;
}

export type Config = {
  port: number;
  /** mysql://user:password@host:port/database */
  databaseUrl: string;
  jwtSecret: string;
  /** Session lifetime in seconds. */
  tokenTtlSeconds: number;
  /** IANA zone used for "today", daily totals and date filters. */
  timeZone: string;
  /**
   * Sites whose pages may call the API from the browser (CORS). Not needed when the
   * web app and the API share one domain behind a reverse proxy.
   */
  corsOrigins: string[];
  /**
   * Trust X-Forwarded-For for the client's IP address. Turn on only behind a
   * reverse proxy or platform load balancer, which sets that header itself.
   */
  trustProxy: boolean;
  /** Connections kept open to MySQL. */
  dbPoolSize: number;
  /** Connect to MySQL over TLS (most hosted MySQL services require it). */
  databaseSsl: boolean;
  /** Fill an empty database with demo accounts and sample data. Never on by default in production. */
  seedDemo: boolean;
  /** The first owner, created when a production database has no users yet. */
  owner: OwnerBootstrap | null;
  isProduction: boolean;
};

export function loadConfig(overrides: Partial<Config> = {}): Config {
  return {
    port: positiveInt("PORT", 4000),
    databaseUrl: overrides.databaseUrl ?? databaseUrl(),
    jwtSecret: overrides.jwtSecret ?? jwtSecret(),
    tokenTtlSeconds: positiveInt("TOKEN_TTL_SECONDS", 60 * 60 * 12),
    timeZone: env["STATION_TIMEZONE"] ?? "Asia/Manila",
    corsOrigins: (env["CORS_ORIGIN"] ?? (isProduction ? "" : "http://localhost:8080"))
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean),
    trustProxy: flag("TRUST_PROXY"),
    dbPoolSize: positiveInt("DB_POOL_SIZE", 10),
    databaseSsl: flag("DATABASE_SSL"),
    // Development keeps the demo data it always had; production must opt in.
    seedDemo: isProduction || env["SEED_DEMO_DATA"] !== undefined ? flag("SEED_DEMO_DATA") : true,
    owner: ownerBootstrap(),
    isProduction,
    ...overrides,
  };
}

export const usingDevSecret = (config: Config) => config.jwtSecret === DEV_JWT_SECRET;

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Whether a browser page at `origin` may use the API (CORS) and its realtime socket.
 * Production: only the sites in CORS_ORIGIN. Development also trusts the web app on
 * any local port, since Vite moves to 8081, 8082… when 8080 is taken.
 */
export function isAllowedOrigin(
  config: Pick<Config, "corsOrigins" | "isProduction">,
  origin: string,
): boolean {
  if (config.corsOrigins.includes(origin)) return true;
  return !config.isProduction && LOCAL_ORIGIN.test(origin);
}

/** A database URL that is safe to print: the password is masked. */
export function redactUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = "****";
    return parsed.toString();
  } catch {
    return "(invalid DATABASE_URL)";
  }
}
