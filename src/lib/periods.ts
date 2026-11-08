import { format, startOfMonth, subDays } from "date-fns";

/** Quick date ranges for long lists. "custom" uses the from/to the owner picks. */
export const PERIODS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom dates" },
] as const;

export type Period = (typeof PERIODS)[number]["value"];

export const isPeriod = (value: unknown): value is Period => PERIODS.some((p) => p.value === value);

const day = (date: Date) => format(date, "yyyy-MM-dd");

/**
 * The first and last day a period covers, as yyyy-MM-dd in the station's local time.
 * Empty strings mean "no limit" on that side.
 */
export function periodRange(
  period: Period,
  custom: { from?: string | undefined; to?: string | undefined } = {},
  now = new Date(),
): { from: string; to: string } {
  switch (period) {
    case "today":
      return { from: day(now), to: day(now) };
    case "7d":
      return { from: day(subDays(now, 6)), to: day(now) };
    case "30d":
      return { from: day(subDays(now, 29)), to: day(now) };
    case "month":
      return { from: day(startOfMonth(now)), to: day(now) };
    case "all":
      return { from: "", to: "" };
    case "custom":
      return { from: custom.from ?? "", to: custom.to ?? "" };
  }
}

/** Whether a timestamp falls inside a range from periodRange. */
export function inRange(iso: string, range: { from: string; to: string }): boolean {
  const d = day(new Date(iso));
  return (!range.from || d >= range.from) && (!range.to || d <= range.to);
}
