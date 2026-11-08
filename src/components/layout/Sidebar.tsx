import { Link } from "@tanstack/react-router";

import { NavCount } from "./NavCount";
import { NavIcon } from "./NavIcon";
import type { BadgeCounts } from "@/hooks/useNavBadges";
import { NAV, type Role } from "@/lib/roles";

export function Sidebar({ role, badges = {} }: { role: Role; badges?: BadgeCounts }) {
  return (
    <aside className="hidden w-[264px] shrink-0 flex-col border-r border-border bg-surface px-3 py-6 [view-transition-name:staff-sidebar] lg:flex">
      <div className="mb-8 flex items-center gap-2.5 px-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <NavIcon name="droplet" className="h-4 w-4" />
        </span>
        <div>
          <p className="font-display text-[16px] leading-tight font-bold tracking-[-0.03em] text-foreground">
            AquaTrack
          </p>
          <p className="text-[12px] text-muted-foreground">Refilling Station OS</p>
        </div>
      </div>

      <nav className="space-y-0.5">
        {NAV[role].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to.split("/").length === 2 }}
            activeProps={{ className: "bg-secondary text-secondary-foreground" }}
            inactiveProps={{
              className: "text-muted-foreground hover:bg-muted hover:text-foreground",
            }}
            className="flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[14px] font-semibold tracking-[-0.01em] transition-colors"
          >
            <NavIcon name={item.icon} className="h-[18px] w-[18px]" />
            <span className="flex-1">{item.label}</span>
            {item.badge ? <NavCount kind={item.badge} count={badges[item.badge] ?? 0} /> : null}
          </Link>
        ))}
      </nav>

      <p className="mt-auto px-3.5 text-[12px] text-subtle-foreground">
        Prices in Philippine peso (₱)
      </p>
    </aside>
  );
}
