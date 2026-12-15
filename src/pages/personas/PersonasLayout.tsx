import { Outlet } from "react-router-dom";
import { SubNav } from "../../components/ui/SubNav";

const sections = [
  { to: "/personas/vida", label: "Vida" },
  { to: "/personas/salud", label: "Salud" },
];

export const PersonasLayout = () => (
  <div className="space-y-5">
    <SubNav items={sections} ariaLabel="Líneas de Gestión Personas" />
    <Outlet />
  </div>
);
