import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, Filter, Plus } from "lucide-react";
import { clsx } from "clsx";
import {
  CurrencyCode,
  Gestion,
  GestionMutationInput,
  StatusArea,
  StatusGestion,
} from "../../types/models";
import { GestionService } from "../../services/gestion.service";
import { StatusesService } from "../../services/statuses.service";
import { GestionTable } from "../tables/GestionTable";
import { GestionFormDrawer } from "../forms/GestionFormDrawer";
import { GestionDetailDrawer } from "../drawers/GestionDetailDrawer";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { useAuth } from "../../hooks/useAuth";
import { toDateKey } from "../../utils/dates";
import { matchesProducto, productosDe } from "../../utils/commercialWorkflow";
import type { BitacoraGestionService } from "../../services/bitacoraGestion.service";

interface GestionModuleProps {
  title: string;
  /** Etiqueta corta para el título del drawer ("Vida", "Salud", "Riesgos Generales"). */
  formLabel?: string;
  statusArea: StatusArea;
  productArea: string;
  service: GestionService;
  storageKey: string;
  /** Servicio de bitácora (historial) de esta área. */
  bitacoraService: BitacoraGestionService;
  /** Activa los campos propios de FIA en el formulario (ver GestionFormDrawer). */
  lineaFia?: "salud" | "vida" | "viaje";
}

