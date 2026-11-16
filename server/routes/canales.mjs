import { createPortalCatalogRouter } from "./portal-catalog-factory.mjs";

export const canalesRouter = createPortalCatalogRouter({
  table: "catalogo_canales",
  duplicateMessage: "Ya existe un canal con ese nombre",
  notFoundMessage: "Canal no encontrado",
});
