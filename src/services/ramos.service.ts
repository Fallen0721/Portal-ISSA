import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

const qs = (portal?: AppPortal) => (portal ? `?portal=${portal}` : "");

export const RamosService = {
  getAll: (portal?: AppPortal): Promise<CatalogItem[]> =>
    apiRequest<CatalogItem[]>(`/api/ramos${qs(portal)}`),

  create: (nombre: string, portal?: AppPortal): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/ramos", {
      method: "POST",
      body: { nombre, ...(portal ? { portal } : {}) },
    }),

  update: (id: string, nombre: string): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/ramos/${id}`, { method: "PUT", body: { nombre } }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/ramos/${id}`, { method: "DELETE" }),
};
