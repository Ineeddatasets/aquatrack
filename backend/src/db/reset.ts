/**
 * Drops the AquaTrack database and recreates it with demo data: `npm run db:reset`.
 * Only the database named in DATABASE_URL is touched — never anything else on
 * the MySQL server. Restart the API afterwards if it was running.
 */
import { loadConfig, redactUrl } from "../config.ts";
import { connectDatabase, databaseNameOf, dropDatabase } from "./index.ts";
import { DEMO_PASSWORD, seedIfEmpty } from "./seed.ts";

/** Databases this script refuses to drop, whatever DATABASE_URL says. */
const PROTECTED = new Set([
  "mysql",
  "information_schema",
  "performance_schema",
  "sys",
  "phpmyadmin",
  "test",
]);

const config = loadConfig();
const name = databaseNameOf(config.databaseUrl);

if (PROTECTED.has(name.toLowerCase())) {
  console.error(
    `Refusing to reset "${name}" — that's a MySQL system database. Point DATABASE_URL at the AquaTrack database.`,
  );
  process.exit(1);
}

try {
  await dropDatabase(config.databaseUrl);
} catch (err) {
  const code = (err as { code?: unknown } | null)?.code;
  if (code === "ECONNREFUSED") {
    console.error(
      `Can't reach MySQL at ${redactUrl(config.databaseUrl)}. Start MySQL in the XAMPP Control Panel first.`,
    );
    process.exit(1);
  }
  throw err;
}

const db = await connectDatabase(config.databaseUrl);
await seedIfEmpty(db, { timeZone: config.timeZone });
await db.close();

console.log(`Reset the "${name}" database (${redactUrl(config.databaseUrl)}) with demo data.`);
console.log(
  `Sign in as owner@, cashier@, rider@ or customer@aquatrack.ph — password "${DEMO_PASSWORD}".`,
);
console.log("If the API was running, restart it.");
