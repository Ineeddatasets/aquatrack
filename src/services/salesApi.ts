import { api } from "./api";
import type { PaymentMethod } from "@/lib/constants";
import type { Sale, SaleSort, SalesPage, SalesSummary } from "./types";

// ASSUMPTION: GET /api/sales?from=&to=, POST /api/sales, GET /api/reports/summary
export type NewSalePayload = {
  customerId: string | null;
  customerName: string;
  items: { productId: string; qty: number }[];
  paymentMethod: string;
  amountPaid: number;
  channel: "walk_in" | "delivery";
};

export const salesApi = {
  list: (params?: { from?: string; to?: string; q?: string }) => api.get<Sale[]>("/sales", params),
  get: (id: string) => api.get<Sale>(`/sales/${id}`),
  create: (payload: NewSalePayload) => api.post<Sale>("/sales", payload),
  /** Owner only: one page of sales, filtered and sorted on the server. */
  page: (params: {
    from?: string;
    to?: string;
    q?: string;
    method?: PaymentMethod;
    channel?: Sale["channel"];
    sort?: SaleSort;
    page?: number;
    size?: number;
  }) => api.get<SalesPage>("/sales/page", params),
  summary: () => api.get<SalesSummary>("/reports/summary"),
};
