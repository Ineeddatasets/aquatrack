import { newId, run, type Db } from "../db/index.ts";
import { badRequest, conflict } from "../lib/http.ts";
import { getCustomer, type CreditRow } from "./repo.ts";

const pesoFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
export const formatPeso = (cents: number): string => pesoFormat.format(cents / 100);

export type CreditChange = {
  customerId: string;
  type: "charge" | "payment";
  amountCents: number;
  note: string;
  userId: string | null;
};

/**
 * Posts an utang ledger entry and moves the customer's running balance.
 * Charges may exceed the credit limit — the POS warns but allows it, as the
 * station decides — while a payment can never exceed what is owed. The
 * customer row is locked, so concurrent payments can't both spend one balance.
 * Call inside a transaction.
 */
export async function postCredit(db: Db, change: CreditChange): Promise<CreditRow> {
  if (!Number.isInteger(change.amountCents) || change.amountCents <= 0) {
    throw badRequest("Amount must be greater than zero.");
  }
  const customer = await getCustomer(db, change.customerId, true);
  const balance = customer.credit_balance_cents;

  if (change.type === "payment" && change.amountCents > balance) {
    throw conflict(`Payment is more than the utang balance of ${formatPeso(balance)}.`);
  }
  const next =
    change.type === "charge" ? balance + change.amountCents : balance - change.amountCents;

  const entry: CreditRow = {
    id: newId(),
    customer_id: customer.id,
    created_at: new Date(),
    type: change.type,
    amount_cents: change.amountCents,
    note: change.note,
    balance_after_cents: next,
    created_by: change.userId,
  };
  await run(db, "UPDATE customers SET credit_balance_cents = ? WHERE id = ?", next, customer.id);
  await run(
    db,
    `INSERT INTO credit_entries (id, customer_id, created_at, type, amount_cents, note, balance_after_cents, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id,
    entry.customer_id,
    entry.created_at,
    entry.type,
    entry.amount_cents,
    entry.note,
    entry.balance_after_cents,
    entry.created_by,
  );
  return entry;
}
