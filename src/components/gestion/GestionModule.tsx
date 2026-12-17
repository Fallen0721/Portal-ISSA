import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import {
  CurrencyCode,
  Gestion,
  GestionMutationInput,
  ModuleKey,
  StatusArea,
  StatusGestion,
} from "../../types/models";
import { GestionService } from "../../services/gestion.service";
import { StatusesService } from "../../services/statuses.service";
import { GestionTable } from "../tables/GestionTable";
import { GestionFormDrawer } from "../forms/GestionFormDrawer";
import { GestionDetailDrawer } from "../drawers/GestionDetailDrawer";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { DateFilter, MONEDA_OPTIONS, SearchFilter, SelectFilter } from "../filters/fields";
import { StatusFilter } from "../filters/StatusFilter";
import { FilterBar } from "../ui/FilterBar";
import { PageHeader } from "../ui/PageHeader";
import { buttonStyles } from "../ui/styles";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast.tsx";
import { toDateKey } from "../../utils/dates";
import { can } from "../../utils/permissions";
import { matchesProducto, productosDe } from "../../utils/commercialWorkflow";
import type { BitacoraGestionService } from "../../services/bitacoraGestion.service";

interface GestionModuleProps {
  /** Módulo del rol que da acceso a esta línea. */
  module: ModuleKey;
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

export const GestionModule = ({
  module,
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
  const { toast } = useToast();
  const uid = user?.id ?? "";
  const canEdit = user !== null && can(user, module, "editar");
  const canDelete = user !== null && can(user, module, "total");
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
  const [searchParams, setSearchParams] = useSearchParams();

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

  // Enlace directo (?gestion=<id>), p. ej. desde su prospecto.
  const linkedId = searchParams.get("gestion");
  useEffect(() => {
    if (!linkedId) return;
    const found = data.find((item) => item.id === linkedId);
    if (found) setDetailTarget(found);
  }, [linkedId, data]);

  const closeDetail = () => {
    setDetailTarget(null);
    if (linkedId) setSearchParams({}, { replace: true });
  };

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
    try {
      await service.remove(deleteTarget);
      await loadData();
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo eliminar la gestión", "error");
    } finally {
      setDeleteTarget(null);
    }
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

  const canReset =
    Boolean(search || dateFrom || dateTo) ||
    statusFilter.length > 0 ||
    [vendedorFilter, companiaFilter, monedaFilter, productoFilter].some((value) => value !== "all");

  const resetFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setStatusFilter([]);
    setVendedorFilter("all");
    setCompaniaFilter("all");
    setMonedaFilter("all");
    setProductoFilter("all");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        actions={
          canEdit && (
            <button type="button" onClick={openCreate} className={buttonStyles.primary}>
              <Plus size={15} />
              Nueva gestión
            </button>
          )
        }
      />

      <FilterBar
        resultLabel={`${filtered.length} ${filtered.length === 1 ? "gestión" : "gestiones"}`}
        onReset={resetFilters}
        canReset={canReset}
      >
        <SearchFilter value={search} onChange={setSearch} placeholder="Asegurado, póliza, compañía…" />
        <DateFilter label="Desde" value={dateFrom} onChange={setDateFrom} />
        <DateFilter label="Hasta" value={dateTo} onChange={setDateTo} />
        <StatusFilter statuses={statuses} selected={statusFilter} onChange={setStatusFilter} />
        <SelectFilter
          label="Vendedor"
          value={vendedorFilter}
          onChange={setVendedorFilter}
          options={vendedores}
        />
        <SelectFilter
          label="Compañía"
          value={companiaFilter}
          onChange={setCompaniaFilter}
          options={companias}
          allLabel="Todas"
        />
        {prospectMode && (
          <SelectFilter
            label="Producto"
            value={productoFilter}
            onChange={setProductoFilter}
            options={productos}
          />
        )}
        {!lineaFia && (
          <SelectFilter
            label="Moneda"
            value={monedaFilter}
            onChange={(value) => setMonedaFilter(value as CurrencyCode | "all")}
            options={MONEDA_OPTIONS}
            allLabel="Todas"
            className="sm:w-32"
          />
        )}
      </FilterBar>

      <GestionTable
        data={filtered}
        isLoading={loading}
        onEdit={canEdit ? openEdit : undefined}
        onDelete={canDelete ? setDeleteTarget : undefined}
        onDetail={setDetailTarget}
        productArea={productArea}
        prospectMode={prospectMode}
        onAddCotizacion={canEdit ? openAddCotizacion : undefined}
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
        onCotizacionesSaved={() => void loadData()}
      />

      <GestionDetailDrawer
        gestion={detailTarget}
        isOpen={!!detailTarget}
        onClose={closeDetail}
        service={bitacoraService}
        readOnly={!canEdit}
        esFia={Boolean(lineaFia)}
        isVida={productArea === "vida" || productArea === "fia_vida"}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Eliminar gestión"
        message="¿Seguro que deseas eliminar esta gestión? Esta acción no se puede deshacer."
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
