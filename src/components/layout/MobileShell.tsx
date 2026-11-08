import { Link, useLocation } from "@tanstack/react-router";
import { Ellipsis, LogOut, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { NavCount } from "./NavCount";
import { ICON_STROKE, NavIcon } from "./NavIcon";
import { useAuth } from "@/auth/useAuth";
import { Wordmark } from "@/components/customer/CustomerShell";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { BadgeCounts } from "@/hooks/useNavBadges";
import { NAV, type NavItem, type Role } from "@/lib/roles";

const tabClass =
  "flex flex-col items-center gap-1 py-3 text-[12px] font-semibold tracking-[-0.01em] transition-colors duration-200";

/** Top-level routes ("/owner") match exactly; deeper ones also match their sub-pages. */
const isTopLevel = (item: NavItem) => item.to.split("/").length === 2;

function matches(item: NavItem, pathname: string): boolean {
  if (isTopLevel(item)) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/**
 * Bottom tab bar for phones. Pages marked `more` in the nav config sit behind a
 * More button, so the bar keeps a handful of roomy tabs.
 */
export function MobileTabs({ role, badges = {} }: { role: Role; badges?: BadgeCounts }) {
  const items = NAV[role];
  const primary = items.filter((item) => !item.more);
  const overflow = items.filter((item) => item.more);

  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const moreButton = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);
  const wasOpen = useRef(false);

  // Picking a page closes the menu.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Focus moves into the menu when it opens and back to More when it closes.
  useEffect(() => {
    if (open) firstLink.current?.focus();
    else if (wasOpen.current) moreButton.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (items.length < 2) return null;

  const countFor = (item: NavItem) => (item.badge ? (badges[item.badge] ?? 0) : 0);
  const moreActive = overflow.some((item) => matches(item, pathname));
  // The More button carries the counts of the pages behind it.
  const moreBadged = overflow.find((item) => countFor(item) > 0);
  const moreCount = overflow.reduce((sum, item) => sum + countFor(item), 0);

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-flow-col border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl [view-transition-name:tab-bar]"
      >
        {primary.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: isTopLevel(item) }}
            activeProps={{ className: "text-foreground" }}
            inactiveProps={{ className: "text-subtle-foreground" }}
            className={`${tabClass} active:scale-95`}
          >
            <span className="relative">
              <NavIcon name={item.icon} className="h-[18px] w-[18px]" />
              {item.badge ? (
                <NavCount
                  kind={item.badge}
                  count={countFor(item)}
                  className="absolute -top-2 -right-3"
                />
              ) : null}
            </span>
            {item.label}
          </Link>
        ))}

        {overflow.length > 0 ? (
          <button
            ref={moreButton}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            className={`${tabClass} active:scale-95 ${moreActive || open ? "text-foreground" : "text-subtle-foreground"}`}
          >
            <span className="relative">
              <Ellipsis
                className={`h-[18px] w-[18px] transition-transform duration-200 ${open ? "rotate-90" : ""}`}
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              {moreBadged?.badge ? (
                <NavCount
                  kind={moreBadged.badge}
                  count={moreCount}
                  className="absolute -top-2 -right-3"
                />
              ) : null}
            </span>
            More
          </button>
        ) : null}
      </nav>

      {open ? (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="animate-fade absolute inset-0 cursor-default bg-foreground/35 backdrop-blur-[2px]"
          />
          <div
            id={menuId}
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            className="animate-sheet-up absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-card px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-pop"
          >
            <div className="flex items-center justify-between px-3 pb-2">
              <p className="text-[16px] font-semibold tracking-[-0.015em]">More</p>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="-mr-1 rounded-full p-2 text-muted-foreground transition-[background-color,color,transform] duration-200 hover:bg-muted hover:text-foreground active:scale-90"
              >
                <X className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              </button>
            </div>
            <ul className="grid gap-1">
              {overflow.map((item, i) => {
                const active = matches(item, pathname);
                return (
                  <li key={item.to}>
                    <Link
                      ref={i === 0 ? firstLink : undefined}
                      to={item.to}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[16px] font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.99] ${
                        active
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <NavIcon name={item.icon} className="h-5 w-5" />
                      <span className="flex-1">{item.label}</span>
                      {item.badge ? <NavCount kind={item.badge} count={countFor(item)} /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * Shell for the Delivery Rider views: a slim top bar, then the page title and
 * content on the page background. Built for phones, with room for side panels on a laptop.
 */
export function MobileShell({
  role,
  title,
  subtitle,
  eyebrow,
  children,
  action,
  wide = false,
}: {
  role: Role;
  title: string;
  subtitle?: string;
  /** Small line above the title, such as today's date. */
  eyebrow?: string;
  children: ReactNode;
  /** Sits under the title, above the page content (a summary card, for example). */
  action?: ReactNode;
  /** Lets the page use a laptop's full width for side panels. Phones look the same. */
  wide?: boolean;
}) {
  const { user, logout } = useAuth();
  // Top bar and content share one width, so nothing stretches edge to edge on big screens.
  const width = wide ? "max-w-6xl" : "max-w-2xl";
  const firstName = user?.name?.split(" ")[0];

  return (
    <div className="min-h-[100dvh] bg-background pb-24 lg:pb-16">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-xl">
        <div
          className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6 ${width}`}
        >
          <Link to="/rider" className="flex items-center gap-2.5" aria-label="AquaTrack, my route">
            <Wordmark />
            <span className="hidden rounded-full bg-muted px-2.5 py-0.5 text-[13px] font-semibold text-muted-foreground sm:inline">
              Rider
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {firstName ? (
              <span className="hidden text-[14px] text-muted-foreground md:inline">
                Signed in as <span className="font-semibold text-foreground">{firstName}</span>
              </span>
            ) : null}
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border-strong bg-card px-3.5 text-[14px] font-semibold text-foreground transition-[background-color,transform] duration-200 hover:bg-muted active:scale-[0.97]"
            >
              <LogOut className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className={`mx-auto ${width} px-4 pt-6 sm:px-6 sm:pt-10`}>
        <div className="animate-enter">
          {eyebrow ? (
            <p className="text-[14px] font-medium text-muted-foreground" suppressHydrationWarning>
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display mt-1 text-[30px] leading-[1.1] font-semibold tracking-[-0.035em] sm:text-[36px]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 max-w-[60ch] text-[15px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="mt-6">{action}</div> : null}
        <div className="mt-6 space-y-4">{children}</div>
      </main>
      <MobileTabs role={role} />
    </div>
  );
}
