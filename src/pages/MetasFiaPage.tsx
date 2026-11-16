import { useEffect, useMemo, useState } from "react";
import { isSameMonth, isSameYear, parseISO } from "date-fns";
import { Plus, X } from "lucide-react";
import {
  AppUser,
  FIA_META_TIPOS,
  Gestion,
  META_TIPO_LABELS,
  MetaMensual,
  MetaMensualInput,
  MetaTipo,
} from "../types/models";
import {
  MetasFiaService,
  ProduccionFia,
  calcProduccionFia,
  getFiaTier,
  prodForTipoFia,
  tiersForTipo,
} from "../services/metasFia.service";
import { VentasFiaSaludService } from "../services/ventasFiaSalud.service";
import { VentasFiaVidaService } from "../services/ventasFiaVida.service";
import { VentasFiaViajeService } from "../services/ventasFiaViaje.service";
import { UsersService } from "../services/auth.service";
import { MetaFiaFormDrawer } from "../components/forms/MetaFiaFormDrawer";
import { useToast } from "../hooks/useToast";
import { formatCurrency } from "../utils/format";

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const emptyProduccion = (): ProduccionFia => ({
  vida: { directa: 0, alianzas: 0 },
  salud: { directa: 0, alianzas: 0 },
  viaje: { directa: 0, alianzas: 0 },
});

const badgeForTier = (label: string) =>
  label === "110%"
    ? "bg-green-100 text-green-700"
    : label === "100%"
      ? "bg-blue-100 text-blue-700"
      : label === "90%" || label === "80%"
        ? "bg-yellow-100 text-yellow-700"
        : "bg-slate-100 text-slate-500";

const TipoCell = ({
  tipo,
  prod,
  meta,
  onRemove,
}: {
  tipo: MetaTipo;
  prod: ProduccionFia;
  meta: MetaMensual | undefined;
  onRemove: (id: string) => void;
}) => {
  if (!meta) {
    return <span className="text-slate-300 text-xs select-none">—</span>;
  }

  const produccion = prodForTipoFia(prod, tipo);
  const tier = getFiaTier(produccion, tiersForTipo(tipo));
  const hasManualPct = meta.manualPercentage !== null && meta.manualPercentage !== undefined;
  const hasManualValue = meta.manualValue !== null && meta.manualValue !== undefined;

  const tierLabel = tier ? `${tier.pct}%` : "< 80%";
  const displayLabel = hasManualPct ? `${meta.manualPercentage}%` : tierLabel;
  const badgeColor = hasManualPct || hasManualValue
    ? "bg-primary/10 text-primary"
    : badgeForTier(tierLabel);

  const bono = hasManualValue
    ? (meta.manualValue ?? null)
    : tier
      ? tier.bonificacion
      : null;
  const bonoPrefix = hasManualValue ? "Valor manual" : "Bono";

  return (
    <div className="flex flex-col items-end gap-1 min-w-[120px]">
      <div className="flex items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeColor}`}>
          {displayLabel}
        </span>
        <button
          onClick={() => onRemove(meta.id)}
          className="rounded p-0.5 text-slate-300 hover:text-red-400 hover:bg-red-50"
          title="Quitar meta"
        >
          <X size={12} />
        </button>
      </div>
      <span className="text-xs text-slate-500">
        Producción: {formatCurrency(produccion, "$")}
      </span>
      {bono !== null && (
        <span className="text-xs font-medium text-green-600">
          {bonoPrefix}: {formatCurrency(bono, "$")}
        </span>
      )}
    </div>
  );
};

