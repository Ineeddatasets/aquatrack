import type { Delivery } from "@/services/types";

/** An order number that opens the order's details. Rows open on click too; this is the keyboard way in. */
export function OrderRefButton({
  delivery,
  onOpen,
}: {
  delivery: Delivery;
  onOpen: (delivery: Delivery) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(delivery)}
      aria-label={`View details of ${delivery.reference}`}
      className="-my-2.5 rounded-sm py-2.5 font-semibold text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {delivery.reference}
    </button>
  );
}
