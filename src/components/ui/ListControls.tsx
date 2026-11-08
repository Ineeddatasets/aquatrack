import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Select } from "@/components/ui/Select";
import { useDebounce } from "@/hooks/useDebounce";

/**
 * Controls for long lists: search, filters, and pages. They follow the app's shape
 * rule (12px fields, pill buttons) and keep 16px+ text on phones so iPhones don't zoom.
 */

/** The row of controls above a list. Wraps to a stack on phones. */
export function ListToolbar({ children }: { children: ReactNode }) {
  return (
    <div role="search" className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
      {children}
    </div>
  );
}

/**
 * Search box. Types freely, and reports the text a moment after typing stops, so
 * each keystroke doesn't reload the list.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  const [text, setText] = useState(value);
  const settled = useDebounce(text, 250);

  // Follow outside changes (Clear filters, the Back button).
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (settled.trim() !== value) onChange(settled.trim());
    // onChange is a fresh function each render; reacting to the text is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  return (
    <div className="relative min-w-0 lg:min-w-[18rem] lg:flex-1">
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        strokeWidth={ICON_STROKE}
        aria-hidden="true"
      />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && text) {
            e.preventDefault();
            setText("");
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        className="h-11 w-full rounded-lg border border-input bg-card pr-11 pl-10 text-base text-foreground transition-colors placeholder:text-subtle-foreground hover:border-border-strong focus:border-primary focus:ring-3 focus:ring-ring/20 focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
        <button
          type="button"
          onClick={() => setText("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** A compact dropdown filter. The first option names the "everything" choice. */
export function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 lg:w-48">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Shown only when something narrows the list, so it's always clear how to see it all again. */
export function ClearFilters({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex h-10 items-center gap-1.5 self-start rounded-full px-3.5 text-[14px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:self-auto"
    >
      <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
      Clear filters
    </button>
  );
}

/** "Showing 21-40 of 128 sales" with previous / next. Hidden buttons when it all fits. */
export function Pagination({
  page,
  pageSize,
  total,
  noun,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** Plural word for the rows, e.g. "sales" or "stops". */
  noun: string;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const first = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const last = Math.min(total, current * pageSize);
  const button =
    "inline-flex h-10 items-center justify-center gap-1 rounded-full border border-border-strong bg-card px-4 text-[14px] font-semibold text-foreground transition-[background-color,transform] hover:bg-muted active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";

  return (
    <nav
      aria-label="Pages"
      className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-[14px] text-muted-foreground tabular-nums" aria-live="polite">
        {total === 0 ? (
          `No ${noun}`
        ) : (
          <>
            Showing <span className="font-semibold text-foreground">{first.toLocaleString()}</span>-
            <span className="font-semibold text-foreground">{last.toLocaleString()}</span> of{" "}
            <span className="font-semibold text-foreground">{total.toLocaleString()}</span> {noun}
          </>
        )}
      </p>
      {pages > 1 ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
          <button
            type="button"
            className={button}
            disabled={current <= 1}
            onClick={() => onPage(current - 1)}
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            Previous
          </button>
          <span className="px-2 text-center text-[14px] text-muted-foreground tabular-nums">
            Page {current} of {pages.toLocaleString()}
          </span>
          <button
            type="button"
            className={button}
            disabled={current >= pages}
            onClick={() => onPage(current + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </nav>
  );
}
