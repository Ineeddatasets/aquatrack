import { Outlet, createFileRoute } from "@tanstack/react-router";

import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { ROLES } from "@/lib/roles";

export const Route = createFileRoute("/rider")({
  component: () => (
    <ProtectedRoute allow={[ROLES.RIDER]}>
      <Outlet />
    </ProtectedRoute>
  ),
});
