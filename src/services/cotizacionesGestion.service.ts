import { CotizacionGestion, CotizacionGestionInput } from "../types/models";
import { apiRequest } from "./api.service";

/** Rutas de gestión (ISSA y FIA) que admiten varias cotizaciones por compañía. */
export type CotizacionesBase =
  | "/api/ventas"
  | "/api/ventas-vida"
  | "/api/ventas-salud"
  | "/api/ventas-generales"
  | "/api/ventas-fia-vida"
  | "/api/ventas-fia-salud"
  | "/api/ventas-fia-viaje";

export const createCotizacionesGestionService = (base: CotizacionesBase) => {
  const url = (registroId: string, suffix = "") => `${base}/${registroId}/cotizaciones${suffix}`;
  return {
    getAll: (registroId: string) => apiRequest<CotizacionGestion[]>(url(registroId)),
    create: (registroId: string, input: CotizacionGestionInput) =>
      apiRequest<CotizacionGestion[]>(url(registroId), { method: "POST", body: input }),
    update: (registroId: string, id: string, input: CotizacionGestionInput) =>
      apiRequest<CotizacionGestion[]>(url(registroId, `/${id}`), { method: "PUT", body: input }),
    remove: (registroId: string, id: string) =>
      apiRequest<CotizacionGestion[]>(url(registroId, `/${id}`), { method: "DELETE" }),
    elegir: (registroId: string, id: string) =>
      apiRequest<CotizacionGestion[]>(url(registroId, `/${id}/elegir`), { method: "POST" }),
    reabrir: (registroId: string) =>
      apiRequest<CotizacionGestion[]>(url(registroId, "/reabrir"), { method: "POST" }),
  };
};

export type CotizacionesGestionService = ReturnType<typeof createCotizacionesGestionService>;
