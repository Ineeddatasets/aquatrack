import type { ZodType } from "zod";

import type { Role } from "../../../src/lib/roles.ts";

/** Header on every backend response; the frontend uses it to tell the API from a dev-server 404. */
export const API_MARKER_HEADER = "x-aquatrack-api";

const MAX_BODY_BYTES = 1_000_000;

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message: string) => new HttpError(400, message);
export const unauthorized = (message = "Please sign in to continue.") =>
  new HttpError(401, message);
export const forbidden = (message = "You don't have access to this.") =>
  new HttpError(403, message);
export const notFound = (message = "Not found.") => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);

/** The signed-in user a request acts as. */
export type AuthUser = { id: string; name: string; role: Role };

export type Ctx = {
  request: Request;
  url: URL;
  params: Record<string, string>;
  /** Parsed JSON body (`undefined` when there is none). */
  body: unknown;
  user: AuthUser | null;
};

/** Handlers return the JSON payload; `undefined` becomes 204 No Content. */
export type Handler = (ctx: Ctx) => unknown | Promise<unknown>;

/**
 * Who may call a route: "public" (anyone), "signed-in" (any active user), or
 * an explicit list of roles.
 */
export type Access = "public" | "signed-in" | readonly Role[];

type Route = { method: string; segments: string[]; access: Access; handler: Handler };

export type Match =
  | { kind: "found"; route: Route; params: Record<string, string> }
  | { kind: "method-not-allowed" }
  | { kind: "not-found" };

export class Router {
  private readonly routes: Route[] = [];

  add(method: string, pattern: string, access: Access, handler: Handler): this {
    this.routes.push({ method, segments: split(pattern), access, handler });
    return this;
  }

  get = (pattern: string, access: Access, handler: Handler) =>
    this.add("GET", pattern, access, handler);
  post = (pattern: string, access: Access, handler: Handler) =>
    this.add("POST", pattern, access, handler);
  patch = (pattern: string, access: Access, handler: Handler) =>
    this.add("PATCH", pattern, access, handler);
  delete = (pattern: string, access: Access, handler: Handler) =>
    this.add("DELETE", pattern, access, handler);

  match(method: string, pathname: string): Match {
    const parts = split(pathname);
    let pathMatched = false;
    for (const route of this.routes) {
      const params = matchSegments(route.segments, parts);
      if (!params) continue;
      pathMatched = true;
      if (route.method === method) return { kind: "found", route, params };
    }
    return pathMatched ? { kind: "method-not-allowed" } : { kind: "not-found" };
  }
}

function split(path: string): string[] {
  return path.split("/").filter(Boolean);
}

function matchSegments(pattern: string[], parts: string[]): Record<string, string> | null {
  if (pattern.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const expected = pattern[i]!;
    const actual = parts[i]!;
    if (expected.startsWith(":")) params[expected.slice(1)] = decodeURIComponent(actual);
    else if (expected !== actual) return null;
  }
  return params;
}

/** Reads and parses a JSON body, enforcing a size cap. */
export async function readJsonBody(request: Request): Promise<unknown> {
  if (request.method === "GET" || request.method === "HEAD") return undefined;
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large.");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large.");
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
}

/**
 * Zod's generic messages ("Required", "Expected number…") get the field name
 * prepended; messages written into a schema reach the user as-is.
 */
const errorMap: import("zod").ZodErrorMap = (issue, ctx) => ({
  message:
    issue.path.length > 0 ? `${issue.path.join(".")}: ${ctx.defaultError}` : ctx.defaultError,
});

/** Validates input against a schema, turning the first issue into a readable 400. */
export function parse<S extends ZodType>(schema: S, data: unknown): import("zod").output<S> {
  const result = schema.safeParse(data ?? {}, { errorMap });
  if (result.success) return result.data;
  throw badRequest(result.error.issues[0]?.message ?? "Invalid input.");
}

export function json(
  status: number,
  payload: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(payload === undefined ? null : JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}
