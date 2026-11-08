import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { useState, type ReactNode } from "react";

import { useAuth } from "@/auth/useAuth";
import { MobileShell } from "@/components/layout/MobileShell";
import { DeliveryList } from "@/components/deliveries/DeliveryList";
import { NextStopCard, RouteSidePanel } from "@/components/deliveries/RouteSidePanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { useApiQuery } from "@/hooks/useApiQuery";
import { formatPeso } from "@/lib/currency";
import { isToday, todayISO } from "@/lib/dates";
import { ROLES } from "@/lib/roles";
import { deliveriesApi } from "@/services/deliveriesApi";

export const Route = createFileRoute("/rider/")({
  head: () => ({
    meta: [
      { title: "My route today | AquaTrack" },
      { name: "description", content: "Assigned deliveries, status updates, and cash collected." },
      { property: "og:title", content: "My route today | AquaTrack" },
      {
        property: "og:description",
        content: "Rider route list with delivery status and payments.",
      },
    ],
  }),
  component: RiderRoutePage,
});

type Tab = "todo" | "done" | "failed";

function RiderRoutePage() {
  const { user } = useAuth();
  const riderId = user?.id ?? "";
  const [tab, setTab] = useState<Tab>("todo");

  // Today's run sheet: stops for today plus anything still open from earlier days.
  const route = useApiQuery(() => deliveriesApi.list({ riderId, date: todayISO() }), [riderId], {
    live: true,
  });
  // Everything this rider has finished, newest first, whatever day it was for.
  const history = useApiQuery(
    () => deliveriesApi.list({ riderId, status: "delivered,failed" }),
    [riderId],
    { live: true },
  );

  const toDeliver = (route.data ?? []).filter(
    (d) => d.status === "assigned" || d.status === "in_transit",
  );
  const [next, ...later] = toDeliver;
  const finished = history.data ?? [];
  const delivered = finished.filter((d) => d.status === "delivered");
  const failed = finished.filter((d) => d.status === "failed");
  const finishedToday = finished.filter((d) => isToday(d.updatedAt));
  const deliveredToday = finishedToday.filter((d) => d.status === "delivered").length;
  // Money counted for today is money moved today: a stop last touched on an
  // earlier day keeps its cash on that day, even if it's still open.
  const collected = [...toDeliver, ...finishedToday]
    .filter((d) => isToday(d.updatedAt))
    .reduce((sum, d) => sum + d.collected, 0);
  const toCollect = toDeliver
    .filter((d) => d.paymentMethod !== "utang")
    .reduce((sum, d) => sum + Math.max(0, d.amountDue - d.collected), 0);
  const todaysWork = toDeliver.length + deliveredToday;

  return (
    <MobileShell
      role={ROLES.RIDER}
      wide
      eyebrow={format(new Date(), "EEEE, MMMM d")}
      title="My route"
      action={
        <RouteSummary
          delivered={deliveredToday}
          total={todaysWork}
          stats={[
            { label: "Stops left", value: String(toDeliver.length) },
            { label: "Delivered today", value: String(deliveredToday) },
            { label: "Collected today", value: formatPeso(collected) },
            { label: "Still to collect", value: formatPeso(toCollect) },
          ]}
        />
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-4">
          <div
            className="flex gap-1 rounded-full bg-muted p-1 sm:w-fit"
            role="tablist"
            aria-label="My stops"
          >
            <TabButton active={tab === "todo"} onClick={() => setTab("todo")}>
              To deliver <Count>{toDeliver.length}</Count>
            </TabButton>
            <TabButton active={tab === "done"} onClick={() => setTab("done")}>
              Delivered <Count>{delivered.length}</Count>
            </TabButton>
            <TabButton active={tab === "failed"} onClick={() => setTab("failed")}>
              Failed <Count>{failed.length}</Count>
            </TabButton>
          </div>

          {tab === "todo" ? (
            route.loading ? (
              <LoadingState rows={3} />
            ) : route.error ? (
              <ErrorState message={route.error} onRetry={route.refetch} />
            ) : !next ? (
              <EmptyState
                title="All stops done"
                description="Nothing left on today's route. Nice work."
              />
            ) : (
              <>
                <NextStopCard delivery={next} />
                {later.length > 0 ? (
                  <section className="space-y-3 pt-2" aria-label="Later stops">
                    <h2 className="text-[15px] font-semibold text-muted-foreground">
                      After that, {later.length} more
                    </h2>
                    <DeliveryList
                      deliveries={later}
                      loading={false}
                      error={null}
                      onRetry={route.refetch}
                    />
                  </section>
                ) : null}
              </>
            )
          ) : tab === "done" ? (
            <DeliveryList
              deliveries={delivered}
              loading={history.loading}
              error={history.error}
              onRetry={history.refetch}
              emptyTitle="Nothing delivered yet"
              emptyDescription="Stops you deliver show up here, newest first."
            />
          ) : (
            <DeliveryList
              deliveries={failed}
              loading={history.loading}
              error={history.error}
              onRetry={history.refetch}
              emptyTitle="No failed deliveries"
              emptyDescription="Stops you mark as failed show up here, newest first."
            />
          )}
        </div>

        <aside className="lg:sticky lg:top-24" aria-label="Route summary">
          <RouteSidePanel toDeliver={toDeliver} finishedToday={finishedToday} />
        </aside>
      </div>
    </MobileShell>
  );
}

/** Progress for the day and the four numbers a rider checks most. */
function RouteSummary({
  delivered,
  total,
  stats,
}: {
  delivered: number;
  total: number;
  stats: { label: string; value: string }[];
}) {
  // One segment per stop reads better than a bar, until the route gets long.
  const segmented = total > 0 && total <= 16;
  const cellBorder = [
    "",
    "border-l",
    "border-t lg:border-t-0 lg:border-l",
    "border-l border-t lg:border-t-0",
  ];

  return (
    <section className="surface-card animate-enter overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 pt-5 sm:px-6">
        <p className="text-[15px] font-semibold">Today's progress</p>
        <p className="text-[15px] text-muted-foreground tabular-nums">
          <span className="font-semibold text-foreground">{delivered}</span> of {total} delivered
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Stops delivered today"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={delivered}
        className="flex gap-1.5 px-5 pt-3 sm:px-6"
      >
        {segmented ? (
          Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                i < delivered ? "bg-success" : "bg-border-strong/60"
              }`}
            />
          ))
        ) : (
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border-strong/60">
            <span
              className="block h-full rounded-full bg-success"
              style={{ width: `${total > 0 ? (delivered / total) * 100 : 0}%` }}
            />
          </span>
        )}
      </div>
      <dl className="mt-5 grid grid-cols-2 border-t border-border lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={`border-border px-5 py-4 sm:px-6 ${cellBorder[i] ?? ""}`}>
            <dt className="text-[14px] text-muted-foreground">{s.label}</dt>
            <dd className="font-display mt-1 text-[24px] leading-tight font-semibold tracking-[-0.03em] tabular-nums sm:text-[28px]">
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[14px] font-semibold whitespace-nowrap sm:gap-2 sm:px-5 sm:text-[15px] transition-[background-color,color,box-shadow] duration-200 sm:flex-none ${
        active
          ? "bg-card text-foreground shadow-card"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Count({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-foreground/8 px-1.5 py-px text-[13px] tabular-nums sm:px-2">
      {children}
    </span>
  );
}
