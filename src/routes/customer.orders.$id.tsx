import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, MapPin, Phone, X, type LucideIcon } from "lucide-react";

import { CancelOrderDialog } from "@/components/customer/CancelOrderDialog";
import { CustomerShell } from "@/components/customer/CustomerShell";
import { OrderProgress } from "@/components/customer/OrderProgress";
import { OrderRow } from "@/components/customer/OrderRow";
import { ReceiptView } from "@/components/customer/ReceiptView";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Reveal } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { formatDateTime } from "@/lib/dates";
import { ordersApi } from "@/services/deliveriesApi";
import type { Order } from "@/services/types";

/** Set right after the order is placed, to confirm it and say where to find it again. */
type ReceiptSearch = { placed?: true };

export const Route = createFileRoute("/customer/orders/$id")({
  validateSearch: (search: Record<string, unknown>): ReceiptSearch =>
    search["placed"] === true || search["placed"] === "true" ? { placed: true } : {},
  head: () => ({
    meta: [
      { title: "Order receipt | AquaTrack" },
      { name: "description", content: "Receipt and delivery status for your refill order." },
      { property: "og:title", content: "Order receipt | AquaTrack" },
      { property: "og:description", content: "Itemized peso receipt for your refill order." },
    ],
  }),
  component: OrderDetailPage,
});

function statusMessage(order: Order): string {
  switch (order.status) {
    case "pending":
      return "We've received your order and will start preparing it soon.";
    case "preparing":
      return "Your refills are being prepared for delivery.";
    case "out_for_delivery":
      return order.etaMinutes
        ? `Your rider is on the way, arriving in about ${order.etaMinutes} minutes.`
        : "Your rider is on the way.";
    case "delivered":
      return "Delivered. Thank you for ordering.";
    case "cancelled":
      return order.cancellation
        ? `You cancelled this order on ${formatDateTime(order.cancellation.at)}. Nothing will be delivered or charged.`
        : "This order won't be delivered.";
  }
}

function DetailTile({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-surface p-4">
      <Icon
        className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground"
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="text-[14px] font-medium">{label}</p>
        <p className="mt-0.5 text-[15px] break-words text-muted-foreground">{value}</p>
      </div>
    </div>
  );
}

/** How many of the customer's other orders to list under the receipt before "See all". */
const OTHER_ORDERS_SHOWN = 5;

function OrderDetailPage() {
  const { id } = Route.useParams();
  const { placed } = Route.useSearch();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApiQuery(() => ordersApi.get(id), [id], {
    live: true,
  });
  // Every order this customer has placed, so a receipt never looks like the only one.
  const mine = useApiQuery(() => ordersApi.mine(), [], { live: true });
  const allOrders = mine.data ?? [];
  const others = allOrders.filter((o) => o.id !== id);

  const cancel = useMutation(ordersApi.cancel);
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  return (
    <CustomerShell>
      <Link
        to="/customer/orders"
        className="group animate-enter inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-card px-4 text-[15px] font-semibold text-foreground transition-[background-color,transform] duration-200 hover:bg-muted active:scale-[0.98]"
      >
        <ArrowLeft
          className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5"
          strokeWidth={ICON_STROKE}
          aria-hidden="true"
        />
        All orders
        {allOrders.length > 0 ? (
          <span className="rounded-full bg-muted px-2 py-px text-[13px] text-muted-foreground tabular-nums">
            {allOrders.length}
          </span>
        ) : null}
      </Link>

      {placed && data ? (
        <div
          role="status"
          className="animate-enter mt-6 flex items-start gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 sm:items-center"
        >
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-success sm:mt-0"
            strokeWidth={ICON_STROKE}
            aria-hidden="true"
          />
          <p className="flex-1 text-[15px]">
            <span className="font-semibold">Order {data.reference} placed.</span>{" "}
            <span className="text-muted-foreground">
              It's saved in My orders
              {others.length > 0
                ? ` with your ${others.length} other order${others.length === 1 ? "" : "s"}`
                : ""}
              .
            </span>
          </p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() =>
              void navigate({
                to: "/customer/orders/$id",
                params: { id },
                search: {},
                replace: true,
              })
            }
            className="-m-1 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-success/15 hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="mt-6">
        {loading ? (
          <LoadingState rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !data ? (
          <EmptyState title="Order not found" description="This order may have been removed." />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
            <section className="surface-card animate-enter p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] text-muted-foreground">
                    Placed {formatDateTime(data.createdAt)}
                  </p>
                  <h1 className="display-section mt-1 text-[clamp(1.75rem,4vw,2.5rem)]">
                    {data.reference}
                  </h1>
                </div>
                {/* Keyed by status so a live update gives the badge a soft change. */}
                <span key={data.status} className="animate-fade">
                  <StatusBadge status={data.status} />
                </span>
              </div>

              <div className="mt-8">
                <OrderProgress status={data.status} />
              </div>
              <p
                key={data.status}
                className="animate-fade mt-6 text-[16px] leading-relaxed text-muted-foreground"
              >
                {statusMessage(data)}
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <DetailTile icon={MapPin} label="Deliver to" value={data.address} />
                <DetailTile
                  icon={Phone}
                  label="Contact number"
                  value={data.contactPhone || "Not provided"}
                />
              </div>

              {/* Only while the server says it's still allowed: before the rider sets off. */}
              {data.canCancel ? (
                <div className="mt-8 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[15px] text-muted-foreground">
                    Changed your mind? You can cancel until your rider sets off.
                  </p>
                  <Button
                    variant="outline"
                    className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/5"
                    onClick={() => {
                      cancel.reset();
                      setConfirming(true);
                    }}
                  >
                    Cancel order
                  </Button>
                </div>
              ) : data.status === "out_for_delivery" ? (
                <p className="mt-8 border-t border-border pt-6 text-[15px] text-muted-foreground">
                  Your rider is already on the way. To change this order, call the station.
                </p>
              ) : null}
            </section>

            <div className="animate-enter [--enter-delay:120ms]">
              <ReceiptView order={data} />
            </div>
          </div>
        )}
      </div>

      {data ? (
        <CancelOrderDialog
          open={confirming}
          reference={data.reference}
          pending={cancel.pending}
          error={cancel.error}
          onClose={() => setConfirming(false)}
          onConfirm={async (reason) => {
            const updated = await cancel.mutate(data.id, reason);
            if (updated) {
              setConfirming(false);
              setToast(`${updated.reference} cancelled`);
              void refetch();
              void mine.refetch();
            }
          }}
        />
      ) : null}
      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}

      {data && others.length > 0 ? (
        <section className="mt-14" aria-labelledby="other-orders">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="other-orders" className="text-xl font-semibold tracking-[-0.025em]">
              Your other orders
            </h2>
            {others.length > OTHER_ORDERS_SHOWN ? (
              <Link
                to="/customer/orders"
                className="text-[15px] font-semibold text-primary hover:underline"
              >
                See all {allOrders.length}
              </Link>
            ) : null}
          </div>
          <ul className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
            {others.slice(0, OTHER_ORDERS_SHOWN).map((order, i) => (
              <Reveal
                as="li"
                key={order.id}
                delay={Math.min(i, 6) * 60}
                className="border-b border-border last:border-0"
              >
                <OrderRow order={order} />
              </Reveal>
            ))}
          </ul>
        </section>
      ) : null}
    </CustomerShell>
  );
}
