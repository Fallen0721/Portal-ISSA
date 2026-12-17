import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import { DashboardSkeleton } from "../components/dashboard/DashboardSkeleton";
import { SinLineas } from "../components/dashboard/SinLineas";
import {
  DashboardFrame,
  GestionPeriodKpis,
  LineaCharts,
  MetasDelMes,
  ProductoBreakdownTable,
  vistaLabel,
  useDashboardFiltros,
  type DashboardFiltros,
  type LineaItem,
  type MetaAvance,
} from "../components/dashboard/DashboardShared";
import { DetailedSummary } from "../components/summaries/DetailedSummary";
import {
  StatisticalSummary,
  VentasTrendSection,
  ventasTrend,
} from "../components/summaries/StatisticalSummary";
import { WorkflowDetailedSummary } from "../components/summaries/WorkflowDetailedSummary";
import { EmptyNotice } from "../components/ui/EmptyNotice";
import { Kpi, KpiBand } from "../components/ui/KpiBand";
import { Section } from "../components/ui/Section";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { StatusText } from "../components/ui/StatusText";
import { buttonStyles } from "../components/ui/styles";
import { useAuth } from "../hooks/useAuth";
import {
  AppUser,
  META_TIPO_LABELS,
  MetaMensual,
  MetaTipo,
  ModuleKey,
  Prospecto,
  ProspectoLinea,
  Venta,
  VentaGenerales,
  VentaSalud,
  VentaVida,
} from "../types/models";
import { formatCurrency } from "../utils/format";
import { formatDate } from "../utils/dates";
import {
  DIRECTA_CRUZADA_L_TIERS,
  FUSIONA2_L_TIERS,
  MetasService,
  calcProduccionPorTipo,
  getTierL,
  getTierUsd,
  prodForTipo,
} from "../services/metas.service";
import { ProspectosService } from "../services/prospectos.service";
import { VentasService } from "../services/ventas.service";
import { VentasVidaService } from "../services/ventasVida.service";
import { VentasSaludService } from "../services/ventasSalud.service";
import { VentasGeneralesService } from "../services/ventasGenerales.service";
import {
  breakdownByProducto,
  matchesProducto,
  productosDe,
  prospectosEnPeriodo,
  splitPeriod,
  type PeriodItem,
} from "../utils/commercialWorkflow";
import type { WorkflowRecord } from "../utils/detailedSummary";
import { can, canOpenProspectos, isSeller } from "../utils/permissions";
import { gestionMark } from "../utils/statusTone";
import { FiaDashboard } from "./dashboard/FiaDashboard";

// Primas por línea para los reportes de Personas.
const primaVida = (v: VentaVida) => v.primaBasica ?? 0;
const primaNeta = (v: VentaSalud | VentaGenerales) => v.primaNeta ?? 0;
const primaComercial = (v: Venta) => v.primaNetaAnual;

// Prospectos que coinciden con el filtro de producto: cuenta el de interés.
const prospectosDeProducto = (prospectos: Prospecto[], producto: string) =>
  prospectos.filter((item) => matchesProducto({ producto: item.productoInteres ?? "" }, producto));

const vendedoresDe = (ventas: { vendedor: string }[]) =>
  Array.from(new Set(ventas.map((venta) => venta.vendedor).filter(Boolean))).sort();

// ─── Dashboard Comercial (vendedor) ─────────────────────────────────────────

const META_100_TARGET: Partial<Record<MetaTipo, number>> = {
  fusiona2_l: 500_000,
  directa_cruzada_l: 500_000,
  directa_cruzada_usd: 10_000,
};

