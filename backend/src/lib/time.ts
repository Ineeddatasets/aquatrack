/**
 * Station-local calendar helpers. Timestamps are stored as UTC ISO strings; the
 * station's time zone decides which calendar day, month or year they belong to.
 */

export const nowIso = (): string => new Date().toISOString();

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Intl formatters are expensive to build, and a sales report formats thousands of timestamps. */
function formatter(key: string, create: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  let cached = formatters.get(key);
  if (!cached) {
    cached = create();
    formatters.set(key, cached);
  }
  return cached;
}

/** "YYYY-MM-DD" for an instant, in the given zone. */
export function localDate(instant: Date | string, timeZone: string): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return formatter(
    `date:${timeZone}`,
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
  ).format(date);
}

/** Offset of the zone from UTC at an instant, in minutes (Manila: +480). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = formatter(
    `parts:${timeZone}`,
    () =>
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
  ).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((asUtc - instant.getTime()) / 60000);
}

/** UTC instant at which a local calendar day ("YYYY-MM-DD") begins. */
export function startOfLocalDay(day: string, timeZone: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const guess = new Date(Date.UTC(y, m - 1, d));
  // Two passes settle zones whose offset differs across the guessed instant.
  let start = new Date(guess.getTime() - offsetMinutes(guess, timeZone) * 60000);
  start = new Date(guess.getTime() - offsetMinutes(start, timeZone) * 60000);
  return start;
}

/** Half-open UTC range [start, end) covering local days `from`..`to` inclusive. */
export function localDayRange(
  from: string,
  to: string,
  timeZone: string,
): { start: string; end: string } {
  return {
    start: startOfLocalDay(from, timeZone).toISOString(),
    end: startOfLocalDay(shiftDay(to, -1), timeZone).toISOString(),
  };
}

/** Local day `n` days before `day`. */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}

export const isLocalDay = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);
