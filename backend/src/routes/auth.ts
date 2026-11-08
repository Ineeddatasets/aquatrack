import { z } from "zod";

import { currentUser, type RouteModule } from "../context.ts";
import { isDuplicateKey, newId, one, run, transaction } from "../db/index.ts";
import { ensureCustomerRecord } from "../domain/accounts.ts";
import { getUserRow, toUser, type UserRow } from "../domain/repo.ts";
import { dummyPasswordHash, hashPassword, signToken, verifyPassword } from "../lib/auth.ts";
import { HttpError, conflict, forbidden, parse } from "../lib/http.ts";

const LoginBody = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(200),
});

/** Customer self sign-up. The frontend checks the same rules before submitting. */
const RegisterBody = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(120, "That name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(255, "That email is too long.")
    .email("Enter a valid email address."),
  phone: z
    .string()
    .trim()
    .max(40, "That mobile number is too long.")
    .refine((value) => {
      const digits = value.replace(/\D/g, "").length;
      return digits >= 10 && digits <= 13;
    }, "Enter a mobile number, e.g. 0917 555 0104."),
  password: z
    .string()
    .min(8, "Use a password of at least 8 characters.")
    .max(200, "That password is too long."),
  /** Optional at sign-up; saved on the customer record and editable later by the owner. */
  address: z.string().trim().max(300, "That address is too long.").default(""),
});

/**
 * Failed sign-ins are throttled per email: after MAX_FAILURES within the window
 * the account refuses logins until the window passes. In-memory, so it resets
 * on restart — enough to blunt password guessing on a single station server.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const failures = new Map<string, { count: number; since: number }>();

function isLocked(email: string): boolean {
  const entry = failures.get(email);
  if (!entry) return false;
  if (Date.now() - entry.since > WINDOW_MS) {
    failures.delete(email);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

function recordFailure(email: string): void {
  const entry = failures.get(email);
  if (!entry || Date.now() - entry.since > WINDOW_MS) {
    failures.set(email, { count: 1, since: Date.now() });
  } else {
    entry.count += 1;
  }
}

export const authRoutes: RouteModule = (router, { db, config }) => {
  const issueToken = (user: UserRow) =>
    signToken(
      { sub: user.id, role: user.role, tv: user.token_version },
      config.jwtSecret,
      config.tokenTtlSeconds,
    );

  router.post("/auth/login", "public", async (ctx) => {
    const { email, password } = parse(LoginBody, ctx.body);
    if (isLocked(email)) {
      throw new HttpError(429, "Too many failed sign-in attempts. Try again in 15 minutes.");
    }

    const user = await one<UserRow>(db, "SELECT * FROM users WHERE email = ?", email);
    // Always run the hash check so response time doesn't reveal whether the account exists.
    const valid = await verifyPassword(
      password,
      user?.password_hash ?? (await dummyPasswordHash()),
    );
    if (!user || !valid) {
      recordFailure(email);
      throw new HttpError(401, "Invalid email or password.");
    }
    if (user.active !== 1) {
      throw forbidden("This account is disabled. Ask the station owner to re-enable it.");
    }

    failures.delete(email);
    return { token: issueToken(user), user: toUser(user) };
  });

  /** Anyone may create a customer account. Staff accounts are only created by an owner. */
  router.post("/auth/register", "public", async (ctx) => {
    const body = parse(RegisterBody, ctx.body);
    // Hashing is deliberately slow; do it before the transaction holds any locks.
    const passwordHash = await hashPassword(body.password);

    const user = await transaction(db, async (tx) => {
      const id = newId();
      try {
        await run(
          tx,
          `INSERT INTO users (id, name, email, role, phone, active, password_hash, token_version, created_at)
           VALUES (?, ?, ?, 'customer', ?, 1, ?, 0, ?)`,
          id,
          body.name,
          body.email,
          body.phone,
          passwordHash,
          new Date(),
        );
      } catch (err) {
        if (isDuplicateKey(err)) {
          throw conflict("An account with this email already exists. Sign in instead.");
        }
        throw err;
      }
      const created = await getUserRow(tx, id);
      await ensureCustomerRecord(tx, created, body.address);
      return created;
    });

    return { token: issueToken(user), user: toUser(user) };
  });

  router.get("/auth/me", "signed-in", async (ctx) =>
    toUser(await getUserRow(db, currentUser(ctx).id)),
  );

  /** Revokes every session for this user by bumping their token version. */
  router.post("/auth/logout", "signed-in", async (ctx) => {
    await run(
      db,
      "UPDATE users SET token_version = token_version + 1 WHERE id = ?",
      currentUser(ctx).id,
    );
    return undefined;
  });
};
