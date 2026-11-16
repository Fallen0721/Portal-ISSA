import { createPortalCatalogRouter } from "./portal-catalog-factory.mjs";

export const tiposCotizacionRouter = createPortalCatalogRouter({
  table: "catalogo_tipos_cotizacion",
  duplicateMessage: "Ya existe un tipo de cotización con ese nombre",
  notFoundMessage: "Tipo de cotización no encontrado",
});
