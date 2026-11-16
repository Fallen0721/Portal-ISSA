import { createPortalCatalogRouter } from "./portal-catalog-factory.mjs";

export const vendedoresRouter = createPortalCatalogRouter({
  table: "catalogo_vendedores",
  duplicateMessage: "Ya existe un vendedor con ese nombre",
  notFoundMessage: "Vendedor no encontrado",
});
