import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AppPortal, AppUser, ModuleKey } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";
import { can, isAdmin } from "../../utils/permissions";

interface RequireAuthProps {
  /** Basta con tener acceso a uno de estos módulos. */
  modules?: readonly ModuleKey[];
  /** Regla propia, cuando no basta con los módulos. */
  allow?: (user: AppUser) => boolean;
  adminOnly?: boolean;
  /** Restringe la rama a un portal; el administrador puede entrar a cualquiera. */
  portal?: AppPortal;
}

export const RequireAuth = ({ modules, allow, adminOnly = false, portal }: RequireAuthProps) => {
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
    (!allow || allow(user)) &&
    (!modules || modules.some((module) => can(user, module)));

  return allowed ? <Outlet /> : <Navigate to="/" replace />;
};
