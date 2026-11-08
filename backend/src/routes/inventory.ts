import { z } from "zod";

import { OWNER, STAFF, currentUser, param, type RouteModule } from "../context.ts";
import type { Product } from "../../../src/services/types.ts";
import { all, newId, one, run, transaction, updateColumns, type Db } from "../db/index.ts";
import { acknowledgeAlert, moveStock, pruneAlertAcks, visibleAlerts } from "../domain/inventory.ts";
import { decodeImageUpload, imageTime, imageTimes } from "../domain/productImages.ts";
import {
  getProduct,
  toFilter,
  toProduct,
  type FilterRow,
  type ProductRow,
} from "../domain/repo.ts";
import { notFound, parse } from "../lib/http.ts";
import { toCents } from "../lib/money.ts";

const ProductBody = z.object({
  name: z.string().trim().min(1, "Enter a product name.").max(120),
  unit: z.string().trim().min(1, "Enter a unit, e.g. 5 gal.").max(40),
  price: z
    .number({ invalid_type_error: "Enter a price." })
    .min(0, "Price can't be negative.")
    .max(1_000_000),
  stock: z
    .number()
    .int("Stock must be a whole number.")
    .min(0, "Stock can't be negative.")
    .max(1_000_000),
  lowStockThreshold: z
    .number()
    .int("Low stock threshold must be a whole number.")
    .min(0, "Low stock threshold can't be negative.")
    .max(1_000_000),
});

const AdjustBody = z.object({
  delta: z
    .number({ invalid_type_error: "Enter a quantity." })
    .int("Quantity must be a whole number.")
    .refine((n) => n !== 0, "Quantity must be at least 1.")
    .refine((n) => Math.abs(n) <= 1_000_000, "Quantity is too large."),
  reason: z.string().trim().min(1, "Enter a reason for the adjustment.").max(200),
});

/** Generous for a 700 KB photo in base64, and still under the 1 MB request cap. */
const ImageBody = z.object({
  image: z
    .string({ required_error: "Choose a photo to upload." })
    .max(990_000, "That photo is too large."),
});

/** A product as the API returns it, with its photo version. */
async function productOut(db: Db, id: string): Promise<Product> {
  return toProduct(await getProduct(db, id), await imageTime(db, id));
}

export const inventoryRoutes: RouteModule = (router, { db }) => {
  // Public: the storefront lists products to signed-out visitors.
  router.get("/products", "public", async () => {
    const rows = await all<ProductRow>(db, "SELECT * FROM products ORDER BY created_at, id");
    const photos = await imageTimes(
      db,
      rows.map((r) => r.id),
    );
    return rows.map((r) => toProduct(r, photos.get(r.id) ?? null));
  });

  router.post("/products", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const body = parse(ProductBody, ctx.body);
    return transaction(db, async (tx) => {
      const id = newId();
      await run(
        tx,
        `INSERT INTO products (id, name, unit, price_cents, stock, low_stock_threshold, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        id,
        body.name,
        body.unit,
        toCents(body.price),
        body.lowStockThreshold,
        new Date(),
      );
      if (body.stock > 0) {
        await moveStock(tx, {
          productId: id,
          delta: body.stock,
          reason: "Opening stock",
          userId: me.id,
          refType: "adjustment",
        });
      }
      await pruneAlertAcks(tx);
      return productOut(tx, id);
    });
  });

  router.patch("/products/:id", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const patch = parse(ProductBody.partial(), ctx.body);
    return transaction(db, async (tx) => {
      const product = await getProduct(tx, id, true);
      await updateColumns(tx, "products", id, {
        name: patch.name,
        unit: patch.unit,
        price_cents: patch.price === undefined ? undefined : toCents(patch.price),
        low_stock_threshold: patch.lowStockThreshold,
      });

      // Editing the count still goes through the audit trail.
      if (patch.stock !== undefined && patch.stock !== product.stock) {
        await moveStock(tx, {
          productId: id,
          delta: patch.stock - product.stock,
          reason: "Stock count edited",
          userId: me.id,
          refType: "adjustment",
        });
      }
      await pruneAlertAcks(tx);
      return productOut(tx, id);
    });
  });

  // --- photos ----------------------------------------------------------------

  /** Public, like the product list. Versioned URLs (?v=) let browsers keep a copy for good. */
  router.get("/products/:id/image", "public", async (ctx) => {
    const image = await one<{ content_type: string; data: Buffer }>(
      db,
      "SELECT content_type, data FROM product_images WHERE product_id = ?",
      param(ctx, "id"),
    );
    if (!image) throw notFound("This product has no photo.");
    const versioned = ctx.url.searchParams.has("v");
    return new Response(new Uint8Array(image.data), {
      status: 200,
      headers: {
        "Content-Type": image.content_type,
        "Content-Length": String(image.data.length),
        "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
        // Belt and braces: even if a browser second-guessed the type, nothing runs.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "Cross-Origin-Resource-Policy": "cross-origin",
      },
    });
  });

  router.add("PUT", "/products/:id/image", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { image } = parse(ImageBody, ctx.body);
    const { type, bytes } = decodeImageUpload(image);
    return transaction(db, async (tx) => {
      await getProduct(tx, id, true); // 404s for a product that doesn't exist
      await run(tx, "DELETE FROM product_images WHERE product_id = ?", id);
      await run(
        tx,
        `INSERT INTO product_images (product_id, content_type, data, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?)`,
        id,
        type,
        bytes,
        new Date(),
        me.id,
      );
      return productOut(tx, id);
    });
  });

  /** Back to the built-in picture for this product. */
  router.delete("/products/:id/image", OWNER, async (ctx) => {
    const id = param(ctx, "id");
    return transaction(db, async (tx) => {
      await getProduct(tx, id, true);
      await run(tx, "DELETE FROM product_images WHERE product_id = ?", id);
      return productOut(tx, id);
    });
  });

  router.post("/products/:id/adjust", OWNER, async (ctx) => {
    const me = currentUser(ctx);
    const id = param(ctx, "id");
    const { delta, reason } = parse(AdjustBody, ctx.body);
    return transaction(db, async (tx) => {
      await moveStock(tx, { productId: id, delta, reason, userId: me.id, refType: "adjustment" });
      await pruneAlertAcks(tx);
      return productOut(tx, id);
    });
  });

  // --- filters -------------------------------------------------------------

  router.get("/filters", OWNER, async () =>
    (await all<FilterRow>(db, "SELECT * FROM filters ORDER BY name")).map(toFilter),
  );

  router.post("/filters/:id/reset", OWNER, async (ctx) => {
    const id = param(ctx, "id");
    return transaction(db, async (tx) => {
      const changed = await run(
        tx,
        "UPDATE filters SET liters_processed = 0, installed_at = ? WHERE id = ?",
        new Date(),
        id,
      );
      if (changed === 0) throw notFound("Filter not found.");
      await pruneAlertAcks(tx);
      const [filter] = await all<FilterRow>(tx, "SELECT * FROM filters WHERE id = ?", id);
      return toFilter(filter!);
    });
  });

  // --- alerts --------------------------------------------------------------

  router.get("/alerts", STAFF, () => visibleAlerts(db));

  router.post("/alerts/:id/ack", OWNER, async (ctx) => {
    await acknowledgeAlert(db, param(ctx, "id"), currentUser(ctx).id);
    return undefined;
  });
};