const metaAvance = (tipo: MetaTipo, produccion: number, meta: MetaMensual): MetaAvance => {
  const hasManualPercentage =
    meta.manualPercentage !== null && meta.manualPercentage !== undefined;
  const hasManualValue = meta.manualValue !== null && meta.manualValue !== undefined;

  let tierLabel: string | null;
  let bono: number | null = null;

  if (tipo === "fusiona2_l") {
    const tier = getTierL(produccion, FUSIONA2_L_TIERS);
    tierLabel = tier ? tier.label : produccion > 0 ? "< 80%" : null;
    bono = tier?.bonificacion ?? null;
  } else if (tipo === "directa_cruzada_l") {
    const tier = getTierL(produccion, DIRECTA_CRUZADA_L_TIERS);
    tierLabel = tier ? tier.label : produccion > 0 ? "< Novato" : null;
    bono = tier?.bonificacion ?? null;
  } else {
    const tier = getTierUsd(produccion);
    tierLabel = tier ? tier.label : produccion > 0 ? "< $3,000" : null;
  }
  if (hasManualPercentage) tierLabel = `${meta.manualPercentage}%`;

  return {
    id: meta.id,
    label: META_TIPO_LABELS[tipo],
    produccion,
    target: META_100_TARGET[tipo] ?? 0,
    moneda: tipo === "directa_cruzada_usd" ? "$" : "L",
    nivel: tierLabel ? `Escala ${tierLabel}` : "Sin producción",
    bono: hasManualValue ? (meta.manualValue ?? null) : bono,
    bonoLabel: hasManualValue ? "Valor manual" : "Bono estimado",
  };
};

