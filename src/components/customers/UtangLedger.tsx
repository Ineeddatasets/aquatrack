import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { formatPeso } from "@/lib/currency";
import { formatDateTime } from "@/lib/dates";
import type { CreditEntry } from "@/services/types";

export function UtangLedger({
  entries,
  loading,
  error,
  onRetry,
}: {
  entries: CreditEntry[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) return <LoadingState rows={3} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!entries || entries.length === 0)
    return (
      <EmptyState title="No credit activity" description="Charges and payments will list here." />
    );

  return (
    <ol className="space-y-2.5">
      {[...entries]
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((e) => (
          <li
            key={e.id}
            className="flex items-start justify-between gap-3 border-b border-border pb-3 last:border-0"
          >
            <div>
              <p className="text-sm font-medium">
                {e.type === "charge" ? "Charge" : "Payment"}: {e.note}
              </p>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {formatDateTime(e.createdAt)}
              </p>
            </div>
            <div className="text-right">
              <p
                className={`text-sm font-semibold tabular-nums ${e.type === "charge" ? "text-destructive" : "text-success"}`}
              >
                {e.type === "charge" ? "+" : "−"}
                {formatPeso(e.amount)}
              </p>
              <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums">
                Bal. {formatPeso(e.balanceAfter)}
              </p>
            </div>
          </li>
        ))}
    </ol>
  );
}
