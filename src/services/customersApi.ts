import { api } from "./api";
import type { CreditEntry, Customer } from "./types";

// ASSUMPTION: /api/customers CRUD, GET /api/customers/:id/credit (utang ledger),
// POST /api/customers/:id/credit/payments { amount, note }
export const customersApi = {
  list: (q?: string) => api.get<Customer[]>("/customers", { q }),
  get: (id: string) => api.get<Customer>(`/customers/${id}`),
  create: (body: Partial<Customer>) => api.post<Customer>("/customers", body),
  update: (id: string, body: Partial<Customer>) => api.patch<Customer>(`/customers/${id}`, body),
  ledger: (id: string) => api.get<CreditEntry[]>(`/customers/${id}/credit`),
  recordPayment: (id: string, amount: number, note: string) =>
    api.post<CreditEntry>(`/customers/${id}/credit/payments`, { amount, note }),
};
