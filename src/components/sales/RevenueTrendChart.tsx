import { Download, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { formatPeso, formatPesoCompact } from "@/lib/currency";
import { exportRevenueTrendPdf } from "@/lib/revenue-pdf";
import type { SalesSummary } from "@/services/types";

type RangeKey = "week" | "month" | "year";

const RANGES: { key: RangeKey; label: string; subtitle: string }[] = [
  { key: "week", label: "Week", subtitle: "Daily totals, last 7 days" },
  { key: "month", label: "Month", subtitle: "Monthly totals, last 12 months" },
  { key: "year", label: "Year", subtitle: "Yearly totals, last 5 years" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function tickLabel(range: RangeKey, date: string): string {
  if (range === "week") {
    const [, m, d] = date.split("-");
    return `${Number(m)}/${d}`;
  }
  if (range === "month") {
    const [y, m] = date.split("-");
    return `${MONTHS[Number(m) - 1]} ${y?.slice(2)}`;
  }
  return date;
}

export function RevenueTrendChart({
  summary,
  loading,
  error,
  onRetry,
  title = "Revenue trend",
  defaultRange = "week",
  availableRanges,
}: {
  summary: SalesSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  title?: string;
  defaultRange?: RangeKey;
  availableRanges?: RangeKey[];
}) {
  const ranges = availableRanges ? RANGES.filter((r) => availableRanges.includes(r.key)) : RANGES;
  const [range, setRange] = useState<RangeKey>(defaultRange);
  const [isExporting, setIsExporting] = useState(false);
  const active = ranges.find((r) => r.key === range) ?? ranges[0]!;
  const baseId = useId();

  const series =
    active.key === "week"
      ? summary?.byDay
      : active.key === "month"
        ? summary?.byMonth
        : summary?.byYear;
  const points = series ?? [];
  const max = Math.max(1, ...points.map((p) => p.total));
  const total = points.reduce((s, p) => s + p.total, 0);
  const last = points.at(-1)?.total ?? 0;
  const prev = points.at(-2)?.total ?? 0;
  const change = prev > 0 ? ((last - prev) / prev) * 100 : null;

  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={active.subtitle}

        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                setIsExporting(true);
                try {
                  await exportRevenueTrendPdf({
                    subtitle: active.subtitle,
                    labelFor: (date) => tickLabel(active.key, date),
                    points,
                  });
                } finally {
                  setIsExporting(false);
                }
              }}
              disabled={loading || !!error || points.length === 0 || isExporting}
              title="Export the revenue trend summary as PDF"
              aria-busy={isExporting}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border-strong px-3.5 sm:h-8 text-[14px] font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isExporting ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin"
                    strokeWidth={ICON_STROKE}
                  />
                  <span>Preparing…</span>
                </>
              ) : (
                <>
                  <Download aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} />
                  <span>Export PDF</span>
                </>
              )}
            </button>
            <div className="flex rounded-full bg-muted p-1" role="tablist">
              {ranges.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="tab"
                  aria-selected={range === r.key}
                  onClick={() => setRange(r.key)}
                  className={`min-h-10 rounded-full px-3.5 py-1.5 text-[14px] font-semibold transition-colors sm:min-h-0 ${
                    range === r.key
                      ? "bg-secondary text-secondary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        }
      />
      <CardBody className="space-y-4">
        {loading ? (
          <LoadingState rows={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-display text-[28px] leading-none font-bold tracking-[-0.035em] text-foreground">
                {formatPeso(total)}
              </span>
              <span className="text-[14px] text-muted-foreground">total for this period</span>
              {change !== null ? (
                <span
                  className={`text-xs font-semibold ${
                    change >= 0 ? "text-success" : "text-destructive"
                  }`}
                >
                  {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}% vs previous
                </span>
              ) : null}
            </div>

            <div
              className="flex h-52 items-end gap-1.5 sm:gap-2"
              role="group"
              aria-label={`Revenue trend bar chart. ${active.subtitle}. Use Tab and arrow keys to move between bars.`}
            >
              {points.map((p, i) => {
                const previous = i > 0 ? points[i - 1]!.total : null;
                const delta =
                  previous !== null && previous > 0
                    ? ((p.total - previous) / previous) * 100
                    : null;
                const tooltipId = `${baseId}-tip-${i}`;
                // Tooltips near the ends line up with the chart's edge instead of
                // hanging past it (which made phones scroll sideways).
                const tipPosition =
                  i < 2
                    ? "left-0"
                    : i > points.length - 3
                      ? "right-0"
                      : "left-1/2 -translate-x-1/2";
                // Phones can't fit a label under every bar of a long period; show every few.
                const labelStep = points.length > 7 ? Math.ceil(points.length / 6) : 1;
                const labelOnPhone = i % labelStep === 0;
                const deltaText =
                  delta !== null
                    ? `${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)} percent versus the previous period`
                    : "no previous period to compare";
                return (
                  <div
                    key={p.date}
                    className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <div
                      id={tooltipId}
                      role="tooltip"
                      className={`pointer-events-none absolute bottom-full z-20 mb-1.5 w-max ${tipPosition} rounded-xl border border-border bg-popover px-3 py-2 text-center opacity-0 shadow-raised transition-opacity group-hover:opacity-100 group-focus-within:opacity-100`}
                    >
                      <span className="block text-[12px] font-medium text-muted-foreground">
                        {tickLabel(active.key, p.date)}
                      </span>
                      <span className="block text-sm font-semibold text-popover-foreground">
                        {formatPeso(p.total)}
                      </span>
                      {delta !== null ? (
                        <span
                          className={`block text-[12px] font-semibold ${
                            delta >= 0 ? "text-success" : "text-destructive"
                          }`}
                        >
                          {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}% vs previous
                        </span>
                      ) : (
                        <span className="block text-[12px] text-muted-foreground">
                          No previous period
                        </span>
                      )}
                    </div>
                    {/* Zero-width holders: labels may be wider than their bar without widening the chart. */}
                    <span aria-hidden="true" className="flex w-0 justify-center">
                      <span className="text-[12px] font-medium whitespace-nowrap text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                        {formatPesoCompact(p.total)}
                      </span>
                    </span>
                    <button
                      type="button"
                      data-bar-index={i}
                      aria-describedby={tooltipId}
                      aria-label={`${tickLabel(active.key, p.date)}: ${formatPeso(p.total)}, ${deltaText}`}
                      onKeyDown={(e) => {
                        const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                        if (!dir) return;
                        e.preventDefault();
                        const next =
                          e.currentTarget.parentElement?.parentElement?.querySelector<HTMLButtonElement>(
                            `[data-bar-index="${i + dir}"]`,
                          );
                        next?.focus();
                      }}
                      className="min-h-2 w-full rounded-t-[6px] bg-primary transition-colors group-hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      style={{ height: `${Math.max(2, (p.total / max) * 100)}%` }}
                    />
                    <span aria-hidden="true" className="flex w-0 justify-center">
                      <span
                        className={`text-[12px] whitespace-nowrap text-muted-foreground ${labelOnPhone ? "" : "invisible sm:visible"}`}
                      >
                        {tickLabel(active.key, p.date)}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>

            {/* sr-only on a wrapper: a table ignores the 1px box and would widen the page. */}
            <div className="sr-only">
              <table>
                <caption>{`Revenue trend: ${active.subtitle}`}</caption>
                <thead>
                  <tr>
                    <th scope="col">Period</th>
                    <th scope="col">Total</th>
                    <th scope="col">Change vs previous</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p, i) => {
                    const previous = i > 0 ? points[i - 1]!.total : null;
                    const delta =
                      previous !== null && previous > 0
                        ? ((p.total - previous) / previous) * 100
                        : null;
                    return (
                      <tr key={p.date}>
                        <th scope="row">{tickLabel(active.key, p.date)}</th>
                        <td>{formatPeso(p.total)}</td>
                        <td>
                          {delta !== null
                            ? `${delta >= 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)}%`
                            : "No previous period"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
