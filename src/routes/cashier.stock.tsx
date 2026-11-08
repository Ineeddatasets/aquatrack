import { createFileRoute } from "@tanstack/react-router";
import { Boxes, PackageX, TriangleAlert } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { AlertList } from "@/components/alerts/AlertList";
import { InventoryTable } from "@/components/inventory/InventoryTable";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { useApiQuery } from "@/hooks/useApiQuery";
import { ROLES } from "@/lib/roles";
import { alertsApi } from "@/services/alertsApi";
import { inventoryApi } from "@/services/inventoryApi";

export const Route = createFileRoute("/cashier/stock")({
  head: () => ({
    meta: [
      { title: "Stock levels | AquaTrack" },
      { name: "description", content: "Check gallon and bottle stock levels before a sale." },
      { property: "og:title", content: "Stock levels | AquaTrack" },
      { property: "og:description", content: "Read-only stock view for cashiers." },
    ],
  }),
  component: CashierStockPage,
});

const statIcon = "h-4 w-4";

function CashierStockPage() {
  const products = useApiQuery(() => inventoryApi.listProducts(), [], { live: true });
  const alerts = useApiQuery(() => alertsApi.list(), [], { live: true });

  const list = products.data ?? [];
  const out = list.filter((p) => p.stock <= 0).length;
  const low = list.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length;

  return (
    <AppShell
      role={ROLES.CASHIER}
      title="Stock levels"
      subtitle="Read-only. Ask the manager to adjust."
    >
      <div className="space-y-4">
        {products.data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Products"
              value={String(list.length)}
              helper="In the catalogue"
              icon={<Boxes className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />}
            />
            <StatCard
              label="Running low"
              value={String(low)}
              helper={low > 0 ? "At or below the reorder level" : "Nothing running low"}
              tone={low > 0 ? "warning" : "default"}
              icon={
                <TriangleAlert className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
              }
            />
            <StatCard
              label="Out of stock"
              value={String(out)}
              helper={out > 0 ? "Can't be sold right now" : "Everything can be sold"}
              tone={out > 0 ? "danger" : "default"}
              icon={<PackageX className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:items-start">
          <Card>
            <CardHeader title="Products" subtitle="Current quantity on hand" />
            <CardBody>
              <InventoryTable
                products={products.data}
                loading={products.loading}
                error={products.error}
                onRetry={products.refetch}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Alerts" subtitle="Low stock and filter warnings" />
            <CardBody>
              <AlertList
                alerts={alerts.data}
                loading={alerts.loading}
                error={alerts.error}
                onRetry={alerts.refetch}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
