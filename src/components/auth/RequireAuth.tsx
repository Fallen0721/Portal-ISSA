import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AppPortal, ModuleKey } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";
import { can, isAdmin } from "../../utils/permissions";

interface RequireAuthProps {
  /** Basta con tener acceso a uno de estos módulos. */
  modules?: readonly ModuleKey[];
  adminOnly?: boolean;
  /** Restringe la rama a un portal; el administrador puede entrar a cualquiera. */
  portal?: AppPortal;
}

export const RequireAuth = ({ modules, adminOnly = false, portal }: RequireAuthProps) => {
  const { user, initialized, portal: effectivePortal } = useAuth();
  const location = useLocation();

  if (!initialized) return null;

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  const allowed =
    (!portal || effectivePortal === portal) &&
    (!adminOnly || isAdmin(user)) &&
    (!modules || modules.some((module) => can(user, module)));

  return allowed ? <Outlet /> : <Navigate to="/" replace />;
};