const getStored = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const StatusDropdown = ({
  statuses,
  selected,
  onChange,
}: {
  statuses: StatusGestion[];
  selected: string[];
  onChange: (v: string[]) => void;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const groups = useMemo(() => {
    const map = new Map<string, StatusGestion[]>();
    for (const s of statuses) {
      const key = s.etapa ?? "Sin etapa";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries());
  }, [statuses]);

  const toggle = (s: string) =>
    onChange(
      selected.includes(s) ? selected.filter((x) => x !== s) : [...selected, s],
    );

  const label = selected.length === 0 ? "Todos los status" : `${selected.length} status`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-all",
          selected.length > 0
            ? "border-primary bg-primary/5 text-primary"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
        )}
      >
        <Filter size={14} />
        <span>{label}</span>
        <ChevronDown size={14} className={clsx("transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 max-h-80 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-xs font-semibold text-slate-500">Filtrar por status</span>
            {selected.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="text-xs text-primary hover:underline">
                Limpiar
              </button>
            )}
          </div>
          {groups.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-400">
              No hay status configurados.
            </div>
          ) : (
            groups.map(([etapa, items]) => (
              <div key={etapa} className="py-1">
                <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  {etapa}
                </div>
                {items.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={selected.includes(s.nombre)}
                      onChange={() => toggle(s.nombre)}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-primary"
                    />
                    <span className="text-sm text-slate-700">{s.nombre}</span>
                  </label>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export const GestionModule = ({
  title,
  formLabel,
  statusArea,
  productArea,
  service,
  storageKey,
  bitacoraService,
  lineaFia,
}: GestionModuleProps) => {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const k = (suffix: string) => `${storageKey}_${suffix}_${uid}`;

  const [data, setData] = useState<Gestion[]>([]);
  const [statuses, setStatuses] = useState<StatusGestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => getStored(k("search"), ""));
  const [dateFrom, setDateFrom] = useState(() => getStored(k("dateFrom"), ""));
  const [dateTo, setDateTo] = useState(() => getStored(k("dateTo"), ""));
  const [statusFilter, setStatusFilter] = useState<string[]>(() => getStored(k("statuses"), []));
  const [vendedorFilter, setVendedorFilter] = useState(() => getStored(k("vendedor"), "all"));
  const [companiaFilter, setCompaniaFilter] = useState(() => getStored(k("compania"), "all"));
  const [monedaFilter, setMonedaFilter] = useState<CurrencyCode | "all">(() => getStored(k("moneda"), "all"));
  const [productoFilter, setProductoFilter] = useState(() => getStored(k("producto"), "all"));
  // Portal ISSA: prospectos, tres fechas y cotizaciones por compañía.
  const prospectMode = !lineaFia;
  const [autoNewCotizacion, setAutoNewCotizacion] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Gestion | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<Gestion | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [registros, sts] = await Promise.all([
        service.getAll(),
        StatusesService.getAll(statusArea).catch(() => [] as StatusGestion[]),
      ]);
      setData(registros);
      setStatuses(sts);
    } finally {
      setLoading(false);
    }
  }, [service, statusArea]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!uid) return;
    localStorage.setItem(k("search"), JSON.stringify(search));
    localStorage.setItem(k("dateFrom"), JSON.stringify(dateFrom));
    localStorage.setItem(k("dateTo"), JSON.stringify(dateTo));
    localStorage.setItem(k("statuses"), JSON.stringify(statusFilter));
    localStorage.setItem(k("vendedor"), JSON.stringify(vendedorFilter));
    localStorage.setItem(k("compania"), JSON.stringify(companiaFilter));
    localStorage.setItem(k("moneda"), JSON.stringify(monedaFilter));
    localStorage.setItem(k("producto"), JSON.stringify(productoFilter));
  }, [search, dateFrom, dateTo, statusFilter, vendedorFilter, companiaFilter, monedaFilter, productoFilter, uid]);

  const vendedores = useMemo(
    () => Array.from(new Set(data.map((d) => d.vendedor).filter(Boolean))).sort(),
    [data],
  );
  const companias = useMemo(
    () => Array.from(new Set(data.map((d) => d.compania).filter(Boolean))).sort(),
    [data],
  );
  const productos = useMemo(() => productosDe(data), [data]);

  const filtered = useMemo(() => {
    let result = data;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (v) =>
          v.asegurado.toLowerCase().includes(q) ||
          (v.no ?? "").toLowerCase().includes(q) ||
          v.producto.toLowerCase().includes(q) ||
          v.compania.toLowerCase().includes(q) ||
          v.vendedor.toLowerCase().includes(q),
      );
    }
    if (dateFrom) result = result.filter((v) => toDateKey(v.fechaIngreso) >= dateFrom);
    if (dateTo) result = result.filter((v) => toDateKey(v.fechaIngreso) <= dateTo);
    if (statusFilter.length > 0) result = result.filter((v) => statusFilter.includes(v.status));
    if (vendedorFilter !== "all") result = result.filter((v) => v.vendedor === vendedorFilter);
    if (companiaFilter !== "all") result = result.filter((v) => v.compania === companiaFilter);
    if (!lineaFia && monedaFilter !== "all") result = result.filter((v) => v.moneda === monedaFilter);
    if (prospectMode && productoFilter !== "all") result = result.filter((v) => matchesProducto(v, productoFilter));
    return result;
  }, [data, search, dateFrom, dateTo, statusFilter, vendedorFilter, companiaFilter, monedaFilter, productoFilter, prospectMode, lineaFia]);

  // Un error del servidor se devuelve como texto para mostrarlo dentro del
  // formulario (antes se descartaba y el usuario no veía por qué no guardaba).
  const handleCreate = async (input: GestionMutationInput): Promise<boolean | string> => {
    try {
      await service.create(input);
      await loadData();
      return true;
    } catch (error) {
      return error instanceof Error ? error.message : "No se pudo crear la gestión";
    }
  };

  const handleEdit = async (input: GestionMutationInput): Promise<boolean | string> => {
    if (!editTarget) return false;
    try {
      await service.update(editTarget.id, input);
      await loadData();
      return true;
    } catch (error) {
      return error instanceof Error ? error.message : "No se pudo guardar la gestión";
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await service.remove(deleteTarget);
    setDeleteTarget(null);
    await loadData();
  };

  const openEdit = (item: Gestion) => {
    setEditTarget(item);
    setAutoNewCotizacion(false);
    setIsFormOpen(true);
  };

  const openAddCotizacion = (item: Gestion) => {
    setEditTarget(item);
    setAutoNewCotizacion(true);
    setIsFormOpen(true);
  };

  const openCreate = () => {
    setEditTarget(undefined);
    setAutoNewCotizacion(false);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditTarget(undefined);
  };

  const selectClass =
    "w-full min-w-0 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none transition-all hover:border-slate-300 focus:border-primary focus:ring-2 focus:ring-primary/20 sm:w-auto sm:max-w-[16rem]";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500">
            {filtered.length} {filtered.length === 1 ? "registro" : "registros"}
          </p>
        </div>

        <div className="flex w-full items-center gap-3 sm:w-auto">
          <input
            type="text"
            placeholder="Buscar asegurado, compañía..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:w-64 sm:flex-none text-slate-800 placeholder-slate-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={openCreate}
            className="flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-lg shadow-primary/30 hover:bg-primary-dark"
          >
            <Plus size={16} />
            Nueva Gestión
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 shadow-sm sm:w-auto">
          <Calendar size={15} className="shrink-0 text-slate-400" />
          <span className="shrink-0">Desde</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-slate-900 outline-none"
          />
        </div>
        <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 shadow-sm sm:w-auto">
          <Calendar size={15} className="shrink-0 text-slate-400" />
          <span className="shrink-0">Hasta</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-slate-900 outline-none"
          />
        </div>

        <StatusDropdown statuses={statuses} selected={statusFilter} onChange={setStatusFilter} />

        <select value={vendedorFilter} onChange={(e) => setVendedorFilter(e.target.value)} className={selectClass}>
          <option value="all">Todos los vendedores</option>
          {vendedores.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>

        <select value={companiaFilter} onChange={(e) => setCompaniaFilter(e.target.value)} className={selectClass}>
          <option value="all">Todas las compañías</option>
          {companias.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {prospectMode && (
          <select value={productoFilter} onChange={(e) => setProductoFilter(e.target.value)} className={selectClass}>
            <option value="all">Todos los productos</option>
            {productos.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        )}

        {!lineaFia && (
          <select
            value={monedaFilter}
            onChange={(e) => setMonedaFilter(e.target.value as CurrencyCode | "all")}
            className={selectClass}
          >
            <option value="all">Todas las monedas</option>
            <option value="L">Lempiras (L)</option>
            <option value="$">Dólares ($)</option>
          </select>
        )}

        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => { setDateFrom(""); setDateTo(""); }}
            className="text-xs text-slate-400 underline hover:text-slate-600"
          >
            Limpiar fechas
          </button>
        )}
      </div>

      <GestionTable
        data={filtered}
        statuses={statuses}
        isLoading={loading}
        onEdit={openEdit}
        onDelete={setDeleteTarget}
        onDetail={setDetailTarget}
        productArea={productArea}
        prospectMode={prospectMode}
        onAddCotizacion={prospectMode ? openAddCotizacion : undefined}
      />

      <GestionFormDrawer
        isOpen={isFormOpen}
        onClose={closeForm}
        onSubmit={editTarget ? handleEdit : handleCreate}
        initialData={editTarget}
        productArea={productArea}
        statusArea={statusArea}
        titleLabel={formLabel ?? title}
        lineaFia={lineaFia}
        autoNewCotizacion={autoNewCotizacion}
      />

      <GestionDetailDrawer
        gestion={detailTarget}
        isOpen={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        service={bitacoraService}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Eliminar registro"
        message="¿Seguro que deseas eliminar esta gestión? Esta acción no se puede deshacer."
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
        isDestructive
      />
    </div>
  );
};
