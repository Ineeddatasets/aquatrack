import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { tokenStore, UNAUTHORIZED_EVENT } from "@/services/api";
import { authApi, type RegisterInput } from "@/services/authApi";
import type { User } from "@/services/types";

// ASSUMPTION: the backend returns a long-lived access token on login and has no
// refresh-token rotation yet. Token + user snapshot are cached in localStorage so a
// reload doesn't bounce the user to /login. If the real API uses httpOnly cookies or
// short-lived tokens, replace the persistence here and in services/api.ts only.

export type AuthState = {
  user: User | null;
  role: User["role"] | null;
  initializing: boolean;
  /** True while a sign-in or sign-up request is in flight. */
  loggingIn: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<User>;
  /** Creates a customer account and signs it in. */
  register: (input: RegisterInput) => Promise<User>;
  clearError: () => void;
  logout: () => void;
};

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = tokenStore.get();

    if (!token) {
      setInitializing(false);
      return;
    }

    // Optimistically restore the cached snapshot so a refresh renders instantly…
    const cached = tokenStore.getUserRaw();
    if (cached) {
      try {
        setUser(JSON.parse(cached) as User);
      } catch {
        tokenStore.clear();
      }
    }

    // …then confirm the token is still valid and refresh the snapshot.
    void authApi
      .me()
      .then((fresh) => {
        if (cancelled) return;
        tokenStore.setUserRaw(JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = (err as { status?: number }).status;
        // Only sign out on a rejected token; network hiccups keep the cached session.
        if (status === 401 || status === 403) {
          tokenStore.clear();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // The client drops the token when the server rejects it, which happens while
  // the app is open (the session expired, or an owner disabled the account).
  // Clear the user too, so protected pages send them to sign-in instead of
  // showing a signed-in shell whose every request fails.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  /** Runs a request that returns a session, and stores it on success. */
  const startSession = useCallback(
    async (request: () => Promise<{ token: string; user: User }>, fallbackMessage: string) => {
      setLoggingIn(true);
      setError(null);
      try {
        const { token, user: nextUser } = await request();
        tokenStore.set(token);
        tokenStore.setUserRaw(JSON.stringify(nextUser));
        setUser(nextUser);
        return nextUser;
      } catch (err) {
        setError(err instanceof Error ? err.message : fallbackMessage);
        throw err;
      } finally {
        setLoggingIn(false);
      }
    },
    [],
  );

  const login = useCallback(
    (email: string, password: string) =>
      startSession(() => authApi.login(email, password), "Unable to sign in."),
    [startSession],
  );

  const register = useCallback(
    (input: RegisterInput) =>
      startSession(() => authApi.register(input), "Unable to create your account."),
    [startSession],
  );

  const clearError = useCallback(() => setError(null), []);

  const logout = useCallback(() => {
    void authApi.logout().catch(() => undefined);
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      role: user?.role ?? null,
      initializing,
      loggingIn,
      error,
      login,
      register,
      clearError,
      logout,
    }),
    [user, initializing, loggingIn, error, login, register, clearError, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
