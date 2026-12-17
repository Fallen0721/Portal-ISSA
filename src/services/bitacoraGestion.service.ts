import { EntradaBitacoraGestion } from "../types/models";
import { apiRequest } from "./api.service";

export interface BitacoraGestionService {
  getAll: (registroId: string) => Promise<EntradaBitacoraGestion[]>;
  create: (
    registroId: string,
    data: { contenido: string; fechaInicio?: string; fechaFinAprox?: string },
  ) => Promise<EntradaBitacoraGestion>;
  finalizar: (
    registroId: string,
    entradaId: string,
  ) => Promise<EntradaBitacoraGestion>;
}

const createBitacoraGestionService = (basePath: string): BitacoraGestionService => ({
  getAll: (registroId) =>
    apiRequest<EntradaBitacoraGestion[]>(`${basePath}/${registroId}/bitacora`),

  create: (registroId, data) =>
    apiRequest<EntradaBitacoraGestion>(`${basePath}/${registroId}/bitacora`, {
      method: "POST",
      body: data,
    }),

  finalizar: (registroId, entradaId) =>
    apiRequest<EntradaBitacoraGestion>(
      `${basePath}/${registroId}/bitacora/${entradaId}/finalizar`,
      { method: "PUT" },
    ),
});

export const ProspectosBitacoraService = createBitacoraGestionService("/api/prospectos");
export const VentasGeneralesBitacoraService = createBitacoraGestionService(
  "/api/ventas-generales",
);
export const VentasSaludBitacoraService = createBitacoraGestionService(
  "/api/ventas-salud",
);
export const VentasVidaBitacoraService = createBitacoraGestionService(
  "/api/ventas-vida",
);
export const VentasFiaSaludBitacoraService = createBitacoraGestionService(
  "/api/ventas-fia-salud",
);
export const VentasFiaVidaBitacoraService = createBitacoraGestionService(
  "/api/ventas-fia-vida",
);
export const VentasFiaViajeBitacoraService = createBitacoraGestionService(
  "/api/ventas-fia-viaje",
);
