import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { relativeDay } from "@/lib/dates";
import type { Alert } from "@/services/types";

export function AlertList({
  alerts,
  loading,
  error,
  onRetry,
  onAcknowledge,
}: {
  alerts: Alert[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onAcknowledge?: (id: string) => void;
}) {
  if (loading) return <LoadingState rows={3} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!alerts || alerts.length === 0)
    return (
      <EmptyState title="All clear" description="No low stock or filter warnings right now." />
    );

  return (
    <ul className="space-y-2.5">
      {alerts.map((a) => (
        <li
          key={a.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusBadge status={a.severity} />
              <span className="text-[12px] text-muted-foreground">
                {a.kind === "filter" ? "Filter" : "Inventory"} · {relativeDay(a.createdAt)}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold tracking-[-0.01em]">{a.title}</p>
            <p className="mt-0.5 text-[14px] text-muted-foreground">{a.detail}</p>
          </div>
          {onAcknowledge ? (
            <Button variant="outline" size="sm" onClick={() => onAcknowledge(a.id)}>
              Acknowledge
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
