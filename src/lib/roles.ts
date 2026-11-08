/** Role constants + per-role navigation config. */

export const ROLES = {
  CUSTOMER: "customer",
  CASHIER: "cashier",
  RIDER: "rider",
  OWNER: "owner",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABEL: Record<Role, string> = {
  customer: "Customer",
  cashier: "Cashier",
  rider: "Delivery Rider",
  owner: "Owner / Manager",
};

/** Landing route per role, used after login and by the index route. */
// The customer's home is the storefront at "/", since the landing page is their UI.
export const ROLE_HOME: Record<Role, string> = {
  customer: "/",
  cashier: "/cashier",
  rider: "/rider",
  owner: "/owner",
};

/** Live counts shown beside a nav item: active alerts, or delivery stops with no rider yet. */
export type NavBadge = "alerts" | "unassigned";

export type NavItem = {
  to: string;
  label: string;
  icon: string;
  /** Less-used page: on phones it moves from the bottom tab bar into the More menu. */
  more?: boolean;
  badge?: NavBadge;
};

export const NAV: Record<Role, NavItem[]> = {
  customer: [
    { to: "/", label: "Order", icon: "droplet" },
    { to: "/customer/orders", label: "My Orders", icon: "receipt" },
  ],
  cashier: [
    { to: "/cashier", label: "POS", icon: "scan" },
    { to: "/cashier/stock", label: "Stock", icon: "boxes", badge: "alerts" },
    { to: "/cashier/customers", label: "Customers", icon: "users" },
  ],
  rider: [{ to: "/rider", label: "My Route", icon: "route" }],
  owner: [
    { to: "/owner", label: "Dashboard", icon: "gauge" },
    { to: "/owner/sales", label: "Sales", icon: "receipt" },
    { to: "/owner/inventory", label: "Inventory", icon: "boxes" },
    { to: "/owner/deliveries", label: "Deliveries", icon: "truck", badge: "unassigned" },
    { to: "/owner/alerts", label: "Alerts", icon: "bell", more: true, badge: "alerts" },
    { to: "/owner/customers", label: "Customers & Utang", icon: "users", more: true },
    { to: "/owner/users", label: "Users", icon: "shield", more: true },
    { to: "/owner/prices", label: "Prices", icon: "tag", more: true },
    { to: "/owner/settings", label: "Settings", icon: "settings", more: true },
  ],
};
