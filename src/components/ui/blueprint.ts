import type { CSSProperties } from "react";

/** Retícula fina para fondos oscuros (login e inicio); se desvanece hacia el texto. */
export const BLUEPRINT_STYLE: CSSProperties = {
  backgroundImage: [
    "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px)",
    "linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
    "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
    "linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)",
  ].join(","),
  backgroundSize: "24px 24px, 24px 24px, 120px 120px, 120px 120px",
  WebkitMaskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.5) 35%, #000 75%)",
  maskImage: "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.5) 35%, #000 75%)",
};
