import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { Filter } from "lucide-react";
import { Venta } from "../../types/models";
import { isCotizada } from "../../utils/commercialWorkflow";
import { toDateKey } from "../../utils/dates";

interface ConversionFunnelProps {
  /** Casos ya filtrados por vendedor/producto, sin recortar por periodo. */
  ventas: Venta[];
  dateFrom?: string;
  dateTo?: string;
}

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

  const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

  const option = {
    tooltip: { trigger: "item", formatter: "{b}" },
    series: [
      {
        name: "Embudo",
        type: "funnel",
        left: "10%",
        top: 10,
        bottom: 10,
        width: "80%",
        min: 0,
        max: Math.max(registrados, 1),
        minSize: "20%",
        maxSize: "100%",
        sort: "none",
        gap: 4,
        label: { show: true, position: "inside", fontSize: 12, color: "#fff", fontWeight: "bold" },
        labelLine: { show: false },
        itemStyle: { borderColor: "#fff", borderWidth: 2 },
        data: [
          { value: registrados, name: `Prospectos (${registrados})`, itemStyle: { color: "#005aa7" } },
          { value: gestiones, name: `Gestiones (${gestiones})`, itemStyle: { color: "#de5b14" } },
          { value: cierres, name: `Cerradas (${cierres})`, itemStyle: { color: "#0d9488" } },
        ],
      },
    ],
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <h3 className="mb-1 flex items-center gap-2 text-lg font-bold text-slate-800">
        <Filter className="text-primary" size={20} />
        Embudo Comercial
      </h3>
      <p className="mb-2 text-xs text-slate-500">
        Casos registrados como prospecto en el periodo y hasta dónde llegaron.
      </p>
      <ReactECharts option={option} style={{ height: "260px" }} />
      <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-slate-500">
        <span>
          Prospecto → Gestión: <strong className="text-slate-700">{pct(gestiones, registrados)}%</strong>
        </span>
        <span>
          Gestión → Cierre: <strong className="text-slate-700">{pct(cierres, gestiones)}%</strong>
        </span>
      </div>
    </div>
  );
};
