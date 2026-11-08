import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import type { Product } from "@/services/types";

const DEFAULT_REASON = "Restock";

export function StockAdjustModal({
  product,
  onClose,
  onSubmit,
  pending,
  error,
}: {
  product: Product | null;
  onClose: () => void;
  onSubmit: (delta: number, reason: string) => void;
  pending: boolean;
  error: string | null;
}) {
  const [qty, setQty] = useState("1");
  const [direction, setDirection] = useState("in");
  const [reason, setReason] = useState(DEFAULT_REASON);

  // Start clean for each product, so a previous adjustment can't be repeated by accident.
  const productId = product?.id;
  useEffect(() => {
    if (!productId) return;
    setQty("1");
    setDirection("in");
    setReason(DEFAULT_REASON);
  }, [productId]);

  return (
    <Modal
      open={product !== null}
      onClose={onClose}
      title="Adjust stock"
      {...(product ? { description: `${product.name}, currently ${product.stock}` } : {})}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={pending}
            onClick={() => onSubmit((direction === "in" ? 1 : -1) * Number(qty || 0), reason)}
          >
            Save adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Direction">
          <Select value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="in">Stock in</option>
            <option value="out">Stock out</option>
          </Select>
        </Field>
        <Field label="Quantity">
          <Input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Reason">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Restock, spoilage, count correction…"
          />
        </Field>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    </Modal>
  );
}
