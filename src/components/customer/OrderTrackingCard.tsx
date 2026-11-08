import { Link } from "@tanstack/react-router";

import { OrderProgress } from "./OrderProgress";
import { ProductImage } from "./ProductImage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPeso } from "@/lib/currency";
import { relativeDay } from "@/lib/dates";
import type { Order } from "@/services/types";

export function OrderTrackingCard({ order }: { order: Order }) {
  const itemCount = order.items.reduce((s, i) => s + i.qty, 0);

  return (
    <Link
      to="/customer/orders/$id"
      params={{ id: order.id }}
      className="surface-card block p-5 transition-colors hover:border-border-strong sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[14px] text-muted-foreground">{relativeDay(order.createdAt)}</p>
          <p className="mt-0.5 text-lg font-semibold tracking-[-0.02em]">{order.reference}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div className="mt-5">
        <OrderProgress status={order.status} />
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex shrink-0 -space-x-2">
            {order.items.slice(0, 3).map((item) => (
              <ProductImage
                key={item.productId}
                product={{ id: item.productId, name: item.name }}
                className="h-9 w-9 rounded-full border-2 border-card bg-surface"
              />
            ))}
          </div>
          <span className="truncate text-[14px] text-muted-foreground">
            {itemCount} item{itemCount === 1 ? "" : "s"}
            {order.etaMinutes && order.status === "out_for_delivery"
              ? `, arriving in about ${order.etaMinutes} min`
              : ""}
          </span>
        </div>
        <span className="text-[16px] font-semibold tabular-nums">{formatPeso(order.total)}</span>
      </div>
    </Link>
  );
}
