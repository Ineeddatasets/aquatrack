import { createFileRoute } from "@tanstack/react-router";
import { Search, TriangleAlert, Users, Wallet } from "lucide-react";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";
import { CustomerTable } from "@/components/customers/CustomerTable";
import { RecordPaymentModal } from "@/components/customers/RecordPaymentModal";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { StatCard } from "@/components/ui/StatCard";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useDebounce } from "@/hooks/useDebounce";
import { useMutation } from "@/hooks/useMutation";
import { formatPeso } from "@/lib/currency";
import { ROLES } from "@/lib/roles";
import { customersApi } from "@/services/customersApi";
import type { Customer } from "@/services/types";

export const Route = createFileRoute("/cashier/customers")({
  head: () => ({
    meta: [
      { title: "Customers | AquaTrack" },
      {
        name: "description",
        content: "Look up customers, record details, and collect utang payments.",
      },
      { property: "og:title", content: "Customers | AquaTrack" },
      { property: "og:description", content: "Customer lookup and utang collection for cashiers." },
    ],
  }),
  component: CashierCustomersPage,
});

const statIcon = "h-4 w-4";

function CashierCustomersPage() {
  const [query, setQuery] = useState("");
  const debounced = useDebounce(query);
  const customers = useApiQuery(() => customersApi.list(debounced), [debounced], {
    live: true,
  });
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Customer | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const create = useMutation(customersApi.create);
  const pay = useMutation(customersApi.recordPayment);

  // Summary figures describe the whole list, so they're shown only when not searching.
  const list = customers.data ?? [];
  const owing = list.filter((c) => c.creditBalance > 0);
  const outstanding = owing.reduce((s, c) => s + c.creditBalance, 0);
  const overLimit = list.filter((c) => c.creditBalance > c.creditLimit).length;

  return (
    <AppShell role={ROLES.CASHIER} title="Customers" subtitle="Details and utang balances">
      <div className="space-y-4">
        {customers.data && !debounced ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Customers"
              value={String(list.length)}
              helper={`${owing.length} with an utang balance`}
              icon={<Users className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />}
            />
            <StatCard
              label="Outstanding utang"
              value={formatPeso(outstanding)}
              helper="Owed by all customers"
              icon={<Wallet className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />}
            />
            <StatCard
              label="Over their limit"
              value={String(overLimit)}
              helper={overLimit > 0 ? "Collect before more utang" : "Everyone is within limit"}
              tone={overLimit > 0 ? "danger" : "default"}
              icon={
                <TriangleAlert className={statIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
              }
            />
          </div>
        ) : null}

        <Card>
          <CardHeader
            title="Customer list"
            subtitle="Search by name or phone"
            action={<Button onClick={() => setCreating(true)}>New customer</Button>}
          />
          <CardBody className="space-y-4">
            <div className="relative max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search customers"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customers…"
                className="pl-10"
              />
            </div>
            <CustomerTable
              customers={customers.data}
              loading={customers.loading}
              error={customers.error}
              onRetry={customers.refetch}
              onPay={setPaying}
            />
          </CardBody>
        </Card>
      </div>

      <CustomerFormModal
        open={creating}
        onClose={() => setCreating(false)}
        pending={create.pending}
        error={create.error}
        onSubmit={async (values) => {
          const saved = await create.mutate(values);
          if (saved) {
            setCreating(false);
            setToast(`${saved.name} added`);
            void customers.refetch();
          }
        }}
      />

      <RecordPaymentModal
        customer={paying}
        onClose={() => setPaying(null)}
        pending={pay.pending}
        error={pay.error}
        onSubmit={async (amount, note) => {
          if (!paying) return;
          const saved = await pay.mutate(paying.id, amount, note);
          if (saved) {
            setPaying(null);
            setToast("Payment recorded");
            void customers.refetch();
          }
        }}
      />

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
