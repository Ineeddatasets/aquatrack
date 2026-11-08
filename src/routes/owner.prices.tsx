import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Input } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/LoadingState";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { formatPeso } from "@/lib/currency";
import { ROLES } from "@/lib/roles";
import { inventoryApi } from "@/services/inventoryApi";

export const Route = createFileRoute("/owner/prices")({
  head: () => ({
    meta: [
      { title: "Price list | AquaTrack" },
      { name: "description", content: "Update selling prices per product in Philippine peso." },
      { property: "og:title", content: "Price list | AquaTrack" },
      { property: "og:description", content: "Manage refill and container prices." },
    ],
  }),
  component: OwnerPricesPage,
});

function OwnerPricesPage() {
  const products = useApiQuery(() => inventoryApi.listProducts());
  const update = useMutation(inventoryApi.updateProduct);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (products.data)
      setDraft(Object.fromEntries(products.data.map((p) => [p.id, String(p.price)])));
  }, [products.data]);

  return (
    <AppShell role={ROLES.OWNER} title="Prices" subtitle="Selling price per product">
      <Card>
        <CardHeader title="Price list" subtitle="Changes apply to new sales only" />
        <CardBody>
          {products.loading ? (
            <LoadingState rows={4} />
          ) : products.error ? (
            <ErrorState message={products.error} onRetry={products.refetch} />
          ) : (
            <ul className="space-y-3">
              {(products.data ?? []).map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3 last:border-0"
                >
                  <div>
                    <p className="text-sm font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.unit} · currently {formatPeso(p.price)}
                    </p>
                  </div>
                  <div className="flex items-end gap-2">
                    <div>
                      <label
                        className="mb-1 block text-xs text-muted-foreground"
                        htmlFor={`price-${p.id}`}
                      >
                        New price (₱)
                      </label>
                      <Input
                        id={`price-${p.id}`}
                        type="number"
                        min="0"
                        step="0.01"
                        className="w-32"
                        value={draft[p.id] ?? ""}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      />
                    </div>
                    <Button
                      variant="outline"
                      loading={update.pending}
                      onClick={async () => {
                        const saved = await update.mutate(p.id, {
                          price: Number(draft[p.id] ?? p.price),
                        });
                        if (saved) {
                          setToast(`${p.name} price updated`);
                          void products.refetch();
                        }
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {update.error ? <p className="mt-3 text-sm text-destructive">{update.error}</p> : null}
        </CardBody>
      </Card>
      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
