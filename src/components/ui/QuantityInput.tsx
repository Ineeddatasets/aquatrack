import { Minus, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";

/**
 * − [ 12 ] + : step one at a time, or type any amount straight in (no clicking
 * a hundred times for a hundred gallons). Typed amounts are capped at `max`,
 * usually the stock on hand, with a short note saying so.
 */
export function QuantityInput({
  value,
  onChange,
  max,
  min = 0,
  label,
  size = "md",
}: {
  value: number;
  onChange: (qty: number) => void;
  /** Most that can be chosen, e.g. stock on hand. */
  max: number;
  /** Least that can be left after editing: 0 on a product list, 1 in a cart. */
  min?: number;
  /** What's being counted, for screen readers: "Round Slim Gallon Refill". */
  label: string;
  size?: "sm" | "md";
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const [capped, setCapped] = useState(false);
  const noteId = useId();

  // Follow changes made elsewhere (the buttons, a cleared cart) unless the field is being typed in.
  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);

  // The "only N in stock" note fades out on its own.
  useEffect(() => {
    if (!capped) return;
    const timer = window.setTimeout(() => setCapped(false), 2500);
    return () => window.clearTimeout(timer);
  }, [capped]);

  const limit = Math.max(min, max);
  const clamp = (n: number) => Math.min(limit, Math.max(min, n));

  function type(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 5);
    if (digits === "") {
      // Cleared to type a new number: wait for it, don't drop the line yet.
      setText("");
      return;
    }
    const typed = Number(digits);
    const next = clamp(typed);
    setCapped(typed > limit);
    setText(String(next));
    // A 0 typed mid-edit only counts once the field is left, so a cart line
    // isn't removed while someone retypes its quantity.
    if (next >= Math.max(min, 1)) onChange(next);
  }

  function settle() {
    setFocused(false);
    const next = clamp(Number(text || 0));
    setText(String(next));
    if (next !== value) onChange(next);
  }

  function step(delta: number) {
    const next = clamp(value + delta);
    setCapped(delta > 0 && value + delta > limit);
    onChange(next);
  }

  const button =
    size === "sm"
      ? "flex h-9 w-9 shrink-0 sm:h-8 sm:w-8 items-center justify-center rounded-full transition-[background-color,transform] duration-150 active:scale-90 disabled:opacity-30 disabled:active:scale-100"
      : "flex h-10 w-10 shrink-0 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-[background-color,transform] duration-150 active:scale-90 disabled:opacity-30 disabled:active:scale-100";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Remove one ${label}`}
          disabled={value <= min}
          onClick={() => step(-1)}
          className={`${button} border border-border-strong hover:bg-muted`}
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={ICON_STROKE + 0.25} aria-hidden="true" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          aria-label={`Quantity of ${label}`}
          aria-describedby={capped ? noteId : undefined}
          value={text}
          onChange={(e) => type(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            // Selected, so typing replaces the number instead of adding digits to it.
            e.currentTarget.select();
          }}
          onBlur={settle}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              step(1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              step(-1);
            } else if (e.key === "Enter") {
              // Enter confirms the number; it must not submit the whole order or sale.
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          className={`rounded-lg border border-input bg-card text-center font-semibold text-foreground tabular-nums transition-[border-color,box-shadow] outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 ${
            // 16px+ on phones, or iPhones zoom in when the field is tapped.
            size === "sm"
              ? "h-9 w-12 text-[16px] sm:h-8 sm:text-[14px]"
              : "h-10 w-14 text-[16px] sm:h-9 sm:text-[15px]"
          }`}
        />
        <button
          type="button"
          aria-label={`Add one ${label}`}
          disabled={value >= limit}
          onClick={() => step(1)}
          className={`${button} bg-secondary text-secondary-foreground hover:bg-secondary/88`}
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={ICON_STROKE + 0.25} aria-hidden="true" />
        </button>
      </div>
      {/* Always mounted, so screen readers announce the note when it appears; empty otherwise. */}
      <p id={noteId} role="status" className="text-[13px] font-medium text-warning-foreground">
        {capped ? <span className="animate-fade block">Only {limit} in stock</span> : null}
      </p>
    </div>
  );
}
