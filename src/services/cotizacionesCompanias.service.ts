import { CotizacionCompania } from "../types/models";
import { apiRequest } from "./api.service";

export const CotizacionesCompaniasService = {
  getAll: () => apiRequest<CotizacionCompania[]>("/api/cotizaciones-companias"),
};
