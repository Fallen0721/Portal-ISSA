import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

export const CompaniasService = {
  // `area` filtra a las compañías de esa línea. `portal` aísla el catálogo:
  // 'fia' solo compañías con área FIA; 'issa' globales o de línea ISSA.
  getAll: (area?: string, portal?: AppPortal): Promise<CatalogItem[]> => {
    const params = new URLSearchParams();
    if (area) params.set("area", area);
    if (portal) params.set("portal", portal);
    const qs = params.toString();
    return apiRequest<CatalogItem[]>(qs ? `/api/companias?${qs}` : "/api/companias");
  },

  create: (nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/companias", { method: "POST", body: { nombre, ...(extra ?? {}) } }),

  update: (id: string, nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/companias/${id}`, { method: "PUT", body: { nombre, ...(extra ?? {}) } }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/companias/${id}`, { method: "DELETE" }),
};
