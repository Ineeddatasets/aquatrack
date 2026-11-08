import { api } from "./api";
import type { User } from "./types";

// POST /api/auth/login and /api/auth/register -> { token, user }; GET /api/auth/me -> user.
export type RegisterInput = {
  name: string;
  email: string;
  phone: string;
  password: string;
  /** Optional delivery address, saved on the customer record. */
  address?: string;
};

export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ token: string; user: User }>("/auth/login", { email, password }),
  /** Customer self sign-up. Returns a session, exactly like login. */
  register: (input: RegisterInput) =>
    api.post<{ token: string; user: User }>("/auth/register", input),
  me: () => api.get<User>("/auth/me"),
  logout: () => api.post<void>("/auth/logout"),
};
