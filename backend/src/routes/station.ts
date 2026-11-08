import { z } from "zod";

import type { StationContact } from "../../../src/services/types.ts";
import { OWNER, currentUser, type RouteModule } from "../context.ts";
import { one, run, type Db } from "../db/index.ts";
import { parse } from "../lib/http.ts";

/** Every field is optional: an empty value hides that line in the customer footer. */
const StationBody = z.object({
  phone: z
    .string()
    .trim()
    .max(40, "That phone number is too long.")
    .refine((value) => {
      if (!value) return true;
      const digits = value.replace(/\D/g, "").length;
      return digits >= 7 && digits <= 13;
    }, "Enter a phone number, e.g. 0917 555 0104.")
    .default(""),
  email: z
    .string()
    .trim()
    .max(255, "That email is too long.")
    .refine((value) => !value || z.string().email().safeParse(value).success, {
      message: "Enter a valid email address.",
    })
    .default(""),
  address: z.string().trim().max(300, "That address is too long.").default(""),
  hours: z.string().trim().max(120, "Keep the opening hours under 120 characters.").default(""),
});

type StationRow = { phone: string; email: string; address: string; hours: string };

/** The single settings row; a station that hasn't saved anything yet has empty details. */
async function loadStation(db: Db): Promise<StationContact> {
  const row = await one<StationRow>(
    db,
    "SELECT phone, email, address, hours FROM station_settings WHERE id = 1",
  );
  return {
    phone: row?.phone ?? "",
    email: row?.email ?? "",
    address: row?.address ?? "",
    hours: row?.hours ?? "",
  };
}

export const stationRoutes: RouteModule = (router, { db }) => {
  /** Public: the storefront footer shows these to every visitor. */
  router.add("GET", "/station", "public", () => loadStation(db));

  router.add("PATCH", "/station", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const body = parse(StationBody, ctx.body);
    await run(
      db,
      `INSERT INTO station_settings (id, phone, email, address, hours, updated_at, updated_by)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE phone = VALUES(phone), email = VALUES(email),
                               address = VALUES(address), hours = VALUES(hours),
                               updated_at = VALUES(updated_at), updated_by = VALUES(updated_by)`,
      body.phone,
      body.email,
      body.address,
      body.hours,
      new Date(),
      me.id,
    );
    return loadStation(db);
  });
};
