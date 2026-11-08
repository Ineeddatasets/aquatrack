import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, MapPin, X } from "lucide-react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { deliveryStage } from "@/lib/delivery";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import type { Delivery } from "@/services/types";

/** Mobile rider card: big tap target, stop number, address and money up front. */
export function DeliveryCard({ delivery, next = false }: { delivery: Delivery; next?: boolean }) {
  const done = delivery.status === "delivered";
  const failed = delivery.status === "failed";
  const itemCount = delivery.items.reduce((s, i) => s + i.qty, 0);
  const remaining = Math.max(0, delivery.amountDue - delivery.collected);

  const marker = done
    ? "bg-success/12 text-success"
    : failed
      ? "bg-destructive/10 text-destructive"
      : next
        ? "bg-primary text-primary-foreground"
        : "bg-muted text-foreground";

  return (
    <Link
      to="/rider/$deliveryId"
      params={{ deliveryId: delivery.id }}
      className={`surface-card flex items-start gap-4 p-4 transition-[border-color,transform] hover:border-border-strong active:scale-[0.99] sm:p-5 ${
        next ? "border-primary/40 ring-1 ring-primary/30" : ""
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold tabular-nums ${marker}`}
      >
        {done ? (
          <Check className="h-5 w-5" strokeWidth={2} />
        ) : failed ? (
          <X className="h-5 w-5" strokeWidth={2} />
        ) : (
          delivery.sequence
        )}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {next ? <p className="text-[13px] font-semibold text-primary">Next stop</p> : null}
            <p className="truncate text-[16px] font-semibold tracking-[-0.01em]">
              <span className="sr-only">Stop {delivery.sequence}: </span>
              {delivery.customerName}
            </p>
          </div>
          <StatusBadge status={deliveryStage(delivery)} />
        </div>

        <p className="mt-1.5 flex items-start gap-1.5 text-[14px] text-muted-foreground">
          <MapPin
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            strokeWidth={ICON_STROKE}
            aria-hidden="true"
          />
          <span className="min-w-0">
            {delivery.address}
            {delivery.landmark ? (
              <span className="block text-subtle-foreground">{delivery.landmark}</span>
            ) : null}
          </span>
        </p>

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-[14px]">
          <span className="truncate text-muted-foreground">
            {itemCount} item{itemCount === 1 ? "" : "s"},{" "}
            {PAYMENT_METHOD_LABEL[delivery.paymentMethod]}
          </span>
          <span className="shrink-0 font-semibold tabular-nums">
            {!done && remaining < delivery.amountDue
              ? `${formatPeso(remaining)} left`
              : formatPeso(delivery.amountDue)}
          </span>
        </div>
      </div>

      <ChevronRight
        className="mt-3 h-4 w-4 shrink-0 text-subtle-foreground"
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
    </Link>
  );
}
