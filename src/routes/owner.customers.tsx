import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { CustomerFormModal } from "@/components/customers/CustomerFormModal";
import { CustomerTable } from "@/components/customers/CustomerTable";
import { RecordPaymentModal } from "@/components/customers/RecordPaymentModal";
import { UtangLedger } from "@/components/customers/UtangLedger";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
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

export const Route = createFileRoute("/owner/customers")({
  head: () => ({
    meta: [
      { title: "Customers & utang | AquaTrack" },
      {
        name: "description",
        content: "Customer records, running utang balances, and credit payments.",
      },
      { property: "og:title", content: "Customers & utang | AquaTrack" },
      { property: "og:description", content: "Track credit balances and record payments." },
    ],
  }),
  component: OwnerCustomersPage,
});

function OwnerCustomersPage() {
  const [query, setQuery] = useState("");
  const debounced = useDebounce(query);
  const customers = useApiQuery(() => customersApi.list(debounced), [debounced], {
    live: true,
  });
  const [selected, setSelected] = useState<Customer | null>(null);
  const ledger = useApiQuery(
    () => (selected ? customersApi.ledger(selected.id) : Promise.resolve([])),
    [selected?.id],
    { live: true },
  );
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Customer | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const create = useMutation(customersApi.create);
  const pay = useMutation(customersApi.recordPayment);

  const totalCredit = (customers.data ?? []).reduce((s, c) => s + c.creditBalance, 0);
  const overLimit = (customers.data ?? []).filter((c) => c.creditBalance > c.creditLimit).length;

  return (
    <AppShell role={ROLES.OWNER} title="Customers & utang" subtitle="Credit exposure and payments">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Outstanding utang" value={formatPeso(totalCredit)} tone="warning" />
          <StatCard label="Customers" value={String(customers.data?.length ?? 0)} />
          <StatCard label="Over credit limit" value={String(overLimit)} tone="danger" />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader
              title="Customer list"
              subtitle="Click a row to view the utang ledger"
              action={<Button onClick={() => setCreating(true)}>New customer</Button>}
            />
            <CardBody className="space-y-4">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or phone…"
                className="max-w-sm"
              />
              <CustomerTable
                customers={customers.data}
                loading={customers.loading}
                error={customers.error}
                onRetry={customers.refetch}
                onSelect={setSelected}
                onPay={setPaying}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={selected ? `Ledger: ${selected.name}` : "Utang ledger"}
              subtitle={
                selected ? `Balance ${formatPeso(selected.creditBalance)}` : "Select a customer"
              }
            />
            <CardBody>
              {selected ? (
                <UtangLedger
                  entries={ledger.data}
                  loading={ledger.loading}
                  error={ledger.error}
                  onRetry={ledger.refetch}
                />
              ) : (
                <EmptyState
                  title="No customer selected"
                  description="Pick a customer from the list to see charges and payments."
                />
              )}
            </CardBody>
          </Card>
        </div>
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
            void ledger.refetch();
          }
        }}
      />

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
