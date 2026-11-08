import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPeso } from "@/lib/currency";
import { formatDate } from "@/lib/dates";
import type { Customer } from "@/services/types";

export function CustomerTable({
  customers,
  loading,
  error,
  onRetry,
  onSelect,
  onPay,
}: {
  customers: Customer[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelect?: (c: Customer) => void;
  onPay?: (c: Customer) => void;
}) {
  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: "Customer",
      render: (c) => <span className="font-medium">{c.name}</span>,
    },
    { key: "phone", header: "Phone", render: (c) => c.phone },
    { key: "address", header: "Address", render: (c) => c.address, hideOnMobile: true },
    {
      key: "balance",
      header: "Utang balance",
      align: "right",
      render: (c) => (
        <span className={c.creditBalance > 0 ? "font-semibold text-destructive" : ""}>
          {formatPeso(c.creditBalance)}
        </span>
      ),
    },
    {
      key: "limit",
      header: "Limit",
      align: "right",
      render: (c) =>
        c.creditBalance > c.creditLimit ? (
          <StatusBadge status="critical" label="Over limit" />
        ) : (
          formatPeso(c.creditLimit)
        ),
    },
    {
      key: "last",
      header: "Last order",
      align: "right",
      hideOnMobile: true,
      render: (c) => (c.lastOrderAt ? formatDate(c.lastOrderAt) : "-"),
    },
  ];

  if (onPay) {
    columns.push({
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPay(c)}
          disabled={c.creditBalance <= 0}
        >
          Record payment
        </Button>
      ),
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={customers}
      loading={loading}
      error={error}
      onRetry={onRetry}
      rowKey={(c) => c.id}
      {...(onSelect ? { onRowClick: onSelect } : {})}
      emptyTitle="No customers found"
      emptyDescription="Add walk-in regulars to track their utang."
    />
  );
}
