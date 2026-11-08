import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MapPin, Phone, StickyNote } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ProductImage } from "@/components/customer/ProductImage";
import { StatusStepper } from "@/components/deliveries/StatusStepper";
import { MobileShell } from "@/components/layout/MobileShell";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/LoadingState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { PAYMENT_METHOD_LABEL, type DeliveryStatus } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { ROLES } from "@/lib/roles";
import { deliveriesApi } from "@/services/deliveriesApi";

export const Route = createFileRoute("/rider/$deliveryId")({
  head: () => ({
    meta: [
      { title: "Delivery stop | AquaTrack" },
      { name: "description", content: "Update delivery status and record payment collected." },
      { property: "og:title", content: "Delivery stop | AquaTrack" },
      { property: "og:description", content: "Rider stop detail with status and cash collection." },
    ],
  }),
  component: RiderDeliveryPage,
});

function MoneyRow({
  label,
  children,
  strong = false,
}: {
  label: string;
  children: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`tabular-nums ${strong ? "text-[18px] font-semibold" : "font-medium"}`}>
        {children}
      </dd>
    </div>
  );
}

function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
    >
      {message}
    </p>
  );
}

function RiderDeliveryPage() {
  const { deliveryId } = Route.useParams();
  const { data, loading, error, refetch, setData } = useApiQuery(
    () => deliveriesApi.get(deliveryId),
    [deliveryId],
    { live: true },
  );
  const statusMutation = useMutation(deliveriesApi.setStatus);
  const collectMutation = useMutation(deliveriesApi.collect);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [toast, setToast] = useState<string | null>(null);

  async function updateStatus(next: DeliveryStatus) {
    const updated = await statusMutation.mutate(deliveryId, next);
    if (updated) {
      setData(updated);
      setToast(`Marked as ${next.replace(/_/g, " ")}`);
    }
  }

  async function collect(e: React.FormEvent) {
    e.preventDefault();
    const updated = await collectMutation.mutate(deliveryId, Number(amount || 0), method);
    if (updated) {
      setData(updated);
      setAmount("");
      setToast("Payment recorded");
    }
  }

  const remaining = data ? Math.max(0, data.amountDue - data.collected) : 0;

  return (
    <MobileShell
      role={ROLES.RIDER}
      wide
      title="Delivery stop"
      subtitle="Update status and collect payment"
    >
      <Link
        to="/rider"
        className="inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-card px-4 text-[15px] font-semibold text-foreground shadow-card transition-[background-color,transform] hover:bg-muted active:scale-[0.98]"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
        My route
      </Link>

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data ? (
        <EmptyState title="Stop not found" description="It may have been reassigned." />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
          <div className="space-y-4">
            {/* ---------- Who and where ---------- */}
            <section className="surface-card p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-[13px] font-semibold tabular-nums">
                  Stop {data.sequence}
                </span>
                <StatusBadge status={data.status} />
              </div>
              <h2 className="font-display mt-4 text-2xl font-semibold tracking-[-0.03em]">
                {data.customerName}
              </h2>
              <p className="mt-0.5 text-[14px] text-muted-foreground">{data.reference}</p>

              <div className="mt-4 space-y-2.5 text-[15px]">
                <p className="flex items-start gap-2.5">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                  {data.address}
                </p>
                {data.landmark ? (
                  <p className="flex items-start gap-2.5 text-muted-foreground">
                    <StickyNote
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                    <span>
                      <span className="font-medium text-foreground">Landmark: </span>
                      {data.landmark}
                    </span>
                  </p>
                ) : null}
              </div>

              <a
                href={`tel:${data.phone.replace(/\s/g, "")}`}
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary text-[16px] font-semibold text-secondary-foreground transition-[background-color,transform] hover:bg-secondary/88 active:scale-[0.98]"
              >
                <Phone className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Call {data.phone}
              </a>
            </section>

            {/* ---------- What to hand over ---------- */}
            <section className="surface-card p-5">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em]">Order</h3>
              <ul className="mt-3 space-y-3">
                {data.items.map((i) => (
                  <li key={i.productId} className="flex items-center gap-3">
                    <ProductImage
                      product={{ id: i.productId, name: i.name }}
                      className="h-11 w-11 shrink-0 rounded-xl bg-surface"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{i.name}</p>
                      <p className="text-[13px] text-muted-foreground tabular-nums">
                        {i.qty} × {formatPeso(i.price)}
                      </p>
                    </div>
                    <span className="text-[15px] font-semibold tabular-nums">
                      {formatPeso(i.qty * i.price)}
                    </span>
                  </li>
                ))}
              </ul>
              <dl className="mt-4 space-y-2 rounded-xl bg-surface p-4 text-[15px]">
                <MoneyRow label="Amount due" strong>
                  {formatPeso(data.amountDue)}
                </MoneyRow>
                <MoneyRow label="Payment terms">
                  {PAYMENT_METHOD_LABEL[data.paymentMethod]}
                </MoneyRow>
                {data.collected > 0 ? (
                  <MoneyRow label="Collected">{formatPeso(data.collected)}</MoneyRow>
                ) : null}
                <MoneyRow label="Left to collect">
                  <span className={remaining > 0 ? "text-foreground" : "text-success"}>
                    {remaining > 0 ? formatPeso(remaining) : "Fully paid"}
                  </span>
                </MoneyRow>
              </dl>
            </section>
          </div>

          <div className="space-y-4">
            {/* ---------- Status ---------- */}
            <section className="surface-card space-y-4 p-5">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em]">Delivery status</h3>
              <StatusStepper
                status={data.status}
                pending={statusMutation.pending}
                onChange={(next) => void updateStatus(next)}
              />
              <InlineError message={statusMutation.error} />
            </section>

            {/* ---------- Payment (not for stops that won't be delivered) ---------- */}
            {data.status === "cancelled" || data.status === "failed" ? null : (
              <form onSubmit={collect} className="surface-card space-y-4 p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[16px] font-semibold tracking-[-0.015em]">Collect payment</h3>
                  <span
                    className={`text-[14px] font-medium tabular-nums ${remaining > 0 ? "text-muted-foreground" : "text-success"}`}
                  >
                    {remaining > 0 ? `${formatPeso(remaining)} left` : "Fully paid"}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="collect-amount"
                    className="mb-2 block text-[14px] font-medium text-foreground"
                  >
                    Amount received
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
                      ₱
                    </span>
                    <Input
                      id="collect-amount"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={String(remaining || data.amountDue)}
                      className="h-12 pl-8 text-base tabular-nums"
                    />
                  </div>
                  {remaining > 0 ? (
                    <button
                      type="button"
                      onClick={() => setAmount(String(remaining))}
                      className="mt-2 inline-flex h-10 items-center rounded-full border border-border-strong bg-card px-3.5 text-[14px] font-semibold transition-colors hover:bg-muted sm:h-8"
                    >
                      Exact amount, {formatPeso(remaining)}
                    </button>
                  ) : null}
                </div>

                <fieldset>
                  <legend className="mb-2 text-[14px] font-medium text-foreground">Method</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={method === value}
                        onClick={() => setMethod(value)}
                        className={`min-h-11 rounded-full border px-2 py-2 text-[13px] leading-tight font-semibold transition-colors ${
                          method === value
                            ? "border-transparent bg-secondary text-secondary-foreground"
                            : "border-border-strong bg-card text-foreground hover:bg-muted"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <InlineError message={collectMutation.error} />
                <Button type="submit" size="lg" fullWidth loading={collectMutation.pending}>
                  Record payment
                </Button>
              </form>
            )}
          </div>
        </div>
      )}

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </MobileShell>
  );
}
