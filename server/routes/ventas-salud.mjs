import { createGestionRouter } from "./gestion-factory.mjs";

export const ventasSaludRouter = createGestionRouter({
  tableName: "ventas_salud",
  area: "personas",
  bitacoraTable: "bitacora_salud",
  prospectMode: true,
});
