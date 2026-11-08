import type { NavBadge } from "@/lib/roles";

const DESCRIBE: Record<NavBadge, (count: number) => string> = {
  alerts: (n) => `${n} active alert${n === 1 ? "" : "s"}`,
  unassigned: (n) => `${n} stop${n === 1 ? "" : "s"} without a rider`,
};

/** Small live count beside a nav item. Renders nothing at zero. */
export function NavCount({
  kind,
  count,
  className = "",
}: {
  kind: NavBadge;
  count: number;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[12px] leading-none font-semibold tabular-nums ${
        kind === "alerts"
          ? "bg-destructive text-destructive-foreground"
          : "bg-primary text-primary-foreground"
      } ${className}`}
    >
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">, {DESCRIBE[kind](count)}</span>
    </span>
  );
}
