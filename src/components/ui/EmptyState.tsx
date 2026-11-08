import { Droplet } from "lucide-react";
import type { ReactNode } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border">
        <Droplet className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </div>
      <h3 className="font-display text-[16px] font-semibold tracking-[-0.02em] text-foreground">
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-[14px] text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
