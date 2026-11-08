import { Check, MapPin, Phone, StickyNote, Truck, UserRound, X } from "lucide-react";
import type { ReactNode } from "react";

import { ProductImage } from "@/components/customer/ProductImage";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Drawer } from "@/components/ui/Drawer";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useApiQuery } from "@/hooks/useApiQuery";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatDateTime, relativeDay } from "@/lib/dates";
import { deliveryStage } from "@/lib/delivery";
import { customersApi } from "@/services/customersApi";
import { deliveriesApi, ordersApi } from "@/services/deliveriesApi";
import type { Delivery } from "@/services/types";

/**
 * Everything about one order, for the owner: who and where, what's in it, the
 * money, and where the delivery stands. Opened from the Deliveries page.
 *
 * `delivery` is the row the owner clicked, already live-updated by the page; when
 * it isn't on screen (a link opened later, say) the stop is loaded by id instead.
 */
export function OrderDetailsDrawer({
  deliveryId,
  delivery: fromList,
  onClose,
}: {
  deliveryId: string | null;
  delivery: Delivery | null;
  onClose: () => void;
}) {
  const open = deliveryId !== null;
  const loaded = useApiQuery(
    () => (deliveryId && !fromList ? deliveriesApi.get(deliveryId) : Promise.resolve(null)),
    [deliveryId, fromList === null],
    { live: true },
  );
  const delivery = fromList ?? loaded.data;

  // The order adds when it was placed and whether it's paid; the customer, any utang.
  const orderId = delivery?.orderId;
  const order = useApiQuery(
    () => (orderId ? ordersApi.get(orderId) : Promise.resolve(null)),
    [orderId],
    { live: true },
  );
  const customerId = order.data?.customerId;
  const customer = useApiQuery(
    () => (customerId ? customersApi.get(customerId) : Promise.resolve(null)),
    [customerId],
    { live: true },
  );

  const stage = delivery ? deliveryStage(delivery) : null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={delivery?.reference ?? "Order details"}
      badge={stage ? <StatusBadge status={stage} /> : null}
      subtitle={order.data ? `Placed ${formatDateTime(order.data.createdAt)}` : undefined}
      footer={
        delivery?.phone ? (
          <a
            href={`tel:${delivery.phone.replace(/\s/g, "")}`}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-secondary px-5 text-[15px] font-semibold text-secondary-foreground transition-[background-color,transform] hover:bg-secondary/88 active:scale-[0.98]"
          >
            <Phone className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            Call {delivery.customerName.split(" ")[0]}
          </a>
        ) : undefined
      }
    >
      {!delivery ? (
        loaded.error ? (
          <ErrorState message={loaded.error} onRetry={loaded.refetch} />
        ) : (
          <LoadingState rows={4} />
        )
      ) : (
        <div className="space-y-7">
          <Section title="Customer">
            <p className="text-[17px] font-semibold tracking-[-0.01em]">{delivery.customerName}</p>
            <ul className="mt-3 space-y-2.5 text-[15px]">
              <Line icon={Phone}>
                {delivery.phone ? (
                  <a
                    href={`tel:${delivery.phone.replace(/\s/g, "")}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {delivery.phone}
                  </a>
                ) : (
                  <span className="text-muted-foreground">No number given</span>
                )}
              </Line>
              <Line icon={MapPin}>{delivery.address}</Line>
              {delivery.landmark ? (
                <Line icon={StickyNote}>
                  <span className="text-muted-foreground">Notes: </span>
                  {delivery.landmark}
                </Line>
              ) : null}
            </ul>
            {customer.data && customer.data.creditBalance > 0 ? (
              <p className="mt-3 rounded-lg bg-warning/12 px-3 py-2 text-[14px] text-warning-foreground">
                Owes{" "}
                <span className="font-semibold">{formatPeso(customer.data.creditBalance)}</span> on
                utang
                {customer.data.creditLimit > 0
                  ? ` (limit ${formatPeso(customer.data.creditLimit)})`
                  : ""}
                .
              </p>
            ) : null}
          </Section>

          <Section title={`Items (${delivery.items.reduce((s, i) => s + i.qty, 0)})`}>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {delivery.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3 px-3 py-3">
                  <ProductImage
                    product={{ id: item.productId, name: item.name }}
                    className="h-11 w-11 shrink-0 rounded-lg bg-surface"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{item.name}</p>
                    <p className="text-[13px] text-muted-foreground tabular-nums">
                      {item.qty} × {formatPeso(item.price)}
                    </p>
                  </div>
                  <span className="text-[15px] font-semibold tabular-nums">
                    {formatPeso(item.qty * item.price)}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Payment">
            <dl className="space-y-2 rounded-xl bg-surface p-4 text-[15px]">
              <Row label="Method">{PAYMENT_METHOD_LABEL[delivery.paymentMethod]}</Row>
              <Row label="Total" strong>
                {formatPeso(delivery.amountDue)}
              </Row>
              {delivery.paymentMethod === "utang" ? (
                <p className="pt-1 text-[14px] text-muted-foreground">
                  {delivery.status === "delivered"
                    ? "Added to the customer's utang when it was delivered."
                    : "Nothing to collect: it goes on the customer's utang once delivered."}
                </p>
              ) : (
                <>
                  <Row label="Collected">{formatPeso(delivery.collected)}</Row>
                  <Row label="Left to collect">
                    {delivery.amountDue - delivery.collected > 0 ? (
                      formatPeso(delivery.amountDue - delivery.collected)
                    ) : (
                      <span className="font-semibold text-success">Fully paid</span>
                    )}
                  </Row>
                </>
              )}
            </dl>
          </Section>

          <Section title="Delivery">
            <dl className="space-y-2 text-[15px]">
              <Row label="Rider">
                {delivery.riderName ? (
                  <>
                    {delivery.riderName}
                    {delivery.sequence > 0 && stage !== "delivered" && stage !== "failed" ? (
                      <span className="text-muted-foreground">, stop {delivery.sequence}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-warning-foreground">Not assigned yet</span>
                )}
              </Row>
              <Row label="Scheduled">{relativeDay(delivery.scheduledFor)}</Row>
              {order.data?.etaMinutes && stage === "in_transit" ? (
                <Row label="Arriving in">about {order.data.etaMinutes} min</Row>
              ) : null}
              <Row label="Last update">{relativeDay(delivery.updatedAt)}</Row>
            </dl>
            <Timeline delivery={delivery} placedAt={order.data?.createdAt ?? null} />
          </Section>
        </div>
      )}
    </Drawer>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-[13px] font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Line({ icon: Icon, children }: { icon: typeof Phone; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon
        className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Row({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? "font-semibold" : "font-medium"}`}>
        {children}
      </dd>
    </div>
  );
}

/** Where the order is on its way: placed, rider, on the road, and how it ended. */
function Timeline({ delivery, placedAt }: { delivery: Delivery; placedAt: string | null }) {
  const failed = delivery.status === "failed";
  const delivered = delivery.status === "delivered";
  const onRoad = delivery.status === "in_transit" || delivered;
  const steps: { label: string; detail?: string; done: boolean; icon: typeof Check }[] = [
    {
      label: "Order placed",
      ...(placedAt ? { detail: relativeDay(placedAt) } : {}),
      done: true,
      icon: Check,
    },
    {
      label: delivery.riderName ? `Assigned to ${delivery.riderName}` : "Waiting for a rider",
      done: Boolean(delivery.riderId) || delivered,
      icon: UserRound,
    },
    { label: "Out for delivery", done: onRoad, icon: Truck },
    failed
      ? { label: "Delivery failed", detail: relativeDay(delivery.updatedAt), done: true, icon: X }
      : {
          label: "Delivered",
          ...(delivered ? { detail: relativeDay(delivery.updatedAt) } : {}),
          done: delivered,
          icon: Check,
        },
  ];
  // The first step not yet done is the one happening now.
  const current = steps.findIndex((s) => !s.done);

  return (
    <ol className="mt-5 space-y-0" aria-label="Progress">
      {steps.map((step, i) => {
        const Icon = step.icon;
        const isFailure = failed && i === steps.length - 1;
        const tone = isFailure
          ? "bg-destructive/12 text-destructive"
          : step.done
            ? "bg-success/12 text-success"
            : i === current
              ? "bg-primary/12 text-primary ring-2 ring-primary/30"
              : "bg-muted text-subtle-foreground";
        return (
          <li key={step.label} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={`absolute top-8 bottom-0 left-[15px] w-px ${step.done ? "bg-success/40" : "bg-border"}`}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}
            >
              <Icon className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="pt-1">
              <p
                className={`text-[15px] ${step.done || i === current ? "font-medium text-foreground" : "text-muted-foreground"}`}
              >
                {step.label}
                <span className="sr-only">
                  {step.done ? " (done)" : i === current ? " (in progress)" : ""}
                </span>
              </p>
              {step.detail ? (
                <p className="text-[13px] text-muted-foreground">{step.detail}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
