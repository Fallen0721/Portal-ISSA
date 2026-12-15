import { useMemo } from "react";
import { Venta } from "../../types/models";
import { isCotizada } from "../../utils/commercialWorkflow";
import { toDateKey } from "../../utils/dates";
import { Section } from "../ui/Section";

interface ConversionFunnelProps {
  /** Casos ya filtrados por vendedor/producto, sin recortar por periodo. */
  ventas: Venta[];
  dateFrom?: string;
  dateTo?: string;
}

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

// Embudo del proceso comercial por cohorte: de los casos registrados como
// prospecto en el periodo, cuántos pasaron a gestión (cotización) y cuántos
// se cerraron.
export const ConversionFunnel = ({ ventas, dateFrom = "", dateTo = "" }: ConversionFunnelProps) => {
  const { registrados, gestiones, cierres } = useMemo(() => {
    const cohort = ventas.filter((venta) => {
      if (!dateFrom && !dateTo) return true;
      const d = toDateKey(venta.fechaIngreso);
      return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
    });
    const enGestion = cohort.filter(isCotizada);
    return {
      registrados: cohort.length,
      gestiones: enGestion.length,
      cierres: enGestion.filter((venta) => venta.status === "Cerrado").length,
    };
  }, [ventas, dateFrom, dateTo]);

  const etapas = [
    { label: "Prospectos", value: registrados, nota: "registrados en el periodo" },
    {
      label: "Gestiones",
      value: gestiones,
      nota: `${pct(gestiones, registrados)}% de los prospectos`,
    },
    { label: "Cerradas", value: cierres, nota: `${pct(cierres, gestiones)}% de las gestiones` },
  ];

  return (
    <Section
      title="Embudo comercial"
      description="Casos registrados como prospecto en el periodo y hasta dónde llegaron."
    >
      <ol className="space-y-5">
        {etapas.map((etapa) => (
          <li key={etapa.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] text-slate-800">{etapa.label}</span>
              <span className="text-right text-[12px] text-slate-500">
                <span className="mr-2 text-[20px] leading-7 text-slate-900 tabular-nums">{etapa.value}</span>
                {etapa.nota}
              </span>
            </div>
            <div aria-hidden className="mt-1.5 h-3 bg-slate-100">
              <div className="h-3 bg-primary-600" style={{ width: `${pct(etapa.value, registrados)}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
};
