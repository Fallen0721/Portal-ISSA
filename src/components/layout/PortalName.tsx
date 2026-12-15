import { clsx } from "clsx";
import { AppPortal } from "../../types/models";

interface PortalNameProps {
  portal: AppPortal;
  className?: string;
}

/**
 * Marca del portal en texto. Cuando estén los logos de ISSA y FIA, se cambian
 * aquí y quedan en la barra superior y en el login.
 */
export const PortalName = ({ portal, className }: PortalNameProps) => (
  <span className={clsx("inline-flex items-baseline gap-1.5 whitespace-nowrap leading-none", className)}>
    <span className="font-normal opacity-60">Portal</span>
    <span className="font-semibold tracking-tight">{portal === "fia" ? "FIA" : "ISSA"}</span>
  </span>
);
