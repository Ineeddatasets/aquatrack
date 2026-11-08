import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { OrderDetailsDrawer } from "@/components/deliveries/OrderDetailsDrawer";
import { OrderRefButton } from "@/components/deliveries/OrderRefButton";
import { RouteAssignPanel } from "@/components/deliveries/RouteAssignPanel";
import { DateRangeFilter } from "@/components/sales/DateRangeFilter";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import {
  ClearFilters,
  FilterSelect,
  ListToolbar,
  Pagination,
  SearchField,
} from "@/components/ui/ListControls";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { formatPeso } from "@/lib/currency";
import { formatDateTime, isToday, todayISO } from "@/lib/dates";
import { deliveryStage } from "@/lib/delivery";
import { PERIODS, inRange, isPeriod, periodRange, type Period } from "@/lib/periods";
import { ROLES } from "@/lib/roles";
import { deliveriesApi } from "@/services/deliveriesApi";
import { usersApi } from "@/services/usersApi";
import type { Delivery } from "@/services/types";

const PAGE_SIZE = 15;
const TABS = ["schedule", "delivered", "failed", "cancelled"] as const;
type Tab = (typeof TABS)[number];

/** Narrows today's schedule to a stage of the job. */
const STAGES = [
  { value: "all", label: "All stops" },
  { value: "unassigned", label: "Needs a rider" },
  { value: "assigned", label: "Assigned" },
  { value: "in_transit", label: "On the way" },
  { value: "finished", label: "Finished today" },
] as const;
type Stage = (typeof STAGES)[number]["value"];

const SCHEDULE_SORTS = [
  { value: "route", label: "Route order" },
  { value: "time", label: "Scheduled time" },
  { value: "amount", label: "Highest amount" },
] as const;
const HISTORY_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount", label: "Highest amount" },
] as const;
type Sort = (typeof SCHEDULE_SORTS)[number]["value"] | (typeof HISTORY_SORTS)[number]["value"];

/**
 * Tab, filters and the open order live in the page address, so a refresh or the Back
 * button keeps the owner's place.
 */
type DeliveriesSearch = {
  order?: string;
  tab?: Tab;
  q?: string;
  rider?: string;
  stage?: Stage;
  period?: Period;
  from?: string;
  to?: string;
  sort?: Sort;
  page?: number;
};
/** A change to the address; undefined clears a value. */
type SearchPatch = { [K in keyof DeliveriesSearch]?: DeliveriesSearch[K] | undefined };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;

function validateDeliveriesSearch(raw: Record<string, unknown>): DeliveriesSearch {
  const out: DeliveriesSearch = {};
  const order = text(raw["order"], 64);
  if (order) out.order = order;
  if (TABS.includes(raw["tab"] as Tab) && raw["tab"] !== "schedule") out.tab = raw["tab"] as Tab;
  const q = text(raw["q"], 100);
  if (q) out.q = q;
  const rider = text(raw["rider"], 64);
  if (rider) out.rider = rider;
  if (STAGES.some((s) => s.value === raw["stage"]) && raw["stage"] !== "all") {
    out.stage = raw["stage"] as Stage;
  }
  if (isPeriod(raw["period"]) && raw["period"] !== "all") out.period = raw["period"];
  if (isDay(raw["from"])) out.from = raw["from"];
  if (isDay(raw["to"])) out.to = raw["to"];
  if ([...SCHEDULE_SORTS, ...HISTORY_SORTS].some((s) => s.value === raw["sort"])) {
    out.sort = raw["sort"] as Sort;
  }
  const page = Number(raw["page"]);
  if (Number.isInteger(page) && page > 1) out.page = page;
  return out;
}

export const Route = createFileRoute("/owner/deliveries")({
  validateSearch: validateDeliveriesSearch,
  head: () => ({
    meta: [
      { title: "Deliveries & routes | AquaTrack" },
      {
        name: "description",
        content: "Assign riders, monitor delivery status, and track collections.",
      },
      { property: "og:title", content: "Deliveries & routes | AquaTrack" },
      { property: "og:description", content: "Route assignment and delivery monitoring." },
    ],
  }),
  component: OwnerDeliveriesPage,
});

