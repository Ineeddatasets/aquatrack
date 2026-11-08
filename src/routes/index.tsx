import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Plus, Receipt, ShoppingBasket, Truck, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { useAuth } from "@/auth/useAuth";
import { CustomerFooter, CustomerHeader } from "@/components/customer/CustomerShell";
import { OrderForm } from "@/components/customer/OrderForm";
import { OrderTrackingCard } from "@/components/customer/OrderTrackingCard";
import { ProductCatalogue } from "@/components/customer/ProductCatalogue";
import { ICON_STROKE } from "@/components/layout/NavIcon";
import { Reveal } from "@/components/motion/Reveal";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { ROLE_HOME, ROLES } from "@/lib/roles";
import { ordersApi } from "@/services/deliveriesApi";
import type { Order } from "@/services/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AquaTrack | Order a water refill" },
      {
        name: "description",
        content:
          "Order gallon refills, alkaline and distilled water for delivery. Peso pricing, live order tracking, receipts you can print.",
      },
      { property: "og:title", content: "AquaTrack | Order a water refill" },
      {
        property: "og:description",
        content: "Order refills for delivery and track them to your door.",
      },
    ],
  }),
  component: Landing,
});

const HERO_PHOTOS = [
  { src: "/products/p1.jpg", alt: "Rows of blue water gallons", delay: "[--enter-delay:140ms]" },
  {
    src: "/products/p4.jpg",
    alt: "Water pouring into a drinking glass",
    delay: "[--enter-delay:240ms]",
  },
  {
    src: "/products/p3.jpg",
    alt: "Glass bottle filled with water",
    delay: "[--enter-delay:340ms]",
  },
];

const HOW_IT_WORKS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: ShoppingBasket,
    title: "Choose your refills",
    text: "Pick gallon, alkaline or distilled water, set how many, and see the total in pesos.",
  },
  {
    icon: Truck,
    title: "We prepare and deliver",
    text: "Follow your order from Pending to Preparing to Out for delivery, right up to your door.",
  },
  {
    icon: Receipt,
    title: "Pay and keep the receipt",
    text: "Pay the way you chose when ordering. Every order keeps a receipt you can print.",
  },
];

const paymentLabels = Object.values(PAYMENT_METHOD_LABEL);
const paymentList = `${paymentLabels.slice(0, -1).join(", ")}, or ${paymentLabels.at(-1)}`;

const FAQS = [
  {
    q: "How can I pay?",
    a: `Choose ${paymentList} when you place your order.`,
  },
  {
    q: "How do I know where my order is?",
    a: "Open My orders. Each order shows its status as it moves from Pending to Preparing, Out for delivery, and Delivered.",
  },
  {
    q: "Will the rider be able to reach me?",
    a: "Yes. Your rider gets the contact number on your order in case they need to call when they arrive.",
  },
  {
    q: "Can I get a copy of my receipt?",
    a: "Every order has a receipt in My orders. Open the order and tap Print whenever you need a copy.",
  },
  {
    q: "Do I need an account to order?",
    a: "You can browse without one. Create a free account to place orders and track them.",
  },
];

const inkLink =
  "inline-flex items-center justify-center rounded-full bg-secondary font-semibold tracking-[-0.01em] text-secondary-foreground transition-[background-color,transform] duration-200 hover:bg-secondary/88 active:scale-[0.98]";
const outlineLink =
  "inline-flex items-center justify-center rounded-full border border-border-strong bg-card font-semibold tracking-[-0.01em] text-foreground transition-[background-color,transform] duration-200 hover:bg-muted active:scale-[0.98]";

