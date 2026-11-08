import type { ReactNode } from "react";

import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { MobileTabs } from "./MobileShell";
import { useNavBadges } from "@/hooks/useNavBadges";
import type { Role } from "@/lib/roles";

/** Desktop/tablet shell for Cashier + Owner; falls back to bottom tabs on phones. */
export function AppShell({
  role,
  title,
  subtitle,
  children,
}: {
  role: Role;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  // Fetched once here and shared by both navs, so the counts cost one set of requests.
  const badges = useNavBadges(role);

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar role={role} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={title} {...(subtitle ? { subtitle } : {})} />
        {/* Room for the bottom tab bar (and the iPhone home bar) until it gives way to the sidebar at lg. */}
        <main className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-12">
          {children}
        </main>
        <div className="lg:hidden">
          <MobileTabs role={role} badges={badges} />
        </div>
      </div>
    </div>
  );
}
