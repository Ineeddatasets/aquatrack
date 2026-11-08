/**
 * Which uploaded photo each product shows, shared across the app.
 *
 * Product lists carry `imageVersion`, but many screens only know a product's id
 * and name (cart lines, order items, a rider's load list). They look the version
 * up here, so an uploaded photo shows everywhere, not only where the full product
 * was loaded. The table fills from any product list fetched through inventoryApi,
 * loads itself once if a screen needs it first, and refreshes on realtime changes.
 */
import { useSyncExternalStore } from "react";

import { API_BASE_URL, api } from "./api";
import { subscribeToChanges } from "./realtime";
import type { Product } from "./types";

const versions = new Map<string, number | null>();
const listeners = new Set<() => void>();
let loaded = false;
let loading = false;
let stopListening: (() => void) | null = null;

function notify(): void {
  for (const listener of listeners) listener();
}

/** Records the photo versions of products just fetched or saved. */
export function rememberProducts<T extends Pick<Product, "id" | "imageVersion">[]>(products: T): T {
  let changed = false;
  for (const p of products) {
    const version = p.imageVersion ?? null;
    if (versions.get(p.id) !== version) changed = true;
    versions.set(p.id, version);
  }
  loaded = true;
  if (changed) notify();
  return products;
}

function load(): void {
  if (loading || typeof window === "undefined") return;
  loading = true;
  void api
    .get<Product[]>("/products")
    .then(rememberProducts)
    .catch(() => undefined) // no photo info: screens fall back to the built-in pictures
    .finally(() => {
      loading = false;
    });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!loaded) load();
  // A photo uploaded elsewhere shows up without a reload.
  stopListening ??= subscribeToChanges((topics) => {
    if (topics.includes("products") || topics.includes("*")) load();
  });
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopListening?.();
      stopListening = null;
    }
  };
}

/**
 * The photo version to show for a product. `known` is the version on a full
 * product object when the caller has one; it wins, being the freshest.
 */
export function useImageVersion(id: string, known?: number | null): number | null {
  const stored = useSyncExternalStore(
    subscribe,
    () => versions.get(id) ?? null,
    () => null,
  );
  return known !== undefined ? known : stored;
}

/** Where an uploaded photo is served. The version makes every upload a new address. */
export function productImageUrl(id: string, version: number): string {
  return `${API_BASE_URL}/products/${encodeURIComponent(id)}/image?v=${version}`;
}
