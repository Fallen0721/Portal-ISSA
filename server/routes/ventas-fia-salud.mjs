import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasFiaSaludRouter = createGestionRouter({
  tableName: "ventas_fia_salud",
  area: "fia",
  bitacoraTable: "bitacora_fia_salud",
  includeLegacyFields: false,
  cotizacionesPorCompania: true,
  extraColumns: [
    { column: "deducible", bodyKey: "deducible", type: "number", label: "Deducible" },
    { column: "fecha_renovacion", bodyKey: "fechaRenovacion", type: "date", label: "Fecha de renovación" },
  ],
});