function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  const isCustomer = user?.role === ROLES.CUSTOMER;

  useEffect(() => {
    // Staff land on their own dashboards; customers stay here, since this page is their UI.
    if (user && user.role !== ROLES.CUSTOMER) {
      void navigate({ to: ROLE_HOME[user.role], replace: true });
    }
  }, [user, navigate]);

  const recent = useApiQuery<Order[]>(
    () => (isCustomer ? ordersApi.mine() : Promise.resolve([])),
    [isCustomer],
    { live: true },
  );
  const openOrders = (recent.data ?? [])
    .filter((o) => o.status !== "delivered" && o.status !== "cancelled")
    .slice(0, 3);

  return (
    <div className="min-h-[100dvh] bg-background">
      <CustomerHeader />

      {/* ---------- Hero: copy left, photography right ---------- */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pt-10 pb-20 sm:px-8 md:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-20 lg:pb-28">
        <div>
          {isCustomer ? (
            <p className="animate-enter text-[16px] font-medium text-muted-foreground">
              Welcome back, {user?.name?.split(" ")[0]}.
            </p>
          ) : null}
          <h1
            className={`display-hero animate-enter max-w-[13ch] text-[clamp(2.75rem,6vw,5rem)] [--enter-delay:60ms] ${isCustomer ? "mt-4" : ""}`}
          >
            {/* Non-breaking spaces keep "at your door." together on the second line. */}
            Clean water, at{" "}your{" "}door.
          </h1>
          <p className="animate-enter mt-6 max-w-[46ch] text-base leading-relaxed text-muted-foreground [--enter-delay:140ms] sm:text-lg">
            Gallon refills, alkaline and distilled water. Order in pesos, track it to your door,
            keep the receipt.
          </p>
          <div className="animate-enter mt-9 flex flex-wrap items-center gap-3 [--enter-delay:220ms]">
            <a href="#order" className={`${inkLink} h-12 px-7 text-[16px]`}>
              {isCustomer ? "Order now" : "See products"}
            </a>
            <a href="#how-it-works" className={`${outlineLink} h-12 px-7 text-[16px]`}>
              How it works
            </a>
          </div>
        </div>

        <div className="grid h-[320px] grid-cols-5 grid-rows-2 gap-3 sm:h-[440px] lg:h-[540px]">
          {HERO_PHOTOS.map((photo, i) => (
            <img
              key={photo.src}
              src={photo.src}
              alt={photo.alt}
              {...(i === 0 ? { fetchPriority: "high" as const } : {})}
              className={`animate-enter-scale h-full w-full rounded-2xl bg-muted object-cover ${photo.delay} ${
                i === 0 ? "col-span-3 row-span-2" : "col-span-2"
              }`}
            />
          ))}
        </div>
      </section>

      {/* ---------- Track existing orders ---------- */}
      {isCustomer && openOrders.length > 0 ? (
        <section className="border-t border-border">
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
            <Reveal className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="display-section text-[clamp(1.5rem,3vw,2rem)]">On the way to you</h2>
              <Link
                to="/customer/orders"
                className="group inline-flex items-center gap-1.5 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                All my orders
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </Link>
            </Reveal>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {openOrders.map((order, i) => (
                <Reveal key={order.id} delay={i * 80}>
                  <OrderTrackingCard order={order} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------- Storefront: order form for customers, catalogue for visitors ---------- */}
      <section id="order" className="scroll-mt-16 border-t border-border bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <Reveal>
            <h2 className="display-section max-w-[18ch] text-[clamp(2rem,4.5vw,3.25rem)]">
              {isCustomer ? "Pick your refill. We'll bring it." : "What we deliver"}
            </h2>
            <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              {isCustomer
                ? "Add what you need, tell us where to drop it, and we'll take it from there."
                : "Refills and bottled water at today's prices. Create a free account or sign in to place an order."}
            </p>
          </Reveal>

          <div className="mt-12">
            {isCustomer ? (
              <OrderForm
                layout="grid"
                onPlaced={(order) => {
                  setToast(`Order ${order.reference} placed`);
                  void navigate({
                    to: "/customer/orders/$id",
                    params: { id: order.id },
                    search: { placed: true },
                  });
                }}
              />
            ) : (
              <ProductCatalogue />
            )}
          </div>
        </div>
      </section>

      {/* ---------- How ordering works: photo left, steps right ---------- */}
      <section id="how-it-works" className="scroll-mt-16 border-t border-border">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:gap-20 lg:py-28">
          <Reveal>
            <img
              src="/products/p2.jpg"
              alt="Water jugs with orange lids ready for delivery"
              loading="lazy"
              className="h-72 w-full rounded-2xl bg-muted object-cover sm:h-96 lg:h-[520px]"
            />
          </Reveal>
          <div>
            <Reveal>
              <h2 className="display-section max-w-[16ch] text-[clamp(2rem,4.5vw,3.25rem)]">
                How ordering works
              </h2>
            </Reveal>
            <ol className="mt-10 space-y-8">
              {HOW_IT_WORKS.map(({ icon: Icon, title, text }, i) => (
                <Reveal as="li" key={title} delay={100 + i * 110} className="flex gap-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                    <Icon className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold tracking-[-0.025em]">{title}</h3>
                    <p className="mt-1.5 max-w-[46ch] text-[16px] leading-relaxed text-muted-foreground">
                      {text}
                    </p>
                  </div>
                </Reveal>
              ))}
            </ol>
            <Reveal delay={420}>
              {isCustomer ? (
                <a href="#order" className={`${inkLink} mt-10 h-12 px-7 text-[16px]`}>
                  Order now
                </a>
              ) : (
                <Link
                  to="/signup"
                  search={{ next: "/" }}
                  className={`${inkLink} mt-10 h-12 px-7 text-[16px]`}
                >
                  Create account
                </Link>
              )}
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Good to know: questions ---------- */}
      <section id="faq" className="scroll-mt-16 border-t border-border">
        <div className="mx-auto max-w-3xl px-5 py-20 sm:px-8 lg:py-28">
          <Reveal>
            <h2 className="display-section text-[clamp(2rem,4.5vw,3.25rem)]">Good to know</h2>
          </Reveal>
          <div className="mt-10 space-y-3">
            {FAQS.map((faq, i) => (
              <Reveal key={faq.q} delay={i * 60}>
                <details className="group rounded-2xl border border-border bg-card transition-colors duration-200 hover:border-border-strong">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-semibold tracking-[-0.015em] [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <Plus
                      className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 ease-out group-open:rotate-45"
                      strokeWidth={ICON_STROKE}
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="px-5 pb-5 text-[16px] leading-relaxed text-muted-foreground group-open:animate-enter">
                    {faq.a}
                  </p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CustomerFooter />

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </div>
  );
}
