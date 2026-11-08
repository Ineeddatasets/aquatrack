import { Link } from "@tanstack/react-router";

import type { Alert } from "@/services/types";

export function AlertBanner({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) return null;
  const critical = alerts.filter((a) => a.severity === "critical").length;

  return (
    <Link
      to="/owner/alerts"
      className="flex items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning/10 px-5 py-3.5 transition-colors hover:bg-warning/15"
    >
      <p className="text-[14px] font-medium text-warning-foreground">
        {alerts.length} active alert{alerts.length > 1 ? "s" : ""}
        {critical > 0 ? ` · ${critical} critical` : ""}: stock or filters need attention.
      </p>
      <span className="shrink-0 text-[14px] font-semibold text-warning-foreground">Review →</span>
    </Link>
  );
}
