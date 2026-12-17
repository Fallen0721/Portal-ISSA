import type { RevisionDuplicados } from "../../types/models";
import { formatDate } from "../../utils/dates";
import { lineaLabel } from "../../utils/prospectos";
import { CheckboxField } from "../forms/FormFields";
import { Notice } from "../ui/Notice";
import { buttonStyles } from "../ui/styles";

interface DuplicadosAvisoProps {
  revision: RevisionDuplicados;
  confirmado: boolean;
  onConfirmar: (confirmado: boolean) => void;
  /** Abre el prospecto parecido (solo si el usuario puede verlo). */
  onVer: (prospectoId: string) => void;
}

/** Registros parecidos al que se escribe: se abren para revisarlos o se confirma que es otro. */
export const DuplicadosAviso = ({
  revision,
  confirmado,
  onConfirmar,
  onVer,
}: DuplicadosAvisoProps) => {
  const { coincidencias, bloqueado } = revision;
  if (coincidencias.length === 0) return null;

  return (
    <Notice tone={bloqueado ? "error" : "warning"}>
      <p className="font-semibold">
        {bloqueado
          ? "Este prospecto ya está registrado"
          : coincidencias.length === 1
            ? "Se parece a un registro que ya existe"
            : `Se parece a ${coincidencias.length} registros que ya existen`}
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {coincidencias.map((item, index) => (
          <li key={`${item.tipo}-${index}`} className="[overflow-wrap:anywhere]">
            <span className="font-medium">{item.nombre}</span> ·{" "}
            {item.tipo === "prospecto" ? "Prospecto" : "Asegurado"} en {lineaLabel(item.linea)},{" "}
            {item.estado.toLowerCase()}
            <span className="block text-[12px] leading-4 opacity-80">
              {[item.motivos[0], ...item.motivos.slice(1).map((motivo) => motivo.toLowerCase())].join(" y ")}.
              Lo lleva {item.vendedor || "otro vendedor"} desde{" "}
              {formatDate(item.fecha)}
            </span>
            {item.id ? (
              <button type="button" onClick={() => onVer(item.id!)} className={buttonStyles.link}>
                Abrir este prospecto
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {bloqueado ? (
        <p className="mt-2">
          Si debe pasar a otro vendedor, pide a la gerencia que lo reasigne.
        </p>
      ) : (
        <div className="mt-2.5">
          <CheckboxField
            label="Lo revisé y es otra persona"
            checked={confirmado}
            onChange={(event) => onConfirmar(event.target.checked)}
          />
        </div>
      )}
    </Notice>
  );
};
