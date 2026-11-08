import { api } from "./api";
import type { Alert } from "./types";

// ASSUMPTION: GET /api/alerts returns low-stock + filter alerts; POST /api/alerts/:id/ack
export const alertsApi = {
  list: () => api.get<Alert[]>("/alerts"),
  acknowledge: (id: string) => api.post<void>(`/alerts/${id}/ack`),
};
