import { useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Loader2 } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import {
  PeriodItem,
  ProductoBreakdownRow,
  breakdownByProducto,
  isCotizada,
  splitPeriod,
} from "../../utils/commercialWorkflow";
import { exportDashboardPdf } from "../../utils/exportDashboardPdf";
import { formatCurrency } from "../../utils/format";
import { BarList, countBy } from "../charts/BarList";
import { TrendChart, type TrendPoint } from "../charts/TrendChart";
import { DateFilter, SelectFilter } from "../filters/fields";
import { DashboardBodySkeleton } from "./DashboardSkeleton";
import { FilterBar } from "../ui/FilterBar";
import { Kpi, KpiBand } from "../ui/KpiBand";
import { PageHeader } from "../ui/PageHeader";
import { Section } from "../ui/Section";
import { SegmentedControl } from "../ui/SegmentedControl";
import { cn } from "../ui/cn";
import { buttonStyles, tableStyles } from "../ui/styles";

// ── Marco común de los dashboards ─────────────────────────────────────────

export type VistaResumen = "estadistico" | "detallado";

const VISTAS = [
  { value: "estadistico", label: "Estadístico" },
  { value: "detallado", label: "Detallado" },
] as const satisfies readonly { value: VistaResumen; label: string }[];

export const vistaLabel = (vista: VistaResumen) =>
  vista === "estadistico" ? "Estadístico" : "Detallado";

/** Filtros de un dashboard: periodo, vista y producto. */
export const useDashboardFiltros = () => {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [vista, setVista] = useState<VistaResumen>("estadistico");
  const [producto, setProducto] = useState("all");
  return {
    dateFrom,
    dateTo,
    vista,
    producto,
    setProducto,
    /** Propiedades que espera DashboardFrame. */
    periodo: { dateFrom, dateTo, onDateFromChange: setDateFrom, onDateToChange: setDateTo },
    selectorVista: { vista, onVistaChange: setVista },
  };
};

export type DashboardFiltros = ReturnType<typeof useDashboardFiltros>;

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 18) return "Buenas tardes";
  return "Buenas noches";
};

interface SelectorFiltro {
  value: string;
  onChange: (value: string) => void;
  options: string[];
}

interface DashboardFrameProps {
  /** Contexto bajo el saludo ("Riesgos Generales"). */
  description: string;
  /** Selector de línea o sección, junto a las acciones. */
  sectionSelector?: ReactNode;
  vista?: VistaResumen;
  onVistaChange?: (vista: VistaResumen) => void;
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  vendedor?: SelectorFiltro;
  producto?: SelectorFiltro;
  pdf: { filename: string; title: string; subtitle?: string };
  /** Muestra el esqueleto en lugar del reporte. */
  loading?: boolean;
  /** Contenido que se exporta al PDF. */
  children: ReactNode;
  /** Contenido solo de pantalla, debajo del reporte. */
  after?: ReactNode;
}

