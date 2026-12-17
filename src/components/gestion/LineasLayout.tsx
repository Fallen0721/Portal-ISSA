import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import type { ModuleKey } from "../../types/models";
import { can } from "../../utils/permissions";
import { SubNav } from "../ui/SubNav";

interface LineasLayoutProps {
  lineas: readonly { to: string; label: string; module: ModuleKey }[];
  ariaLabel: string;
}

/** Pestañas de las líneas a las que el rol tiene acceso; abre la primera. */
export const LineasLayout = ({ lineas, ariaLabel }: LineasLayoutProps) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const visibles = lineas.filter((linea) => user && can(user, linea.module));

  if (!visibles.some((linea) => pathname.startsWith(linea.to))) {
    return <Navigate to={visibles[0]?.to ?? "/"} replace />;
  }

  return (
    <div className="space-y-5">
      {visibles.length > 1 && <SubNav items={visibles} ariaLabel={ariaLabel} />}
      <Outlet />
    </div>
  );
};
