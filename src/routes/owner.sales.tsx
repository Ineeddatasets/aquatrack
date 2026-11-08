import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AppShell } from "@/components/layout/AppShell";
import { DateRangeFilter } from "@/components/sales/DateRangeFilter";
import { RevenueTrendChart } from "@/components/sales/RevenueTrendChart";
import { SalesSummaryCards } from "@/components/sales/SalesSummaryCards";
import { SalesTable } from "@/components/sales/SalesTable";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  ClearFilters,
  FilterSelect,
  ListToolbar,
  Pagination,
  SearchField,
} from "@/components/ui/ListControls";
import { LoadingState } from "@/components/ui/LoadingState";
import { useApiQuery } from "@/hooks/useApiQuery";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { PERIODS, isPeriod, periodRange, type Period } from "@/lib/periods";
import { ROLES } from "@/lib/roles";
import { salesApi } from "@/services/salesApi";
import type { Sale, SaleSort } from "@/services/types";

const PAGE_SIZE = 20;
const DEFAULT_PERIOD: Period = "30d";
const SORTS: readonly { value: SaleSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "highest", label: "Highest total" },
  { value: "lowest", label: "Lowest total" },
];

/**
 * The Transactions filters live in the page address, so a refresh or the Back button
 * keeps them, and a filtered view can be bookmarked.
 */
type SalesSearch = {
  period?: Period;
  from?: string;
  to?: string;
  q?: string;
  pay?: PaymentMethod;
  channel?: Sale["channel"];
  sort?: SaleSort;
  page?: number;
};

/** A change to the filters; undefined clears one. */
type SearchPatch = { [K in keyof SalesSearch]?: SalesSearch[K] | undefined };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function validateSalesSearch(raw: Record<string, unknown>): SalesSearch {
  const out: SalesSearch = {};
  if (isPeriod(raw["period"])) out.period = raw["period"];
  if (isDay(raw["from"])) out.from = raw["from"];
  if (isDay(raw["to"])) out.to = raw["to"];
  if (typeof raw["q"] === "string" && raw["q"].trim()) out.q = raw["q"].trim().slice(0, 100);
  if (PAYMENT_METHODS.includes(raw["pay"] as PaymentMethod)) out.pay = raw["pay"] as PaymentMethod;
  if (raw["channel"] === "walk_in" || raw["channel"] === "delivery") out.channel = raw["channel"];
  if (SORTS.some((o) => o.value === raw["sort"])) out.sort = raw["sort"] as SaleSort;
  const page = Number(raw["page"]);
  if (Number.isInteger(page) && page > 1) out.page = page;
  return out;
}

export const Route = createFileRoute("/owner/sales")({
  validateSearch: validateSalesSearch,
  head: () => ({
    meta: [
      { title: "Sales reports | AquaTrack" },
      {
        name: "description",
        content: "Sales by date range, payment mix, and daily totals in pesos.",
      },
      { property: "og:title", content: "Sales reports | AquaTrack" },
      { property: "og:description", content: "Date-ranged sales reporting for the station." },
    ],
  }),
  component: OwnerSalesPage,
});

function OwnerSalesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/owner/sales" });
  const period = search.period ?? DEFAULT_PERIOD;
  const sort = search.sort ?? "newest";
  const page = search.page ?? 1;
  const range = periodRange(period, search);
  const narrowed =
    Boolean(search.q || search.pay || search.channel) ||
    period !== DEFAULT_PERIOD ||
    sort !== "newest";

  /** Changes filters. Anything that narrows or reorders the list starts again at page 1. */
  const update = (patch: SearchPatch) =>
    void navigate({
      search: (prev) => validateSalesSearch({ ...prev, page: undefined, ...patch }),
      replace: true,
    });

  const sales = useApiQuery(
    () =>
      salesApi.page({
        ...(range.from ? { from: range.from } : {}),
        ...(range.to ? { to: range.to } : {}),
        ...(search.q ? { q: search.q } : {}),
        ...(search.pay ? { method: search.pay } : {}),
        ...(search.channel ? { channel: search.channel } : {}),
        sort,
        page,
        size: PAGE_SIZE,
      }),
    [range.from, range.to, search.q, search.pay, search.channel, sort, page],
    { live: true },
  );
  const result = sales.data;
  const summary = useApiQuery(() => salesApi.summary(), [], { live: true });

  const maxDay = Math.max(1, ...(summary.data?.byDay ?? []).map((d) => d.total));

  return (
    <AppShell role={ROLES.OWNER} title="Sales reports" subtitle="Revenue and payment mix">
      <div className="space-y-4">
        {summary.loading ? (
          <LoadingState rows={2} />
        ) : summary.error ? (
          <ErrorState message={summary.error} onRetry={summary.refetch} />
        ) : summary.data ? (
          <SalesSummaryCards summary={summary.data} />
        ) : null}

        <Card>
          <CardHeader title="Daily totals" subtitle="Last 7 days" />
          <CardBody>
            {summary.data ? (
              <div className="flex h-40 items-end gap-2">
                {summary.data.byDay.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[12px] text-muted-foreground">{formatPeso(d.total)}</span>
                    <span
                      className="w-full rounded-t-md bg-primary"
                      style={{ height: `${(d.total / maxDay) * 100}%` }}
                    />
                    <span className="text-[12px] text-muted-foreground">{d.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <LoadingState rows={2} />
            )}
          </CardBody>
        </Card>
        <RevenueTrendChart
          title="Monthly & yearly sales report"
          defaultRange="month"
          availableRanges={["month", "year"]}
          summary={summary.data}
          loading={summary.loading}
          error={summary.error}
          onRetry={summary.refetch}
        />

        <Card>
          <CardHeader
            title="Transactions"
            subtitle={
              result
                ? `${result.total.toLocaleString()} ${result.total === 1 ? "sale" : "sales"}, ${formatPeso(result.amount)} in total`
                : "Search, filter and sort every sale"
            }
          />
          <CardBody className="space-y-4">
            <ListToolbar>
              <SearchField
                label="Search sales"
                placeholder="Receipt no., customer or cashier"
                value={search.q ?? ""}
                onChange={(q) => update({ q: q || undefined })}
              />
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
              <FilterSelect
                label="Payment method"
                value={search.pay ?? ""}
                options={[
                  { value: "", label: "All payments" },
                  ...PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] })),
                ]}
                onChange={(pay) => update({ pay: (pay || undefined) as PaymentMethod | undefined })}
              />
              <FilterSelect
                label="Channel"
                value={search.channel ?? ""}
                options={[
                  { value: "", label: "Walk-in and delivery" },
                  { value: "walk_in", label: "Walk-in only" },
                  { value: "delivery", label: "Delivery only" },
                ]}
                onChange={(channel) =>
                  update({ channel: (channel || undefined) as Sale["channel"] | undefined })
                }
              />
              <FilterSelect
                label="Sort"
                value={sort}
                options={SORTS}
                onChange={(s) => update({ sort: s })}
              />
              {narrowed ? (
                <ClearFilters onClear={() => void navigate({ search: {}, replace: true })} />
              ) : null}
            </ListToolbar>

            {period === "custom" ? (
              <DateRangeFilter
                from={search.from ?? ""}
                to={search.to ?? ""}
                onFrom={(from) => update({ from: from || undefined })}
                onTo={(to) => update({ to: to || undefined })}
              />
            ) : null}

            {/* The current page stays on screen, dimmed, while the next one loads. */}
            <div
              aria-busy={sales.loading}
              className={`transition-opacity duration-200 ${sales.loading && result ? "opacity-60" : ""}`}
            >
              <SalesTable
                sales={result?.rows ?? null}
                loading={sales.loading && !result}
                error={sales.error}
                onRetry={sales.refetch}
                emptyTitle={narrowed ? "No sales match these filters" : "No sales in this period"}
                emptyDescription={
                  narrowed ? "Try a wider period, or clear the filters." : "Try a wider period."
                }
              />
            </div>

            {result && result.total > 0 ? (
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={result.total}
                noun={result.total === 1 ? "sale" : "sales"}
                onPage={(next) =>
                  void navigate({
                    search: (prev) => validateSalesSearch({ ...prev, page: next }),
                  })
                }
              />
            ) : null}
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}
