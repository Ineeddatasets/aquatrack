import { Outlet, createFileRoute } from "@tanstack/react-router";

import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { ROLES } from "@/lib/roles";

export const Route = createFileRoute("/customer")({
  component: () => (
    <ProtectedRoute allow={[ROLES.CUSTOMER]}>
      <Outlet />
    </ProtectedRoute>
  ),
});
