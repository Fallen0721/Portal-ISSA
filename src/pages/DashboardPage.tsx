import { useEffect, useMemo, useState, type ReactNode } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import { DashboardSkeleton } from "../components/dashboard/DashboardSkeleton";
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
  META_TIPO_LABELS,
  MetaMensual,
  MetaTipo,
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
import { VentasService } from "../services/ventas.service";
import { VentasVidaService } from "../services/ventasVida.service";
import { VentasSaludService } from "../services/ventasSalud.service";
import { VentasGeneralesService } from "../services/ventasGenerales.service";
import {
  breakdownByProducto,
  isCotizada,
  matchesProducto,
  productosDe,
  splitPeriod,
  type PeriodItem,
} from "../utils/commercialWorkflow";
import type { WorkflowRecord } from "../utils/detailedSummary";
import { gestionMark } from "../utils/statusTone";
import { FiaDashboard } from "./dashboard/FiaDashboard";

// Primas por línea para los reportes de Personas.
const primaVida = (v: VentaVida) => v.primaBasica ?? 0;
const primaNeta = (v: VentaSalud | VentaGenerales) => v.primaNeta ?? 0;
const primaComercial = (v: Venta) => v.primaNetaAnual;

const vendedoresDe = (ventas: Venta[]) =>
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

const ComercialDashboard = ({ ventas }: { ventas: Venta[] }) => {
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

  // Cada métrica con su fecha: prospectos por fecha de prospecto, gestiones
  // por fecha de ingreso y ventas por fecha de cierre.
  const period = useMemo(
    () => splitPeriod(myVentasProducto, dateFrom, dateTo),
    [myVentasProducto, dateFrom, dateTo],
  );
  const breakdown = useMemo(
    () => breakdownByProducto(myVentasProducto, dateFrom, dateTo, primaComercial),
    [myVentasProducto, dateFrom, dateTo],
  );
  const trend = useMemo(() => ventasTrend(period.cerradas), [period.cerradas]);

  const myPendientes = useMemo(
    () => myVentasProducto.filter((venta) => venta.resultadoComercial === "pendiente"),
    [myVentasProducto],
  );
  // La etapa de contacto no es gestión realizada.
  const myVentasActivas = useMemo(() => myPendientes.filter(isCotizada), [myPendientes]);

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
                      {venta.producto || "Prospecto"} · {formatDate(venta.fechaIngreso)}
                    </p>
                  </div>
                  <StatusText
                    {...gestionMark({
                      resultadoComercial: venta.resultadoComercial,
                      prospecto: !isCotizada(venta),
                    })}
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
            <Kpi label="Prospectos" value={period.prospectos.length} />
            <Kpi label="Gestiones activas" value={myVentasActivas.length} />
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

const DañosDashboard = () => {
  const { user } = useAuth();
  const filtros = useDashboardFiltros();
  const [ventasGenerales, setVentasGenerales] = useState<VentaGenerales[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    VentasGeneralesService.getAll()
      .catch(() => [] as VentaGenerales[])
      .then(setVentasGenerales)
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (loading) return <DashboardSkeleton />;

  return (
    <LineaDashboard
      data={ventasGenerales}
      primaOf={primaNeta}
      amountLabel="Prima Neta"
      filtros={filtros}
      description="Riesgos Generales"
      pdf={{
        filename: "dashboard_danos",
        title: "Dashboard Daños",
        subtitle: user?.name ?? "Usuario",
      }}
    />
  );
};

type ModuloPersonas = "vida" | "salud";

const MODULOS_PERSONAS = [
  { value: "vida", label: "Vida" },
  { value: "salud", label: "Salud" },
] as const satisfies readonly { value: ModuloPersonas; label: string }[];

const PersonasDashboard = () => {
  const { user } = useAuth();
  const filtros = useDashboardFiltros();
  const { setProducto } = filtros;
  const [modulo, setModulo] = useState<ModuloPersonas>("vida");
  const [ventasVida, setVentasVida] = useState<VentaVida[]>([]);
  const [ventasSalud, setVentasSalud] = useState<VentaSalud[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      VentasVidaService.getAll().catch(() => [] as VentaVida[]),
      VentasSaludService.getAll().catch(() => [] as VentaSalud[]),
    ])
      .then(([vida, salud]) => {
        setVentasVida(vida);
        setVentasSalud(salud);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (loading) return <DashboardSkeleton />;

  const comun = {
    filtros,
    sectionSelector: (
      <SegmentedControl
        ariaLabel="Línea"
        options={MODULOS_PERSONAS}
        value={modulo}
        onChange={(value) => {
          setModulo(value);
          // Al cambiar de módulo cambian los productos disponibles.
          setProducto("all");
        }}
      />
    ),
  };

  return modulo === "vida" ? (
    <LineaDashboard
      {...comun}
      data={ventasVida}
      primaOf={primaVida}
      amountLabel="Prima Básica"
      description="Personas · Vida"
      pdf={{
        filename: "dashboard_personas_vida",
        title: "Dashboard Personas Vida",
        subtitle: user?.name ?? "Usuario",
      }}
    />
  ) : (
    <LineaDashboard
      {...comun}
      data={ventasSalud}
      primaOf={primaNeta}
      amountLabel="Prima Neta"
      description="Personas · Salud"
      pdf={{
        filename: "dashboard_personas_salud",
        title: "Dashboard Personas Salud",
        subtitle: user?.name ?? "Usuario",
      }}
    />
  );
};

// ─── Dashboard de ventas (admin y gerente, sección Comercial) ───────────────

const VentasDashboard = ({
  ventas,
  filtros,
  vendedor,
  onVendedorChange,
  description,
  sectionSelector,
  pdf,
}: {
  ventas: Venta[];
  filtros: DashboardFiltros;
  vendedor: string;
  onVendedorChange: (value: string) => void;
  description: string;
  sectionSelector?: ReactNode;
  pdf: { filename: string; title: string };
}) => {
  const { dateFrom, dateTo, vista, producto } = filtros;
  const productos = useMemo(() => productosDe(ventas), [ventas]);
  const vendedores = useMemo(() => vendedoresDe(ventas), [ventas]);
  // Casos del periodo: prospectos, gestiones y ventas, cada uno por su fecha.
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
          baseData={baseVentas}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      ) : (
        <DetailedSummary data={filteredVentas} />
      )}
    </DashboardFrame>
  );
};

