import type {
  ConversionInput,
  Prospecto,
  ProspectoEstado,
  ProspectoInput,
  ProspectoLinea,
  RevisionDuplicados,
} from "../types/models";
import { ApiError, apiRequest } from "./api.service";

const BASE = "/api/prospectos";

export const ProspectosService = {
  getAll: (): Promise<Prospecto[]> => apiRequest<Prospecto[]>(BASE),

  create: (body: ProspectoInput): Promise<Prospecto> =>
    apiRequest<Prospecto>(BASE, { method: "POST", body }),

  update: (id: string, body: ProspectoInput): Promise<Prospecto> =>
    apiRequest<Prospecto>(`${BASE}/${id}`, { method: "PUT", body }),

  remove: (id: string): Promise<void> => apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),

  setEstado: (
    id: string,
    estado: Exclude<ProspectoEstado, "Convertido">,
    motivoPerdida?: string,
  ): Promise<Prospecto> =>
    apiRequest<Prospecto>(`${BASE}/${id}/estado`, {
      method: "PUT",
      body: { estado, motivoPerdida },
    }),

  enviar: (id: string, linea: ProspectoLinea, nota?: string): Promise<Prospecto> =>
    apiRequest<Prospecto>(`${BASE}/${id}/linea`, { method: "PUT", body: { linea, nota } }),

  /** Abre la gestión; `ruta` la muestra en su módulo. */
  convertir: (
    id: string,
    body: ConversionInput,
  ): Promise<{ prospecto: Prospecto; ruta: string }> =>
    apiRequest(`${BASE}/${id}/convertir`, { method: "POST", body }),

  revisarDuplicados: (contacto: {
    nombre: string;
    telefono: string;
    correo: string;
    excluirId?: string;
  }): Promise<RevisionDuplicados> =>
    apiRequest<RevisionDuplicados>(`${BASE}/duplicados`, { method: "POST", body: contacto }),
};

/** Parecidos que trae el error cuando el servidor detiene el guardado (409). */
export const duplicadosDe = (error: unknown): RevisionDuplicados | null => {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const data = error.data as Partial<RevisionDuplicados> | undefined;
  return data?.coincidencias
    ? { coincidencias: data.coincidencias, bloqueado: Boolean(data.bloqueado) }
    : null;
};
