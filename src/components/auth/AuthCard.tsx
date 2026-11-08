import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { ICON_STROKE, NavIcon } from "@/components/layout/NavIcon";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const PHOTOS = [
  { src: "/products/p1.jpg", alt: "Rows of blue water gallons", delay: "[--enter-delay:220ms]" },
  {
    src: "/products/p4.jpg",
    alt: "Water pouring into a drinking glass",
    delay: "[--enter-delay:300ms]",
  },
  {
    src: "/products/p3.jpg",
    alt: "Glass bottle filled with water",
    delay: "[--enter-delay:380ms]",
  },
];

const PERKS = [
  { icon: "truck", text: "Refills delivered to your door" },
  { icon: "route", text: "Follow your order to the doorstep" },
  { icon: "receipt", text: "Every receipt saved and printable" },
];

export type AuthAside = {
  /** Two lines at most on desktop. */
  headline: string;
  /** Twenty words or fewer. */
  blurb: string;
};

function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <NavIcon name="droplet" className="h-4 w-4" />
      </span>
      <span className="font-display text-base font-semibold tracking-[-0.03em] text-foreground">
        AquaTrack
      </span>
    </Link>
  );
}

/**
 * Full-screen frame for the sign-in and sign-up pages: a brand panel with
 * photography on large screens, and the form on its own canvas. Both sides
 * arrive with a short, staggered fade-up.
 */
export function AuthCard({
  title,
  subtitle,
  aside,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  aside: AuthAside;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-[100dvh] bg-background">
      {/* ---------- Brand panel ---------- */}
      <aside className="hidden w-1/2 shrink-0 flex-col border-r border-border bg-surface px-12 py-10 lg:sticky lg:top-0 lg:flex lg:h-[100dvh] xl:px-16">
        <div className="animate-fade">
          <Logo />
        </div>

        <div className="my-auto py-10">
          <h2 className="display-hero animate-enter max-w-[14ch] text-[clamp(2.75rem,min(4.6vw,8vh),4.5rem)] [--enter-delay:60ms]">
            {aside.headline}
          </h2>
          <p className="animate-enter mt-5 max-w-[42ch] text-[18px] leading-relaxed text-muted-foreground [--enter-delay:140ms]">
            {aside.blurb}
          </p>

          {/* Photography only when there's height to spare, so nothing gets clipped. */}
          <div className="mt-10 hidden h-[clamp(200px,32vh,320px)] max-w-xl grid-cols-5 grid-rows-2 gap-3 [@media(min-height:820px)]:grid">
            {PHOTOS.map((photo, i) => (
              <img
                key={photo.src}
                src={photo.src}
                alt={photo.alt}
                className={`animate-enter-scale h-full w-full rounded-2xl bg-muted object-cover ${photo.delay} ${
                  i === 0 ? "col-span-3 row-span-2" : "col-span-2"
                }`}
              />
            ))}
          </div>
        </div>

        <ul className="animate-enter grid grid-cols-3 gap-6 border-t border-border pt-6 [--enter-delay:440ms]">
          {PERKS.map((perk) => (
            <li
              key={perk.text}
              className="flex flex-col gap-3 text-[14px] leading-snug text-muted-foreground"
            >
              <NavIcon name={perk.icon} className="h-5 w-5 text-foreground" />
              {perk.text}
            </li>
          ))}
        </ul>
      </aside>

      {/* ---------- Form ---------- */}
      <main className="flex min-h-[100dvh] flex-1 flex-col">
        <header className="animate-fade flex h-20 items-center gap-2 px-6 sm:px-10">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link
              to="/"
              className="group inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-[14px] font-semibold text-muted-foreground transition-[border-color,color,transform] duration-200 hover:border-border-strong hover:text-foreground active:scale-[0.98]"
            >
              <ArrowLeft
                className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5"
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              Back to store
            </Link>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-6 pt-2 pb-12 sm:px-10">
          <div className="w-full max-w-[27rem]">
            <h1 className="display-section animate-enter text-[clamp(2.25rem,4.5vw,3rem)] [--enter-delay:80ms]">
              {title}
            </h1>
            <p className="animate-enter mt-3 text-[16px] leading-relaxed text-muted-foreground [--enter-delay:140ms]">
              {subtitle}
            </p>

            <div className="animate-enter [--enter-delay:200ms]">{children}</div>

            {footer ? (
              <div className="animate-enter mt-8 space-y-1.5 border-t border-border pt-6 text-center text-[14px] text-muted-foreground [--enter-delay:280ms]">
                {footer}
              </div>
            ) : null}
          </div>
        </div>

        <footer className="px-6 pb-6 text-center text-[13px] text-subtle-foreground sm:px-10 lg:text-left">
          AquaTrack, water refilling station
        </footer>
      </main>
    </div>
  );
}

/** A form-level error, announced to screen readers when it appears. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      key={message}
      role="alert"
      className="animate-enter rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
    >
      {message}
    </p>
  );
}
