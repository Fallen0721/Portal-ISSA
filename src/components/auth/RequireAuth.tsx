import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AppPortal, AppRole } from "../../types/models";
import { getDefaultRoute } from "../../services/auth.service";
import { useAuth } from "../../hooks/useAuth";

interface RequireAuthProps {
  allowedRoles?: AppRole[];
  /** Restringe la rama a un portal; el admin global puede entrar a cualquiera. */
  portal?: AppPortal;
}

export const RequireAuth = ({ allowedRoles, portal }: RequireAuthProps) => {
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

  if (portal && effectivePortal !== portal) {
    return <Navigate to={getDefaultRoute(user)} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRoute(user)} replace />;
  }

  return <Outlet />;
};
