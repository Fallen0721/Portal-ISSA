import type { CotizacionEstado, ResultadoComercial } from "../types/models";
import type { StatusGlyphKind, StatusTone } from "../components/ui/StatusText";

interface StatusMark {
  kind: StatusGlyphKind;
  tone: StatusTone;
}

export const COTIZACION_MARK: Record<CotizacionEstado, StatusMark> = {
  Solicitada: { kind: "empty", tone: "info" },
  "En revisión interna": { kind: "empty", tone: "neutral" },
  "Enviada al cliente": { kind: "half", tone: "info" },
  Aceptada: { kind: "full", tone: "positive" },
  "No elegida": { kind: "square", tone: "neutral" },
  "Declinada por la compañía": { kind: "triangle", tone: "critical" },
  Rechazada: { kind: "square", tone: "negative" },
};

/**
 * Marca visual de una gestión según su avance: prospecto (círculo vacío),
 * en proceso (medio), ganada (lleno), perdida (cuadro) y cancelada (triángulo).
 */
export const gestionMark = (item: {
  resultadoComercial: ResultadoComercial;
  prospecto?: boolean;
}): StatusMark => {
  switch (item.resultadoComercial) {
    case "ganada":
      return { kind: "full", tone: "positive" };
    case "perdida":
      return { kind: "square", tone: "negative" };
    case "cancelada":
      return { kind: "triangle", tone: "critical" };
    default:
      return item.prospecto ? { kind: "empty", tone: "neutral" } : { kind: "half", tone: "info" };
  }
};
