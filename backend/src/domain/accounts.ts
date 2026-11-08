import { newId, one, run, type Db } from "../db/index.ts";
import type { CustomerRow, UserRow } from "./repo.ts";

/** The customer record (orders, utang) that belongs to a customer account. */
export function customerForUser(
  db: Db,
  userId: string,
  lock = false,
): Promise<CustomerRow | undefined> {
  return one<CustomerRow>(
    db,
    `SELECT * FROM customers WHERE user_id = ?${lock ? " FOR UPDATE" : ""}`,
    userId,
  );
}

/**
 * Returns the account's customer record, creating it the first time it's
 * needed. It never links to an existing record by phone or name — that would
 * let a stranger claim someone else's utang balance and order history.
 * Call inside a transaction.
 */
export async function ensureCustomerRecord(
  db: Db,
  user: Pick<UserRow, "id" | "name" | "phone">,
  address = "",
): Promise<CustomerRow> {
  const existing = await customerForUser(db, user.id, true);
  if (existing) return existing;
  await run(
    db,
    `INSERT INTO customers (id, user_id, name, phone, address, credit_balance_cents, credit_limit_cents, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
    newId(),
    user.id,
    user.name,
    user.phone,
    address,
    new Date(),
  );
  const created = await customerForUser(db, user.id);
  if (!created) throw new Error(`Customer record for user ${user.id} was not created.`);
  return created;
}
