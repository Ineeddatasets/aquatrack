import { Link } from "@tanstack/react-router";

import { ProductImage } from "./ProductImage";
import { Reveal } from "@/components/motion/Reveal";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useApiQuery } from "@/hooks/useApiQuery";
import { formatPeso } from "@/lib/currency";
import { inventoryApi } from "@/services/inventoryApi";
import type { Product } from "@/services/types";

function availability(p: Product) {
  if (p.stock <= 0) return { tone: "danger", label: "Out of stock" } as const;
  if (p.stock <= p.lowStockThreshold) return { tone: "warning", label: "Few left" } as const;
  return { tone: "success", label: "Available" } as const;
}

/** Stagger for cards entering together, capped so long lists don't drag. */
const stagger = (index: number) => Math.min(index, 6) * 60;

/**
 * Read-only product list for visitors who aren't signed in: what the station
 * sells and for how much, with a way in to place an order.
 */
export function ProductCatalogue() {
  const {
    data: products,
    loading,
    error,
    refetch,
  } = useApiQuery(() => inventoryApi.listProducts(), [], { live: true });

  if (loading) return <LoadingState rows={3} label="Loading products…" />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const list = products ?? [];

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((p, i) => {
        const status = availability(p);
        return (
          <Reveal
            as="li"
            key={p.id}
            delay={stagger(i)}
            className="surface-card group flex flex-col overflow-hidden transition-[border-color,box-shadow] duration-300 hover:border-border-strong hover:shadow-raised"
          >
            <div className="overflow-hidden bg-surface">
              <ProductImage
                product={p}
                className="block h-44 w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[17px] font-semibold tracking-[-0.02em]">{p.name}</h3>
                <StatusBadge status={status.tone} tone={status.tone} label={status.label} />
              </div>
              <p className="mt-1 text-[14px] text-muted-foreground">{p.unit}</p>
              <p className="font-display mt-auto pt-5 text-2xl font-semibold tracking-[-0.03em] tabular-nums">
                {formatPeso(p.price)}
              </p>
            </div>
          </Reveal>
        );
      })}

      <Reveal
        as="li"
        delay={stagger(list.length)}
        className="brand-panel flex flex-col justify-between gap-8 rounded-2xl p-7"
      >
        <div>
          <h3 className="text-2xl font-semibold tracking-[-0.03em]">Ready to order?</h3>
          <p className="mt-3 max-w-[34ch] text-[16px] leading-relaxed opacity-85">
            Create a free account to order refills for delivery and follow them to your door.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/signup"
            search={{ next: "/" }}
            className="inline-flex h-11 items-center rounded-full bg-primary-foreground px-6 text-[15px] font-semibold text-primary transition-[opacity,transform] duration-200 hover:opacity-90 active:scale-[0.98]"
          >
            Create account
          </Link>
          <Link
            to="/login"
            search={{ next: "/" }}
            className="inline-flex h-11 items-center rounded-full border border-current/30 px-6 text-[15px] font-semibold transition-[background-color,transform] duration-200 hover:bg-current/10 active:scale-[0.98]"
          >
            Sign in
          </Link>
        </div>
      </Reveal>
    </ul>
  );
}
