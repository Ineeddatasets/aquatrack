import {
  Ban,
  Check,
  CircleX,
  Navigation,
  PackageCheck,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { RIDER_SETTABLE_STATUS, STATUS_LABEL, type DeliveryStatus } from "@/lib/constants";

const FLOW: DeliveryStatus[] = ["assigned", "in_transit", "delivered"];

const ICONS: Record<DeliveryStatus, LucideIcon> = {
  assigned: UserCheck,
  in_transit: Navigation,
  delivered: PackageCheck,
  failed: CircleX,
  cancelled: Ban,
};

export function StatusStepper({
  status,
  onChange,
  pending,
}: {
  status: DeliveryStatus;
  onChange: (next: DeliveryStatus) => void;
  pending?: boolean;
}) {
  const index = FLOW.indexOf(status);

  // The customer cancelled: nothing left for the rider to do here.
  if (status === "cancelled") {
    return (
      <p className="rounded-lg border border-border-strong bg-muted px-4 py-3 text-[15px] font-medium text-foreground">
        The customer cancelled this order. Nothing to deliver or collect.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {status === "failed" ? (
        <p className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive">
          This delivery is marked as failed.
        </p>
      ) : (
        <ol className="grid grid-cols-3 gap-2" aria-label="Delivery progress">
          {FLOW.map((s, i) => (
            <li key={s} aria-current={i === index ? "step" : undefined}>
              <span
                className={`block h-1.5 rounded-full ${i <= index ? "bg-primary" : "bg-muted"}`}
              />
              <span
                className={`mt-2 block text-[13px] leading-tight ${
                  i <= index ? "font-semibold text-foreground" : "text-muted-foreground"
                }`}
              >
                {STATUS_LABEL[s]}
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="grid grid-cols-2 gap-2">
        {RIDER_SETTABLE_STATUS.map((s) => {
          const current = s === status;
          const Icon = current ? Check : ICONS[s];
          const tone = current
            ? "border-transparent bg-secondary text-secondary-foreground"
            : s === "failed"
              ? "border-destructive/30 bg-card text-destructive hover:bg-destructive/5"
              : "border-border-strong bg-card text-foreground hover:bg-muted";
          return (
            <button
              key={s}
              type="button"
              disabled={pending || current}
              aria-pressed={current}
              onClick={() => onChange(s)}
              className={`inline-flex h-12 items-center justify-center gap-2 rounded-full border px-3 text-[15px] font-semibold transition-[background-color,border-color,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${tone} ${
                pending && !current ? "opacity-50" : ""
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              {STATUS_LABEL[s]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
