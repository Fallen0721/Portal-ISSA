import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasFiaSaludRouter = createGestionRouter({
  tableName: "ventas_fia_salud",
  area: "fia",
  allowedRoles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
  restrictViewByOwner: true,
  bitacoraTable: "bitacora_fia_salud",
  includeLegacyFields: false,
  cotizacionesPorCompania: true,
  extraColumns: [
    { column: "deducible", bodyKey: "deducible", type: "number", label: "Deducible" },
    { column: "fecha_renovacion", bodyKey: "fechaRenovacion", type: "date", label: "Fecha de renovación" },
  ],
});
