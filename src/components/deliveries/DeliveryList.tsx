import { DeliveryCard } from "./DeliveryCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import type { Delivery } from "@/services/types";

/**
 * A plain list of delivery stops. The rider's page keeps its two lists apart
 * (still to deliver, already finished) and renders one of them at a time.
 */
export function DeliveryList({
  deliveries,
  loading,
  error,
  onRetry,
  emptyTitle = "No stops assigned",
  emptyDescription = "When the manager assigns deliveries, they'll appear here.",
  /** Marks the first stop as the one to do next. Off for finished lists. */
  highlightFirst = false,
}: {
  deliveries: Delivery[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  highlightFirst?: boolean;
}) {
  if (loading) return <LoadingState rows={3} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!deliveries || deliveries.length === 0)
    return <EmptyState title={emptyTitle} description={emptyDescription} />;

  return (
    <div className="space-y-3">
      {deliveries.map((d, i) => (
        <DeliveryCard key={d.id} delivery={d} next={highlightFirst && i === 0} />
      ))}
    </div>
  );
}
