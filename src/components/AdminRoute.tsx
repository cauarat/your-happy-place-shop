import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useIsAdmin } from "@/lib/auth";

/**
 * Keeps the admin screens off the open web.
 *
 * Who counts as an admin is decided in `@/lib/auth`; this only waits for that
 * answer and sends everyone else to the admin sign-in.
 */
const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const isAdmin = useIsAdmin(user);
  const location = useLocation();

  if (loading || isAdmin === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
        Checking your access…
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
};

export default AdminRoute;
