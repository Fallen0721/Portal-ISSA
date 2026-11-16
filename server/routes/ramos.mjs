import { createPortalCatalogRouter } from "./portal-catalog-factory.mjs";

export const ramosRouter = createPortalCatalogRouter({
  table: "catalogo_ramos",
  duplicateMessage: "Ya existe un ramo con ese nombre",
  notFoundMessage: "Ramo no encontrado",
});