/** Everything the search box looks through for one stop. */
function haystack(d: Delivery): string {
  return [
    d.reference,
    d.customerName,
    d.address,
    d.landmark ?? "",
    d.phone,
    d.phone.replace(/\D/g, ""),
    d.riderName ?? "",
    d.cancelReason ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

function OwnerDeliveriesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/owner/deliveries" });
  const tab: Tab = search.tab ?? "schedule";
  const onSchedule = tab === "schedule";
  const sort: Sort = search.sort ?? (onSchedule ? "route" : "newest");
  const page = search.page ?? 1;
  const period: Period = search.period ?? "all";
  const stage: Stage = search.stage ?? "all";

  /** Changes filters (back to page 1); keeps the open order and anything not mentioned. */
  const update = (patch: SearchPatch) =>
    void navigate({
      search: (prev) => validateDeliveriesSearch({ ...prev, page: undefined, ...patch }),
      replace: true,
    });
  const openDetails = (d: Delivery) =>
    void navigate({ search: (prev) => validateDeliveriesSearch({ ...prev, order: d.id }) });
  const closeDetails = () =>
    void navigate({
      search: (prev) => validateDeliveriesSearch({ ...prev, order: undefined }),
      replace: true,
    });

  // Live: new customer orders, rider updates and cancellations appear without a reload.
  const deliveries = useApiQuery(() => deliveriesApi.list({ date: todayISO() }), [], {
    live: true,
  });
  // Finished stops, newest first, so past work stays searchable after its day.
  const completed = useApiQuery(
    () => deliveriesApi.list({ status: "delivered,failed,cancelled" }),
    [],
    { live: true },
  );
  const users = useApiQuery(() => usersApi.list());
  const assign = useMutation(deliveriesApi.assign);
  const release = useMutation(deliveriesApi.release);
  const [toast, setToast] = useState<string | null>(null);

  const riders = (users.data ?? []).filter((u) => u.role === "rider" && u.active);
  const today = useMemo(() => deliveries.data ?? [], [deliveries.data]);
  // A cancelled order is no longer part of the day's work.
  const schedule = today.filter((d) => d.status !== "cancelled");
  const finished = useMemo(() => completed.data ?? [], [completed.data]);
  const byTab: Record<Exclude<Tab, "schedule">, Delivery[]> = {
    delivered: finished.filter((d) => d.status === "delivered"),
    failed: finished.filter((d) => d.status === "failed"),
    cancelled: finished.filter((d) => d.status === "cancelled"),
  };
  const unassigned = schedule.filter((d) => deliveryStage(d) === "unassigned").length;
  const deliveredToday = byTab.delivered.filter((d) => isToday(d.updatedAt));
  // Cash counted for today is cash taken today, including part payments on stops
  // still out. Today's schedule and the finished list overlap, so count each stop once.
  const touchedToday = new Map(
    [...schedule, ...finished].filter((d) => isToday(d.updatedAt)).map((d) => [d.id, d]),
  );
  const collectedToday = [...touchedToday.values()].reduce((s, d) => s + d.collected, 0);

  // Riders to filter by: the active ones, plus anyone (now disabled) who has stops here.
  const riderOptions = useMemo(() => {
    const names = new Map(riders.map((r) => [r.id, r.name]));
    for (const d of [...today, ...finished]) {
      if (d.riderId && d.riderName && !names.has(d.riderId)) names.set(d.riderId, d.riderName);
    }
    return [...names].sort((a, b) => a[1].localeCompare(b[1]));
  }, [riders, today, finished]);

  const source = onSchedule ? schedule : byTab[tab];
  const range = periodRange(period, search);
  const { from: rangeFrom, to: rangeTo } = range;
  const visible = useMemo(() => {
    const words = (search.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const rows = source.filter((d) => {
      if (words.length && !words.every((w) => haystack(d).includes(w))) return false;
      if (search.rider === "none" && d.riderId) return false;
      if (search.rider && search.rider !== "none" && d.riderId !== search.rider) return false;
      if (onSchedule && stage !== "all") {
        const s = deliveryStage(d);
        if (stage === "finished" ? s !== "delivered" && s !== "failed" : s !== stage) return false;
      }
      if (
        !onSchedule &&
        period !== "all" &&
        !inRange(d.updatedAt, { from: rangeFrom, to: rangeTo })
      )
        return false;
      return true;
    });
    const by = (key: (d: Delivery) => number | string, dir: 1 | -1) =>
      [...rows].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : 0));
    switch (sort) {
      case "time":
        return by((d) => d.scheduledFor, 1);
      case "amount":
        return by((d) => d.amountDue, -1);
      case "oldest":
        return by((d) => d.updatedAt, 1);
      case "newest":
        return by((d) => d.updatedAt, -1);
      default:
        return rows; // route order, as the server sends it
    }
  }, [source, search.q, search.rider, stage, onSchedule, period, rangeFrom, rangeTo, sort]);

  const pageRows = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const narrowed =
    Boolean(search.q || search.rider) ||
    (onSchedule ? stage !== "all" : period !== "all") ||
    sort !== (onSchedule ? "route" : "newest");
  const loading = onSchedule ? deliveries.loading || users.loading : completed.loading;
  const error = onSchedule ? (deliveries.error ?? users.error) : completed.error;

  const historyColumns: Column<Delivery>[] = [
    {
      key: "ref",
      header: "Order",
      render: (d) => <OrderRefButton delivery={d} onOpen={openDetails} />,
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
    tab === "cancelled"
      ? {
          key: "reason",
          header: "Reason",
          render: (d) =>
            d.cancelReason ? (
              d.cancelReason
            ) : (
              <span className="text-muted-foreground">No reason given</span>
            ),
          hideOnMobile: true,
        }
      : {
          key: "rider",
          header: "Rider",
          render: (d) => d.riderName ?? "Unassigned",
          hideOnMobile: true,
        },
    {
      key: "when",
      header: tab === "cancelled" ? "Cancelled" : "Finished",
      render: (d) => formatDateTime(d.updatedAt),
      hideOnMobile: true,
    },
    tab === "cancelled"
      ? {
          key: "amount",
          header: "Amount",
          align: "right",
          render: (d) => <span className="tabular-nums">{formatPeso(d.amountDue)}</span>,
        }
      : {
          key: "collected",
          header: "Collected",
          align: "right",
          render: (d) => <span className="tabular-nums">{formatPeso(d.collected)}</span>,
        },
    {
      key: "status",
      header: "Status",
      align: "right",
      render: (d) => <StatusBadge status={d.status} />,
    },
  ];

  const counts: Record<Tab, number> = {
    schedule: schedule.length,
    delivered: byTab.delivered.length,
    failed: byTab.failed.length,
    cancelled: byTab.cancelled.length,
  };
  const tabLabel: Record<Tab, string> = {
    schedule: "Schedule",
    delivered: "Delivered",
    failed: "Failed",
    cancelled: "Cancelled",
  };
  const heading: Record<Tab, { title: string; subtitle: string }> = {
    schedule: { title: "Schedule", subtitle: "Assign a rider per stop" },
    delivered: { title: "Delivered", subtitle: "Stops handed over" },
    failed: {
      title: "Failed deliveries",
      subtitle: "Stops a rider couldn't complete. Their stock went back on the shelf.",
    },
    cancelled: {
      title: "Cancelled by customers",
      subtitle: "Cancelled before the rider set off. Their stock went back on the shelf.",
    },
  };
  const empty = narrowed
    ? {
        title: "No stops match these filters",
        description: "Try another search, or clear the filters.",
      }
    : {
        schedule: {
          title: "No deliveries scheduled",
          description: "Delivery orders from customers will appear here.",
        },
        delivered: {
          title: "Nothing delivered yet",
          description: "Stops riders deliver are listed here.",
        },
        failed: {
          title: "No failed deliveries",
          description: "Stops riders mark as failed are listed here.",
        },
        cancelled: {
          title: "No cancelled orders",
          description: "Orders customers cancel before the rider sets off are listed here.",
        },
      }[tab];

  const tabClass = (value: Tab) =>
    `min-h-10 rounded-full px-4 py-1.5 text-[14px] font-semibold whitespace-nowrap transition-colors sm:min-h-0 ${
      tab === value
        ? "bg-secondary text-secondary-foreground"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <AppShell role={ROLES.OWNER} title="Deliveries & routes" subtitle="Today's schedule">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Stops today" value={String(schedule.length)} tone="primary" />
          <StatCard label="Unassigned" value={String(unassigned)} tone="warning" />
          <StatCard
            label="Delivered today"
            value={String(deliveredToday.length)}
            tone="success"
            helper={`${byTab.delivered.length} delivered, ${byTab.failed.length} failed, ${byTab.cancelled.length} cancelled`}
          />
          <StatCard label="Collected today" value={formatPeso(collectedToday)} />
        </div>

        {/* Scrolls sideways on narrow phones rather than squeezing the labels. */}
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div
            className="flex w-fit rounded-full bg-muted p-1"
            role="tablist"
            aria-label="Deliveries"
          >
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() =>
                  // Filters belong to a tab: switching starts that tab fresh.
                  void navigate({
                    search: (prev) => validateDeliveriesSearch({ order: prev.order, tab: t }),
                  })
                }
                className={tabClass(t)}
              >
                {tabLabel[t]} ({counts[t]})
              </button>
            ))}
          </div>
        </div>

        <Card>
          <CardHeader
            title={heading[tab].title}
            subtitle={
              narrowed && !loading
                ? `${visible.length} of ${source.length} ${source.length === 1 ? "stop" : "stops"}`
                : heading[tab].subtitle
            }
          />
          <CardBody className="space-y-4">
            <ListToolbar>
              <SearchField
                label="Search deliveries"
                placeholder={
                  tab === "cancelled"
                    ? "Order no., customer, address or reason"
                    : "Order no., customer, address or phone"
                }
                value={search.q ?? ""}
                onChange={(q) => update({ q: q || undefined })}
              />
              <FilterSelect
                label="Rider"
                value={search.rider ?? ""}
                options={[
                  { value: "", label: "All riders" },
                  ...(onSchedule ? [{ value: "none", label: "No rider yet" }] : []),
                  ...riderOptions.map(([id, name]) => ({ value: id, label: name })),
                ]}
                onChange={(rider) => update({ rider: rider || undefined })}
              />
              {onSchedule ? (
                <FilterSelect
                  label="Stage"
                  value={stage}
                  options={STAGES}
                  onChange={(s) => update({ stage: s })}
                />
              ) : (
                <FilterSelect
                  label="Period"
                  value={period}
                  options={PERIODS}
                  onChange={(p) =>
                    update(
                      p === "custom"
                        ? { period: p, from: range.from || undefined, to: range.to || undefined }
                        : { period: p, from: undefined, to: undefined },
                    )
                  }
                />
              )}
              <FilterSelect
                label="Sort"
                value={sort}
                options={onSchedule ? SCHEDULE_SORTS : HISTORY_SORTS}
                onChange={(s) => update({ sort: s })}
              />
              {narrowed ? (
                <ClearFilters
                  onClear={() =>
                    void navigate({
                      search: (prev) =>
                        validateDeliveriesSearch({ order: prev.order, tab: prev.tab }),
                      replace: true,
                    })
                  }
                />
              ) : null}
            </ListToolbar>

            {!onSchedule && period === "custom" ? (
              <DateRangeFilter
                from={search.from ?? ""}
                to={search.to ?? ""}
                onFrom={(from) => update({ from: from || undefined })}
                onTo={(to) => update({ to: to || undefined })}
              />
            ) : null}

            {onSchedule ? (
              <>
                <RouteAssignPanel
                  onOpen={openDetails}
                  deliveries={deliveries.data ? pageRows : null}
                  riders={riders}
                  loading={loading}
                  error={error}
                  emptyTitle={empty.title}
                  emptyDescription={empty.description}
                  onRetry={() => {
                    void deliveries.refetch();
                    void users.refetch();
                  }}
                  pending={assign.pending || release.pending}
                  onAssign={async (deliveryId, riderId) => {
                    if (!riderId) return;
                    release.reset();
                    const saved = await assign.mutate(deliveryId, riderId);
                    if (saved) {
                      setToast("Rider assigned");
                      void deliveries.refetch();
                    }
                  }}
                  onRelease={async (deliveryId) => {
                    assign.reset();
                    const saved = await release.mutate(deliveryId);
                    if (saved) {
                      setToast(`${saved.reference} is unassigned again`);
                      void deliveries.refetch();
                    }
                  }}
                />
                {assign.error || release.error ? (
                  <p className="text-sm text-destructive" role="alert">
                    {release.error ?? assign.error}
                  </p>
                ) : null}
              </>
            ) : (
              <DataTable
                columns={historyColumns}
                rows={completed.data ? pageRows : null}
                loading={loading}
                error={error}
                onRetry={completed.refetch}
                rowKey={(d) => d.id}
                onRowClick={openDetails}
                emptyTitle={empty.title}
                emptyDescription={empty.description}
              />
            )}

            {!loading && visible.length > 0 ? (
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={visible.length}
                noun={visible.length === 1 ? "stop" : "stops"}
                onPage={(next) =>
                  void navigate({
                    search: (prev) => validateDeliveriesSearch({ ...prev, page: next }),
                  })
                }
              />
            ) : null}
          </CardBody>
        </Card>
      </div>
      <OrderDetailsDrawer
        deliveryId={search.order ?? null}
        // Live from the lists above, so the panel updates as the rider moves.
        delivery={
          today.find((d) => d.id === search.order) ??
          finished.find((d) => d.id === search.order) ??
          null
        }
        onClose={closeDetails}
      />
      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
