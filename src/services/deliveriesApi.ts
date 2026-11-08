import { api } from "./api";
import type { Delivery, Order } from "./types";

// ASSUMPTION: GET /api/deliveries?riderId=&date=, POST /api/deliveries/:id/status
// { status }, POST /api/deliveries/:id/collect { amount, method },
// POST /api/deliveries/:id/assign { riderId }, and /api/orders for customer orders.
export const deliveriesApi = {
  list: (params?: { riderId?: string; date?: string; status?: string }) =>
    api.get<Delivery[]>("/deliveries", params),
  get: (id: string) => api.get<Delivery>(`/deliveries/${id}`),
  setStatus: (id: string, status: string) =>
    api.post<Delivery>(`/deliveries/${id}/status`, { status }),
  collect: (id: string, amount: number, method: string) =>
    api.post<Delivery>(`/deliveries/${id}/collect`, { amount, method }),
  assign: (id: string, riderId: string) =>
    api.post<Delivery>(`/deliveries/${id}/assign`, { riderId }),
  /** Owner only: takes a stop off its rider's route, back to Unassigned. */
  release: (id: string) => api.post<Delivery>(`/deliveries/${id}/release`),
};

export const ordersApi = {
  mine: () => api.get<Order[]>("/orders/mine"),
  get: (id: string) => api.get<Order>(`/orders/${id}`),
  create: (body: {
    items: { productId: string; qty: number }[];
    address: string;
    /** Contact number the rider calls for this delivery. */
    phone: string;
    paymentMethod: string;
    notes?: string;
  }) => api.post<Order>("/orders", body),
  /** Customer only, before the rider sets off. The reason is optional. */
  cancel: (id: string, reason: string) => api.post<Order>(`/orders/${id}/cancel`, { reason }),
};
