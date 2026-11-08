import { Link, useNavigate } from "@tanstack/react-router";
import { Clock, LogOut, Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";

import { useAuth } from "@/auth/useAuth";
import { ICON_STROKE, NavIcon } from "@/components/layout/NavIcon";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useApiQuery } from "@/hooks/useApiQuery";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { ROLES } from "@/lib/roles";
import { stationApi } from "@/services/stationApi";

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <NavIcon name="droplet" className="h-4 w-4" />
      </span>
      <span
        className={`font-display text-[16px] font-semibold tracking-[-0.03em] ${compact ? "hidden sm:inline" : ""}`}
      >
        AquaTrack
      </span>
    </span>
  );
}

const navLink =
  "inline-flex h-10 items-center rounded-full px-2.5 text-[14px] font-semibold tracking-[-0.01em] whitespace-nowrap transition-colors sm:h-9 sm:px-3.5";
const navActive = { className: "bg-muted text-foreground" };
const navInactive = { className: "text-muted-foreground hover:bg-muted hover:text-foreground" };

/** Top bar for every customer-facing page: store, orders, theme, and an easy-to-find sign-out. */
export function CustomerHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isCustomer = user?.role === ROLES.CUSTOMER;

  async function signOut() {
    // Leave the signed-in pages first, so their route guard doesn't bounce to the sign-in page.
    await navigate({ to: "/" });
    logout();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-xl [view-transition-name:site-header]">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-8">
        <Link to="/" aria-label="AquaTrack store" className="shrink-0">
          <Wordmark compact={isCustomer} />
        </Link>

        {isCustomer ? (
          <>
            <nav aria-label="Your account" className="flex items-center gap-1 sm:ml-6">
              <Link
                to="/"
                activeOptions={{ exact: true }}
                activeProps={navActive}
                inactiveProps={navInactive}
                className={navLink}
              >
                Store
              </Link>
              <Link
                to="/customer/orders"
                activeProps={navActive}
                inactiveProps={navInactive}
                className={navLink}
              >
                My orders
              </Link>
            </nav>

            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <span className="hidden text-[14px] text-muted-foreground md:inline">
                Signed in as{" "}
                <span className="font-semibold text-foreground">{user?.name?.split(" ")[0]}</span>
              </span>
              {/* On phones the theme switch lives in the footer, so the header never wraps. */}
              <span className="hidden sm:inline-flex">
                <ThemeToggle />
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border-strong bg-card px-3 text-[14px] font-semibold whitespace-nowrap text-foreground transition-[background-color,transform] hover:bg-muted active:scale-[0.98] sm:h-9 sm:px-3.5"
              >
                <LogOut className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </>
        ) : (
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              to="/signup"
              search={{}}
              className="hidden h-9 items-center rounded-full px-4 text-[14px] font-semibold tracking-[-0.01em] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
            >
              Create account
            </Link>
            <Link
              to="/login"
              search={{}}
              className="inline-flex h-9 items-center rounded-full bg-secondary px-5 text-[14px] font-semibold tracking-[-0.01em] text-secondary-foreground transition-[background-color,transform] hover:bg-secondary/88 active:scale-[0.98]"
            >
              Sign in
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

// Padded to a thumb-sized target on phones; the negative margin keeps the list's spacing.
const footerLink =
  "-my-2 inline-block py-2 text-[15px] text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground";
const contactIcon = "mt-0.5 h-4 w-4 shrink-0";

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-[14px] font-semibold tracking-[-0.005em] text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3">{children}</ul>
    </div>
  );
}

/** Site footer for the customer-facing pages. */
export function CustomerFooter() {
  const { user } = useAuth();
  const isCustomer = user?.role === ROLES.CUSTOMER;
  const year = new Date().getFullYear();

  // Contact details come from the owner's Settings page; empty ones are left out.
  const { data: contact } = useApiQuery(() => stationApi.get(), [], { live: true });
  const hasContact = !!contact && Object.values(contact).some((value) => value.trim() !== "");

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:gap-16 lg:py-16">
          <div className="max-w-sm">
            <Link to="/" aria-label="AquaTrack store" className="inline-flex">
              <Wordmark />
            </Link>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              Gallon refills, alkaline and distilled water, delivered to your door. Order online and
              follow every step.
            </p>
            <div className="mt-6">
              <p className="text-[14px] font-semibold text-foreground">We accept</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {Object.values(PAYMENT_METHOD_LABEL).map((method) => (
                  <li
                    key={method}
                    className="rounded-full border border-border bg-card px-3 py-1 text-[13px] font-medium text-muted-foreground"
                  >
                    {method}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div
            className={`grid grid-cols-2 gap-8 ${hasContact ? "md:grid-cols-4" : "md:grid-cols-3"}`}
          >
            <FooterColumn title="Shop">
              <li>
                <Link to="/" hash="order" className={footerLink}>
                  Order refills
                </Link>
              </li>
              <li>
                <Link to="/" hash="how-it-works" className={footerLink}>
                  How ordering works
                </Link>
              </li>
            </FooterColumn>

            <FooterColumn title="Your account">
              {isCustomer ? (
                <li>
                  <Link to="/customer/orders" className={footerLink}>
                    My orders
                  </Link>
                </li>
              ) : (
                <>
                  <li>
                    <Link to="/login" search={{}} className={footerLink}>
                      Sign in
                    </Link>
                  </li>
                  <li>
                    <Link to="/signup" search={{}} className={footerLink}>
                      Create account
                    </Link>
                  </li>
                </>
              )}
            </FooterColumn>

            <FooterColumn title="Help">
              <li>
                <Link to="/" hash="faq" className={footerLink}>
                  Good to know
                </Link>
              </li>
              <li>
                <Link to="/customer/orders" className={footerLink}>
                  Track an order
                </Link>
              </li>
            </FooterColumn>

            {contact && hasContact ? (
              <FooterColumn title="Contact">
                {contact.phone ? (
                  <li>
                    <a
                      href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                      className={`${footerLink} inline-flex items-start gap-2`}
                    >
                      <Phone className={contactIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      {contact.phone}
                    </a>
                  </li>
                ) : null}
                {contact.email ? (
                  <li>
                    <a
                      href={`mailto:${contact.email}`}
                      className={`${footerLink} inline-flex items-start gap-2 [overflow-wrap:anywhere]`}
                    >
                      <Mail className={contactIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
                      {contact.email}
                    </a>
                  </li>
                ) : null}
                {contact.address ? (
                  <li className="flex items-start gap-2 text-[15px] text-muted-foreground">
                    <MapPin className={contactIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {contact.address}
                  </li>
                ) : null}
                {contact.hours ? (
                  <li className="flex items-start gap-2 text-[15px] text-muted-foreground">
                    <Clock className={contactIcon} strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {contact.hours}
                  </li>
                ) : null}
              </FooterColumn>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-border py-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[14px] text-muted-foreground">
            © {year} AquaTrack. Prices in Philippine peso (₱).
          </p>
          <ThemeToggle withLabel />
        </div>
      </div>
    </footer>
  );
}

/** Page frame for the signed-in customer pages (orders, order detail). */
export function CustomerShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <CustomerHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-8 pb-20 sm:px-8 sm:pt-12">
        {children}
      </main>
      <CustomerFooter />
    </div>
  );
}
