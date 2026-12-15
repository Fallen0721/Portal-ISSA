import { Outlet } from "react-router-dom";
import { SubNav } from "../../components/ui/SubNav";

const sections = [
  { to: "/fia/salud", label: "Salud" },
  { to: "/fia/vida", label: "Vida" },
  { to: "/fia/viaje", label: "Viaje" },
];

export const FiaLayout = () => (
  <div className="space-y-5">
    <SubNav items={sections} ariaLabel="Líneas de Gestión FIA" />
    <Outlet />
  </div>
);
