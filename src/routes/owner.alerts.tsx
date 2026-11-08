import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AlertList } from "@/components/alerts/AlertList";
import { FilterLifeBar } from "@/components/inventory/FilterLifeBar";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { ROLES } from "@/lib/roles";
import { alertsApi } from "@/services/alertsApi";
import { inventoryApi } from "@/services/inventoryApi";

export const Route = createFileRoute("/owner/alerts")({
  head: () => ({
    meta: [
      { title: "Stock & filter alerts | AquaTrack" },
      { name: "description", content: "Low stock warnings and filter replacement tracking." },
      { property: "og:title", content: "Stock & filter alerts | AquaTrack" },
      { property: "og:description", content: "Know before you run out of stock or filter life." },
    ],
  }),
  component: OwnerAlertsPage,
});

function OwnerAlertsPage() {
  // Live: sales wear down filters and use up stock, so both lists move on their own.
  const alerts = useApiQuery(() => alertsApi.list(), [], { live: true });
  const filters = useApiQuery(() => inventoryApi.listFilters(), [], { live: true });
  const ack = useMutation(alertsApi.acknowledge);
  const reset = useMutation(inventoryApi.resetFilter);
  const [toast, setToast] = useState<string | null>(null);

  return (
    <AppShell role={ROLES.OWNER} title="Alerts" subtitle="Low stock and filter replacement">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Active alerts" subtitle="Acknowledge once handled" />
          <CardBody>
            <AlertList
              alerts={alerts.data}
              loading={alerts.loading}
              error={alerts.error}
              onRetry={alerts.refetch}
              onAcknowledge={async (id) => {
                await ack.mutate(id);
                setToast("Alert acknowledged");
                void alerts.refetch();
              }}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Filter life" subtitle="Replace at 100% of rated liters" />
          <CardBody className="space-y-4">
            {filters.loading ? (
              <LoadingState rows={3} />
            ) : filters.error ? (
              <ErrorState message={filters.error} onRetry={filters.refetch} />
            ) : (
              (filters.data ?? []).map((f) => (
                <div key={f.id} className="space-y-2">
                  <FilterLifeBar filter={f} />
                  <Button
                    variant="outline"
                    size="sm"
                    loading={reset.pending}
                    onClick={async () => {
                      await reset.mutate(f.id);
                      setToast(`${f.name} marked as replaced`);
                      void filters.refetch();
                      void alerts.refetch();
                    }}
                  >
                    Mark replaced
                  </Button>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
