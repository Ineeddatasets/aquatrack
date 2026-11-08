import { DataTable, type Column } from "@/components/ui/DataTable";
import { ProductImage } from "@/components/customer/ProductImage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { formatPeso } from "@/lib/currency";
import type { Product } from "@/services/types";

function stockStatus(p: Product) {
  if (p.stock <= p.lowStockThreshold / 2) return "critical";
  if (p.stock <= p.lowStockThreshold) return "low";
  return "ok";
}

export function InventoryTable({
  products,
  loading,
  error,
  onRetry,
  onAdjust,
  onEdit,
}: {
  products: Product[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onAdjust?: (p: Product) => void;
  onEdit?: (p: Product) => void;
}) {
  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "Product",
      render: (p) => (
        <span className="flex items-center gap-3">
          <ProductImage product={p} className="h-10 w-10 shrink-0 rounded-lg bg-surface" />
          <span className="font-medium">{p.name}</span>
        </span>
      ),
    },
    { key: "unit", header: "Unit", render: (p) => p.unit, hideOnMobile: true },
    { key: "price", header: "Price", render: (p) => formatPeso(p.price), align: "right" },
    { key: "stock", header: "Stock", render: (p) => p.stock, align: "right" },
    {
      key: "status",
      header: "Status",
      render: (p) => <StatusBadge status={stockStatus(p)} />,
      align: "right",
    },
  ];

  if (onAdjust || onEdit) {
    columns.push({
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <div className="flex justify-end gap-2">
          {onAdjust ? (
            <Button variant="outline" size="sm" onClick={() => onAdjust(p)}>
              Adjust
            </Button>
          ) : null}
          {onEdit ? (
            <Button variant="ghost" size="sm" onClick={() => onEdit(p)}>
              Edit
            </Button>
          ) : null}
        </div>
      ),
    });
  }

  return (
    <DataTable
      columns={columns}
      rows={products}
      loading={loading}
      error={error}
      onRetry={onRetry}
      rowKey={(p) => p.id}
      emptyTitle="No products yet"
      emptyDescription="Add your gallon and bottle products to start tracking stock."
    />
  );
}
