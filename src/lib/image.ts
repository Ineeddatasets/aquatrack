/**
 * Shrinks a photo in the browser before upload. A phone photo is often 3-8 MB;
 * this brings it to about 100-300 KB, so uploads are quick on mobile data, the
 * database stays small and every customer's page loads fast.
 */

/** Longest side kept, in pixels: sharp on product cards, small in the database. */
const MAX_SIDE = 1200;
/** Must stay under the server's 700 KB limit (backend/src/domain/productImages.ts). */
const MAX_BYTES = 650 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export const PHOTO_ACCEPT = ACCEPTED.join(",");

/** Approximate decoded size of a base64 data URL. */
const dataUrlBytes = (url: string) => Math.ceil(((url.length - url.indexOf(",") - 1) * 3) / 4);

function encode(canvas: HTMLCanvasElement, quality: number): string {
  // WebP is smallest; browsers that can't write it hand back PNG, so use JPEG then.
  const webp = canvas.toDataURL("image/webp", quality);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", quality);
}

/**
 * Reads, resizes and re-encodes a chosen file. Re-encoding also strips anything
 * else the file carried, such as the GPS location phones write into photos.
 */
export async function prepareProductPhoto(file: File): Promise<string> {
  if (!ACCEPTED.includes(file.type)) {
    throw new Error("Choose a JPG, PNG or WebP photo.");
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error("That photo is over 25 MB. Choose a smaller one.");
  }

  let bitmap: ImageBitmap;
  try {
    // Phone photos are often stored sideways with a "rotate me" note; honor it.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("That photo couldn't be read. Try another one.");
  }

  let side = MAX_SIDE;
  for (const quality of [0.85, 0.75, 0.65]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    // Transparent PNGs get a white background instead of turning black as JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = encode(canvas, quality);
    if (dataUrlBytes(url) <= MAX_BYTES) {
      bitmap.close();
      return url;
    }
    side = Math.round(side * 0.8);
  }
  bitmap.close();
  throw new Error("That photo is too detailed to upload. Try a different one.");
}
