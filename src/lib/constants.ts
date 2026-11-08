/** Status enums shared across modules. */
// ASSUMPTION: these status strings match the backend's enum values verbatim.

export const ORDER_STATUS = [
  "pending",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUS)[number];

export const DELIVERY_STATUS = [
  "assigned",
  "in_transit",
  "delivered",
  "failed",
  "cancelled",
] as const;
/** What a rider may set a stop to. "cancelled" comes only from the customer cancelling. */
export const RIDER_SETTABLE_STATUS = ["assigned", "in_transit", "delivered", "failed"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUS)[number];

export const PAYMENT_METHODS = ["cash", "gcash_manual", "utang"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  gcash_manual: "GCash (manual)",
  utang: "Utang (credit)",
};

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  preparing: "Preparing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  unassigned: "Unassigned",
  assigned: "Assigned",
  in_transit: "In transit",
  failed: "Failed",
  paid: "Paid",
  unpaid: "Unpaid",
  partial: "Partial",
  ok: "OK",
  low: "Low",
  critical: "Critical",
};

/** Low-stock thresholds are backend-driven; this is the UI fallback. */
export const DEFAULT_LOW_STOCK_THRESHOLD = 20;
