import type { FilterUnit } from "@/services/types";

export function FilterLifeBar({ filter }: { filter: FilterUnit }) {
  const pct = Math.min(100, Math.round((filter.litersProcessed / filter.lifespanLiters) * 100));
  const tone = pct >= 92 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-success";

  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold tracking-[-0.01em]">{filter.name}</span>
        <span className="text-[14px] text-muted-foreground tabular-nums">{pct}% used</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-[12px] text-muted-foreground">
        {filter.litersProcessed.toLocaleString()} / {filter.lifespanLiters.toLocaleString()} L
      </p>
    </div>
  );
}
