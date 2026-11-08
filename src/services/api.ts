/**
 * Central API client. Every network call in the app goes through here —
 * components must never call fetch() directly.
 */
// ASSUMPTION: backend is served at VITE_API_BASE_URL (default "/api") and speaks JSON.
// ASSUMPTION: JWT is sent as `Authorization: Bearer <token>`; the access token is kept
// in localStorage under "aquatrack.token". Swap to httpOnly cookies + a /auth/refresh
// call here if the real backend uses rotating refresh tokens — only this file changes.

const BASE_URL = (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? "/api";

/**
 * The in-memory mock (src/services/mockDb.ts) is strictly opt-in, for working on
 * screens without MySQL: put VITE_USE_MOCK=true in .env.local and run npm run dev.
 * It is never switched on automatically. It once was, as a fallback whenever the
 * real API didn't answer, and that let a sign-in "succeed" with any password
 * while another app happened to be answering on the API's port. Production
 * builds never include it.
 */
export const MOCK_ENABLED = import.meta.env.DEV && import.meta.env["VITE_USE_MOCK"] === "true";

/** Where the API lives: "/api" on the same site, or a full address on another. */
export const API_BASE_URL = BASE_URL;

/** Fired when someone signs in or out, so the realtime connection can follow. */
export const TOKEN_CHANGE_EVENT = "aquatrack:token";

const announceTokenChange = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TOKEN_CHANGE_EVENT));
};
const TOKEN_KEY = "aquatrack.token";
const USER_KEY = "aquatrack.user";

/**
 * Fired when the server rejects our token and the session is dropped here, so
 * AuthContext can clear the signed-in user too. Without it the app would keep
 * showing a signed-in shell whose every request fails until a manual reload.
 */
export const UNAUTHORIZED_EVENT = "aquatrack:unauthorized";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const tokenStore = {
  get(): string | null {
    if (typeof window === "undefined") return null;
    const token = window.localStorage.getItem(TOKEN_KEY);
    // A session the mock made up is meaningless to the real API: never send it,
    // and don't let it keep a fake "signed in" screen alive.
    if (token?.startsWith("mock.") && !MOCK_ENABLED) {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
      return null;
    }
    return token;
  },
  set(token: string) {
    window.localStorage.setItem(TOKEN_KEY, token);
    announceTokenChange();
  },
  clear() {
    const hadToken = window.localStorage.getItem(TOKEN_KEY) !== null;
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    if (hadToken) announceTokenChange();
  },
  getUserRaw(): string | null {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(USER_KEY);
  },
  setUserRaw(json: string) {
    window.localStorage.setItem(USER_KEY, json);
  },
};

type Options = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
};

function buildUrl(path: string, query?: Options["query"]) {
  const qs = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  const suffix = qs.toString();
  return `${BASE_URL}${path}${suffix ? `?${suffix}` : ""}`;
}

/**
 * Every response from the AquaTrack backend carries this header. A response
 * without it came from something else (a hosting error page, or another app
 * on the API's port) and is reported as "can't reach the server", never
 * trusted, and never replaced with mock data.
 */
const API_MARKER_HEADER = "x-aquatrack-api";

/** True in opt-in demo mode, where every request is answered by the in-memory mock. */
export const usingMockBackend = () => MOCK_ENABLED;

let warnedAboutMock = false;

async function fromMock<T>(
  method: string,
  path: string,
  body: unknown,
  query: Options["query"],
): Promise<T> {
  // Loaded on demand, so builds without demo mode leave the mock out entirely.
  const { mockRequest } = await import("./mockDb");
  if (!warnedAboutMock) {
    warnedAboutMock = true;
    console.warn(
      "[api] Demo mode (VITE_USE_MOCK=true): sample data in this tab, nothing is saved.",
    );
  }
  const mocked = await mockRequest<T>(method, path, body, query);
  if (!mocked.handled) throw new ApiError("Demo mode can't do that yet.", 404);
  return mocked.data as T;
}

/** In development, say exactly what's wrong; in production, keep it plain. */
const UNREACHABLE = import.meta.env.DEV
  ? "Can't reach the AquaTrack API. Start it with npm run dev:api (or npm run dev:all)."
  : "Can't reach the AquaTrack server. Check your internet connection.";
const WRONG_SERVER = import.meta.env.DEV
  ? "Something other than the AquaTrack API answered. Another app may be using port 4000: stop it, then start AquaTrack's with npm run dev:api."
  : "Can't reach the AquaTrack server right now. Please try again shortly.";

/** Performs the request against the API (or, in opt-in demo mode, the mock). */
export async function request<T>(path: string, options: Options = {}): Promise<T> {
  const { method = "GET", body, query } = options;
  if (MOCK_ENABLED) return fromMock<T>(method, path, body, query);
  const token = tokenStore.get();

  const init: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), init);
  } catch {
    // Browsers report a failed fetch as a cryptic "Failed to fetch".
    throw new ApiError(UNREACHABLE, 0);
  }

  // Not AquaTrack's API. Its answer, even a 401, says nothing about this session,
  // so the session is left alone and nothing it sent is used.
  if (!res.headers.has(API_MARKER_HEADER)) throw new ApiError(WRONG_SERVER, 0);

  if (!res.ok) {
    let message =
      res.status === 401
        ? "Your session expired. Please sign in again."
        : `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { message?: string; error?: string };
      message = data.message ?? data.error ?? message;
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 401) {
      const hadSession = token !== null;
      tokenStore.clear();
      // Only a rejected *existing* session needs announcing; a failed sign-in
      // attempt is just a wrong password.
      if (hadSession && typeof window !== "undefined") {
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      }
    }
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, query?: Options["query"]) =>
    request<T>(path, query ? { method: "GET", query } : { method: "GET" }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),

  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
