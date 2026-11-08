import { z } from "zod";

import { PAYMENT_METHODS } from "../../../src/lib/constants.ts";
import { badRequest } from "../lib/http.ts";
import { isLocalDay } from "../lib/time.ts";

export const PaymentMethodSchema = z.enum(PAYMENT_METHODS, {
  errorMap: () => ({ message: "Choose a payment method." }),
});

/** Requested line items; prices are looked up server-side, never accepted. */
export const itemLines = (emptyMessage: string) =>
  z
    .array(
      z.object({
        productId: z.string().min(1, "Choose a product."),
        qty: z
          .number({ invalid_type_error: "Enter a quantity." })
          .int("Quantities must be whole numbers.")
          .min(1, "Quantities must be at least 1.")
          .max(10_000, "Quantity is too large."),
      }),
    )
    .min(1, emptyMessage)
    .max(100, "Too many items in one transaction.");

/** A Philippine mobile or landline number, written however the customer likes (spaces, dashes, +63). */
export const PhoneSchema = z
  .string({ required_error: "Enter a contact number, e.g. 0917 555 0104." })
  .trim()
  .max(40, "That contact number is too long.")
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 10 && digits <= 13;
  }, "Enter a contact number, e.g. 0917 555 0104.");

/** A "YYYY-MM-DD" query parameter, or null when absent. */
export function localDayQuery(value: string | null, name: string): string | null {
  if (!value) return null;
  if (!isLocalDay(value)) throw badRequest(`${name} must be a date like 2026-09-14.`);
  return value;
}
