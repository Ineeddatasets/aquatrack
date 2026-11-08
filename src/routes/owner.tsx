import { Outlet, createFileRoute } from "@tanstack/react-router";

import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { ROLES } from "@/lib/roles";

export const Route = createFileRoute("/owner")({
  component: () => (
    <ProtectedRoute allow={[ROLES.OWNER]}>
      <Outlet />
    </ProtectedRoute>
  ),
});
