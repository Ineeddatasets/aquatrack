import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatDateTime } from "@/lib/dates";
import type { Sale } from "@/services/types";

export function ReceiptPreview({ sale }: { sale: Sale }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 font-mono text-xs">
      <p className="text-center text-sm font-semibold">AquaTrack Refilling Station</p>
      <p className="mt-0.5 text-center text-muted-foreground">{sale.reference}</p>
      <p className="text-center text-muted-foreground">{formatDateTime(sale.createdAt)}</p>
      <hr className="my-3 border-dashed border-border" />
      {sale.items.map((i) => (
        <div key={i.productId} className="flex justify-between">
          <span>
            {i.qty}× {i.name}
          </span>
          <span>{formatPeso(i.qty * i.price)}</span>
        </div>
      ))}
      <hr className="my-3 border-dashed border-border" />
      <div className="flex justify-between font-semibold">
        <span>TOTAL</span>
        <span>{formatPeso(sale.total)}</span>
      </div>
      <div className="flex justify-between">
        <span>Paid ({PAYMENT_METHOD_LABEL[sale.paymentMethod]})</span>
        <span>{formatPeso(sale.amountPaid)}</span>
      </div>
      <div className="flex justify-between">
        <span>Change</span>
        <span>{formatPeso(Math.max(0, sale.amountPaid - sale.total))}</span>
      </div>
      <p className="mt-3 text-center text-muted-foreground">
        Customer: {sale.customerName} · Cashier: {sale.cashierName}
      </p>
      <p className="mt-1 text-center text-muted-foreground">Salamat po!</p>
    </div>
  );
}
