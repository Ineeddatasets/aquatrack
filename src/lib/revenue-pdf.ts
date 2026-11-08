/**
 * Revenue trend PDF export.
 *
 * Builds a print-ready HTML document in a hidden iframe and triggers the
 * browser print dialog, where the sheet can be saved as PDF. This keeps the
 * ₱ glyph and Philippine number formatting intact (embedded PDF base fonts
 * cannot render U+20B1).
 */
import { formatPeso } from "@/lib/currency";
import { escapeHtml, printHtmlDocument } from "@/lib/print";

export type RevenuePoint = { date: string; total: number };

export type RevenuePdfOptions = {
  /** e.g. "Daily totals, last 7 days" */
  subtitle: string;
  /** Human label per point, e.g. "8/21" */
  labelFor: (date: string) => string;
  points: RevenuePoint[];
  stationName?: string;
};

function pct(current: number, previous: number | null): string {
  if (previous === null || previous <= 0) return "-";
  const delta = ((current - previous) / previous) * 100;
  const dir = delta >= 0 ? "▲" : "▼";
  return `${dir} ${Math.abs(delta).toFixed(1)}%`;
}

const esc = escapeHtml;

export function buildRevenueReportHtml({
  subtitle,
  labelFor,
  points,
  stationName = "AquaTrack Water Refilling Station",
}: RevenuePdfOptions): string {
  const total = points.reduce((s, p) => s + p.total, 0);
  const max = Math.max(1, ...points.map((p) => p.total));
  const last = points.at(-1)?.total ?? 0;
  const prev = points.length > 1 ? (points.at(-2)?.total ?? 0) : null;
  const periodChange = pct(last, prev);
  const average = points.length ? total / points.length : 0;
  const best = points.reduce<RevenuePoint | null>(
    (b, p) => (b === null || p.total > b.total ? p : b),
    null,
  );
  const generated = new Date().toLocaleString("en-PH", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const rows = points
    .map((p, i) => {
      const previous = i > 0 ? points[i - 1]!.total : null;
      const change = pct(p.total, previous);
      const up = change.startsWith("▲");
      const width = Math.max(2, (p.total / max) * 100);
      return `<tr>
        <td class="period">${esc(labelFor(p.date))}</td>
        <td class="bar"><span style="width:${width.toFixed(1)}%"></span></td>
        <td class="num">${esc(formatPeso(p.total))}</td>
        <td class="num ${change === "-" ? "flat" : up ? "up" : "down"}">${esc(change)}</td>
      </tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>AquaTrack | Revenue trend (${esc(subtitle)})</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #0f172a; margin: 0; }
  header { border-bottom: 2px solid #0284c7; padding-bottom: 10px; margin-bottom: 18px; }
  h1 { font-size: 19px; margin: 0 0 2px; }
  .sub { font-size: 11px; color: #55657a; }
  .station { font-size: 11px; color: #0284c7; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
  .kpis { display: flex; gap: 10px; margin-bottom: 18px; }
  .kpi { flex: 1; border: 1px solid #dbe3ec; border-radius: 8px; padding: 9px 11px; }
  .kpi span { display: block; font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: #55657a; }
  .kpi strong { font-size: 13px; display: block; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: #55657a; border-bottom: 1px solid #dbe3ec; padding: 6px 8px; }
  td { padding: 6px 8px; border-bottom: 1px solid #eef2f7; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  td.period { font-weight: 600; white-space: nowrap; }
  td.bar { width: 40%; }
  td.bar span { display: block; height: 8px; min-width: 3px; border-radius: 4px; background: #0284c7; border: 1px solid #0284c7; }
  .up { color: #15803d; } .down { color: #b91c1c; } .flat { color: #55657a; }
  tfoot td { font-weight: 700; border-top: 1.5px solid #0f172a; border-bottom: none; }
  footer { margin-top: 20px; font-size: 9px; color: #7a8798; }
</style>
</head>
<body>
  <header>
    <div class="station">${esc(stationName)}</div>
    <h1>Revenue trend summary</h1>
    <div class="sub">${esc(subtitle)} · Generated ${esc(generated)}</div>
  </header>

  <div class="kpis">
    <div class="kpi"><span>Period total</span><strong>${esc(formatPeso(total))}</strong></div>
    <div class="kpi"><span>Average / period</span><strong>${esc(formatPeso(average))}</strong></div>
    <div class="kpi"><span>Best period</span><strong>${best ? esc(`${labelFor(best.date)}: ${formatPeso(best.total)}`) : "-"}</strong></div>
    <div class="kpi"><span>Latest vs previous</span><strong>${esc(periodChange)}</strong></div>
  </div>

  <table>
    <thead>
      <tr><th>Period</th><th>Share</th><th class="num">Total</th><th class="num">Change vs previous</th></tr>
    </thead>
    <tbody>${rows || `<tr><td colspan="4">No sales recorded for this period.</td></tr>`}</tbody>
    <tfoot>
      <tr><td>Total</td><td></td><td class="num">${esc(formatPeso(total))}</td><td class="num"></td></tr>
    </tfoot>
  </table>

  <footer>AquaTrack · Owner/Manager report. Amounts in Philippine peso (₱), inclusive of all recorded sales channels.</footer>
</body>
</html>`;
}

/** Opens the print dialog for the revenue report so it can be saved as PDF. */
export function exportRevenueTrendPdf(options: RevenuePdfOptions): Promise<void> {
  return printHtmlDocument(buildRevenueReportHtml(options));
}
