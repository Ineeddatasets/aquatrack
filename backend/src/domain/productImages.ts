/**
 * Product photos uploaded by the owner, stored in `product_images`.
 *
 * The web app shrinks a photo before sending it (src/lib/image.ts), so a typical
 * upload is 100-300 KB. Here every upload is checked by its actual bytes, not the
 * type it claims: only real JPEG, PNG and WebP images are stored, and they're
 * served with that exact type, so an upload can never be served as a web page.
 */
import { all, one, type Db } from "../db/index.ts";
import { badRequest } from "../lib/http.ts";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Largest photo kept, after decoding. Base64 adds a third, which still fits the 1 MB request cap. */
export const MAX_IMAGE_BYTES = 700 * 1024;

/** What the bytes really are, by their file signature. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const startsWith = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // "RIFF" <size> "WEBP"
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

/**
 * Turns an uploaded `data:image/...;base64,...` URL into checked bytes, or explains
 * in plain words what's wrong with it.
 */
export function decodeImageUpload(dataUrl: string): { type: ImageType; bytes: Buffer } {
  const match = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw badRequest("Upload a photo as a JPG, PNG or WebP image.");
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length === 0) throw badRequest("That photo is empty.");
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw badRequest("That photo is too large. Use one under 700 KB.");
  }
  const type = sniffImageType(bytes);
  if (!type) throw badRequest("That file isn't a JPG, PNG or WebP photo.");
  if (type !== match[1]) throw badRequest("That photo's file type doesn't match its contents.");
  return { type, bytes };
}

/** When each product's photo was last uploaded, for the products that have one. */
export async function imageTimes(
  db: Db,
  productIds: readonly string[],
): Promise<Map<string, Date>> {
  if (productIds.length === 0) return new Map();
  const rows = await all<{ product_id: string; updated_at: Date }>(
    db,
    `SELECT product_id, updated_at FROM product_images
      WHERE product_id IN (${productIds.map(() => "?").join(", ")})`,
    ...productIds,
  );
  return new Map(rows.map((r) => [r.product_id, r.updated_at]));
}

export async function imageTime(db: Db, productId: string): Promise<Date | null> {
  const row = await one<{ updated_at: Date }>(
    db,
    "SELECT updated_at FROM product_images WHERE product_id = ?",
    productId,
  );
  return row?.updated_at ?? null;
}
