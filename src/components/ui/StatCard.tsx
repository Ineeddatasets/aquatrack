import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  helper,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  helper?: string;
  tone?: "default" | "primary" | "warning" | "danger" | "success";
  icon?: ReactNode;
}) {
  const tones: Record<string, string> = {
    default: "bg-card",
    primary: "brand-panel border-transparent",
    warning: "border-warning/30 bg-warning/8",
    danger: "border-destructive/25 bg-destructive/6",
    success: "border-success/25 bg-success/6",
  };
  const isBrand = tone === "primary";
  return (
    <div className={`surface-card p-5 ${tones[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[14px] font-medium ${isBrand ? "opacity-80" : "text-muted-foreground"}`}
        >
          {label}
        </span>
        <span className={isBrand ? "opacity-80" : "text-subtle-foreground"}>{icon}</span>
      </div>
      <p className="font-display mt-3 text-[28px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
        {value}
      </p>
      {helper ? (
        <p className={`mt-2 text-[14px] ${isBrand ? "opacity-80" : "text-muted-foreground"}`}>
          {helper}
        </p>
      ) : null}
    </div>
  );
}
