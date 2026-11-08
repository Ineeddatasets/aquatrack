import { useId, useState } from "react";

import { productImageUrl, useImageVersion } from "@/services/productImages";

/**
 * Product imagery, best first:
 *
 * 1. A photo the owner uploaded (Inventory, then a product's Photo field).
 * 2. The built-in photograph seeded products ship with, `public/products/<id>.jpg`.
 * 3. The inline SVG illustration below, so a card is never blank, even if a
 *    photo fails to load.
 */

/** Product ids that have a photograph on disk. */
const PHOTO_IDS = new Set(["p1", "p2", "p3", "p4", "p5"]);

function photoFor(product: { id: string }): string | null {
  return PHOTO_IDS.has(product.id) ? `/products/${product.id}.jpg` : null;
}

export function ProductImage({
  product,
  className = "",
}: {
  /** Pass `imageVersion` when you have the full product; otherwise it's looked up by id. */
  product: { id: string; name: string; imageVersion?: number | null };
  className?: string;
}) {
  const version = useImageVersion(product.id, product.imageVersion);
  const uploaded = version !== null ? productImageUrl(product.id, version) : null;
  const photo = uploaded ?? photoFor(product);
  // Remembers which address failed, so a new upload gets a fresh try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!photo || failedSrc === photo) {
    return <ProductIllustration product={product} className={className} />;
  }

  return (
    <img
      src={photo}
      alt={product.name}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(photo)}
      className={`object-cover ${className}`}
    />
  );
}

type ArtKind = "gallon" | "container" | "alkaline" | "distilled" | "bottles";

const ART_BY_ID: Record<string, ArtKind> = {
  p1: "gallon",
  p2: "container",
  p3: "alkaline",
  p4: "distilled",
  p5: "bottles",
};

function artFor(product: { id: string; name: string }): ArtKind {
  const byId = ART_BY_ID[product.id];
  if (byId) return byId;
  const name = product.name.toLowerCase();
  if (name.includes("bottle")) return "bottles";
  if (name.includes("alkaline")) return "alkaline";
  if (name.includes("distilled")) return "distilled";
  if (name.includes("container")) return "container";
  return "gallon";
}

/** Body outline shared by every jug variant. */
const JUG_BODY =
  "M28 38a10 10 0 0 1 10-10h20a10 10 0 0 1 10 10v34a10 10 0 0 1-10 10H38a10 10 0 0 1-10-10z";

/**
 * Drawn fallback for products with no photograph. Transparent — the caller's
 * element supplies the backdrop (e.g. `bg-surface`) behind the letterboxed art.
 */
function ProductIllustration({
  product,
  className = "",
}: {
  product: { id: string; name: string };
  className?: string;
}) {
  const uid = useId();
  const clip = `${uid}-clip`;
  const kind = artFor(product);
  const isBottles = kind === "bottles";

  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role="img"
      aria-label={product.name}
      preserveAspectRatio="xMidYMid meet"
    >
      {isBottles ? (
        <BottlesArt clip={clip} />
      ) : (
        <>
          <clipPath id={clip}>
            <path d={JUG_BODY} />
          </clipPath>

          {/* Cap + neck */}
          <rect x="39" y="12" width="18" height="8" rx="3" fill="var(--color-foreground)" />
          <path
            d="M42 20h12v8H42z"
            fill="none"
            stroke="var(--color-foreground)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Water */}
          <g clipPath={`url(#${clip})`}>
            <path d="M28 50q10-6 20 0t20 0v34H28z" fill="var(--color-primary)" opacity="0.9" />
          </g>

          {/* Body outline */}
          <path
            d={JUG_BODY}
            fill="none"
            stroke="var(--color-foreground)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {kind === "container" ? <HandleArt /> : null}
          {kind === "alkaline" ? <DropletMark /> : null}
          {kind === "distilled" ? <BubblesMark /> : null}
        </>
      )}
    </svg>
  );
}

/** Carry handle, for the jug sold with its container. */
function HandleArt() {
  return (
    <path
      d="M68 42h6a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6h-6"
      fill="none"
      stroke="var(--color-foreground)"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** Droplet emblem marking the alkaline variant. */
function DropletMark() {
  return (
    <path
      d="M48 56c0 0 6 6.5 6 10a6 6 0 1 1-12 0c0-3.5 6-10 6-10z"
      fill="none"
      stroke="var(--color-primary-foreground)"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
  );
}

/** Bubbles marking the distilled variant. */
function BubblesMark() {
  return (
    <g fill="none" stroke="var(--color-primary-foreground)" strokeWidth="2.5">
      <circle cx="43" cy="62" r="4" />
      <circle cx="55" cy="70" r="3" />
      <circle cx="52" cy="57" r="2" />
    </g>
  );
}

/** Outline of one small bottle: neck, shoulders, straight sides, rounded base. */
function bottlePath(cx: number, top: number, bottom: number): string {
  const neckL = cx - 3;
  const neckR = cx + 3;
  const bodyL = cx - 8;
  const bodyR = cx + 8;
  const neckBottom = top + 9;
  const shoulder = top + 17;
  return [
    `M${neckL} ${top}`,
    `L${neckR} ${top}`,
    `L${neckR} ${neckBottom}`,
    `L${bodyR} ${shoulder}`,
    `L${bodyR} ${bottom - 5}`,
    `Q${bodyR} ${bottom} ${bodyR - 5} ${bottom}`,
    `L${bodyL + 5} ${bottom}`,
    `Q${bodyL} ${bottom} ${bodyL} ${bottom - 5}`,
    `L${bodyL} ${shoulder}`,
    `L${neckL} ${neckBottom}`,
    "Z",
  ].join("");
}

/** Three small bottles, for the multi-pack product. */
function BottlesArt({ clip }: { clip: string }) {
  const bottles = [
    { cx: 29, top: 32 },
    { cx: 48, top: 25 },
    { cx: 67, top: 32 },
  ];
  const bottom = 78;

  return (
    <>
      <clipPath id={clip}>
        {bottles.map((b) => (
          <path key={b.cx} d={bottlePath(b.cx, b.top, bottom)} />
        ))}
      </clipPath>

      {/* Water sits inside the bottle outlines. */}
      <g clipPath={`url(#${clip})`}>
        <rect x="16" y="52" width="64" height="30" fill="var(--color-primary)" opacity="0.9" />
      </g>

      {bottles.map((b) => (
        <g key={b.cx}>
          <rect
            x={b.cx - 4}
            y={b.top - 7}
            width="8"
            height="7"
            rx="2"
            fill="var(--color-foreground)"
          />
          <path
            d={bottlePath(b.cx, b.top, bottom)}
            fill="none"
            stroke="var(--color-foreground)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      ))}
    </>
  );
}
