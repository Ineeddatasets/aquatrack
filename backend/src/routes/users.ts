import { z } from "zod";

import type { Role } from "../../../src/lib/roles.ts";
import { OWNER, currentUser, param, type RouteModule } from "../context.ts";
import {
  all,
  isDuplicateKey,
  newId,
  run,
  transaction,
  updateColumns,
  type Db,
} from "../db/index.ts";
import { ensureCustomerRecord } from "../domain/accounts.ts";
import { getUserRow, toUser, type UserRow } from "../domain/repo.ts";
import { hashPassword } from "../lib/auth.ts";
import { conflict, parse } from "../lib/http.ts";

const ROLE_VALUES = ["owner", "cashier", "rider", "customer"] as const satisfies readonly Role[];
const RoleSchema = z.enum(ROLE_VALUES, { errorMap: () => ({ message: "Choose a role." }) });

const CreateUserBody = z.object({
  name: z.string().trim().min(1, "Enter the person's name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(255),
  phone: z.string().trim().max(40).default(""),
  role: RoleSchema,
  password: z.string().min(8, "Use a temporary password of at least 8 characters.").max(200),
});

const UpdateUserBody = z
  .object({
    name: z.string().trim().min(1, "Enter the person's name.").max(120),
    phone: z.string().trim().max(40),
    role: RoleSchema,
    active: z.boolean(),
  })
  .partial();

/**
 * Counts active owners and locks their rows, so two owners can't demote or
 * remove each other at the same moment and leave the station with none.
 * Call inside a transaction, before locking the user being changed.
 */
async function lockActiveOwners(db: Db): Promise<number> {
  const owners = await all<{ id: string }>(
    db,
    "SELECT id FROM users WHERE role = 'owner' AND active = 1 FOR UPDATE",
  );
  return owners.length;
}

/**
 * Puts a rider's open stops back in the unassigned pool, so no delivery waits on
 * someone who can no longer take it. The owner reassigns them from Deliveries.
 */
async function releaseRiderStops(db: Db, riderId: string): Promise<void> {
  // Customers whose rider was on the way see "Preparing" again, as with a single released stop.
  await run(
    db,
    `UPDATE orders SET status = 'preparing'
      WHERE status = 'out_for_delivery'
        AND id IN (SELECT order_id FROM deliveries
                    WHERE rider_id = ? AND status IN ('assigned', 'in_transit'))`,
    riderId,
  );
  await run(
    db,
    `UPDATE deliveries SET rider_id = NULL, sequence = 0, status = 'assigned', updated_at = ?
      WHERE rider_id = ? AND status IN ('assigned', 'in_transit')`,
    new Date(),
    riderId,
  );
}

export const userRoutes: RouteModule = (router, { db }) => {
  router.get("/users", OWNER, async () =>
    (await all<UserRow>(db, "SELECT * FROM users ORDER BY created_at, id")).map(toUser),
  );

  router.post("/users", OWNER, async (ctx) => {
    const body = parse(CreateUserBody, ctx.body);
    // Hashing is deliberately slow; do it before the transaction holds any locks.
    const passwordHash = await hashPassword(body.password);

    return transaction(db, async (tx) => {
      const id = newId();
      try {
        await run(
          tx,
          `INSERT INTO users (id, name, email, role, phone, active, password_hash, token_version, created_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, 0, ?)`,
          id,
          body.name,
          body.email,
          body.role,
          body.phone,
          passwordHash,
          new Date(),
        );
      } catch (err) {
        if (isDuplicateKey(err)) throw conflict("An account with this email already exists.");
        throw err;
      }
      const user = await getUserRow(tx, id);
      if (user.role === "customer") await ensureCustomerRecord(tx, user);
      return toUser(user);
    });
  });

  router.patch("/users/:id", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const patch = parse(UpdateUserBody, ctx.body);

    return transaction(db, async (tx) => {
      const owners = await lockActiveOwners(tx);
      const user = await getUserRow(tx, id, true);
      const roleChanges = patch.role !== undefined && patch.role !== user.role;
      const activeChanges = patch.active !== undefined && (patch.active ? 1 : 0) !== user.active;
      const losesOwnerAccess =
        user.role === "owner" &&
        user.active === 1 &&
        (roleChanges || (activeChanges && patch.active === false));

      if (id === me.id && losesOwnerAccess) {
        throw conflict("You can't disable your own account or change your own role.");
      }
      if (losesOwnerAccess && owners <= 1) {
        throw conflict("Keep at least one active owner account.");
      }

      await updateColumns(tx, "users", id, {
        name: patch.name,
        phone: patch.phone,
        role: roleChanges ? patch.role : undefined,
        active: activeChanges ? (patch.active ? 1 : 0) : undefined,
      });
      // A new role or a disabled account takes effect immediately: end their sessions.
      if (roleChanges || activeChanges) {
        await run(tx, "UPDATE users SET token_version = token_version + 1 WHERE id = ?", id);
      }
      // A rider who is disabled or moved to another role can't finish their route.
      const stopsRiding =
        user.role === "rider" && (roleChanges || (activeChanges && patch.active === false));
      if (stopsRiding) await releaseRiderStops(tx, id);

      const updated = await getUserRow(tx, id);
      if (updated.role === "customer") await ensureCustomerRecord(tx, updated);
      return toUser(updated);
    });
  });

  router.delete("/users/:id", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    if (id === me.id) throw conflict("You can't remove your own account.");

    await transaction(db, async (tx) => {
      const owners = await lockActiveOwners(tx);
      const user = await getUserRow(tx, id, true);
      if (user.role === "owner" && user.active === 1 && owners <= 1) {
        throw conflict("Keep at least one active owner account.");
      }
      // Their open stops go back to the unassigned pool rather than vanishing with them.
      await releaseRiderStops(tx, id);
      // History keeps its names; foreign keys null out the user reference.
      await run(tx, "DELETE FROM users WHERE id = ?", id);
    });
    return undefined;
  });
};
