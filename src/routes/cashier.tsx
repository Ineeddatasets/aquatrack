import { Outlet, createFileRoute } from "@tanstack/react-router";

import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { ROLES } from "@/lib/roles";

export const Route = createFileRoute("/cashier")({
  component: () => (
    <ProtectedRoute allow={[ROLES.CASHIER, ROLES.OWNER]}>
      <Outlet />
    </ProtectedRoute>
  ),
});
