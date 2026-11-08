/**
 * Receipt printing for POS sales and customer delivery orders.
 *
 * Builds an 80mm thermal-roll sheet (the common receipt-printer width) and
 * hands it to the browser print dialog, where it can also be saved as PDF.
 * Kept as HTML rather than a generated PDF so the ₱ glyph and Philippine
 * number formatting survive — embedded PDF base fonts cannot render U+20B1.
 */
import { PAYMENT_METHOD_LABEL, STATUS_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatDateTime } from "@/lib/dates";
import { escapeHtml as esc, printHtmlDocument } from "@/lib/print";
import type { Order, Sale, SaleItem } from "@/services/types";

const STATION_NAME = "AquaTrack Refilling Station";

/** A line printed under the totals block, e.g. "Change  ₱20.00". */
type MetaLine = { label: string; value: string; strong?: boolean };

type ReceiptDoc = {
  /** Shown under the station name, e.g. "AQ-10231". */
  reference: string;
  createdAt: string;
  items: SaleItem[];
  total: number;
  /** Totals rows rendered after the TOTAL line. */
  meta: MetaLine[];
  /** Centred lines printed at the foot, above "Salamat po!". */
  footNotes: string[];
  /** Browser tab / PDF filename hint. */
  title: string;
};

function itemRows(items: SaleItem[]): string {
  if (items.length === 0) {
    return `<tr><td colspan="2" class="empty">No items on this receipt.</td></tr>`;
  }
  return items
    .map(
      (i) => `<tr>
        <td class="desc">${esc(i.name)}<span>${i.qty} × ${esc(formatPeso(i.price))}</span></td>
        <td class="amt">${esc(formatPeso(i.qty * i.price))}</td>
      </tr>`,
    )
    .join("");
}

export function buildReceiptHtml(doc: ReceiptDoc): string {
  const metaRows = doc.meta
    .map(
      (m) =>
        `<div class="row${m.strong ? " strong" : ""}"><span>${esc(m.label)}</span><span>${esc(m.value)}</span></div>`,
    )
    .join("");

  const notes = doc.footNotes.map((n) => `<p class="note">${esc(n)}</p>`).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(doc.title)}</title>
<style>
  /* 80mm thermal roll; height grows with content. */
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    width: 72mm;
    font-family: "SFMono-Regular", "DejaVu Sans Mono", Menlo, Consolas, monospace;
    font-size: 11px;
    line-height: 1.45;
    color: #000;
  }
  header { text-align: center; }
  .station { font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
  .ref { margin-top: 3px; font-weight: 700; }
  .when { color: #333; }
  hr { border: 0; border-top: 1px dashed #000; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 2px 0; vertical-align: top; }
  td.desc { padding-right: 6px; }
  td.desc span { display: block; color: #333; font-size: 10px; }
  td.amt { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  td.empty { text-align: center; color: #333; padding: 8px 0; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .row span:last-child { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .row.strong { font-size: 13px; font-weight: 700; }
  .note { margin: 3px 0 0; text-align: center; color: #333; font-size: 10px; }
  .thanks { margin: 10px 0 0; text-align: center; font-weight: 700; }
</style>
</head>
<body>
  <header>
    <div class="station">${esc(STATION_NAME)}</div>
    <div class="ref">${esc(doc.reference)}</div>
    <div class="when">${esc(formatDateTime(doc.createdAt))}</div>
  </header>

  <hr />
  <table><tbody>${itemRows(doc.items)}</tbody></table>
  <hr />

  <div class="row strong"><span>TOTAL</span><span>${esc(formatPeso(doc.total))}</span></div>
  ${metaRows}

  ${notes}
  <p class="thanks">Salamat po!</p>
</body>
</html>`;
}

/** Walk-in POS sale — includes tendered amount, change, cashier. */
export function buildSaleReceiptHtml(sale: Sale): string {
  return buildReceiptHtml({
    reference: sale.reference,
    createdAt: sale.createdAt,
    items: sale.items,
    total: sale.total,
    title: `Receipt ${sale.reference} | AquaTrack`,
    meta: [
      {
        label: `Paid (${PAYMENT_METHOD_LABEL[sale.paymentMethod]})`,
        value: formatPeso(sale.amountPaid),
      },
      { label: "Change", value: formatPeso(Math.max(0, sale.amountPaid - sale.total)) },
    ],
    footNotes: [`Customer: ${sale.customerName}`, `Cashier: ${sale.cashierName}`],
  });
}

/** Customer delivery order — includes payment state and delivery address. */
export function buildOrderReceiptHtml(order: Order): string {
  return buildReceiptHtml({
    reference: order.reference,
    createdAt: order.createdAt,
    items: order.items,
    total: order.total,
    title: `Receipt ${order.reference} | AquaTrack`,
    meta: [
      { label: "Payment", value: PAYMENT_METHOD_LABEL[order.paymentMethod] },
      { label: "Status", value: order.paid ? "Paid" : "Unpaid" },
    ],
    footNotes: [
      `Order status: ${STATUS_LABEL[order.status] ?? order.status}`,
      `Customer: ${order.customerName}`,
      `Deliver to: ${order.address}`,
    ],
  });
}

export function printSaleReceipt(sale: Sale): Promise<void> {
  return printHtmlDocument(buildSaleReceiptHtml(sale));
}

export function printOrderReceipt(order: Order): Promise<void> {
  return printHtmlDocument(buildOrderReceiptHtml(order));
}
