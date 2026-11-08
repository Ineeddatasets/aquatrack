/** Philippine peso formatting helpers. */

export function formatPeso(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  return `₱${safe.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Compact peso for KPI tiles, e.g. ₱12.4k */
export function formatPesoCompact(value: number): string {
  if (Math.abs(value) >= 1000) return `₱${(value / 1000).toFixed(1)}k`;
  return formatPeso(value);
}
