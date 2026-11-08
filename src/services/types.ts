import type { DeliveryStatus, OrderStatus, PaymentMethod } from "@/lib/constants";
import type { Role } from "@/lib/roles";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  active: boolean;
};

export type Product = {
  id: string;
  name: string;
  unit: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  /**
   * Set when the owner has uploaded a photo; changes with every upload. The photo
   * is at GET /api/products/:id/image?v=<imageVersion>. Null: no uploaded photo.
   */
  imageVersion: number | null;
};

export type SaleItem = { productId: string; name: string; qty: number; price: number };

export type Sale = {
  id: string;
  reference: string;
  createdAt: string;
  cashierName: string;
  customerId: string | null;
  customerName: string;
  items: SaleItem[];
  total: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  channel: "walk_in" | "delivery";
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
  creditBalance: number;
  creditLimit: number;
  lastOrderAt: string | null;
};

export type CreditEntry = {
  id: string;
  customerId: string;
  createdAt: string;
  type: "charge" | "payment";
  amount: number;
  note: string;
  balanceAfter: number;
};

export type Order = {
  id: string;
  reference: string;
  createdAt: string;
  customerId: string;
  customerName: string;
  address: string;
  /** Number the rider calls for this delivery. */
  contactPhone: string;
  items: SaleItem[];
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paid: boolean;
  etaMinutes: number | null;
  /** The customer can still cancel: the rider hasn't set off and nothing is paid. */
  canCancel: boolean;
  /** Set when the customer cancelled; null otherwise (a failed delivery also cancels an order). */
  cancellation: { at: string; reason: string } | null;
};

/** The station's public contact details, edited by the owner in Settings. An empty string means "not set". */
export type StationContact = {
  phone: string;
  email: string;
  address: string;
  hours: string;
};

export type Delivery = {
  id: string;
  orderId: string;
  reference: string;
  sequence: number;
  customerName: string;
  phone: string;
  address: string;
  landmark?: string;
  items: SaleItem[];
  amountDue: number;
  status: DeliveryStatus;
  riderId: string | null;
  riderName: string | null;
  scheduledFor: string;
  /** Last status or payment change, which is when a finished stop was completed. */
  updatedAt: string;
  collected: number;
  paymentMethod: PaymentMethod;
  /** Present on a stop the customer cancelled; may be empty if they gave no reason. */
  cancelReason?: string;
};

export type FilterUnit = {
  id: string;
  name: string;
  installedAt: string;
  litersProcessed: number;
  lifespanLiters: number;
};

export type Alert = {
  id: string;
  kind: "low_stock" | "filter";
  severity: "low" | "critical";
  title: string;
  detail: string;
  createdAt: string;
};

/** One page of the owner's Transactions list, plus totals for everything that matches. */
export type SalesPage = {
  rows: Sale[];
  /** How many sales match the filters, across all pages. */
  total: number;
  /** Their combined value in pesos. */
  amount: number;
  page: number;
  pageSize: number;
};

export type SaleSort = "newest" | "oldest" | "highest" | "lowest";

export type SalesSummary = {
  todayTotal: number;
  todayCount: number;
  weekTotal: number;
  outstandingCredit: number;
  pendingDeliveries: number;
  byDay: { date: string; total: number }[];
  /** Last 12 months, oldest first. `date` is "YYYY-MM". */
  byMonth: { date: string; total: number }[];
  /** Last 5 years, oldest first. `date` is "YYYY". */
  byYear: { date: string; total: number }[];
  topProducts: { name: string; qty: number; total: number }[];
};
