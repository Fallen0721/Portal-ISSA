import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasFiaVidaRouter = createGestionRouter({
  tableName: "ventas_fia_vida",
  area: "fia",
  bitacoraTable: "bitacora_fia_vida",
  includeLegacyFields: false,
  cotizacionesPorCompania: true,
  extraColumns: [
    { column: "fecha_renovacion", bodyKey: "fechaRenovacion", type: "date", label: "Fecha de renovación" },
    { column: "producto_detalle", bodyKey: "productoDetalle", type: "string", label: "Detalle del producto", maxLength: 190 },
  ],
});
