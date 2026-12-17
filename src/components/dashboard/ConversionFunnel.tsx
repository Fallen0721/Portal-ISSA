import { useMemo } from "react";
import { Prospecto } from "../../types/models";
import { prospectosEnPeriodo } from "../../utils/commercialWorkflow";
import { Section } from "../ui/Section";

interface ConversionFunnelProps {
  /** Prospectos ya filtrados por vendedor/producto, sin recortar por periodo. */
  prospectos: Prospecto[];
  dateFrom?: string;
  dateTo?: string;
}

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

// Embudo por cohorte: de los prospectos registrados en el periodo, cuántos
// pasaron a gestión y cuántos terminaron en una venta. Cada prospecto cuenta una
// vez aunque tenga varias gestiones.
export const ConversionFunnel = ({
  prospectos,
  dateFrom = "",
  dateTo = "",
}: ConversionFunnelProps) => {
  const { registrados, convertidos, ganados } = useMemo(() => {
    const cohorte = prospectosEnPeriodo(prospectos, dateFrom, dateTo);
    const conGestion = cohorte.filter((item) => item.gestiones.length > 0);
    return {
      registrados: cohorte.length,
      convertidos: conGestion.length,
      ganados: conGestion.filter((item) =>
        item.gestiones.some((gestion) => gestion.resultadoComercial === "ganada"),
      ).length,
    };
  }, [prospectos, dateFrom, dateTo]);

  const etapas = [
    { label: "Prospectos", value: registrados, nota: "registrados en el periodo" },
    {
      label: "Pasaron a gestión",
      value: convertidos,
      nota: `${pct(convertidos, registrados)}% de los prospectos`,
    },
    { label: "Ganados", value: ganados, nota: `${pct(ganados, registrados)}% de los prospectos` },
  ];

  return (
    <Section
      title="Embudo de prospectos"
      description="Prospectos registrados en el periodo y hasta dónde llegaron. No incluye las gestiones abiertas sin prospecto."
    >
      {registrados === 0 ? (
        <p className="py-8 text-center text-[13px] text-slate-500">
          Sin prospectos registrados en el periodo.
        </p>
      ) : (
        <ol className="space-y-5">
          {etapas.map((etapa) => (
            <li key={etapa.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-slate-800">{etapa.label}</span>
                <span className="text-right text-[12px] text-slate-500">
                  <span className="mr-2 text-[20px] leading-7 text-slate-900 tabular-nums">
                    {etapa.value}
                  </span>
                  {etapa.nota}
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-3 bg-slate-100">
                <div
                  className="h-3 bg-primary-600"
                  style={{ width: `${pct(etapa.value, registrados)}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
};
