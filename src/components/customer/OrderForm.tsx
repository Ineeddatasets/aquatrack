import { useEffect, useMemo, useState } from "react";

import { ProductImage } from "./ProductImage";
import { useAuth } from "@/auth/useAuth";
import { Reveal } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/LoadingState";
import { QuantityInput } from "@/components/ui/QuantityInput";
import { Select } from "@/components/ui/Select";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatPeso } from "@/lib/currency";
import { inventoryApi } from "@/services/inventoryApi";
import { ordersApi } from "@/services/deliveriesApi";
import type { Order, Product } from "@/services/types";

/** Mirrors the API's rule: 10 to 13 digits, however they're written. */
function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 13;
}

/** Stagger for cards entering together, capped so long lists don't drag. */
const stagger = (index: number) => Math.min(index, 6) * 60;

/** The signed-in customer's order form. Visitors see the read-only ProductCatalogue instead. */
export function OrderForm({
  onPlaced,
  layout = "list",
}: {
  onPlaced: (order: Order) => void;
  /** "list" suits a narrow column; "grid" is the storefront catalogue. */
  layout?: "list" | "grid";
}) {
  const { user } = useAuth();
  const {
    data: products,
    loading,
    error,
    refetch,
  } = useApiQuery(() => inventoryApi.listProducts(), [], { live: true });
  const [qty, setQty] = useState<Record<string, number>>({});
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [notes, setNotes] = useState("");
  const create = useMutation(ordersApi.create);

  // Start from the number on the account; the customer can change it for this order.
  const accountPhone = user?.phone ?? "";
  useEffect(() => {
    if (accountPhone) setPhone((current) => current || accountPhone);
  }, [accountPhone]);

  const items = useMemo(
    () =>
      Object.entries(qty)
        .filter(([, q]) => q > 0)
        .map(([productId, q]) => ({ productId, qty: q })),
    [qty],
  );

  const total = useMemo(
    () =>
      items.reduce((sum, i) => {
        const p = products?.find((x) => x.id === i.productId);
        return sum + (p ? p.price * i.qty : 0);
      }, 0),
    [items, products],
  );
  const itemCount = items.reduce((sum, i) => sum + i.qty, 0);

  if (loading) return <LoadingState rows={3} label="Loading products…" />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) return;
    if (!isValidPhone(phone)) {
      setPhoneError("Enter a contact number, e.g. 0917 555 0104.");
      return;
    }
    const order = await create.mutate({
      items,
      address,
      phone: phone.trim(),
      paymentMethod,
      notes,
    });
    if (order) {
      setQty({});
      setNotes("");
      onPlaced(order);
    }
  }

  const stepper = (p: Product) => (
    <QuantityInput
      label={p.name}
      value={qty[p.id] ?? 0}
      max={p.stock}
      onChange={(n) => setQty((prev) => ({ ...prev, [p.id]: n }))}
    />
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      {layout === "grid" ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {(products ?? []).map((p, i) => (
            <Reveal
              as="li"
              key={p.id}
              delay={stagger(i)}
              // A row on phones (photo beside the details), a card from tablets up.
              className={`surface-card group flex overflow-hidden transition-[border-color,box-shadow] duration-300 hover:shadow-raised sm:flex-col ${
                (qty[p.id] ?? 0) > 0 ? "border-primary/50" : "hover:border-border-strong"
              }`}
            >
              <div className="w-28 shrink-0 overflow-hidden border-r border-border bg-surface sm:w-auto sm:border-r-0 sm:border-b">
                <ProductImage
                  product={p}
                  className="block h-full min-h-32 w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] sm:h-40 sm:min-h-0"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                <h3 className="font-display text-[16px] font-semibold tracking-[-0.02em]">
                  {p.name}
                </h3>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {p.unit}
                  {p.stock <= 0 ? " · out of stock" : ` · ${p.stock} in stock`}
                </p>
                <p className="font-display mt-2 text-xl font-bold tracking-[-0.03em] sm:mt-4 sm:text-2xl">
                  {formatPeso(p.price)}
                </p>
                <div className="mt-3 flex justify-end sm:mt-4">{stepper(p)}</div>
              </div>
            </Reveal>
          ))}
        </ul>
      ) : (
        <ul className="space-y-2.5">
          {(products ?? []).map((p, i) => (
            <Reveal
              as="li"
              key={p.id}
              delay={stagger(i)}
              className="surface-card flex items-center gap-3 p-3"
            >
              <ProductImage product={p} className="h-14 w-14 shrink-0 rounded-xl bg-surface" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-semibold tracking-[-0.01em]">{p.name}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {formatPeso(p.price)} · {p.unit}
                  {p.stock <= 0 ? " · out of stock" : ""}
                </p>
              </div>
              {stepper(p)}
            </Reveal>
          ))}
        </ul>
      )}

      <Reveal className="surface-card space-y-4 p-5">
        <Field label="Delivery address">
          <Input
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="House no., street, barangay"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="Contact number"
            hint="Your rider calls this number if they need to reach you."
            error={phoneError}
          >
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (phoneError) setPhoneError(null);
              }}
              aria-invalid={phoneError !== null}
              placeholder="0917 555 0104"
            />
          </Field>
          <Field label="Payment method">
            <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Notes (optional)">
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Landmark, gate color, preferred time…"
          />
        </Field>
      </Reveal>

      {create.error ? (
        <div className="animate-fade">
          <ErrorState message={create.error} />
        </div>
      ) : null}

      <div
        className={`flex items-center gap-4 rounded-2xl border border-border bg-card p-3 pl-4 shadow-pop sm:block sm:p-4 ${
          layout === "grid" ? "sticky bottom-3 sm:bottom-4" : "sticky bottom-20"
        }`}
      >
        {/* One slim row on phones, so the bar doesn't hide the products behind it. */}
        <div className="flex min-w-0 flex-1 flex-col text-sm sm:mb-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-muted-foreground">
            Total
            {itemCount > 0 ? (
              <span className="sm:hidden">
                , {itemCount} item{itemCount === 1 ? "" : "s"}
              </span>
            ) : null}
          </span>
          {/* Keyed by total so the figure eases in whenever it changes. */}
          <span
            key={total}
            className="font-display animate-fade text-xl font-bold tracking-[-0.03em] sm:text-2xl"
          >
            {formatPeso(total)}
          </span>
        </div>
        <Button
          type="submit"
          size="lg"
          loading={create.pending}
          disabled={items.length === 0}
          className="shrink-0 sm:w-full"
        >
          Place order
        </Button>
      </div>
    </form>
  );
}
