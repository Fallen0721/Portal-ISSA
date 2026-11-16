import { createPortalCatalogRouter } from "./portal-catalog-factory.mjs";

export const tiposGestionRouter = createPortalCatalogRouter({
  table: "catalogo_tipos_gestion",
  duplicateMessage: "Ya existe un tipo de gestión con ese nombre",
  notFoundMessage: "Tipo de gestión no encontrado",
});
