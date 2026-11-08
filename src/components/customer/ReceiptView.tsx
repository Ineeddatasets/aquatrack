import { StatusBadge } from "@/components/ui/StatusBadge";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatDateTime } from "@/lib/dates";
import { printOrderReceipt } from "@/lib/receipt-print";
import type { Order } from "@/services/types";

export function ReceiptView({ order }: { order: Order }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="brand-panel flex items-start justify-between gap-3 px-5 py-5">
        <div className="min-w-0">
          <p className="text-[13px] font-medium opacity-80">Receipt</p>
          <p className="font-display mt-1 text-2xl font-semibold tracking-[-0.03em]">
            {order.reference}
          </p>
          <p className="mt-1.5 text-[13px] opacity-80">{formatDateTime(order.createdAt)}</p>
        </div>
        <button
          type="button"
          onClick={() => void printOrderReceipt(order)}
          className="min-h-10 shrink-0 rounded-full border border-current/25 px-4 py-1.5 text-[14px] font-semibold transition-colors hover:bg-current/10 sm:min-h-0"
        >
          Print
        </button>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <StatusBadge status={order.status} />
          {/* A cancelled order owes nothing; "Unpaid" would read like a debt. */}
          {order.status === "cancelled" && !order.paid ? (
            <StatusBadge status="cancelled" tone="neutral" label="Not charged" />
          ) : (
            <StatusBadge status={order.paid ? "paid" : "unpaid"} />
          )}
        </div>

        <ul className="divide-y divide-border">
          {order.items.map((i) => (
            <li key={i.productId} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span>
                {i.name}
                <span className="block text-xs text-muted-foreground">
                  {i.qty} × {formatPeso(i.price)}
                </span>
              </span>
              <span className="font-medium">{formatPeso(i.qty * i.price)}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="text-sm font-semibold">Total</span>
          <span className="font-display text-2xl font-bold tracking-[-0.03em]">
            {formatPeso(order.total)}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-[12px] text-muted-foreground">
          <div>
            <dt className="font-semibold text-foreground">Payment</dt>
            <dd>{PAYMENT_METHOD_LABEL[order.paymentMethod]}</dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Deliver to</dt>
            <dd>{order.address}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
