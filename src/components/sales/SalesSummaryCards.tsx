import { StatCard } from "@/components/ui/StatCard";
import { formatPeso } from "@/lib/currency";
import type { SalesSummary } from "@/services/types";

export function SalesSummaryCards({ summary }: { summary: SalesSummary }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Sales today"
        value={formatPeso(summary.todayTotal)}
        helper={`${summary.todayCount} transaction(s)`}
        tone="primary"
      />
      <StatCard label="Last 7 days" value={formatPeso(summary.weekTotal)} helper="Gross sales" />
      <StatCard
        label="Outstanding utang"
        value={formatPeso(summary.outstandingCredit)}
        helper="Across all customers"
        tone="warning"
      />
      <StatCard
        label="Pending deliveries"
        value={String(summary.pendingDeliveries)}
        helper="Not yet delivered"
        tone="success"
      />
    </div>
  );
}
