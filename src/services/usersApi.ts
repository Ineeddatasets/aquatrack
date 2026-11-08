import { api } from "./api";
import type { User } from "./types";

// ASSUMPTION: /api/users CRUD, PATCH /api/users/:id { role, active }
export const usersApi = {
  list: () => api.get<User[]>("/users"),
  create: (body: Partial<User> & { password?: string }) => api.post<User>("/users", body),
  update: (id: string, body: Partial<User>) => api.patch<User>(`/users/${id}`, body),
  remove: (id: string) => api.del<void>(`/users/${id}`),
};
