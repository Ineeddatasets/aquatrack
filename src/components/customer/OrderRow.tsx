import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

import { ProductImage } from "./ProductImage";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPeso } from "@/lib/currency";
import { formatDate } from "@/lib/dates";
import type { Order } from "@/services/types";

function itemsSummary(order: Order): string {
  const [first, ...rest] = order.items;
  if (!first) return "No items";
  return rest.length > 0 ? `${first.name} and ${rest.length} more` : first.name;
}

/** One order as a tappable row: photo, reference, date and items, total and status. */
export function OrderRow({ order }: { order: Order }) {
  return (
    <Link
      to="/customer/orders/$id"
      params={{ id: order.id }}
      className="group flex items-center gap-4 px-4 py-4 transition-colors duration-200 hover:bg-surface sm:px-5"
    >
      <ProductImage
        product={{
          id: order.items[0]?.productId ?? "",
          name: order.items[0]?.name ?? "Order",
        }}
        className="h-12 w-12 shrink-0 rounded-xl bg-surface"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-semibold tracking-[-0.01em]">{order.reference}</p>
        <p className="mt-0.5 truncate text-[14px] text-muted-foreground">
          {formatDate(order.createdAt)}, {itemsSummary(order)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className="text-[16px] font-semibold tabular-nums">{formatPeso(order.total)}</span>
        <StatusBadge status={order.status} />
      </div>
      <ChevronRight
        className="hidden h-4 w-4 shrink-0 text-subtle-foreground transition-transform duration-200 group-hover:translate-x-0.5 sm:block"
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
    </Link>
  );
}
