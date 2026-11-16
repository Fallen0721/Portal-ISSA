import { AppPortal, CatalogItem } from "../types/models";
import { apiRequest } from "./api.service";

export const ProductosService = {
  // `compania` filtra el Plan por la aseguradora elegida (FIA Salud/Viaje);
  // los planes con compañía nula siguen visibles como genéricos.
  // `portal` aísla el catálogo: 'fia' solo planes con área FIA, 'issa' el resto.
  getAll: (
    area?: string,
    compania?: string,
    portal?: AppPortal,
  ): Promise<CatalogItem[]> => {
    const params = new URLSearchParams();
    if (area) params.set("area", area);
    if (compania) params.set("compania", compania);
    if (portal) params.set("portal", portal);
    const qs = params.toString();
    return apiRequest<CatalogItem[]>(qs ? `/api/productos?${qs}` : "/api/productos");
  },

  create: (nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem> =>
    apiRequest<CatalogItem>("/api/productos", { method: "POST", body: { nombre, ...(extra ?? {}) } }),

  update: (id: string, nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem> =>
    apiRequest<CatalogItem>(`/api/productos/${id}`, { method: "PUT", body: { nombre, ...(extra ?? {}) } }),

  remove: (id: string): Promise<void> =>
    apiRequest<void>(`/api/productos/${id}`, { method: "DELETE" }),
};
