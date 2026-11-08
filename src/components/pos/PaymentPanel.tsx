import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import type { Customer } from "@/services/types";

/** The exact total, then the bills a customer is likely to hand over. */
function quickAmounts(total: number): number[] {
  if (total <= 0) return [];
  const roundUp = (step: number) => Math.ceil(total / step) * step;
  return [...new Set([total, roundUp(50), roundUp(100), roundUp(500), roundUp(1000)])]
    .sort((a, b) => a - b)
    .slice(0, 4);
}

function Notice({ tone, children }: { tone: "danger" | "warning"; children: string }) {
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={`rounded-lg border px-4 py-3 text-[14px] font-medium ${
        tone === "danger"
          ? "border-destructive/25 bg-destructive/5 text-destructive"
          : "border-warning/35 bg-warning/10 text-warning-foreground"
      }`}
    >
      {children}
    </p>
  );
}

export function PaymentPanel({
  total,
  customers,
  customerId,
  onCustomer,
  paymentMethod,
  onPaymentMethod,
  amountPaid,
  onAmountPaid,
  onSubmit,
  pending,
  error,
  disabled,
}: {
  total: number;
  customers: Customer[];
  customerId: string;
  onCustomer: (id: string) => void;
  paymentMethod: string;
  onPaymentMethod: (m: string) => void;
  amountPaid: string;
  onAmountPaid: (v: string) => void;
  onSubmit: () => void;
  pending: boolean;
  error: string | null;
  disabled: boolean;
}) {
  const paid = Number(amountPaid || 0);
  const change = Math.max(0, paid - total);
  const selected = customers.find((c) => c.id === customerId);
  const isUtang = paymentMethod === "utang";
  const overLimit =
    isUtang && selected ? selected.creditBalance + total > selected.creditLimit : false;

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-[14px] font-medium text-foreground">Payment method</legend>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={paymentMethod === value}
              onClick={() => onPaymentMethod(value)}
              className={`min-h-10 rounded-full px-2 py-1.5 text-[13px] leading-tight font-semibold transition-colors ${
                paymentMethod === value
                  ? "bg-card text-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <Field
        label="Customer"
        hint={isUtang ? "Required for utang (credit) sales." : "Optional for cash and GCash."}
      >
        <Select value={customerId} onChange={(e) => onCustomer(e.target.value)}>
          <option value="">Walk-in</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (balance {formatPeso(c.creditBalance)})
            </option>
          ))}
        </Select>
      </Field>

      {!isUtang ? (
        <div>
          <label htmlFor="amount-received" className="mb-2 block text-[14px] font-medium">
            Amount received
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
              ₱
            </span>
            <Input
              id="amount-received"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amountPaid}
              onChange={(e) => onAmountPaid(e.target.value)}
              placeholder={String(total)}
              className="h-12 pl-8 text-base tabular-nums"
            />
          </div>
          {total > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {quickAmounts(total).map((value, i) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onAmountPaid(String(value))}
                  aria-pressed={paid === value}
                  className={`inline-flex h-8 items-center rounded-full border px-3.5 text-[14px] font-semibold tabular-nums transition-colors ${
                    paid === value
                      ? "border-transparent bg-secondary text-secondary-foreground"
                      : "border-border-strong bg-card hover:bg-muted"
                  }`}
                >
                  {i === 0 ? `Exact ${formatPeso(value)}` : formatPeso(value)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <dl className="space-y-2.5 rounded-xl border border-border bg-surface p-4 text-[15px]">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-display text-[32px] leading-none font-semibold tracking-[-0.035em] tabular-nums">
            {formatPeso(total)}
          </dd>
        </div>
        {!isUtang ? (
          <div className="flex justify-between gap-3 border-t border-border pt-2.5">
            <dt className="text-muted-foreground">Change</dt>
            <dd className={`font-semibold tabular-nums ${change > 0 ? "text-success" : ""}`}>
              {formatPeso(change)}
            </dd>
          </div>
        ) : (
          <div className="flex justify-between gap-3 border-t border-border pt-2.5">
            <dt className="text-muted-foreground">New utang balance</dt>
            <dd className="font-semibold tabular-nums">
              {formatPeso((selected?.creditBalance ?? 0) + total)}
            </dd>
          </div>
        )}
      </dl>

      {isUtang && !customerId ? (
        <Notice tone="danger">Select a customer to charge utang.</Notice>
      ) : null}
      {overLimit ? (
        <Notice tone="warning">
          {`This exceeds the customer's credit limit of ${formatPeso(selected?.creditLimit ?? 0)}.`}
        </Notice>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Button
        size="lg"
        fullWidth
        loading={pending}
        disabled={disabled || (isUtang && !customerId)}
        onClick={onSubmit}
      >
        {total > 0 ? `Complete sale, ${formatPeso(total)}` : "Complete sale"}
      </Button>
    </div>
  );
}
