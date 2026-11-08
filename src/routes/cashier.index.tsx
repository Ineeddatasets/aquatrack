import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { CartPanel, type CartLine } from "@/components/pos/CartPanel";
import { PaymentPanel } from "@/components/pos/PaymentPanel";
import { ProductGrid } from "@/components/pos/ProductGrid";
import { ReceiptPreview } from "@/components/pos/ReceiptPreview";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { Modal } from "@/components/ui/Modal";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { formatPeso } from "@/lib/currency";
import { printSaleReceipt } from "@/lib/receipt-print";
import { ROLES } from "@/lib/roles";
import { customersApi } from "@/services/customersApi";
import { inventoryApi } from "@/services/inventoryApi";
import { salesApi } from "@/services/salesApi";
import type { Product, Sale } from "@/services/types";

export const Route = createFileRoute("/cashier/")({
  head: () => ({
    meta: [
      { title: "POS terminal | AquaTrack" },
      { name: "description", content: "Process walk-in refill sales, cash or utang, in pesos." },
      { property: "og:title", content: "POS terminal | AquaTrack" },
      { property: "og:description", content: "Walk-in point of sale for the refilling station." },
    ],
  }),
  component: PosPage,
});

function PosPage() {
  // Live: stock reserved by online orders and utang balances paid elsewhere stay current.
  const products = useApiQuery(() => inventoryApi.listProducts(), [], { live: true });
  const customers = useApiQuery(() => customersApi.list(), [], { live: true });
  const createSale = useMutation(salesApi.create);

  const [lines, setLines] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [receipt, setReceipt] = useState<Sale | null>(null);

  const total = useMemo(() => lines.reduce((s, l) => s + l.price * l.qty, 0), [lines]);
  const itemCount = useMemo(() => lines.reduce((s, l) => s + l.qty, 0), [lines]);

  // Whether the sale (cart and payment) is on screen; the summary bar shows when it isn't.
  const saleRef = useRef<HTMLDivElement>(null);
  const [saleInView, setSaleInView] = useState(false);
  useEffect(() => {
    const el = saleRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setSaleInView(Boolean(entry?.isIntersecting)),
      // "On screen" means clear of the bottom tab bar and the summary bar.
      { rootMargin: "0px 0px -160px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const inCart = useMemo(() => Object.fromEntries(lines.map((l) => [l.productId, l.qty])), [lines]);

  // Stock on hand per product, so the cart never asks for more than the shelf has.
  const stockOf = useMemo(
    () => Object.fromEntries((products.data ?? []).map((p) => [p.id, p.stock])),
    [products.data],
  );

  function addProduct(p: Product) {
    setLines((prev) => {
      const found = prev.find((l) => l.productId === p.id);
      if (found) {
        return prev.map((l) =>
          l.productId === p.id ? { ...l, qty: Math.min(l.qty + 1, Math.max(p.stock, l.qty)) } : l,
        );
      }
      if (p.stock <= 0) return prev;
      return [...prev, { productId: p.id, name: p.name, price: p.price, qty: 1 }];
    });
  }

  function changeQty(productId: string, qty: number) {
    setLines((prev) =>
      prev.map((l) => (l.productId === productId ? { ...l, qty } : l)).filter((l) => l.qty > 0),
    );
  }

  async function complete() {
    const customer = customers.data?.find((c) => c.id === customerId);
    const sale = await createSale.mutate({
      customerId: customerId || null,
      customerName: customer?.name ?? "Walk-in",
      items: lines.map((l) => ({ productId: l.productId, qty: l.qty })),
      paymentMethod,
      amountPaid: paymentMethod === "utang" ? 0 : Number(amountPaid || total),
      channel: "walk_in",
    });
    if (sale) {
      setReceipt(sale);
      setLines([]);
      setAmountPaid("");
      setCustomerId("");
      setPaymentMethod("cash");
      void products.refetch();
      void customers.refetch();
    }
  }

  return (
    <AppShell role={ROLES.CASHIER} title="POS terminal" subtitle="Walk-in sales">
      {/* minmax(0,…): a wide row inside must wrap, never stretch the page past the screen. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:items-start">
        <Card>
          <CardHeader title="Products" subtitle="Tap a product to add it to the sale" />
          <CardBody>
            {products.loading ? (
              <LoadingState rows={4} />
            ) : products.error ? (
              <ErrorState message={products.error} onRetry={products.refetch} />
            ) : (
              <ProductGrid products={products.data ?? []} onAdd={addProduct} inCart={inCart} />
            )}
          </CardBody>
        </Card>

        <div ref={saleRef} className="scroll-mt-20 space-y-4">
          <Card>
            <CardHeader
              title="Current sale"
              subtitle={
                itemCount > 0 ? `${itemCount} item${itemCount === 1 ? "" : "s"}` : "No items yet"
              }
              action={
                lines.length > 0 ? (
                  <Button variant="ghost" size="sm" onClick={() => setLines([])}>
                    Clear
                  </Button>
                ) : undefined
              }
            />
            <CardBody>
              <CartPanel
                lines={lines}
                stockOf={stockOf}
                onQty={changeQty}
                onRemove={(id) => setLines((prev) => prev.filter((l) => l.productId !== id))}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Payment" />
            <CardBody>
              {customers.error ? (
                <ErrorState message={customers.error} onRetry={customers.refetch} />
              ) : (
                <PaymentPanel
                  total={total}
                  customers={customers.data ?? []}
                  customerId={customerId}
                  onCustomer={setCustomerId}
                  paymentMethod={paymentMethod}
                  onPaymentMethod={setPaymentMethod}
                  amountPaid={amountPaid}
                  onAmountPaid={setAmountPaid}
                  onSubmit={() => void complete()}
                  pending={createSale.pending}
                  error={createSale.error}
                  disabled={lines.length === 0}
                />
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Phones and tablets stack the sale under the products, out of sight while
          tapping items. This keeps the running sale in view until it's on screen. */}
      {itemCount > 0 && !saleInView ? (
        <div className="animate-enter fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 pl-4 shadow-pop lg:bottom-4 xl:hidden">
          <p className="min-w-0 flex-1 text-[14px]">
            <span className="text-muted-foreground">
              {itemCount} item{itemCount === 1 ? "" : "s"}
            </span>
            <span className="font-display block text-lg font-bold tracking-[-0.02em] tabular-nums">
              {formatPeso(total)}
            </span>
          </p>
          <Button
            onClick={() => saleRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            Review sale
          </Button>
        </div>
      ) : null}

      <Modal
        open={receipt !== null}
        onClose={() => setReceipt(null)}
        title="Sale completed"
        description="Print or hand the receipt to the customer."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                if (receipt) void printSaleReceipt(receipt);
              }}
            >
              Print receipt
            </Button>
            <Button onClick={() => setReceipt(null)}>New sale</Button>
          </>
        }
      >
        {receipt ? <ReceiptPreview sale={receipt} /> : null}
      </Modal>
    </AppShell>
  );
}
