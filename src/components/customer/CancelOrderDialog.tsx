import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";

/** Common reasons, so the owner can see patterns. Choosing one is optional. */
const REASONS = [
  "Ordered by mistake",
  "Ordered the wrong items",
  "Don't need it anymore",
  "It's taking too long",
] as const;
const OTHER = "Other";

/**
 * Asks the customer to confirm a cancellation and, optionally, why. "Keep order" is
 * the safe default; cancelling needs a second, deliberate tap.
 */
export function CancelOrderDialog({
  open,
  reference,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  reference: string;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [choice, setChoice] = useState<string>("");
  const [other, setOther] = useState("");
  const groupId = useId();

  useEffect(() => {
    if (!open) return;
    setChoice("");
    setOther("");
  }, [open]);

  const reason = choice === OTHER ? other.trim() : choice;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cancel ${reference}?`}
      description="Your rider won't come, and you won't be charged."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Keep order
          </Button>
          <Button variant="danger" loading={pending} onClick={() => onConfirm(reason)}>
            Cancel order
          </Button>
        </>
      }
    >
      <fieldset aria-describedby={`${groupId}-hint`}>
        <legend className="text-[15px] font-semibold">Why are you cancelling?</legend>
        <p id={`${groupId}-hint`} className="mt-0.5 text-[14px] text-muted-foreground">
          Optional. It helps the station.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[...REASONS, OTHER].map((r) => {
            const selected = choice === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setChoice(selected ? "" : r)}
                className={`min-h-10 rounded-full border px-4 py-2 text-[14px] font-semibold transition-[background-color,border-color,color,transform] active:scale-[0.98] ${
                  selected
                    ? "border-transparent bg-secondary text-secondary-foreground"
                    : "border-border-strong bg-card text-foreground hover:bg-muted"
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
        {choice === OTHER ? (
          <div className="mt-3">
            <label htmlFor={`${groupId}-other`} className="sr-only">
              Your reason
            </label>
            <Input
              id={`${groupId}-other`}
              value={other}
              maxLength={200}
              autoFocus
              onChange={(e) => setOther(e.target.value)}
              placeholder="Tell the station why (optional)"
            />
          </div>
        ) : null}
      </fieldset>
      {error ? (
        <p role="alert" className="mt-4 text-[14px] font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
