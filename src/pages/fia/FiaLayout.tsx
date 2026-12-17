import { LineasLayout } from "../../components/gestion/LineasLayout";

const LINEAS = [
  { to: "/fia/salud", label: "Salud", module: "ventas_fia_salud" },
  { to: "/fia/vida", label: "Vida", module: "ventas_fia_vida" },
  { to: "/fia/viaje", label: "Viaje", module: "ventas_fia_viaje" },
] as const;

export const FiaLayout = () => (
  <LineasLayout lineas={LINEAS} ariaLabel="Líneas de Gestión FIA" />
);
