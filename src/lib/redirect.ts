import { ROLE_HOME, type Role } from "./roles";

/** Search params shared by /login and /signup: `?next=` is the page to return to. */
export function validateNextSearch(search: Record<string, unknown>): { next?: string } {
  return typeof search["next"] === "string" ? { next: search["next"] as string } : {};
}

/** The staff and customer areas each role may open. Everything else is public. */
const ROLE_AREAS: Record<Role, readonly string[]> = {
  owner: ["/owner"],
  cashier: ["/cashier"],
  rider: ["/rider"],
  customer: ["/customer"],
};
const ALL_AREAS = Object.values(ROLE_AREAS).flat();
const AUTH_PAGES = ["/login", "/signup"];

const inArea = (path: string, area: string) => path === area || path.startsWith(`${area}/`);

/**
 * Where to go after signing in or up: back to `next` when it's a page this
 * role can open, otherwise the role's home. Only same-site paths count, so a
 * crafted `?next=` link can't bounce someone off to another website.
 */
export function landingFor(role: Role, next?: string): string {
  const home = ROLE_HOME[role];
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;

  const path = next.split(/[?#]/)[0] ?? "/";
  if (AUTH_PAGES.includes(path)) return home;
  if (ROLE_AREAS[role].some((area) => inArea(path, area))) return next;

  // Public pages such as the storefront are for customers; staff land on their dashboards.
  const isPublic = !ALL_AREAS.some((area) => inArea(path, area));
  return isPublic && role === "customer" ? next : home;
}
