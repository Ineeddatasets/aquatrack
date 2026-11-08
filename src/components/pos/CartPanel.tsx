import { X } from "lucide-react";

import { ProductImage } from "@/components/customer/ProductImage";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { EmptyState } from "@/components/ui/EmptyState";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { formatPeso } from "@/lib/currency";

export type CartLine = { productId: string; name: string; price: number; qty: number };

export function CartPanel({
  lines,
  stockOf,
  onQty,
  onRemove,
}: {
  lines: CartLine[];
  /** Stock on hand per product id; caps what can be typed in. */
  stockOf: Record<string, number>;
  /** Sets a line's quantity (1 or more; the X removes a line). */
  onQty: (productId: string, qty: number) => void;
  onRemove: (productId: string) => void;
}) {
  if (lines.length === 0)
    return <EmptyState title="Cart is empty" description="Tap a product to start the sale." />;

  return (
    <ul className="divide-y divide-border">
      {lines.map((l) => (
        // Phones: name and remove on top, quantity and line total below. One row from sm up.
        <li
          key={l.productId}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0 sm:flex-nowrap"
        >
          <ProductImage
            product={{ id: l.productId, name: l.name }}
            className="h-11 w-11 shrink-0 rounded-xl bg-surface"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{l.name}</p>
            <p className="text-[13px] text-muted-foreground tabular-nums">
              {formatPeso(l.price)} each
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRemove(l.productId)}
            aria-label={`Remove ${l.name}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-subtle-foreground transition-colors hover:bg-destructive/10 hover:text-destructive sm:order-last sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
          <div className="flex w-full items-center justify-between gap-3 pl-14 sm:w-auto sm:pl-0">
            <QuantityInput
              size="sm"
              label={l.name}
              value={l.qty}
              min={1}
              // A line already over the stock (stock dropped meanwhile) can still be lowered.
              max={Math.max(stockOf[l.productId] ?? l.qty, 1)}
              onChange={(qty) => onQty(l.productId, qty)}
            />
            <span className="text-right text-[15px] font-semibold tabular-nums sm:w-20">
              {formatPeso(l.qty * l.price)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