/** Saludo, selectores, filtros y descarga en PDF; el reporte va como contenido. */
export const DashboardFrame = ({
  description,
  sectionSelector,
  vista,
  onVistaChange,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  vendedor,
  producto,
  pdf,
  loading = false,
  children,
  after,
}: DashboardFrameProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const reportRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const handleDownload = async () => {
    if (!reportRef.current) return;
    setExporting(true);
    try {
      const periodo = `${dateFrom || "Inicio"} - ${dateTo || "Hoy"}`;
      await exportDashboardPdf({
        element: reportRef.current,
        filename: pdf.filename,
        title: pdf.title,
        subtitle: pdf.subtitle ? `${pdf.subtitle} | ${periodo}` : periodo,
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo generar el PDF", "error");
    } finally {
      setExporting(false);
    }
  };

  const canReset =
    Boolean(dateFrom || dateTo) ||
    (vendedor ? vendedor.value !== "all" : false) ||
    (producto ? producto.value !== "all" : false);

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${getGreeting()}, ${user?.name?.split(" ")[0] ?? "Usuario"}`}
        description={description}
        actions={
          <>
            {sectionSelector}
            {vista && onVistaChange ? (
              <SegmentedControl
                ariaLabel="Tipo de resumen"
                options={VISTAS}
                value={vista}
                onChange={onVistaChange}
              />
            ) : null}
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={exporting || loading}
              className={buttonStyles.secondary}
            >
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {exporting ? "Generando…" : "Descargar PDF"}
            </button>
          </>
        }
      />

      <FilterBar
        canReset={canReset}
        onReset={() => {
          onDateFromChange("");
          onDateToChange("");
          vendedor?.onChange("all");
          producto?.onChange("all");
        }}
      >
        <DateFilter label="Desde" value={dateFrom} onChange={onDateFromChange} />
        <DateFilter label="Hasta" value={dateTo} onChange={onDateToChange} />
        {vendedor ? (
          <SelectFilter label="Vendedor" {...vendedor} className="sm:w-52" />
        ) : null}
        {producto ? (
          <SelectFilter label="Producto" {...producto} className="sm:w-52" />
        ) : null}
      </FilterBar>

      {loading ? (
        <DashboardBodySkeleton />
      ) : (
        <div ref={reportRef} className="space-y-4">
          {children}
        </div>
      )}

      {after}
    </div>
  );
};

// ── Reportería por producto (cambios nov-2026) ────────────────────────────

const PRODUCTO_COLS = ["Prospectos", "Gestiones", "Cerradas", "Conversión", "Prima (L)", "Prima ($)"];

export const ProductoBreakdownTable = ({ rows }: { rows: ProductoBreakdownRow[] }) => {
  const num = cn(tableStyles.td, tableStyles.num, "whitespace-nowrap");
  return (
    <Section title="Reporte por producto" bodyClassName="p-0" data-pdf-page-section>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-slate-500">Sin datos en el periodo.</p>
      ) : (
        <div className={tableStyles.wrapper}>
          <table className={cn(tableStyles.table, "min-w-[680px]")}>
            <thead>
              <tr>
                <th className={tableStyles.th}>Producto</th>
                {PRODUCTO_COLS.map((label) => (
                  <th key={label} className={cn(tableStyles.th, "text-right")}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="[&>tr:last-child>td]:border-b-0">
              {rows.map((row) => (
                <tr key={row.producto} className={tableStyles.row}>
                  <td className={cn(tableStyles.td, "max-w-[18rem] text-slate-900 [overflow-wrap:anywhere]")}>
                    {row.producto}
                  </td>
                  <td className={num}>{row.prospectos}</td>
                  <td className={num}>{row.gestiones}</td>
                  <td className={num}>{row.cerradas}</td>
                  <td className={num}>{row.conversion}%</td>
                  <td className={num}>{formatCurrency(row.primaL, "L")}</td>
                  <td className={num}>{formatCurrency(row.primaD, "$")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
};

/**
 * Cifras de Personas/Daños: prospectos aparte (la etapa de contacto no es
 * gestión realizada), gestiones por fecha de ingreso y ventas por fecha de
 * cierre, más el cuadro por producto.
 */
export const GestionPeriodKpis = <T extends PeriodItem>({
  items,
  dateFrom,
  dateTo,
  primaOf,
  primaLabel = "Prima neta",
}: {
  items: T[];
  dateFrom: string;
  dateTo: string;
  primaOf: (item: T) => number;
  primaLabel?: string;
}) => {
  const period = useMemo(() => splitPeriod(items, dateFrom, dateTo), [items, dateFrom, dateTo]);
  const breakdown = useMemo(
    () => breakdownByProducto(items, dateFrom, dateTo, primaOf),
    [items, dateFrom, dateTo, primaOf],
  );
  const prima = (moneda: string) =>
    period.cerradas.filter((i) => i.moneda === moneda).reduce((s, i) => s + (primaOf(i) || 0), 0);

  return (
    <>
      <KpiBand data-pdf-page-section>
        <Kpi label="Prospectos" value={period.prospectos.length} />
        <Kpi label="Gestiones del periodo" value={period.gestiones.length} />
        <Kpi label="Gestiones pendientes" value={period.activas.length} />
        <Kpi label="Ventas cerradas" value={period.cerradas.length} />
        <Kpi label="Conversión" value={`${period.conversion}%`} />
        <Kpi label={`${primaLabel} (L)`} value={formatCurrency(prima("L"), "L")} />
        <Kpi label={`${primaLabel} ($)`} value={formatCurrency(prima("$"), "$")} />
      </KpiBand>
      <ProductoBreakdownTable rows={breakdown} />
    </>
  );
};

// ── Gráficas por línea (Personas, Daños y FIA) ────────────────────────────

export type LineaItem = {
  vendedor: string;
  status: string;
  compania: string;
  canal: string;
  moneda: "L" | "$";
  fechaIngreso: string;
  resultadoComercial: "pendiente" | "ganada" | "perdida" | "cancelada";
  fechaCotizacion?: string | null;
};

export const LineaCharts = <T extends LineaItem>({
  data,
  primaOf,
  primaLabel = "Prima neta",
}: {
  data: T[];
  primaOf: (item: T) => number;
  primaLabel?: string;
}) => {
  const trend = useMemo<TrendPoint[]>(
    () =>
      data.map((item) => ({ fecha: item.fechaIngreso, moneda: item.moneda, prima: primaOf(item) || 0 })),
    [data, primaOf],
  );

  if (data.length === 0) return null;

  const cerradas = data.filter((item) => item.status === "Cerrado");
  const avance = [
    { label: "Cotizadas", value: data.filter(isCotizada).length },
    { label: "Pendientes", value: data.filter((i) => i.resultadoComercial === "pendiente").length },
    { label: "Cerradas", value: cerradas.length },
  ];

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" data-pdf-page-section>
        <Section title="Tendencia mensual" className="lg:col-span-2">
          <TrendChart data={trend} countLabel="Gestiones" primaLabel={primaLabel} />
        </Section>
        <Section title="Por status">
          <BarList items={countBy(data, (i) => i.status)} showShare max={9} />
        </Section>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-pdf-page-section>
        <Section title="Por compañía">
          <BarList items={countBy(data, (i) => i.compania || "Sin compañía")} showShare />
        </Section>
        <Section title="Por canal">
          <BarList items={countBy(data, (i) => i.canal || "Sin canal")} showShare />
        </Section>
        <Section title="Cierres por vendedor">
          <BarList
            items={countBy(cerradas, (i) => i.vendedor || "Sin vendedor")}
            emptyLabel="Sin cierres en el periodo."
          />
        </Section>
        <Section title="Avance de las gestiones">
          <BarList items={avance} keepOrder />
        </Section>
      </div>
    </>
  );
};

// ── Metas del mes ─────────────────────────────────────────────────────────

export interface MetaAvance {
  id: string;
  label: string;
  produccion: number;
  target: number;
  moneda: "L" | "$";
  /** Escala alcanzada ("Escala 90%", "Sin producción"). */
  nivel: string;
  bono: number | null;
  bonoLabel: string;
}

export const MetasDelMes = ({ metas }: { metas: MetaAvance[] }) => {
  if (metas.length === 0) return null;
  return (
    <div data-pdf-page-section>
      <h2 className="mb-2 text-[14px] font-semibold leading-[18px] tracking-[0.16px] text-slate-900">
        Mis metas del mes
      </h2>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-3 [&>*]:shadow-[0_0_0_1px_theme(colors.slate.200)]">
        {metas.map((meta) => {
          const avance = meta.target > 0 ? Math.min(meta.produccion / meta.target, 1) : 0;
          return (
            <Kpi
              key={meta.id}
              label={meta.label}
              value={formatCurrency(meta.produccion, meta.moneda)}
              progress={avance}
              caption={
                <>
                  <span className="block">
                    {(avance * 100).toFixed(1)}% de {formatCurrency(meta.target, meta.moneda)} ·{" "}
                    {meta.nivel}
                  </span>
                  {meta.bono !== null && meta.bono > 0 ? (
                    <span className="mt-0.5 block text-slate-700">
                      {meta.bonoLabel}: {formatCurrency(meta.bono, meta.moneda)}
                    </span>
                  ) : null}
                </>
              }
            />
          );
        })}
      </div>
    </div>
  );
};
