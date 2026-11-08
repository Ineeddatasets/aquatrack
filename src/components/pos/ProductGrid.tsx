import { ProductImage } from "@/components/customer/ProductImage";
import { formatPeso } from "@/lib/currency";
import type { Product } from "@/services/types";

export function ProductGrid({
  products,
  onAdd,
  inCart = {},
}: {
  products: Product[];
  onAdd: (product: Product) => void;
  /** Quantity of each product already in the sale, keyed by product id. */
  inCart?: Record<string, number>;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
      {products.map((p) => {
        const out = p.stock <= 0;
        const low = !out && p.stock <= p.lowStockThreshold;
        const qty = inCart[p.id] ?? 0;
        return (
          <button
            key={p.id}
            type="button"
            disabled={out}
            onClick={() => onAdd(p)}
            aria-label={`Add ${p.name}, ${formatPeso(p.price)}${qty > 0 ? `, ${qty} in sale` : ""}`}
            className={`relative flex flex-col overflow-hidden rounded-2xl border bg-card text-left transition-[border-color,box-shadow,transform] hover:border-border-strong hover:shadow-raised active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:shadow-none disabled:active:scale-100 ${
              qty > 0 ? "border-primary ring-1 ring-primary" : "border-border"
            }`}
          >
            <ProductImage product={p} className="block h-24 w-full bg-surface sm:h-28" />
            {qty > 0 ? (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-2 text-[14px] font-semibold text-primary-foreground tabular-nums shadow-card"
              >
                {qty}
              </span>
            ) : null}
            <span className="flex flex-1 flex-col p-3.5">
              <span className="line-clamp-2 text-[15px] leading-snug font-semibold tracking-[-0.01em]">
                {p.name}
              </span>
              <span className="mt-0.5 text-[13px] text-muted-foreground">{p.unit}</span>
              <span className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-0.5 pt-3">
                <span className="font-display text-lg font-semibold tracking-[-0.02em] tabular-nums">
                  {formatPeso(p.price)}
                </span>
                <span
                  className={`text-[12px] font-medium whitespace-nowrap tabular-nums ${
                    out
                      ? "text-destructive"
                      : low
                        ? "text-warning-foreground"
                        : "text-muted-foreground"
                  }`}
                >
                  {out ? "Out of stock" : `${p.stock} left`}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
