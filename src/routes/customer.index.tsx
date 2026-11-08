import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { CustomerShell } from "@/components/customer/CustomerShell";
import { OrderForm } from "@/components/customer/OrderForm";
import { Toast } from "@/components/ui/Toast";

export const Route = createFileRoute("/customer/")({
  head: () => ({
    meta: [
      { title: "Order water refill | AquaTrack" },
      { name: "description", content: "Order gallon refills for delivery and track your order." },
      { property: "og:title", content: "Order water refill | AquaTrack" },
      { property: "og:description", content: "Place a refill order and track delivery." },
    ],
  }),
  component: CustomerOrderPage,
});

function CustomerOrderPage() {
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  return (
    <CustomerShell>
      <h1 className="display-section text-[clamp(2.25rem,5vw,3.25rem)]">Order a refill</h1>
      <p className="mt-3 text-[16px] text-muted-foreground">Delivered to your door.</p>
      <div className="mt-10">
        <OrderForm
          layout="grid"
          onPlaced={(order) => {
            setToast(`Order ${order.reference} placed`);
            void navigate({
              to: "/customer/orders/$id",
              params: { id: order.id },
              search: { placed: true },
            });
          }}
        />
      </div>
      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </CustomerShell>
  );
}
