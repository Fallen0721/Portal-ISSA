import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

const qs = (portal?: AppPortal) => (portal ? `?portal=${portal}` : "");

export const VendedoresService = {
  getAll: (portal?: AppPortal): Promise<CatalogItem[]> =>
    apiRequest<CatalogItem[]>(`/api/vendedores${qs(portal)}`),

  create: (nombre: string, portal?: AppPortal): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/vendedores", {
      method: "POST",
      body: { nombre, ...(portal ? { portal } : {}) },
    }),

  update: (id: string, nombre: string): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/vendedores/${id}`, { method: "PUT", body: { nombre } }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/vendedores/${id}`, { method: "DELETE" }),
};
