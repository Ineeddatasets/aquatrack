import { useApiQuery } from "./useApiQuery";
import { NAV, type NavBadge, type Role } from "@/lib/roles";
import { alertsApi } from "@/services/alertsApi";
import { deliveriesApi } from "@/services/deliveriesApi";

export type BadgeCounts = Partial<Record<NavBadge, number>>;

/**
 * Live counts for the staff navigation, so work that appears in one module is
 * visible from every page: active stock and filter alerts, and customer orders
 * whose delivery stop still has no rider.
 */
export function useNavBadges(role: Role): BadgeCounts {
  const wanted = new Set(NAV[role].map((item) => item.badge));
  const wantsAlerts = wanted.has("alerts");
  const wantsUnassigned = wanted.has("unassigned");

  const alerts = useApiQuery(
    () => (wantsAlerts ? alertsApi.list() : Promise.resolve([])),
    [wantsAlerts],
    { live: true },
  );
  const stops = useApiQuery(
    () => (wantsUnassigned ? deliveriesApi.list({ status: "assigned" }) : Promise.resolve([])),
    [wantsUnassigned],
    { live: true },
  );

  return {
    alerts: alerts.data?.length ?? 0,
    unassigned: (stops.data ?? []).filter((stop) => !stop.riderId).length,
  };
}
