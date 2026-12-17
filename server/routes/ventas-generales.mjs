import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasGeneralesRouter = createGestionRouter({
  tableName: "ventas_generales",
  area: "danos",
  bitacoraTable: "bitacora_generales",
  prospectMode: true,
});
