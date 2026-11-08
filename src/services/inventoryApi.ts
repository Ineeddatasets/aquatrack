import { api } from "./api";
import { rememberProducts } from "./productImages";
import type { FilterUnit, Product } from "./types";

// ASSUMPTION: /api/products CRUD, POST /api/products/:id/adjust { delta, reason },
// GET /api/filters for filter-life tracking.
const rememberProduct = (product: Product): Product => {
  rememberProducts([product]);
  return product;
};

export const inventoryApi = {
  // Every product the API returns also updates which photo each product shows, app-wide.
  listProducts: () => api.get<Product[]>("/products").then(rememberProducts),
  createProduct: (body: Partial<Product>) =>
    api.post<Product>("/products", body).then(rememberProduct),
  updateProduct: (id: string, body: Partial<Product>) =>
    api.patch<Product>(`/products/${id}`, body).then(rememberProduct),
  /** Owner only. `image` is a data URL from prepareProductPhoto (src/lib/image.ts). */
  uploadImage: (id: string, image: string) =>
    api.put<Product>(`/products/${id}/image`, { image }).then(rememberProduct),
  /** Owner only: back to the built-in picture. */
  removeImage: (id: string) => api.del<Product>(`/products/${id}/image`).then(rememberProduct),
  adjustStock: (id: string, delta: number, reason: string) =>
    api.post<Product>(`/products/${id}/adjust`, { delta, reason }),
  listFilters: () => api.get<FilterUnit[]>("/filters"),
  resetFilter: (id: string) => api.post<FilterUnit>(`/filters/${id}/reset`),
};
