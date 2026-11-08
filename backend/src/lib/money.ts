/**
 * Money is stored as integer centavos so totals never drift from floating-point
 * rounding. The API speaks pesos (as the frontend does); convert at the edges.
 */
export const toCents = (pesos: number): number => Math.round(pesos * 100);

export const toPesos = (cents: number): number => cents / 100;

/** Centavos as pesos for messages people read, e.g. "₱1,250.00". */
export const formatCents = (cents: number): string =>
  `₱${toPesos(cents).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
