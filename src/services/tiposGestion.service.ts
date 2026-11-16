import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

const qs = (portal?: AppPortal) => (portal ? `?portal=${portal}` : "");

export const TiposGestionService = {
  getAll: (portal?: AppPortal): Promise<CatalogItem[]> =>
    apiRequest<CatalogItem[]>(`/api/tipos-gestion${qs(portal)}`),

  create: (nombre: string, portal?: AppPortal): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/tipos-gestion", {
      method: "POST",
      body: { nombre, ...(portal ? { portal } : {}) },
    }),

  update: (id: string, nombre: string): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/tipos-gestion/${id}`, {
      method: "PUT",
      body: { nombre },
    }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/tipos-gestion/${id}`, { method: "DELETE" }),
};
