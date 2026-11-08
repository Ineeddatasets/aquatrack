import { DataTable, type Column } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { formatDateTime } from "@/lib/dates";
import type { Sale } from "@/services/types";

export function SalesTable({
  sales,
  loading,
  error,
  onRetry,
  emptyTitle = "No sales in this range",
  emptyDescription = "Try widening the date range.",
}: {
  sales: Sale[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const columns: Column<Sale>[] = [
    {
      key: "ref",
      header: "Reference",
      render: (s) => <span className="font-medium">{s.reference}</span>,
    },
    { key: "date", header: "Date", render: (s) => formatDateTime(s.createdAt), hideOnMobile: true },
    {
      key: "customer",
      header: "Customer",
      render: (s) => (
        <span>
          {s.customerName}
          <span className="block text-xs text-muted-foreground">
            {s.channel === "delivery" ? "Delivery" : "Walk-in"}, by {s.cashierName}
          </span>
        </span>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (s) => s.items.reduce((n, i) => n + i.qty, 0),
      align: "right",
      hideOnMobile: true,
    },
    {
      key: "method",
      header: "Payment",
      render: (s) => (
        <StatusBadge
          status={s.paymentMethod === "utang" ? "unpaid" : "paid"}
          label={PAYMENT_METHOD_LABEL[s.paymentMethod]}
        />
      ),
      align: "right",
    },
    {
      key: "total",
      header: "Total",
      render: (s) => <span className="font-semibold">{formatPeso(s.total)}</span>,
      align: "right",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={sales}
      loading={loading}
      error={error}
      onRetry={onRetry}
      rowKey={(s) => s.id}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
    />
  );
}
