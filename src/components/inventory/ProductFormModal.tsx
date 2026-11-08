import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ProductImage } from "@/components/customer/ProductImage";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { PHOTO_ACCEPT, prepareProductPhoto } from "@/lib/image";
import type { Product } from "@/services/types";

/** What to do with the product's photo when the form is saved. */
export type PhotoChange = { kind: "keep" } | { kind: "set"; dataUrl: string } | { kind: "remove" };

const BLANK: Partial<Product> = {
  name: "",
  unit: "5 gal",
  price: 0,
  stock: 0,
  lowStockThreshold: 20,
};

export function ProductFormModal({
  open,
  product,
  onClose,
  onSubmit,
  pending,
  error,
}: {
  open: boolean;
  product?: Product | null;
  onClose: () => void;
  onSubmit: (values: Partial<Product>, photo: PhotoChange) => void;
  pending: boolean;
  error: string | null;
}) {
  const [values, setValues] = useState<Partial<Product>>({ ...BLANK });
  const [photo, setPhoto] = useState<PhotoChange>({ kind: "keep" });
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Load the product being edited, and blank the form for a new one, so
  // "New product" never opens pre-filled with the product edited before it.
  const productId = product?.id;
  useEffect(() => {
    if (!open) return;
    setValues(product ? { ...product } : { ...BLANK });
    setPhoto({ kind: "keep" });
    setPhotoError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, productId]);

  const set = (key: keyof Product, value: string) =>
    setValues((prev) => ({
      ...prev,
      [key]: key === "name" || key === "unit" ? value : Number(value),
    }));

  const hasUploaded = (product?.imageVersion ?? null) !== null;

  async function choose(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    setPreparing(true);
    try {
      setPhoto({ kind: "set", dataUrl: await prepareProductPhoto(file) });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "That photo couldn't be used.");
    } finally {
      setPreparing(false);
      // Choosing the same file again should still trigger a change.
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const previewName = values.name?.trim() || "New product";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? "Edit product" : "New product"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} disabled={preparing} onClick={() => onSubmit(values, photo)}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <span className="mb-2 block text-[14px] font-medium tracking-[-0.005em] text-foreground">
            Photo
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void choose(e.dataTransfer.files[0]);
              }}
              aria-label={hasUploaded || photo.kind === "set" ? "Change photo" : "Upload a photo"}
              className={`group relative h-28 w-36 shrink-0 overflow-hidden rounded-xl border bg-surface transition-[border-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                dragging
                  ? "border-primary ring-2 ring-primary/30"
                  : "border-border hover:border-border-strong"
              }`}
            >
              {photo.kind === "set" ? (
                <img src={photo.dataUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <ProductImage
                  product={{
                    id: product?.id ?? "new",
                    name: previewName,
                    imageVersion: photo.kind === "remove" ? null : (product?.imageVersion ?? null),
                  }}
                  className="h-full w-full"
                />
              )}
              <span
                className={`absolute inset-0 flex items-center justify-center bg-foreground/45 text-background transition-opacity duration-200 ${
                  preparing ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
                aria-hidden="true"
              >
                {preparing ? (
                  <span className="text-[13px] font-semibold">Preparing…</span>
                ) : (
                  <ImagePlus className="h-6 w-6" strokeWidth={ICON_STROKE} />
                )}
              </span>
            </button>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={preparing}
                  onClick={() => fileInput.current?.click()}
                >
                  {hasUploaded || photo.kind === "set" ? "Change photo" : "Upload photo"}
                </Button>
                {photo.kind === "set" || (hasUploaded && photo.kind === "keep") ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={preparing}
                    onClick={() => {
                      setPhotoError(null);
                      setPhoto(hasUploaded ? { kind: "remove" } : { kind: "keep" });
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {photo.kind === "remove"
                  ? "The photo will be removed when you save."
                  : "JPG, PNG or WebP. Drop one on the picture, or choose a file. Large photos are shrunk automatically."}
              </p>
              {photoError ? (
                <p className="text-xs font-medium text-destructive" role="alert">
                  {photoError}
                </p>
              ) : null}
            </div>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={PHOTO_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </div>

        <Field label="Product name">
          <Input value={values.name ?? ""} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Unit">
          <Input value={values.unit ?? ""} onChange={(e) => set("unit", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (₱)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={values.price ?? 0}
              onChange={(e) => set("price", e.target.value)}
            />
          </Field>
          <Field label="Stock on hand">
            <Input
              type="number"
              min="0"
              value={values.stock ?? 0}
              onChange={(e) => set("stock", e.target.value)}
            />
          </Field>
        </div>
        <Field label="Low stock threshold" hint="Alert fires at or below this quantity.">
          <Input
            type="number"
            min="0"
            value={values.lowStockThreshold ?? 0}
            onChange={(e) => set("lowStockThreshold", e.target.value)}
          />
        </Field>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    </Modal>
  );
}