const AdminDashboard = ({ ventas }: { ventas: Venta[] }) => {
  const filtros = useDashboardFiltros();
  const [vendedor, setVendedor] = useState("all");
  return (
    <VentasDashboard
      ventas={ventas}
      filtros={filtros}
      vendedor={vendedor}
      onVendedorChange={setVendedor}
      description="Resumen general de desempeño"
      pdf={{ filename: "dashboard_admin", title: "Dashboard Admin" }}
    />
  );
};

type SeccionGerente = "comercial" | "vida" | "salud" | "riesgos";

const SECCIONES_GERENTE = [
  { value: "comercial", label: "Comercial" },
  { value: "vida", label: "Vida" },
  { value: "salud", label: "Salud" },
  { value: "riesgos", label: "Riesgos" },
] as const satisfies readonly { value: SeccionGerente; label: string }[];

const GerenteComercialDashboard = ({ ventas }: { ventas: Venta[] }) => {
  const [seccion, setSeccion] = useState<SeccionGerente>("comercial");

  // Cada sección conserva sus propios filtros al cambiar de una a otra.
  const comercial = useDashboardFiltros();
  const [vendedor, setVendedor] = useState("all");
  const personas = useDashboardFiltros();
  const riesgos = useDashboardFiltros();

  const [ventasVida, setVentasVida] = useState<VentaVida[]>([]);
  const [ventasSalud, setVentasSalud] = useState<VentaSalud[]>([]);
  const [personasFetched, setPersonasFetched] = useState(false);
  const [ventasGenerales, setVentasGenerales] = useState<VentaGenerales[]>([]);
  const [riesgosFetched, setRiesgosFetched] = useState(false);

  useEffect(() => {
    if ((seccion === "vida" || seccion === "salud") && !personasFetched) {
      void Promise.all([
        VentasVidaService.getAll().catch(() => [] as VentaVida[]),
        VentasSaludService.getAll().catch(() => [] as VentaSalud[]),
      ]).then(([vida, salud]) => {
        setVentasVida(vida);
        setVentasSalud(salud);
        setPersonasFetched(true);
      });
    }
  }, [seccion, personasFetched]);

  useEffect(() => {
    if (seccion === "riesgos" && !riesgosFetched) {
      void VentasGeneralesService.getAll()
        .catch(() => [] as VentaGenerales[])
        .then((data) => {
          setVentasGenerales(data);
          setRiesgosFetched(true);
        });
    }
  }, [seccion, riesgosFetched]);

  const sectionSelector = (
    <SegmentedControl
      ariaLabel="Sección"
      options={SECCIONES_GERENTE}
      value={seccion}
      onChange={(value) => {
        setSeccion(value);
        // Vida y Salud comparten filtros, pero no productos.
        personas.setProducto("all");
      }}
    />
  );

  if (seccion === "vida") {
    return (
      <LineaDashboard
        data={ventasVida}
        loading={!personasFetched}
        primaOf={primaVida}
        amountLabel="Prima Básica"
        filtros={personas}
        description="Personas · Vida"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_gerente_vida", title: "Dashboard Gerente Vida" }}
      />
    );
  }

  if (seccion === "salud") {
    return (
      <LineaDashboard
        data={ventasSalud}
        loading={!personasFetched}
        primaOf={primaNeta}
        amountLabel="Prima Neta"
        filtros={personas}
        description="Personas · Salud"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_gerente_salud", title: "Dashboard Gerente Salud" }}
      />
    );
  }

  if (seccion === "riesgos") {
    return (
      <LineaDashboard
        data={ventasGenerales}
        loading={!riesgosFetched}
        primaOf={primaNeta}
        amountLabel="Prima Neta"
        filtros={riesgos}
        description="Riesgos Generales"
        sectionSelector={sectionSelector}
        pdf={{ filename: "dashboard_gerente_riesgos", title: "Dashboard Gerente Riesgos Generales" }}
      />
    );
  }

  return (
    <VentasDashboard
      ventas={ventas}
      filtros={comercial}
      vendedor={vendedor}
      onVendedorChange={setVendedor}
      description="Comercial"
      sectionSelector={sectionSelector}
      pdf={{ filename: "dashboard_gerente_comercial", title: "Dashboard Gerente Comercial" }}
    />
  );
};

export const DashboardPage = () => {
  const { user, portal } = useAuth();
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  // Personas, Daños y FIA tienen su propio dashboard y no tienen acceso a
  // Gestión Comercial (pedir /api/ventas devolvía 403).
  const usesVentas =
    portal !== "fia" && user?.role !== "personas" && user?.role !== "daños";

  useEffect(() => {
    if (!usesVentas) {
      setLoading(false);
      return;
    }
    const fetchData = async () => {
      setLoading(true);
      try {
        setVentas(await VentasService.getAll());
      } catch {
        setVentas([]);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [user?.id, user?.role, usesVentas]);

  if (loading) return <DashboardSkeleton />;

  if (portal === "fia") {
    return <FiaDashboard />;
  }

  if (user?.role === "personas") {
    return <PersonasDashboard />;
  }

  if (user?.role === "daños") {
    return <DañosDashboard />;
  }

  if (user?.role === "comercial") {
    return <ComercialDashboard ventas={ventas} />;
  }

  if (user?.role === "gerente_comercial") {
    return <GerenteComercialDashboard ventas={ventas} />;
  }

  return <AdminDashboard ventas={ventas} />;
};
