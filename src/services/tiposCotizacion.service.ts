import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

const qs = (portal?: AppPortal) => (portal ? `?portal=${portal}` : "");

export const TiposCotizacionService = {
  getAll: (portal?: AppPortal): Promise<CatalogItem[]> =>
    apiRequest<CatalogItem[]>(`/api/tipos-cotizacion${qs(portal)}`),

  create: (nombre: string, portal?: AppPortal): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/tipos-cotizacion", {
      method: "POST",
      body: { nombre, ...(portal ? { portal } : {}) },
    }),

  update: (id: string, nombre: string): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/tipos-cotizacion/${id}`, {
      method: "PUT",
      body: { nombre },
    }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/tipos-cotizacion/${id}`, { method: "DELETE" }),
};
