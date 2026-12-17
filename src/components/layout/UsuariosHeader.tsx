import type { ReactNode } from "react";
import { useAuth } from "../../hooks/useAuth";
import { PageHeader } from "../ui/PageHeader";
import { SubNav } from "../ui/SubNav";

/** Encabezado de Usuarios y roles, con sus dos pestañas. */
export const UsuariosHeader = ({ action }: { action: ReactNode }) => {
  const { portal } = useAuth();
  const base = portal === "fia" ? "/fia/usuarios" : "/usuarios";
  return (
    <>
      <PageHeader
        title="Usuarios y roles"
        description="Quién entra al portal y a qué módulos tiene acceso"
        actions={action}
      />
      <SubNav
        ariaLabel="Secciones de Usuarios y roles"
        items={[
          { to: base, label: "Usuarios", end: true },
          { to: `${base}/roles`, label: "Roles" },
        ]}
      />
    </>
  );
};
