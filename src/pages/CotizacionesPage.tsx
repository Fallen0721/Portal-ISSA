import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Drawer } from "../components/forms/Drawer";
import { DateFilter, SelectFilter } from "../components/filters/fields";
import { DataTable, type Column } from "../components/tables/DataTable";
import { Dash, TwoLines } from "../components/tables/gestionCells";
import { FilterBar } from "../components/ui/FilterBar";
import { Kpi, KpiBand } from "../components/ui/KpiBand";
import { Notice } from "../components/ui/Notice";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusText } from "../components/ui/StatusText";
import { buttonStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
import { CotizacionesCompaniasService } from "../services/cotizacionesCompanias.service";
import type { CotizacionCompania } from "../types/models";
import { matchesProducto, productoLabel, productosDe } from "../utils/commercialWorkflow";
import {
  exportCotizacionesCompanias,
  periodoLabel,
  resumir,
  resumirPorCompania,
  type ResumenCompania,
} from "../utils/cotizacionesCompanias";
import { formatDate, toDateKey } from "../utils/dates";
import { formatCurrency } from "../utils/format";
import { COTIZACION_MARK } from "../utils/statusTone";

const unicos = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort();

const numero = (key: keyof ResumenCompania) => (row: ResumenCompania) => row[key] || <Dash />;
const NUM = "text-right tabular-nums";

const COLUMNAS: Column<ResumenCompania & { id: string }>[] = [
  {
    header: "Compañía",
    cell: (row) => <span className="whitespace-nowrap font-medium text-slate-900">{row.compania}</span>,
  },
  { header: "Cotizaciones", className: NUM, cell: numero("cotizaciones") },
  { header: "Prospectos", className: NUM, cell: numero("prospectos") },
  { header: "En curso", className: NUM, cell: numero("enCurso") },
  { header: "Aceptadas", className: NUM, cell: numero("aceptadas") },
  { header: "No elegidas", className: NUM, cell: numero("noElegidas") },
  { header: "Declinadas", className: NUM, cell: numero("declinadas") },
  { header: "Aceptación", className: NUM, cell: (row) => `${row.aceptacion}%` },
  {
    header: "Prima cotizada",
    className: NUM,
    cell: ({ primaL, primaD }) =>
      primaL || primaD ? (
        <div className="whitespace-nowrap">
          {primaL ? <div>{formatCurrency(primaL, "L")}</div> : null}
          {primaD ? <div>{formatCurrency(primaD, "$")}</div> : null}
        </div>
      ) : (
        <Dash />
      ),
  },
];

const DETALLE: Column<CotizacionCompania>[] = [
  {
    header: "Prospecto",
    cell: (item) => (
      <TwoLines
        className="min-w-[10rem] max-w-[16rem]"
        main={<span className="font-medium text-slate-900">{item.asegurado}</span>}
        sub={item.vendedor}
      />
    ),
  },
  {
    header: "Estado",
    cell: (item) => <StatusText {...COTIZACION_MARK[item.estado]}>{item.estado}</StatusText>,
  },
  {
    header: "Producto",
    cell: (item) => (
      <TwoLines
        className="min-w-[9rem] max-w-[14rem]"
        main={productoLabel(item.producto)}
        sub={item.tipoCotizacion}
      />
    ),
  },
  {
    header: "Fecha",
    cell: (item) => <span className="whitespace-nowrap tabular-nums">{formatDate(item.fechaCotizacion)}</span>,
  },
  {
    header: "Prima",
    className: NUM,
    cell: (item) =>
      item.prima ? (
        <span className="whitespace-nowrap">{formatCurrency(item.prima, item.moneda)}</span>
      ) : (
        <Dash />
      ),
  },
];

/** Cuántas cotizaciones se han hecho con cada compañía y en qué quedaron. */
export const CotizacionesPage = () => {
  const { user } = useAuth();
  const [data, setData] = useState<CotizacionCompania[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [linea, setLinea] = useState("all");
  const [producto, setProducto] = useState("all");
  const [vendedor, setVendedor] = useState("all");
  const [compania, setCompania] = useState("");
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    let active = true;
    CotizacionesCompaniasService.getAll()
      .then((items) => active && setData(items))
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "No se pudieron cargar las cotizaciones");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const lineas = useMemo(() => unicos(data.map((item) => item.linea)), [data]);
  const vendedores = useMemo(() => unicos(data.map((item) => item.vendedor)), [data]);
  const productos = useMemo(() => productosDe(data), [data]);

  const filtered = useMemo(
    () =>
      data.filter((item) => {
        const dia = toDateKey(item.fechaCotizacion);
        return (
          (!from || dia >= from) &&
          (!to || dia <= to) &&
          (linea === "all" || item.linea === linea) &&
          (vendedor === "all" || item.vendedor === vendedor) &&
          matchesProducto(item, producto)
        );
      }),
    [data, from, to, linea, vendedor, producto],
  );

  const total = useMemo(() => resumir(filtered), [filtered]);
  const companias = useMemo(
    () => resumirPorCompania(filtered).map((row) => ({ ...row, id: row.compania })),
    [filtered],
  );
  const detalle = useMemo(() => filtered.filter((item) => item.compania === compania), [filtered, compania]);
  const resumenDetalle = useMemo(() => resumir(detalle), [detalle]);
  const periodo = periodoLabel(from, to);

  const reset = () => {
    setFrom("");
    setTo("");
    setLinea("all");
    setProducto("all");
    setVendedor("all");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cotizaciones por compañía"
        description={
          user?.role === "comercial"
            ? "Solo las tuyas. Toca una compañía para ver el detalle y descargar su Excel."
            : "Toca una compañía para ver el detalle y descargar el Excel que se le envía."
        }
        actions={
          <button
            type="button"
            onClick={() => exportCotizacionesCompanias(filtered, { periodo })}
            disabled={filtered.length === 0}
            className={buttonStyles.secondary}
          >
            <Download size={15} />
            Excel de todas
          </button>
        }
      />

      <FilterBar
        resultLabel={`${companias.length} ${companias.length === 1 ? "compañía" : "compañías"}`}
        onReset={reset}
        canReset={Boolean(from || to) || [linea, producto, vendedor].some((value) => value !== "all")}
      >
        <DateFilter label="Desde" value={from} onChange={setFrom} />
        <DateFilter label="Hasta" value={to} onChange={setTo} />
        {lineas.length > 1 && (
          <SelectFilter label="Línea" value={linea} onChange={setLinea} options={lineas} allLabel="Todas" />
        )}
        <SelectFilter label="Producto" value={producto} onChange={setProducto} options={productos} />
        {vendedores.length > 1 && (
          <SelectFilter label="Vendedor" value={vendedor} onChange={setVendedor} options={vendedores} />
        )}
      </FilterBar>

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : (
        <>
          {!loading && (
            <KpiBand>
              <Kpi label="Cotizaciones" value={total.cotizaciones} />
              <Kpi label="Prospectos cotizados" value={total.prospectos} />
              <Kpi label="En curso" value={total.enCurso} />
              <Kpi label={`Aceptadas (${total.aceptacion}%)`} value={total.aceptadas} />
              <Kpi label="No elegidas o declinadas" value={total.noElegidas + total.declinadas} />
            </KpiBand>
          )}

          <DataTable
            data={companias}
            columns={COLUMNAS}
            isLoading={loading}
            onRowClick={(row) => {
              setCompania(row.compania);
              setIsDetailOpen(true);
            }}
            emptyMessage={data.length ? "No hay cotizaciones con estos filtros" : "Aún no hay cotizaciones"}
            emptyDescription={
              data.length
                ? "Prueba con otro periodo o restablece los filtros."
                : "Aparecen aquí cuando una gestión pasa a cotización con su compañía."
            }
          />
        </>
      )}

      <Drawer
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        title={compania}
        subtitle={periodo}
        width="xl"
      >
        <div className="space-y-4 pb-6">
          <KpiBand>
            <Kpi label="Cotizaciones" value={resumenDetalle.cotizaciones} />
            <Kpi label="Prospectos" value={resumenDetalle.prospectos} />
            <Kpi label="En curso" value={resumenDetalle.enCurso} />
            <Kpi label={`Aceptadas (${resumenDetalle.aceptacion}%)`} value={resumenDetalle.aceptadas} />
          </KpiBand>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] leading-4 text-slate-500">
              El Excel lleva solo lo de esta compañía, sin vendedores ni datos de las demás.
            </p>
            <button
              type="button"
              onClick={() => exportCotizacionesCompanias(filtered, { periodo, compania })}
              disabled={detalle.length === 0}
              className={buttonStyles.primary}
            >
              <Download size={15} />
              Excel para enviar
            </button>
          </div>
          <DataTable data={detalle} columns={DETALLE} emptyMessage="Sin cotizaciones" />
        </div>
      </Drawer>
    </div>
  );
};
