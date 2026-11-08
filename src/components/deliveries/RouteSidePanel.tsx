import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, MapPin, Navigation, Phone, X } from "lucide-react";
import type { ReactNode } from "react";

import { ProductImage } from "@/components/customer/ProductImage";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { deliveryStage } from "@/lib/delivery";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatTime } from "@/lib/dates";
import type { Delivery } from "@/services/types";

const outlineButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border-strong bg-card px-4 text-[15px] font-semibold text-foreground transition-[background-color,transform] duration-200 hover:bg-muted active:scale-[0.98]";

const left = (d: Delivery) => Math.max(0, d.amountDue - d.collected);

/** The stop to do now, with everything needed to get there and hand it over. */
export function NextStopCard({ delivery }: { delivery: Delivery }) {
  const phone = delivery.phone.replace(/\s/g, "");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(delivery.address)}`;
  const itemCount = delivery.items.reduce((s, i) => s + i.qty, 0);
  const utang = delivery.paymentMethod === "utang";

  return (
    <article className="surface-card animate-enter overflow-hidden" aria-label="Next stop">
      <div className="flex items-start gap-4 p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-[17px] font-semibold text-primary-foreground tabular-nums"
        >
          {delivery.sequence}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] font-semibold text-primary">Next stop</p>
            <StatusBadge status={deliveryStage(delivery)} />
          </div>
          <h2 className="font-display mt-1 text-[23px] leading-tight font-semibold tracking-[-0.025em]">
            {delivery.customerName}
          </h2>
          <p className="mt-2 flex items-start gap-2 text-[15px] text-muted-foreground">
            <MapPin
              className="mt-1 h-4 w-4 shrink-0"
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <span>
              {delivery.address}
              {delivery.landmark ? (
                <span className="block text-subtle-foreground">{delivery.landmark}</span>
              ) : null}
            </span>
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-3 border-t border-border bg-surface text-[14px]">
        <Fact label="Items">
          {itemCount} item{itemCount === 1 ? "" : "s"}
        </Fact>
        <Fact label="Payment" className="border-l border-border">
          {PAYMENT_METHOD_LABEL[delivery.paymentMethod]}
        </Fact>
        <Fact label="To collect" className="border-l border-border">
          {utang ? "Nothing" : formatPeso(left(delivery))}
        </Fact>
      </dl>

      <ul className="space-y-1.5 border-t border-border px-5 py-4 text-[15px] sm:px-6">
        {delivery.items.map((i) => (
          <li key={i.productId} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">{i.name}</span>
            <span className="shrink-0 font-semibold tabular-nums">× {i.qty}</span>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 gap-2 border-t border-border p-4 sm:flex sm:px-6">
        <Link
          to="/rider/$deliveryId"
          params={{ deliveryId: delivery.id }}
          className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-secondary px-5 text-[15px] font-semibold text-secondary-foreground transition-[background-color,transform] duration-200 hover:bg-secondary/88 active:scale-[0.98] sm:order-last sm:ml-auto"
        >
          Open stop
          <ArrowRight className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </Link>
        {phone ? (
          <a href={`tel:${phone}`} className={outlineButton}>
            <Phone className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            Call
          </a>
        ) : null}
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className={`${outlineButton} ${phone ? "" : "col-span-2"}`}
        >
          <Navigation className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          Directions
        </a>
      </div>
    </article>
  );
}

function Fact({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-w-0 px-4 py-3 sm:px-6 ${className}`}>
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * Beside the route list: what to load, the money still out, and what's done today.
 * One card with sections, so the column reads as a single summary.
 */
export function RouteSidePanel({
  toDeliver,
  finishedToday,
}: {
  toDeliver: Delivery[];
  finishedToday: Delivery[];
}) {
  return (
    <div className="surface-card animate-enter divide-y divide-border">
      <LoadList stops={toDeliver} />
      <ToCollect stops={toDeliver} />
      <FinishedToday stops={finishedToday.filter((d) => d.status === "delivered")} />
      <FinishedToday stops={finishedToday.filter((d) => d.status === "failed")} failed />
    </div>
  );
}

function PanelSection({
  title,
  meta,
  className = "",
  children,
}: {
  title: string;
  meta?: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold tracking-[-0.015em]">{title}</h2>
        {meta ? (
          <span className="text-[14px] text-muted-foreground tabular-nums">{meta}</span>
        ) : null}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Every product still to hand over, added up, so the rider loads the bike once. */
function LoadList({ stops }: { stops: Delivery[] }) {
  const totals = new Map<string, { productId: string; name: string; qty: number }>();
  for (const stop of stops) {
    for (const item of stop.items) {
      const row = totals.get(item.productId) ?? {
        productId: item.productId,
        name: item.name,
        qty: 0,
      };
      row.qty += item.qty;
      totals.set(item.productId, row);
    }
  }
  const rows = [...totals.values()].sort((a, b) => b.qty - a.qty);
  const total = rows.reduce((sum, r) => sum + r.qty, 0);

  return (
    <PanelSection title="What to load" meta={total > 0 ? `${total} items` : undefined}>
      {rows.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">Nothing left to carry.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.productId} className="flex items-center gap-3">
              <ProductImage
                product={{ id: r.productId, name: r.name }}
                className="h-10 w-10 shrink-0 rounded-lg bg-surface"
              />
              <span className="min-w-0 flex-1 truncate text-[15px]">{r.name}</span>
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[14px] font-semibold tabular-nums">
                × {r.qty}
              </span>
            </li>
          ))}
        </ul>
      )}
    </PanelSection>
  );
}

/** Money still out on the route, split by how each stop pays. */
function ToCollect({ stops }: { stops: Delivery[] }) {
  const sum = (method: Delivery["paymentMethod"]) =>
    stops.filter((d) => d.paymentMethod === method).reduce((s, d) => s + left(d), 0);
  const cash = sum("cash");
  const gcash = sum("gcash_manual");
  const utang = sum("utang");

  return (
    <PanelSection title="To collect" meta={formatPeso(cash + gcash)}>
      <dl className="space-y-2 text-[15px]">
        <Row label="Cash">{formatPeso(cash)}</Row>
        <Row label="GCash">{formatPeso(gcash)}</Row>
      </dl>
      {utang > 0 ? (
        <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-[14px] text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{formatPeso(utang)}</span>{" "}
          goes on utang. Nothing to collect for it.
        </p>
      ) : null}
    </PanelSection>
  );
}

/** Today's finished stops of one outcome. Phones have the Delivered and Failed tabs for this. */
function FinishedToday({ stops, failed = false }: { stops: Delivery[]; failed?: boolean }) {
  const recent = stops.slice(0, 4);
  // A failed list only earns space when something failed.
  if (failed && stops.length === 0) return null;
  return (
    <PanelSection
      title={failed ? "Failed today" : "Delivered today"}
      meta={stops.length > 0 ? String(stops.length) : undefined}
      className="hidden lg:block"
    >
      {recent.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">Stops you deliver today show up here.</p>
      ) : (
        <ul className="space-y-3">
          {recent.map((d) => {
            return (
              <li key={d.id} className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    failed ? "bg-destructive/10 text-destructive" : "bg-success/12 text-success"
                  }`}
                >
                  {failed ? (
                    <X className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <Check className="h-4 w-4" strokeWidth={2} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{d.customerName}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {failed ? "Failed" : "Delivered"} at {formatTime(d.updatedAt)}
                  </p>
                </div>
                <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                  {formatPeso(d.collected)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </PanelSection>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
