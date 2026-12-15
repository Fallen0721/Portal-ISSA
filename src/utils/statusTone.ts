import type { ResultadoComercial } from "../types/models";
import type { StatusGlyphKind, StatusTone } from "../components/ui/StatusText";

interface StatusMark {
  kind: StatusGlyphKind;
  tone: StatusTone;
}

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
