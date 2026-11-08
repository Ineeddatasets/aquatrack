import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import type { Customer } from "@/services/types";

const BLANK: Partial<Customer> = { name: "", phone: "", address: "", creditLimit: 500 };

export function CustomerFormModal({
  open,
  onClose,
  onSubmit,
  pending,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: Partial<Customer>) => void;
  pending: boolean;
  error: string | null;
}) {
  const [values, setValues] = useState<Partial<Customer>>({ ...BLANK });

  // A fresh form every time it opens, so the previous customer's details
  // are never saved against a new one.
  useEffect(() => {
    if (open) setValues({ ...BLANK });
  }, [open]);

  const set = (key: keyof Customer, value: string) =>
    setValues((prev) => ({
      ...prev,
      [key]: key === "creditLimit" ? Number(value) : value,
    }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New customer"
      description="Used for delivery details and utang tracking."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} onClick={() => onSubmit(values)}>
            Save customer
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <Input value={values.name ?? ""} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Phone">
          <Input
            value={values.phone ?? ""}
            onChange={(e) => set("phone", e.target.value)}
            placeholder="0917 000 0000"
          />
        </Field>
        <Field label="Address">
          <Input value={values.address ?? ""} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label="Credit limit (₱)" hint="Maximum running utang allowed.">
          <Input
            type="number"
            min="0"
            value={values.creditLimit ?? 0}
            onChange={(e) => set("creditLimit", e.target.value)}
          />
        </Field>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    </Modal>
  );
}
