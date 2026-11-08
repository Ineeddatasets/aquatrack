import type { Config } from "./config.ts";
import type { Db } from "./db/index.ts";
import { notFound, unauthorized, type AuthUser, type Ctx, type Router } from "./lib/http.ts";
import type { RealtimeHub } from "./realtime.ts";

export type Deps = {
  db: Db;
  config: Config;
  /** Where saved changes are announced for instant updates. Optional: tests may leave it out. */
  hub?: RealtimeHub;
};

/** Each routes/*.ts file registers its endpoints through one of these. */
export type RouteModule = (router: Router, deps: Deps) => void;

export const OWNER = ["owner"] as const;
export const STAFF = ["owner", "cashier"] as const;

/** The signed-in user; only call from routes that aren't "public". */
export function currentUser(ctx: Ctx): AuthUser {
  if (!ctx.user) throw unauthorized();
  return ctx.user;
}

/** A path parameter declared in the route pattern. */
export function param(ctx: Ctx, name: string): string {
  const value = ctx.params[name];
  if (!value) throw notFound();
  return value;
}
