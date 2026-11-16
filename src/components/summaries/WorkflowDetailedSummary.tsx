import { FileText } from "lucide-react";
import { ResultadoComercial } from "../../types/models";
import { formatCurrency } from "../../utils/format";
import { isCotizada, RESULT_LABELS } from "../../utils/commercialWorkflow";
import { EmptyState } from "../dashboard/EmptyState";

type WorkflowRecord = {
  status: string;
  resultadoComercial: ResultadoComercial;
  moneda: "L" | "$";
  vendedor: string;
  compania: string;
  producto: string;
  canal: string;
  fechaCotizacion?: string | null;
  motivoPerdida?: string | null;
  motivoCancelacion?: string | null;
};

interface Props<T extends WorkflowRecord> {
  data: T[];
  amountLabel: string;
  getAmount: (item: T) => number;
}

const groupBy = <T,>(items: T[], getKey: (item: T) => string) => {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item) || "Sin definir";
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
};

export function WorkflowDetailedSummary<T extends WorkflowRecord>({ data, amountLabel, getAmount }: Props<T>) {
  const totals = (items: T[]) => ({
    countL: items.filter((item) => item.moneda === "L").length,
    amountL: items.filter((item) => item.moneda === "L").reduce((sum, item) => sum + getAmount(item), 0),
    countD: items.filter((item) => item.moneda === "$").length,
    amountD: items.filter((item) => item.moneda === "$").reduce((sum, item) => sum + getAmount(item), 0),
  });

  const productionSections = [
    ["Producción por resultado y status", groupBy(data, (item) => `${RESULT_LABELS[item.resultadoComercial]} · ${item.status}`)],
    ["Producción por canal", groupBy(data, (item) => item.canal)],
    ["Producción por producto", groupBy(data, (item) => item.producto)],
    ["Cotizado por compañía", groupBy(data.filter((item) => item.fechaCotizacion), (item) => item.compania)],
  ] as const;

  const reasonRows = [
    ...groupBy(data.filter((item) => item.resultadoComercial === "perdida"), (item) => item.motivoPerdida ?? "Sin motivo")
      .map(([label, items]) => ({ label: `Pérdida · ${label}`, count: items.length })),
    ...groupBy(data.filter((item) => item.resultadoComercial === "cancelada"), (item) => item.motivoCancelacion ?? "Sin motivo")
      .map(([label, items]) => ({ label: `Cancelación · ${label}`, count: items.length })),
  ];
  const reasonTotal = reasonRows.reduce((sum, row) => sum + row.count, 0);

  const conversionSections = [
    ["Conversión por vendedor", groupBy(data, (item) => item.vendedor)],
    ["Conversión por producto", groupBy(data, (item) => item.producto)],
    ["Conversión por compañía", groupBy(data, (item) => item.compania)],
    ["Conversión por canal", groupBy(data, (item) => item.canal)],
  ] as const;

  if (!data.length) return <EmptyState icon={FileText} title="Sin datos detallados" subtitle="No se encontraron registros para los filtros seleccionados." />;

  return (
    <div className="space-y-8" data-pdf-sectioned>
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        {productionSections.map(([title, rows]) => (
          <section key={title} className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-pdf-page-section>
            <h3 className="border-b bg-slate-50 px-5 py-4 text-sm font-bold uppercase text-slate-800">{title}</h3>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-3 text-left">Concepto</th><th>Pólizas L</th><th className="text-right">{amountLabel} L</th><th>Pólizas $</th><th className="px-4 text-right">{amountLabel} $</th></tr></thead>
              <tbody>{rows.map(([label, items]) => { const value = totals(items); return <tr key={label} className="border-t"><td className="px-4 py-3">{label}</td><td className="text-center">{value.countL}</td><td className="text-right">{formatCurrency(value.amountL, "L")}</td><td className="text-center">{value.countD}</td><td className="px-4 text-right">{formatCurrency(value.amountD, "$")}</td></tr>; })}</tbody>
            </table></div>
          </section>
        ))}
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-pdf-page-break-before data-pdf-page-section>
        <h3 className="border-b bg-slate-50 px-5 py-4 text-sm font-bold uppercase text-slate-800">Motivos de pérdida y cancelación</h3>
        <table className="w-full text-sm"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-3 text-left">Motivo</th><th>Cantidad</th><th>Porcentaje</th></tr></thead><tbody>
          {reasonRows.map((row) => <tr key={row.label} className="border-t"><td className="px-4 py-3">{row.label}</td><td className="text-center">{row.count}</td><td className="text-center">{reasonTotal ? Math.round(row.count / reasonTotal * 100) : 0}%</td></tr>)}
        </tbody></table>
      </section>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2" data-pdf-page-break-before>
        {conversionSections.map(([title, groups]) => <section key={title} className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-pdf-page-section>
          <h3 className="border-b bg-slate-50 px-5 py-4 text-sm font-bold uppercase text-slate-800">{title}</h3>
          <table className="w-full text-sm"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-3 text-left">Concepto</th><th>Cotizados</th><th>Cerrados</th><th>Conversión</th></tr></thead><tbody>
            {groups.map(([label, items]) => { const quoted = items.filter(isCotizada).length; const won = items.filter((item) => item.status === "Cerrado").length; return <tr key={label} className="border-t"><td className="px-4 py-3">{label}</td><td className="text-center">{quoted}</td><td className="text-center">{won}</td><td className="text-center">{quoted ? Math.round(won / quoted * 100) : 0}%</td></tr>; })}
          </tbody></table>
        </section>)}
      </div>
    </div>
  );
}
