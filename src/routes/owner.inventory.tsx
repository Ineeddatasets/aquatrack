import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { InventoryTable } from "@/components/inventory/InventoryTable";
import { ProductFormModal } from "@/components/inventory/ProductFormModal";
import { StockAdjustModal } from "@/components/inventory/StockAdjustModal";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { ROLES } from "@/lib/roles";
import { inventoryApi } from "@/services/inventoryApi";
import type { Product } from "@/services/types";

export const Route = createFileRoute("/owner/inventory")({
  head: () => ({
    meta: [
      { title: "Inventory | AquaTrack" },
      {
        name: "description",
        content: "Manage products, stock adjustments, and low-stock thresholds.",
      },
      { property: "og:title", content: "Inventory | AquaTrack" },
      {
        property: "og:description",
        content: "Stock control for gallons, bottles, and containers.",
      },
    ],
  }),
  component: OwnerInventoryPage,
});

function OwnerInventoryPage() {
  const products = useApiQuery(() => inventoryApi.listProducts(), [], { live: true });
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const adjust = useMutation(inventoryApi.adjustStock);
  const create = useMutation(inventoryApi.createProduct);
  const update = useMutation(inventoryApi.updateProduct);
  const uploadPhoto = useMutation(inventoryApi.uploadImage);
  const removePhoto = useMutation(inventoryApi.removeImage);
  const photoPending = uploadPhoto.pending || removePhoto.pending;
  const photoError = uploadPhoto.error ?? removePhoto.error;

  return (
    <AppShell role={ROLES.OWNER} title="Inventory" subtitle="Products and stock on hand">
      <Card>
        <CardHeader
          title="Products"
          subtitle="Adjust stock or edit product details"
          action={<Button onClick={() => setCreating(true)}>New product</Button>}
        />
        <CardBody>
          <InventoryTable
            products={products.data}
            loading={products.loading}
            error={products.error}
            onRetry={products.refetch}
            onAdjust={setAdjusting}
            onEdit={setEditing}
          />
        </CardBody>
      </Card>

      <StockAdjustModal
        product={adjusting}
        onClose={() => setAdjusting(null)}
        pending={adjust.pending}
        error={adjust.error}
        onSubmit={async (delta, reason) => {
          if (!adjusting) return;
          const saved = await adjust.mutate(adjusting.id, delta, reason);
          if (saved) {
            setAdjusting(null);
            setToast("Stock updated");
            void products.refetch();
          }
        }}
      />

      <ProductFormModal
        open={creating || editing !== null}
        product={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        pending={create.pending || update.pending || photoPending}
        error={
          create.error ??
          update.error ??
          (photoError ? `The product was saved, but its photo wasn't: ${photoError}` : null)
        }
        onSubmit={async (values, photo) => {
          uploadPhoto.reset();
          removePhoto.reset();
          const saved = editing
            ? await update.mutate(editing.id, values)
            : await create.mutate(values);
          if (!saved) return;

          // The photo goes up once the product exists (a new one has no id before this).
          const withPhoto =
            photo.kind === "set"
              ? await uploadPhoto.mutate(saved.id, photo.dataUrl)
              : photo.kind === "remove"
                ? await removePhoto.mutate(saved.id)
                : saved;
          void products.refetch();
          if (!withPhoto) {
            // Keep the form open on the saved product, so a retry edits it rather
            // than creating a second copy.
            setCreating(false);
            setEditing(saved);
            return;
          }
          setCreating(false);
          setEditing(null);
          setToast(editing ? "Product saved" : `${saved.name} added`);
        }}
      />

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
