import { STATUS_LABEL, type OrderStatus } from "@/lib/constants";

const STEPS = ["pending", "preparing", "out_for_delivery", "delivered"] as const;

/** Each completed segment fills a beat after the one before it. */
const FILL_DELAY = [
  "[--enter-delay:0ms]",
  "[--enter-delay:120ms]",
  "[--enter-delay:240ms]",
  "[--enter-delay:360ms]",
];

/** Labeled progress track for a customer order. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === "cancelled") {
    return (
      <p className="animate-fade rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive">
        This order was cancelled.
      </p>
    );
  }

  const current = STEPS.indexOf(status);

  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
      {STEPS.map((step, i) => (
        <li key={step} aria-current={i === current ? "step" : undefined}>
          <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
            {i <= current ? (
              <span
                className={`animate-grow-x block h-full w-full rounded-full bg-primary ${FILL_DELAY[i]}`}
              />
            ) : null}
          </span>
          <span
            className={`mt-2 block text-[13px] leading-tight transition-colors duration-300 ${
              i <= current ? "font-semibold text-foreground" : "text-muted-foreground"
            }`}
          >
            {STATUS_LABEL[step]}
          </span>
        </li>
      ))}
    </ol>
  );
}
