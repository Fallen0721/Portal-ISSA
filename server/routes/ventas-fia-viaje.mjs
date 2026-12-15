import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasFiaViajeRouter = createGestionRouter({
  tableName: "ventas_fia_viaje",
  area: "fia_viaje",
  allowedRoles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
  restrictViewByOwner: true,
  bitacoraTable: "bitacora_fia_viaje",
  includeLegacyFields: false,
  cotizacionesPorCompania: true,
  extraColumns: [
    { column: "tipo_poliza", bodyKey: "tipoPoliza", type: "string", label: "Tipo de póliza", maxLength: 60 },
    { column: "destino", bodyKey: "destino", type: "string", label: "Destino", maxLength: 190 },
    { column: "fecha_salida", bodyKey: "fechaSalida", type: "date", label: "Fecha de salida" },
    { column: "fecha_regreso", bodyKey: "fechaRegreso", type: "date", label: "Fecha de regreso" },
    {
      column: "cantidad_viajeros",
      bodyKey: "cantidadViajeros",
      type: "number",
      label: "Cantidad de viajeros",
      integer: true,
      min: 1,
      max: 999,
    },
  ],
  dateRules: [
    {
      start: "fechaSalida",
      end: "fechaRegreso",
      message: "La fecha de regreso no puede ser anterior a la fecha de salida",
    },
  ],
});
