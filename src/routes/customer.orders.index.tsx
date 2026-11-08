import { createFileRoute, Link } from "@tanstack/react-router";

import { CustomerShell } from "@/components/customer/CustomerShell";
import { OrderRow } from "@/components/customer/OrderRow";
import { OrderTrackingCard } from "@/components/customer/OrderTrackingCard";
import { Reveal } from "@/components/motion/Reveal";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { useApiQuery } from "@/hooks/useApiQuery";
import { ordersApi } from "@/services/deliveriesApi";
import type { Order } from "@/services/types";

export const Route = createFileRoute("/customer/orders/")({
  head: () => ({
    meta: [
      { title: "My orders | AquaTrack" },
      { name: "description", content: "Track your water refill orders and view receipts." },
      { property: "og:title", content: "My orders | AquaTrack" },
      { property: "og:description", content: "Delivery status and receipts for your refills." },
    ],
  }),
  component: MyOrdersPage,
});

const inkLink =
  "inline-flex items-center justify-center rounded-full bg-secondary font-semibold tracking-[-0.01em] text-secondary-foreground transition-[background-color,transform] duration-200 hover:bg-secondary/88 active:scale-[0.98]";

const isFinished = (o: Order) => o.status === "delivered" || o.status === "cancelled";

/** Stagger for rows entering together, capped so long lists don't drag. */
const stagger = (index: number) => Math.min(index, 6) * 60;

function MyOrdersPage() {
  const { data, loading, error, refetch } = useApiQuery(() => ordersApi.mine(), [], {
    live: true,
  });
  const orders = data ?? [];
  const active = orders.filter((o) => !isFinished(o));
  const past = orders.filter(isFinished);
  const delivered = past.filter((o) => o.status === "delivered").length;

  const summary =
    active.length > 0
      ? `${active.length} on the way, ${delivered} delivered so far.`
      : delivered > 0
        ? `All caught up. ${delivered} delivered so far.`
        : "Status and receipts for every refill you order.";

  return (
    <CustomerShell>
      <div className="animate-enter flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="display-section text-[clamp(2.25rem,5vw,3.25rem)]">My orders</h1>
          {!loading && !error ? (
            <p className="animate-fade mt-3 text-[16px] text-muted-foreground">{summary}</p>
          ) : null}
        </div>
        <Link to="/" hash="order" className={`${inkLink} h-11 px-6 text-[15px]`}>
          Order a refill
        </Link>
      </div>

      {loading ? (
        <div className="mt-10">
          <LoadingState rows={3} />
        </div>
      ) : error ? (
        <div className="mt-10">
          <ErrorState message={error} onRetry={refetch} />
        </div>
      ) : orders.length === 0 ? (
        <div className="animate-enter mt-10 grid overflow-hidden rounded-2xl border border-border bg-card [--enter-delay:80ms] md:grid-cols-2">
          <img
            src="/products/p1.jpg"
            alt="Rows of blue water gallons"
            className="h-52 w-full bg-muted object-cover md:h-full"
          />
          <div className="p-8 sm:p-10">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">No orders yet</h2>
            <p className="mt-3 max-w-[40ch] text-[16px] leading-relaxed text-muted-foreground">
              Your refills will show up here with live status and a receipt you can print.
            </p>
            <Link to="/" hash="order" className={`${inkLink} mt-8 h-11 px-6 text-[15px]`}>
              Order your first refill
            </Link>
          </div>
        </div>
      ) : (
        <>
          {active.length > 0 ? (
            <section className="mt-10">
              <h2 className="text-xl font-semibold tracking-[-0.025em]">On the way</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {active.map((order, i) => (
                  <Reveal key={order.id} delay={stagger(i)}>
                    <OrderTrackingCard order={order} />
                  </Reveal>
                ))}
              </div>
            </section>
          ) : null}

          {past.length > 0 ? (
            <section className="mt-12">
              <h2 className="text-xl font-semibold tracking-[-0.025em]">Past orders</h2>
              <ul className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
                {past.map((order, i) => (
                  <Reveal
                    as="li"
                    key={order.id}
                    delay={stagger(i)}
                    className="border-b border-border last:border-0"
                  >
                    <OrderRow order={order} />
                  </Reveal>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </CustomerShell>
  );
}
