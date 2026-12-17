import { LineasLayout } from "../../components/gestion/LineasLayout";

const LINEAS = [
  { to: "/personas/vida", label: "Vida", module: "ventas_vida" },
  { to: "/personas/salud", label: "Salud", module: "ventas_salud" },
] as const;

export const PersonasLayout = () => (
  <LineasLayout lineas={LINEAS} ariaLabel="Líneas de Gestión Personas" />
);
