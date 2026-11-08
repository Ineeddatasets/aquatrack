import { STATUS_LABEL } from "@/lib/constants";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  info: "border-info/25 bg-info/8 text-info",
  success: "border-success/25 bg-success/8 text-success",
  warning: "border-warning/35 bg-warning/12 text-warning-foreground",
  danger: "border-destructive/25 bg-destructive/8 text-destructive",
};

const STATUS_TONE: Record<string, Tone> = {
  pending: "warning",
  preparing: "info",
  out_for_delivery: "info",
  in_transit: "info",
  // Waiting on the owner to pick a rider: needs action.
  unassigned: "warning",
  assigned: "neutral",
  delivered: "success",
  paid: "success",
  ok: "success",
  cancelled: "danger",
  failed: "danger",
  unpaid: "danger",
  critical: "danger",
  low: "warning",
  partial: "warning",
};

export function StatusBadge({
  status,
  tone,
  label,
}: {
  status: string;
  tone?: Tone;
  label?: string;
}) {
  const resolved = tone ?? STATUS_TONE[status] ?? "neutral";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[12px] font-semibold tracking-[-0.005em] whitespace-nowrap ${TONES[resolved]}`}
    >
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  );
}
