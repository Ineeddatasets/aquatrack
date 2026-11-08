import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { formatPeso } from "@/lib/currency";
import type { Customer } from "@/services/types";

const DEFAULT_NOTE = "Cash payment";

export function RecordPaymentModal({
  customer,
  onClose,
  onSubmit,
  pending,
  error,
}: {
  customer: Customer | null;
  onClose: () => void;
  onSubmit: (amount: number, note: string) => void;
  pending: boolean;
  error: string | null;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState(DEFAULT_NOTE);
  const balance = customer?.creditBalance ?? 0;

  // Start clean for each customer: the last amount typed must never carry over.
  const customerId = customer?.id;
  useEffect(() => {
    if (!customerId) return;
    setAmount("");
    setNote(DEFAULT_NOTE);
  }, [customerId]);

  return (
    <Modal
      open={customer !== null}
      onClose={onClose}
      title="Record utang payment"
      {...(customer ? { description: `${customer.name} owes ${formatPeso(balance)}` } : {})}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} onClick={() => onSubmit(Number(amount || 0), note)}>
            Save payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-baseline justify-between rounded-xl bg-surface px-4 py-3">
          <span className="text-[14px] text-muted-foreground">Current balance</span>
          <span className="font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums">
            {formatPeso(balance)}
          </span>
        </div>

        <div>
          <label htmlFor="utang-payment-amount" className="mb-2 block text-[14px] font-medium">
            Amount received
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">
              ₱
            </span>
            <Input
              id="utang-payment-amount"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={String(balance)}
              className="h-12 pl-8 text-base tabular-nums"
            />
          </div>
          {balance > 0 ? (
            <button
              type="button"
              onClick={() => setAmount(String(balance))}
              className="mt-2 inline-flex h-8 items-center rounded-full border border-border-strong bg-card px-3.5 text-[14px] font-semibold tabular-nums transition-colors hover:bg-muted"
            >
              Full balance, {formatPeso(balance)}
            </button>
          ) : null}
        </div>

        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
