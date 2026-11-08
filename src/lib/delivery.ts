import type { Delivery } from "@/services/types";

/**
 * What to show as a stop's status. The API keeps a stop's progress ("assigned"
 * is its first step) apart from who has it (`riderId`), so a brand-new stop is
 * "assigned" with no rider yet. Shown as "Unassigned" until a rider is picked.
 */
export function deliveryStage(d: Pick<Delivery, "status" | "riderId">): string {
  const open = d.status === "assigned" || d.status === "in_transit";
  return open && !d.riderId ? "unassigned" : d.status;
}
