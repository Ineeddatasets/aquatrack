import { randomUUID } from "node:crypto";

import mysql, {
  type Connection,
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
} from "mysql2/promise";

import { MIGRATIONS } from "./schema.ts";

/** Buffer is for binary columns such as product photos. */
export type Param = string | number | Date | Buffer | null;

/** Where queries run: the connection pool, or one connection inside a transaction. */
export type Db = {
  query<T>(sql: string, params: readonly Param[]): Promise<T[]>;
  execute(sql: string, params: readonly Param[]): Promise<ResultSetHeader>;
  /**
   * Runs `fn` atomically on one connection. Deadlocks and lock timeouts are
   * retried. Called inside a transaction, `fn` simply joins it.
   */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
};

/** The open database: queries plus lifecycle. */
export type Database = Db & {
  readonly name: string;
  close(): Promise<void>;
  /** Throws if MySQL can't answer right now. */
  ping(): Promise<void>;
};

export type ConnectOptions = {
  /** Connections kept open (default 10). */
  poolSize?: number;
  /** Use TLS and verify the server certificate. Hosted MySQL services usually require it. */
  ssl?: boolean;
};

function sslOption(options: ConnectOptions): { ssl?: { rejectUnauthorized: boolean } } {
  return options.ssl ? { ssl: { rejectUnauthorized: true } } : {};
}

const CONNECTION_OPTIONS = {
  // DATETIME columns hold UTC; read and write them as UTC Dates.
  timezone: "Z",
  dateStrings: false,
  // SUM() yields DECIMAL and COUNT() yields BIGINT: return both as plain numbers.
  decimalNumbers: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
  charset: "utf8mb4_unicode_ci",
} as const;

/** MySQL / MariaDB error numbers the app reacts to. */
export const MYSQL_ERRORS = {
  accessDenied: 1045,
  /** The account may not use or create that database. */
  dbAccessDenied: 1044,
  specificAccessDenied: 1227,
  lockWaitTimeout: 1205,
  /** TiDB: write conflict, and transactions it asks the client to retry. */
  tidbWriteConflict: 9007,
  tidbRetryable: 8002,
  tidbTxnRetry: 8022,
  tidbSchemaChanged: 8028,
  deadlock: 1213,
  duplicateEntry: 1062,
  rowReferenced: 1451,
  noReferencedRow: 1452,
  checkViolatedMysql: 3819,
  checkViolatedMariadb: 4025,
} as const;

export function errno(err: unknown): number | undefined {
  const value = (err as { errno?: unknown } | null)?.errno;
  return typeof value === "number" ? value : undefined;
}

export const isDuplicateKey = (err: unknown) => errno(err) === MYSQL_ERRORS.duplicateEntry;

const RETRYABLE: ReadonlySet<number> = new Set([
  MYSQL_ERRORS.deadlock,
  MYSQL_ERRORS.lockWaitTimeout,
  MYSQL_ERRORS.tidbWriteConflict,
  MYSQL_ERRORS.tidbRetryable,
  MYSQL_ERRORS.tidbTxnRetry,
  MYSQL_ERRORS.tidbSchemaChanged,
]);
const MAX_ATTEMPTS = 3;

function connectionDb(conn: PoolConnection): Db {
  const db: Db = {
    async query<T>(sql: string, params: readonly Param[]): Promise<T[]> {
      const [rows] = await conn.query(sql, [...params]);
      return rows as T[];
    },
    async execute(sql: string, params: readonly Param[]): Promise<ResultSetHeader> {
      const [result] = await conn.query(sql, [...params]);
      return result as ResultSetHeader;
    },
    transaction: (fn) => fn(db),
  };
  return db;
}

function poolDb(pool: Pool): Db {
  return {
    async query<T>(sql: string, params: readonly Param[]): Promise<T[]> {
      const [rows] = await pool.query(sql, [...params]);
      return rows as T[];
    },
    async execute(sql: string, params: readonly Param[]): Promise<ResultSetHeader> {
      const [result] = await pool.query(sql, [...params]);
      return result as ResultSetHeader;
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      for (let attempt = 1; ; attempt++) {
        const conn = await pool.getConnection();
        try {
          await conn.beginTransaction();
          const result = await fn(connectionDb(conn));
          await conn.commit();
          return result;
        } catch (err) {
          await conn.rollback().catch(() => undefined);
          const code = errno(err);
          if (code !== undefined && RETRYABLE.has(code) && attempt < MAX_ATTEMPTS) continue;
          throw err;
        } finally {
          conn.release();
        }
      }
    },
  };
}

/** The database named at the end of a mysql:// URL. Only letters, digits and _ are allowed. */
export function databaseNameOf(url: string): string {
  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(
      `DATABASE_URL must end with a database name made of letters, digits and _ (got "${name}").`,
    );
  }
  return name;
}

/** Runs `fn` on a connection to the MySQL server itself, outside any database. */
export async function withServer<T>(
  url: string,
  fn: (conn: Connection) => Promise<T>,
  options: ConnectOptions = {},
): Promise<T> {
  const server = new URL(url);
  server.pathname = "/";
  const conn = await mysql.createConnection({
    uri: server.toString(),
    ...CONNECTION_OPTIONS,
    ...sslOption(options),
  });
  try {
    return await fn(conn);
  } finally {
    await conn.end();
  }
}

