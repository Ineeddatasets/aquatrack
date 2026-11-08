import { Lock } from "lucide-react";
import { useState } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { OrderRefButton } from "./OrderRefButton";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPeso } from "@/lib/currency";
import { formatTime } from "@/lib/dates";
import { deliveryStage } from "@/lib/delivery";
import type { Delivery, User } from "@/services/types";

export function RouteAssignPanel({
  deliveries,
  riders,
  loading,
  error,
  onRetry,
  onAssign,
  onRelease,
  onOpen,
  pending,
  emptyTitle = "No deliveries scheduled",
  emptyDescription = "Delivery orders from customers will appear here.",
}: {
  deliveries: Delivery[] | null;
  riders: User[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Resolves once the assignment is saved (or has failed and reported its error). */
  onAssign: (deliveryId: string, riderId: string) => Promise<void> | void;
  /** Takes a stop off its rider's route, back to Unassigned. */
  onRelease: (deliveryId: string) => Promise<void> | void;
  /** Shows a stop's full order details. */
  onOpen: (delivery: Delivery) => void;
  pending: boolean;
  /** Shown when there are no rows, e.g. because filters hide them all. */
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  // Assigning is final, so a pick from the list is confirmed before it's saved.
  const [confirming, setConfirming] = useState<{ delivery: Delivery; rider: User } | null>(null);
  const [releasing, setReleasing] = useState<Delivery | null>(null);

  const columns: Column<Delivery>[] = [
    {
      key: "ref",
      header: "Order",
      render: (d) => <OrderRefButton delivery={d} onOpen={onOpen} />,
    },
    {
      key: "customer",
      header: "Customer",
      render: (d) => (
        <span>
          {d.customerName}
          <span className="block text-xs text-muted-foreground">{d.address}</span>
        </span>
      ),
    },
    {
      key: "time",
      header: "Scheduled",
      render: (d) => formatTime(d.scheduledFor),
      hideOnMobile: true,
    },
    { key: "amount", header: "Amount", render: (d) => formatPeso(d.amountDue), align: "right" },
    {
      key: "status",
      header: "Status",
      render: (d) => <StatusBadge status={deliveryStage(d)} />,
      align: "right",
    },
    {
      key: "rider",
      header: "Rider",
      align: "right",
      render: (d) => {
        // Locked once set. If a rider can't do their run, disabling them in Users
        // hands their open stops back here.
        if (d.riderId) {
          // Cash taken on the stop is this rider's to hand in, so it stays with them.
          const blocked = d.collected > 0;
          return (
            <div className="flex flex-col items-end gap-1.5">
              <span
                className="inline-flex items-center gap-2 font-medium whitespace-nowrap"
                title="A rider can't be changed once assigned. Release the stop to choose again."
              >
                {d.riderName ?? "Assigned"}
                <Lock
                  className="h-3.5 w-3.5 text-subtle-foreground"
                  strokeWidth={ICON_STROKE}
                  aria-label="Locked"
                />
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={pending || blocked}
                title={
                  blocked
                    ? `${d.riderName ?? "The rider"} already collected payment on this stop`
                    : undefined
                }
                aria-label={`Release ${d.reference} from ${d.riderName ?? "its rider"}`}
                onClick={() => setReleasing(d)}
              >
                Release
              </Button>
            </div>
          );
        }
        if (deliveryStage(d) !== "unassigned") {
          return <span className="text-muted-foreground">No rider</span>;
        }
        return (
          <Select
            aria-label={`Assign a rider to ${d.reference}`}
            value=""
            disabled={pending || riders.length === 0}
            onChange={(e) => {
              const rider = riders.find((r) => r.id === e.target.value);
              if (rider) setConfirming({ delivery: d, rider });
            }}
            className="ml-auto min-w-[9.5rem] max-w-[11rem]"
          >
            <option value="">Choose a rider</option>
            {riders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        );
      },
    },
  ];

  return (
    <>
      <ConfirmDialog
        open={confirming !== null}
        title={`Assign ${confirming?.delivery.reference ?? "this stop"}?`}
        message={
          confirming
            ? `${confirming.rider.name} will deliver to ${confirming.delivery.customerName}. Once assigned, the rider can't be changed.`
            : ""
        }
        confirmLabel={confirming ? `Assign ${confirming.rider.name.split(" ")[0]}` : "Assign"}
        pending={pending}
        onClose={() => setConfirming(null)}
        onConfirm={async () => {
          if (!confirming) return;
          await onAssign(confirming.delivery.id, confirming.rider.id);
          setConfirming(null);
        }}
      />
      <ConfirmDialog
        open={releasing !== null}
        title={`Release ${releasing?.reference ?? "this stop"}?`}
        message={
          releasing
            ? `It comes off ${releasing.riderName ?? "the rider"}'s route and goes back to Unassigned, so you can assign another rider.${releasing.status === "in_transit" ? ` ${releasing.riderName?.split(" ")[0] ?? "The rider"} has already set off with it, so make sure the water comes back to the station.` : ""}`
            : ""
        }
        confirmLabel="Release stop"
        pending={pending}
        onClose={() => setReleasing(null)}
        onConfirm={async () => {
          if (!releasing) return;
          await onRelease(releasing.id);
          setReleasing(null);
        }}
      />
      <DataTable
        columns={columns}
        rows={deliveries}
        loading={loading}
        error={error}
        onRetry={onRetry}
        rowKey={(d) => d.id}
        onRowClick={onOpen}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
      />
      {riders.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No active riders yet. Add one in Users.{" "}
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Refresh
          </Button>
        </p>
      ) : null}
    </>
  );
}
