import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

import { useAuth } from "./useAuth";
import { Spinner } from "@/components/ui/Spinner";
import { ROLE_HOME, ROLE_LABEL, type Role } from "@/lib/roles";

/** Gates a route subtree by role. Redirects to /login when unauthenticated. */
export function ProtectedRoute({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { user, initializing } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Captured once so the redirect target can't recursively nest ?next=...
  const intended = useRef(pathname);
  const redirected = useRef(false);

  useEffect(() => {
    if (initializing || user || redirected.current) return;
    redirected.current = true;
    const next = intended.current;
    void navigate({
      to: "/login",
      search: next && next !== "/login" ? { next } : {},
      replace: true,
    });
  }, [initializing, user, navigate]);

  if (initializing || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!allow.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="surface-card max-w-sm p-8 text-center">
          <h1 className="font-display text-2xl font-bold tracking-[-0.03em]">Not allowed</h1>
          <p className="mt-3 text-[14px] text-muted-foreground">
            You're signed in as {ROLE_LABEL[user.role]}. This area is limited to{" "}
            {allow.map((r) => ROLE_LABEL[r]).join(", ")}.
          </p>
          <Link
            to={ROLE_HOME[user.role]}
            className="mt-6 inline-flex h-11 items-center rounded-full bg-secondary px-6 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-foreground/85"
          >
            Go to my dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
