import { format, isToday as isTodayDate, parseISO } from "date-fns";

export function toDate(value: string | Date): Date {
  return typeof value === "string" ? parseISO(value) : value;
}

export function formatDateTime(value: string | Date): string {
  return format(toDate(value), "MMM d, yyyy h:mm a");
}

export function formatDate(value: string | Date): string {
  return format(toDate(value), "MMM d, yyyy");
}

export function formatTime(value: string | Date): string {
  return format(toDate(value), "h:mm a");
}

/** True when the timestamp falls on today's date here. */
export function isToday(value: string | Date): boolean {
  return isTodayDate(toDate(value));
}

export function relativeDay(value: string | Date): string {
  const d = toDate(value);
  return isTodayDate(d) ? `Today, ${formatTime(d)}` : formatDateTime(d);
}

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}