export const MetasFiaSection = () => {
  const { toast } = useToast();
  const now = new Date();

  const [mes, setMes] = useState(now.getMonth() + 1);
  const [año, setAño] = useState(now.getFullYear());
  const [vendedores, setVendedores] = useState<AppUser[]>([]);
  const [metas, setMetas] = useState<MetaMensual[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerVendedorId, setDrawerVendedorId] = useState<string>("");
  const [produccionMap, setProduccionMap] = useState<Record<string, ProduccionFia>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [allUsers, allMetas, salud, vida, viaje] = await Promise.all([
        UsersService.getAll(),
        MetasFiaService.getAll(),
        VentasFiaSaludService.getAll().catch(() => [] as Gestion[]),
        VentasFiaVidaService.getAll().catch(() => [] as Gestion[]),
        VentasFiaViajeService.getAll().catch(() => [] as Gestion[]),
      ]);

      const ejecutivos = allUsers.filter(
        (u) => u.role === "fia_comercial" && u.isActive,
      );
      setVendedores(ejecutivos);
      setMetas(allMetas);

      const refDate = new Date(año, mes - 1, 1);
      const inMonth = (list: Gestion[]) =>
        list.filter((g) => {
          const d = parseISO(g.fechaIngreso);
          return isSameMonth(d, refDate) && isSameYear(d, refDate);
        });
      const gestionesMes = {
        salud: inMonth(salud),
        vida: inMonth(vida),
        viaje: inMonth(viaje),
      };

      const map: Record<string, ProduccionFia> = {};
      for (const v of ejecutivos) {
        map[v.id] = calcProduccionFia(v.id, gestionesMes);
      }
      setProduccionMap(map);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al cargar datos", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes, año]);

  const handleAssign = async (input: MetaMensualInput) => {
    try {
      await MetasFiaService.assign(input);
      await loadData();
      toast("Meta asignada", "success");
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo asignar la meta", "error");
      return false;
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await MetasFiaService.remove(id);
      await loadData();
      toast("Meta removida", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Error al remover", "error");
    }
  };

  const metasMes = useMemo(
    () => metas.filter((m) => m.mes === mes && m.año === año),
    [metas, mes, año],
  );

  const tiposYaAsignados = useMemo(
    () =>
      metasMes
        .filter((m) => m.vendedorId === drawerVendedorId)
        .map((m) => m.tipo),
    [metasMes, drawerVendedorId],
  );

  const rows = useMemo(
    () =>
      vendedores.map((v) => {
        const metasVendedor = metasMes.filter((m) => m.vendedorId === v.id);
        const prod = produccionMap[v.id] ?? emptyProduccion();
        const metaByTipo = Object.fromEntries(
          metasVendedor.map((m) => [m.tipo, m]),
        ) as Partial<Record<MetaTipo, MetaMensual>>;
        const tieneEspacio = metasVendedor.length < FIA_META_TIPOS.length;
        return { vendedor: v, prod, metaByTipo, tieneEspacio };
      }),
    [vendedores, metasMes, produccionMap],
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Metas FIA</h2>
        <p className="text-sm text-slate-500 mt-1">
          Sistema de Compensación FIA — asigna metas por sub-línea y canal a cada
          ejecutivo comercial.
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm w-fit">
        <span className="text-sm font-bold text-slate-700">Período:</span>
        <select
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-primary"
          value={mes}
          onChange={(e) => setMes(Number(e.target.value))}
        >
          {MONTH_NAMES.map((name, i) => (
            <option key={i + 1} value={i + 1}>{name}</option>
          ))}
        </select>
        <input
          type="number"
          className="w-20 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-primary"
          value={año}
          onChange={(e) => setAño(Number(e.target.value) || now.getFullYear())}
        />
      </div>

      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400">Cargando...</div>
      ) : vendedores.length === 0 ? (
        <div className="py-20 text-center text-sm text-slate-400">
          No hay ejecutivos comerciales FIA activos registrados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 text-left">Ejecutivo</th>
                {FIA_META_TIPOS.map((t) => (
                  <th key={t} className="px-4 py-3 text-right">
                    {META_TIPO_LABELS[t]}
                  </th>
                ))}
                <th className="px-4 py-3 text-center">Asignar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ vendedor, prod, metaByTipo, tieneEspacio }) => (
                <tr key={vendedor.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {vendedor.name}
                  </td>

                  {FIA_META_TIPOS.map((tipo) => (
                    <td key={tipo} className="px-4 py-3 text-right">
                      <TipoCell
                        tipo={tipo}
                        prod={prod}
                        meta={metaByTipo[tipo]}
                        onRemove={handleRemove}
                      />
                    </td>
                  ))}

                  <td className="px-4 py-3 text-center">
                    {tieneEspacio ? (
                      <button
                        onClick={() => {
                          setDrawerVendedorId(vendedor.id);
                          setIsDrawerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-primary border border-primary/30 hover:bg-primary/5"
                        title="Asignar meta"
                      >
                        <Plus size={13} />
                        Agregar
                      </button>
                    ) : (
                      <span className="text-xs text-slate-300">Completo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MetaFiaFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={handleAssign}
        vendedores={vendedores}
        tiposYaAsignados={tiposYaAsignados}
        preselectedVendedorId={drawerVendedorId}
        mes={mes}
        año={año}
      />
    </div>
  );
};

export const MetasFiaPage = MetasFiaSection;