/** Creates the database if it's missing, applies pending migrations, and opens a pool. */
export async function connectDatabase(
  url: string,
  options: ConnectOptions = {},
): Promise<Database> {
  const name = databaseNameOf(url);
  await ensureDatabase(url, name, options);
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: options.poolSize ?? 10,
    // Hosted databases and proxies drop idle connections; keep them alive instead.
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    ...CONNECTION_OPTIONS,
    ...sslOption(options),
  });
  // XAMPP's MariaDB runs in non-strict mode, where bad data is silently truncated or
  // zeroed. Each AquaTrack connection turns strict mode on for its own session, so
  // such writes are rejected — without changing the server for other apps on it.
  const strictMode =
    "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'";
  pool.pool.on("connection", (conn) => {
    conn.query(strictMode, (err) => {
      if (err) console.error("[db] Could not enable strict SQL mode:", err.message);
    });
  });
  const db = poolDb(pool);
  try {
    await migrate(db);
  } catch (err) {
    await pool.end();
    throw err;
  }
  return {
    ...db,
    name,
    close: () => pool.end(),
    async ping() {
      await pool.query("SELECT 1");
    },
  };
}

/**
 * Creates the database if it's missing. Hosted MySQL accounts often can't create
 * databases (the provider makes one for you), so a refusal here isn't fatal: the
 * pool connects next and reports clearly if the database really is missing.
 */
async function ensureDatabase(url: string, name: string, options: ConnectOptions): Promise<void> {
  try {
    await withServer(
      url,
      (conn) =>
        conn.query(
          `CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
        ),
      options,
    );
  } catch (err) {
    const code = errno(err);
    if (code === MYSQL_ERRORS.dbAccessDenied || code === MYSQL_ERRORS.specificAccessDenied) return;
    throw err;
  }
}

export async function dropDatabase(url: string, options: ConnectOptions = {}): Promise<void> {
  const name = databaseNameOf(url);
  await withServer(url, (conn) => conn.query(`DROP DATABASE IF EXISTS \`${name}\``), options);
}

async function migrate(db: Db): Promise<void> {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version INT NOT NULL PRIMARY KEY,
       applied_at DATETIME(3) NOT NULL
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    [],
  );
  const applied = new Set(
    (await db.query<{ version: number }>("SELECT version FROM schema_migrations", [])).map(
      (row) => row.version,
    ),
  );
  for (const [index, statements] of MIGRATIONS.entries()) {
    const version = index + 1;
    if (applied.has(version)) continue;
    for (const statement of statements) {
      if (typeof statement === "string") {
        await db.execute(statement, []);
        continue;
      }
      try {
        await db.execute(statement.sql, []);
      } catch (err) {
        const code = errno(err);
        if (code === undefined || !statement.alreadyDone.includes(code)) throw err;
      }
    }
    await db.execute("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)", [
      version,
      new Date(),
    ]);
  }
}

// --- query helpers ---------------------------------------------------------

export async function one<T>(db: Db, sql: string, ...params: Param[]): Promise<T | undefined> {
  return (await db.query<T>(sql, params))[0];
}

export function all<T>(db: Db, sql: string, ...params: Param[]): Promise<T[]> {
  return db.query<T>(sql, params);
}

/** Runs a write and returns the number of affected rows. */
export async function run(db: Db, sql: string, ...params: Param[]): Promise<number> {
  return (await db.execute(sql, params)).affectedRows;
}

export function transaction<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(fn);
}

/** Next value of a named sequence, starting at `first`. Safe under concurrency. */
export function nextCounter(db: Db, name: string, first: number): Promise<number> {
  return db.transaction(async (tx) => {
    // Plain upsert-then-read inside one transaction: the upsert locks the row, so the
    // read sees this transaction's own value. Works the same on MySQL, MariaDB and
    // TiDB (TiDB doesn't reliably support the LAST_INSERT_ID(expr) shortcut).
    await tx.execute(
      `INSERT INTO counters (name, value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE value = value + 1`,
      [name, first],
    );
    const row = await one<{ value: number }>(tx, "SELECT value FROM counters WHERE name = ?", name);
    return Number(row?.value);
  });
}

/**
 * Updates the given columns of one row, skipping `undefined` values (fields a
 * PATCH didn't mention). Column names come from code, never from input.
 */
export async function updateColumns(
  db: Db,
  table: string,
  id: string,
  columns: Record<string, Param | undefined>,
): Promise<void> {
  const entries = Object.entries(columns).filter(
    (entry): entry is [string, Param] => entry[1] !== undefined,
  );
  if (entries.length === 0) return;
  await run(
    db,
    `UPDATE ${table} SET ${entries.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ?`,
    ...entries.map(([, value]) => value),
    id,
  );
}

/**
 * Inserts rows in multi-row batches — far faster than one statement per row.
 * Every row must have the same keys. Table and column names come from code.
 */
export async function insertMany(
  db: Db,
  table: string,
  rows: readonly Record<string, Param>[],
  batchSize = 400,
): Promise<void> {
  const first = rows[0];
  if (!first) return;
  const columns = Object.keys(first);
  const tuple = `(${columns.map(() => "?").join(", ")})`;
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    await db.execute(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${batch.map(() => tuple).join(", ")}`,
      batch.flatMap((row) => columns.map((column) => row[column] ?? null)),
    );
  }
}

export const newId = (): string => randomUUID();

/** Escapes LIKE wildcards in user input; pair with `ESCAPE '!'` in the SQL. */
export const escapeLike = (value: string): string => value.replace(/[!%_]/g, (c) => `!${c}`);
