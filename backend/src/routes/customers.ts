import { z } from "zod";

import { OWNER, STAFF, currentUser, param, type RouteModule } from "../context.ts";
import { all, escapeLike, newId, run, transaction, updateColumns } from "../db/index.ts";
import { postCredit } from "../domain/credit.ts";
import {
  getCustomer,
  toCreditEntry,
  toCustomer,
  type CreditRow,
  type CustomerRow,
} from "../domain/repo.ts";
import { parse } from "../lib/http.ts";
import { toCents } from "../lib/money.ts";

const CustomerBody = z.object({
  name: z.string().trim().min(1, "Enter the customer's name.").max(120),
  phone: z.string().trim().max(40).default(""),
  address: z.string().trim().max(300).default(""),
  creditLimit: z
    .number({ invalid_type_error: "Enter a credit limit." })
    .min(0, "Credit limit can't be negative.")
    .max(10_000_000)
    .default(0),
});

const PaymentBody = z.object({
  amount: z
    .number({ invalid_type_error: "Enter an amount." })
    .positive("Enter an amount greater than zero.")
    .max(10_000_000),
  note: z.string().trim().max(200).default(""),
});

export const customerRoutes: RouteModule = (router, { db }) => {
  router.get("/customers", STAFF, async (ctx) => {
    const q = (ctx.url.searchParams.get("q") ?? "").trim();
    if (!q) {
      return (await all<CustomerRow>(db, "SELECT * FROM customers ORDER BY name")).map(toCustomer);
    }
    // Phone search ignores spacing, so "0917555" finds "0917 555 0104".
    const rows = await all<CustomerRow>(
      db,
      `SELECT * FROM customers
        WHERE name LIKE ? ESCAPE '!' OR REPLACE(phone, ' ', '') LIKE ? ESCAPE '!'
        ORDER BY name`,
      `%${escapeLike(q)}%`,
      `%${escapeLike(q.replace(/\s+/g, ""))}%`,
    );
    return rows.map(toCustomer);
  });

  router.get("/customers/:id", STAFF, async (ctx) =>
    toCustomer(await getCustomer(db, param(ctx, "id"))),
  );

  router.post("/customers", STAFF, async (ctx) => {
    const body = parse(CustomerBody, ctx.body);
    const id = newId();
    await run(
      db,
      `INSERT INTO customers (id, name, phone, address, credit_balance_cents, credit_limit_cents, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      id,
      body.name,
      body.phone,
      body.address,
      toCents(body.creditLimit),
      new Date(),
    );
    return toCustomer(await getCustomer(db, id));
  });

  // The utang balance is deliberately not editable here — it only moves through the ledger.
  router.patch("/customers/:id", OWNER, async (ctx) => {
    const id = param(ctx, "id");
    const patch = parse(CustomerBody.partial(), ctx.body);
    return transaction(db, async (tx) => {
      await getCustomer(tx, id, true);
      await updateColumns(tx, "customers", id, {
        name: patch.name,
        phone: patch.phone,
        address: patch.address,
        credit_limit_cents:
          patch.creditLimit === undefined ? undefined : toCents(patch.creditLimit),
      });
      return toCustomer(await getCustomer(tx, id));
    });
  });

  router.get("/customers/:id/credit", STAFF, async (ctx) => {
    const customer = await getCustomer(db, param(ctx, "id"));
    const entries = await all<CreditRow>(
      db,
      "SELECT * FROM credit_entries WHERE customer_id = ? ORDER BY created_at DESC, id DESC",
      customer.id,
    );
    return entries.map(toCreditEntry);
  });

  router.post("/customers/:id/credit/payments", STAFF, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { amount, note } = parse(PaymentBody, ctx.body);
    const entry = await transaction(db, (tx) =>
      postCredit(tx, {
        customerId: id,
        type: "payment",
        amountCents: toCents(amount),
        note: note || "Payment received",
        userId: me.id,
      }),
    );
    return toCreditEntry(entry);
  });
};
