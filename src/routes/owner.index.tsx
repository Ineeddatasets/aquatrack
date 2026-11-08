import { createFileRoute, Link } from "@tanstack/react-router";

import { AppShell } from "@/components/layout/AppShell";
import { AlertBanner } from "@/components/alerts/AlertBanner";
import { RevenueTrendChart } from "@/components/sales/RevenueTrendChart";
import { SalesSummaryCards } from "@/components/sales/SalesSummaryCards";
import { SalesTable } from "@/components/sales/SalesTable";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { useApiQuery } from "@/hooks/useApiQuery";
import { formatPeso } from "@/lib/currency";
import { ROLES } from "@/lib/roles";
import { alertsApi } from "@/services/alertsApi";
import { salesApi } from "@/services/salesApi";

export const Route = createFileRoute("/owner/")({
  head: () => ({
    meta: [
      { title: "Owner dashboard | AquaTrack" },
      {
        name: "description",
        content: "Daily sales, utang exposure, deliveries, and stock alerts at a glance.",
      },
      { property: "og:title", content: "Owner dashboard | AquaTrack" },
      { property: "og:description", content: "Station KPIs, alerts, and recent sales." },
    ],
  }),
  component: OwnerDashboard,
});

function OwnerDashboard() {
  // Live: POS sales, delivered orders and stock changes land here as they happen.
  const summary = useApiQuery(() => salesApi.summary(), [], { live: true });
  const alerts = useApiQuery(() => alertsApi.list(), [], { live: true });
  const sales = useApiQuery(() => salesApi.list(), [], { live: true });

  return (
    <AppShell role={ROLES.OWNER} title="Dashboard" subtitle="Today at your station">
      <div className="space-y-4">
        {alerts.data && alerts.data.length > 0 ? <AlertBanner alerts={alerts.data} /> : null}

        {summary.loading ? (
          <LoadingState rows={2} />
        ) : summary.error ? (
          <ErrorState message={summary.error} onRetry={summary.refetch} />
        ) : summary.data ? (
          <SalesSummaryCards summary={summary.data} />
        ) : null}

        <RevenueTrendChart
          summary={summary.data}
          loading={summary.loading}
          error={summary.error}
          onRetry={summary.refetch}
        />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader
              title="Recent sales"
              subtitle="Latest transactions"
              action={
                <Link
                  to="/owner/sales"
                  className="-my-2.5 inline-block py-2.5 text-[14px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  View all →
                </Link>
              }
            />
            <CardBody>
              <SalesTable
                sales={sales.data?.slice(0, 6) ?? null}
                loading={sales.loading}
                error={sales.error}
                onRetry={sales.refetch}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Top products" subtitle="Last 7 days" />
            <CardBody>
              {summary.loading ? (
                <LoadingState rows={3} />
              ) : summary.error ? (
                <ErrorState message={summary.error} onRetry={summary.refetch} />
              ) : (
                <ul className="space-y-3">
                  {(summary.data?.topProducts ?? []).map((p) => (
                    <li key={p.name}>
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{p.name}</span>
                        <span>{formatPeso(p.total)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{p.qty} sold</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