const ComercialDashboard = ({
  ventas,
  prospectos,
  sectionSelector,
}: {
  ventas: Venta[];
  prospectos: Prospecto[];
  sectionSelector?: ReactNode;
}) => {
  const { user } = useAuth();
  const filtros = useDashboardFiltros();
  const { dateFrom, dateTo, vista, producto } = filtros;
  const [metasMes, setMetasMes] = useState<MetaMensual[]>([]);
  const now = new Date();

  useEffect(() => {
    if (!user?.id) return;
    MetasService.getAllForVendorCurrentMonth(user.id)
      .then(setMetasMes)
      .catch(() => setMetasMes([]));
  }, [user?.id]);

  // Para metas: siempre el mes actual (usa fechaCierre si existe)
  const myVentasMes = useMemo(
    () =>
      ventas.filter((venta) => {
        if (venta.status !== "Cerrado") return false;
        if (venta.ownerUserId !== user?.id) return false;
        const dateStr = venta.fechaCierre ?? venta.fechaIngreso;
        const d = parseISO(dateStr);
        return isSameMonth(d, now) && isSameYear(d, now);
      }),
    [ventas, user?.id],
  );

  const myVentas = useMemo(
    () => ventas.filter((venta) => venta.ownerUserId === user?.id),
    [ventas, user?.id],
  );
  const productos = useMemo(() => productosDe(myVentas), [myVentas]);
  const myVentasProducto = useMemo(
    () => myVentas.filter((venta) => matchesProducto(venta, producto)),
    [myVentas, producto],
  );

  const misProspectos = useMemo(
    () =>
      prospectosDeProducto(
        prospectos.filter((prospecto) => prospecto.ownerUserId === user?.id),
        producto,
      ),
    [prospectos, user?.id, producto],
  );

  // Cada métrica con su fecha: prospectos por fecha de registro, gestiones por
  // fecha de cotización y ventas por fecha de cierre.
  const period = useMemo(
    () => splitPeriod(myVentasProducto, dateFrom, dateTo),
    [myVentasProducto, dateFrom, dateTo],
  );
  const breakdown = useMemo(
    () => breakdownByProducto(myVentasProducto, misProspectos, dateFrom, dateTo, primaComercial),
    [myVentasProducto, misProspectos, dateFrom, dateTo],
  );
  const trend = useMemo(() => ventasTrend(period.cerradas), [period.cerradas]);

  const myPendientes = useMemo(
    () => myVentasProducto.filter((venta) => venta.resultadoComercial === "pendiente"),
    [myVentasProducto],
  );

  const recentGestiones = useMemo(
    () =>
      [...myPendientes]
        .sort(
          (a, b) =>
            new Date(b.fechaIngreso).getTime() -
            new Date(a.fechaIngreso).getTime(),
        )
        .slice(0, 5),
    [myPendientes],
  );

  const prima = (moneda: "L" | "$") =>
    period.cerradas
      .filter((venta) => venta.moneda === moneda)
      .reduce((sum, venta) => sum + venta.primaNetaAnual, 0);

  const prod = useMemo(
    () => calcProduccionPorTipo(myVentasMes, user?.id ?? ""),
    [myVentasMes, user?.id],
  );

  return (
    <DashboardFrame
      description="Tu producción"
      sectionSelector={sectionSelector}
      {...filtros.periodo}
      {...filtros.selectorVista}
      producto={{ value: producto, onChange: filtros.setProducto, options: productos }}
      pdf={{
        filename: `dashboard_comercial_${vista}`,
        title: `Dashboard Comercial - Resumen ${vistaLabel(vista)}`,
        subtitle: user?.name ?? "Usuario",
      }}
      after={
        <Section
          title="Mis gestiones recientes"
          bodyClassName="p-0"
          actions={
            <Link to="/ventas" className={buttonStyles.link}>
              Ver todas
            </Link>
          }
        >
          {recentGestiones.length === 0 ? (
            <EmptyNotice compact title="Sin gestiones activas registradas" />
          ) : (
            <ul>
              {recentGestiones.map((venta) => (
                <li
                  key={venta.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-2 last:border-b-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] leading-[18px] text-slate-900">{venta.asegurado}</p>
                    <p className="text-[12px] leading-4 text-slate-500">
                      {[venta.producto, formatDate(venta.fechaCotizacion ?? venta.fechaIngreso)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <StatusText
                    {...gestionMark({ resultadoComercial: venta.resultadoComercial })}
                    className="text-[13px]"
                  >
                    {venta.status}
                  </StatusText>
                </li>
              ))}
            </ul>
          )}
        </Section>
      }
    >
      {vista === "estadistico" ? (
        <>
          <KpiBand data-pdf-page-section>
            <Kpi
              label="Prospectos"
              value={prospectosEnPeriodo(misProspectos, dateFrom, dateTo).length}
            />
            <Kpi label="Gestiones activas" value={myPendientes.length} />
            <Kpi label="Mis ventas" value={period.cerradas.length} />
            <Kpi label="Prima neta (L)" value={formatCurrency(prima("L"), "L")} />
            <Kpi label="Prima neta ($)" value={formatCurrency(prima("$"), "$")} />
          </KpiBand>
          <MetasDelMes
            metas={metasMes.map((meta) => metaAvance(meta.tipo, prodForTipo(prod, meta.tipo), meta))}
          />
          <VentasTrendSection title="Tendencia de mis ventas" data={trend} />
          <ProductoBreakdownTable rows={breakdown} />
        </>
      ) : (
        <DetailedSummary data={period.all} />
      )}
    </DashboardFrame>
  );
};

// ─── Reporte por línea (Vida, Salud y Riesgos Generales) ────────────────────

interface LineaDashboardProps<T> {
  data: T[];
  /** Los que Comercial envió a esta línea. */
  prospectos: Prospecto[];
  loading?: boolean;
  primaOf: (item: T) => number;
  /** Nombre de la prima en el resumen detallado y su Excel. */
  amountLabel: string;
  filtros: DashboardFiltros;
  description: string;
  sectionSelector?: ReactNode;
  pdf: { filename: string; title: string; subtitle?: string };
}

const LineaDashboard = <T extends PeriodItem & LineaItem & WorkflowRecord>({
  data,
  prospectos,
  loading = false,
  primaOf,
  amountLabel,
  filtros,
  description,
  sectionSelector,
  pdf,
}: LineaDashboardProps<T>) => {
  const { dateFrom, dateTo, vista, producto } = filtros;
  const productos = useMemo(() => productosDe(data), [data]);
  const baseData = useMemo(
    () => data.filter((item) => matchesProducto(item, producto)),
    [data, producto],
  );
  const filteredData = useMemo(
    () => splitPeriod(baseData, dateFrom, dateTo).all,
    [baseData, dateFrom, dateTo],
  );
  const baseProspectos = useMemo(
    () => prospectosDeProducto(prospectos, producto),
    [prospectos, producto],
  );
  const primaLabel = amountLabel.charAt(0) + amountLabel.slice(1).toLowerCase();

  return (
    <DashboardFrame
      description={description}
      sectionSelector={sectionSelector}
      {...filtros.periodo}
      {...filtros.selectorVista}
      producto={{ value: producto, onChange: filtros.setProducto, options: productos }}
      pdf={{
        ...pdf,
        filename: `${pdf.filename}_${vista}`,
        title: `${pdf.title} - Resumen ${vistaLabel(vista)}`,
      }}
      loading={loading}
    >
      {vista === "estadistico" ? (
        <>
          <GestionPeriodKpis
            items={baseData}
            prospectos={baseProspectos}
            dateFrom={dateFrom}
            dateTo={dateTo}
            primaOf={primaOf}
            primaLabel={primaLabel}
          />
          <LineaCharts data={filteredData} primaOf={primaOf} primaLabel={primaLabel} />
        </>
      ) : (
        <WorkflowDetailedSummary data={filteredData} amountLabel={amountLabel} getAmount={primaOf} />
      )}
    </DashboardFrame>
  );
};

// ─── Ventas de todos, con filtro por vendedor ───────────────────────────────

const VentasDashboard = ({
  ventas,
  prospectos,
  filtros,
  vendedor,
  onVendedorChange,
  description,
  sectionSelector,
  pdf,
}: {
  ventas: Venta[];
  prospectos: Prospecto[];
  filtros: DashboardFiltros;
  vendedor: string;
  onVendedorChange: (value: string) => void;
  description: string;
  sectionSelector?: ReactNode;
  pdf: { filename: string; title: string };
}) => {
  const { dateFrom, dateTo, vista, producto } = filtros;
  const productos = useMemo(() => productosDe(ventas), [ventas]);
  const vendedores = useMemo(
    () => vendedoresDe([...ventas, ...prospectos]),
    [ventas, prospectos],
  );
  const baseProspectos = useMemo(
    () =>
      prospectosDeProducto(prospectos, producto).filter(
        (prospecto) => vendedor === "all" || prospecto.vendedor === vendedor,
      ),
    [prospectos, vendedor, producto],
  );
  // Gestiones y ventas del periodo, cada una por su fecha.
  const baseVentas = useMemo(
    () =>
      ventas.filter(
        (venta) =>
          matchesProducto(venta, producto) && (vendedor === "all" || venta.vendedor === vendedor),
      ),
    [ventas, vendedor, producto],
  );
  const filteredVentas = useMemo(
    () => splitPeriod(baseVentas, dateFrom, dateTo).all,
    [baseVentas, dateFrom, dateTo],
  );

  return (
    <DashboardFrame
      description={description}
      sectionSelector={sectionSelector}
      {...filtros.periodo}
      {...filtros.selectorVista}
      vendedor={{ value: vendedor, onChange: onVendedorChange, options: vendedores }}
      producto={{ value: producto, onChange: filtros.setProducto, options: productos }}
      pdf={{
        filename: `${pdf.filename}_${vista}`,
        title: `${pdf.title} - Resumen ${vistaLabel(vista)}`,
        subtitle: `Vendedor: ${vendedor === "all" ? "Todos" : vendedor}`,
      }}
    >
      {vista === "estadistico" ? (
        <StatisticalSummary
          data={filteredVentas}
          allVentas={ventas}
          prospectos={baseProspectos}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      ) : (
        <DetailedSummary data={filteredVentas} />
      )}
    </DashboardFrame>
  );
};

// ─── Dashboard del Portal ISSA: una sección por línea del rol ───────────────

type Seccion = "comercial" | "vida" | "salud" | "riesgos";

const SECCIONES = [
  { value: "comercial", label: "Comercial", module: "ventas" },
  { value: "vida", label: "Vida", module: "ventas_vida" },
  { value: "salud", label: "Salud", module: "ventas_salud" },
  { value: "riesgos", label: "Riesgos", module: "ventas_generales" },
] as const satisfies readonly { value: Seccion; label: string; module: ModuleKey }[];

/** Registros de una línea: se piden la primera vez que se abre su sección. */
const useLinea = <T,>(service: { getAll: () => Promise<unknown[]> }, activa: boolean) => {
  const [data, setData] = useState<T[] | null>(null);
  useEffect(() => {
    if (!activa || data) return;
    service
      .getAll()
      .catch(() => [])
      .then((items) => setData(items as T[]));
  }, [activa, data, service]);
  return { data: data ?? [], loading: data === null };
};

const IssaDashboard = ({ user }: { user: AppUser }) => {
  const secciones = SECCIONES.filter((item) => can(user, item.module));
  const [elegida, setSeccion] = useState<Seccion | undefined>(secciones[0]?.value);
  const seccion = secciones.some((item) => item.value === elegida) ? elegida : undefined;

  // Cada sección conserva sus propios filtros al cambiar de una a otra.
  const comercial = useDashboardFiltros();
  const [vendedor, setVendedor] = useState("all");
  const personas = useDashboardFiltros();
  const riesgos = useDashboardFiltros();

  const ventas = useLinea<Venta>(VentasService, seccion === "comercial");
  const vida = useLinea<VentaVida>(VentasVidaService, seccion === "vida");
  const salud = useLinea<VentaSalud>(VentasSaludService, seccion === "salud");
  const generales = useLinea<VentaGenerales>(VentasGeneralesService, seccion === "riesgos");

  const prospectos = useLinea<Prospecto>(ProspectosService, canOpenProspectos(user));
  const recibidosEn = (linea: ProspectoLinea) =>
    prospectos.data.filter((prospecto) => prospecto.linea === linea);

  const sectionSelector =
    secciones.length > 1 && seccion ? (
      <SegmentedControl<Seccion>
        ariaLabel="Sección"
        options={secciones}
        value={seccion}
        onChange={(value) => {
          setSeccion(value);
          // Vida y Salud comparten filtros, pero no productos.
          personas.setProducto("all");
        }}
      />
    ) : undefined;

  if (!seccion) return <SinLineas />;

  if (seccion === "vida") {
    return (
      <LineaDashboard
        {...vida}
        prospectos={recibidosEn("ventas_vida")}
        primaOf={primaVida}
        amountLabel="Prima Básica"
        filtros={personas}
        description="Personas · Vida"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_personas_vida", title: "Dashboard Personas Vida", subtitle: user.name }}
      />
    );
  }

  if (seccion === "salud") {
    return (
      <LineaDashboard
        {...salud}
        prospectos={recibidosEn("ventas_salud")}
        primaOf={primaNeta}
        amountLabel="Prima Neta"
        filtros={personas}
        description="Personas · Salud"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_personas_salud", title: "Dashboard Personas Salud", subtitle: user.name }}
      />
    );
  }

  if (seccion === "riesgos") {
    return (
      <LineaDashboard
        {...generales}
        prospectos={recibidosEn("ventas_generales")}
        primaOf={primaNeta}
        amountLabel="Prima Neta"
        filtros={riesgos}
        description="Riesgos Generales"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_riesgos", title: "Dashboard Riesgos Generales", subtitle: user.name }}
      />
    );
  }

  if (ventas.loading) return <DashboardSkeleton />;

  // Quien solo lleva sus registros ve su producción y sus metas.
  return isSeller(user, ["ventas"]) ? (
    <ComercialDashboard
      ventas={ventas.data}
      prospectos={prospectos.data}
      sectionSelector={sectionSelector}
    />
  ) : (
    <VentasDashboard
      ventas={ventas.data}
      prospectos={prospectos.data}
      filtros={comercial}
      vendedor={vendedor}
      onVendedorChange={setVendedor}
      description="Comercial"
      sectionSelector={sectionSelector}
      pdf={{ filename: "dashboard_comercial", title: "Dashboard Comercial" }}
    />
  );
};

export const DashboardPage = () => {
  const { user, portal } = useAuth();
  if (!user) return null;
  return portal === "fia" ? <FiaDashboard /> : <IssaDashboard user={user} />;
};
