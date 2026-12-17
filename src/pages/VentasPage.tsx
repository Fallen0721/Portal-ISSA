import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, Plus } from "lucide-react";
import { exportVentasToExcel } from "../utils/exportExcel";
import { VentasService } from "../services/ventas.service";
import {
  CurrencyCode,
  StatusGestion,
  Venta,
  VentaMutationInput,
} from "../types/models";
import { VentasTable } from "../components/tables/VentasTable";
import { FilterBar } from "../components/ui/FilterBar";
import { PageHeader } from "../components/ui/PageHeader";
import { buttonStyles } from "../components/ui/styles";
import { DateFilter, MONEDA_OPTIONS, SearchFilter, SelectFilter } from "../components/filters/fields";
import { StatusFilter } from "../components/filters/StatusFilter";
import { useGlobalFilters } from "../components/filters/useGlobalFilters";
import { VentaFormDrawer } from "../components/forms/VentaFormDrawer";
import { SaleDetailDrawer } from "../components/drawers/SaleDetailDrawer";
import { ConfirmDialog } from "../components/forms/ConfirmDialog";
import { useToast } from "../hooks/useToast.tsx";
import { useAuth } from "../hooks/useAuth";
import { can } from "../utils/permissions";
import { StatusesService } from "../services/statuses.service";
import { matchesProducto, productosDe } from "../utils/commercialWorkflow";

function getStored<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item !== null ? (JSON.parse(item) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const VentasPage = () => {
  const [data, setData] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  const { search, dateRange, setSearch, setDateRange, reset } = useGlobalFilters();
  const { toast } = useToast();
  const { user } = useAuth();
  const canEdit = user !== null && can(user, "ventas", "editar");
  const canDelete = user !== null && can(user, "ventas", "total");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Venta | undefined>(undefined);
  // "+" de la fila: abre la gestión directo en una cotización con otra compañía.
  const [autoNewCotizacion, setAutoNewCotizacion] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [statusOptions, setStatusOptions] = useState<StatusGestion[]>([]);
  const [selectedSale, setSelectedSale] = useState<Venta | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const uid = user?.id ?? "";

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(() =>
    getStored(`vp_statuses_${uid}`, []),
  );
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | "all">(
    () => getStored(`vp_currency_${uid}`, "all"),
  );
  const [vendedorFilter, setVendedorFilter] = useState<string>(() =>
    getStored(`vp_vendedor_${uid}`, "all"),
  );
  const [productoFilter, setProductoFilter] = useState<string>(() =>
    getStored(`vp_producto_${uid}`, "all"),
  );

  useEffect(() => {
    if (!uid) return;
    try {
      localStorage.setItem(`vp_producto_${uid}`, JSON.stringify(productoFilter));
    } catch {
      // almacenamiento no disponible: el filtro solo vive en esta sesión
    }
  }, [productoFilter, uid]);

  useEffect(() => {
    if (!uid) return;
    localStorage.setItem(`vp_statuses_${uid}`, JSON.stringify(selectedStatuses));
  }, [selectedStatuses, uid]);

  useEffect(() => {
    if (!uid) return;
    localStorage.setItem(`vp_currency_${uid}`, JSON.stringify(currencyFilter));
  }, [currencyFilter, uid]);

  useEffect(() => {
    if (!uid) return;
    localStorage.setItem(`vp_vendedor_${uid}`, JSON.stringify(vendedorFilter));
  }, [vendedorFilter, uid]);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await VentasService.getAll({ search, dateRange });
      setData(result);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudieron cargar ventas",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [
    search,
    dateRange.from,
    dateRange.to,
    user?.id,
  ]);

  useEffect(() => {
    StatusesService.getAll("comercial")
      .then(setStatusOptions)
      .catch(() => setStatusOptions([]));
  }, []);

  const vendedores = useMemo(
    () =>
      Array.from(new Set(data.map((v) => v.vendedor).filter(Boolean))).sort(),
    [data],
  );
  const productos = useMemo(() => productosDe(data), [data]);

  // Status y moneda se aplican como memo (sin llamada extra al servidor)
  const filteredData = useMemo(() => {
    let result = data;
    if (selectedStatuses.length > 0) {
      result = result.filter((v) => selectedStatuses.includes(v.status));
    }
    if (currencyFilter !== "all") {
      result = result.filter((v) => v.moneda === currencyFilter);
    }
    if (productoFilter !== "all") {
      result = result.filter((v) => matchesProducto(v, productoFilter));
    }
    return result;
  }, [data, selectedStatuses, currencyFilter, productoFilter]);

  const displayData = useMemo(
    () =>
      vendedorFilter === "all"
        ? filteredData
        : filteredData.filter((v) => v.vendedor === vendedorFilter),
    [filteredData, vendedorFilter],
  );

  // Deep link: abrir SaleDetailDrawer si la URL trae ?sale=<id>
  useEffect(() => {
    const saleId = searchParams.get("sale");
    if (!saleId || data.length === 0) return;
    const found = data.find((v) => v.id === saleId);
    if (found) setSelectedSale(found);
  }, [searchParams, data]);

  const handleOpenDetail = (venta: Venta) => {
    setSelectedSale(venta);
    setSearchParams({ sale: venta.id });
  };

  const handleCloseDetail = () => {
    setSelectedSale(null);
    setSearchParams({});
  };

  const handleCreate = async (venta: VentaMutationInput) => {
    try {
      const created = await VentasService.create(venta);
      // Insertar la nueva venta al inicio del estado local en lugar de
      // re-fetchear todo — reduce la latencia visible para el usuario
      setData((prev) => [created, ...prev]);
      toast("Gestión creada exitosamente", "success");
      return true;
    } catch (error) {
      // Se muestra dentro del formulario (un aviso de 3 s quedaba tapado).
      return error instanceof Error ? error.message : "No se pudo crear la gestión";
    }
  };

  const handleUpdate = async (venta: VentaMutationInput) => {
    if (!editingItem) return false;

    try {
      const updated = await VentasService.update(editingItem.id, venta);
      await loadData();
      toast("Gestión actualizada", "success");
      // Si el filtro de status activo ocultaría la venta recién actualizada, limpiarlo
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(updated.status)) {
        setSelectedStatuses([]);
      }
      return true;
    } catch (error) {
      // Se muestra dentro del formulario (un aviso de 3 s quedaba tapado).
      return error instanceof Error ? error.message : "No se pudo actualizar la gestión";
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    try {
      await VentasService.remove(deleteId);
      await loadData();
      setDeleteId(null);
      toast("Gestión eliminada", "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudo eliminar la gestión",
        "error",
      );
    }
  };

  const openForm = (item?: Venta, conCotizacion = false) => {
    setEditingItem(item);
    setAutoNewCotizacion(conCotizacion);
    setIsDrawerOpen(true);
  };

  const showVendedorFilter = user?.scope !== "propios" && vendedores.length > 0;
  const canReset =
    Boolean(search || dateRange.from || dateRange.to) ||
    selectedStatuses.length > 0 ||
    [currencyFilter, productoFilter, vendedorFilter].some((value) => value !== "all");

  const resetFilters = () => {
    reset();
    setSelectedStatuses([]);
    setCurrencyFilter("all");
    setProductoFilter("all");
    setVendedorFilter("all");
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Gestión Comercial"
        actions={
          <>
            <button
              type="button"
              onClick={() => exportVentasToExcel(displayData)}
              className={buttonStyles.secondary}
            >
              <Download size={15} />
              Exportar Excel
            </button>
            {canEdit && (
              <button type="button" onClick={() => openForm()} className={buttonStyles.primary}>
                <Plus size={15} />
                Nueva gestión
              </button>
            )}
          </>
        }
      />

      <FilterBar
        resultLabel={`${displayData.length} ${displayData.length === 1 ? "gestión" : "gestiones"}`}
        onReset={resetFilters}
        canReset={canReset}
      >
        <SearchFilter
          value={search}
          onChange={setSearch}
          placeholder="Asegurado, póliza, compañía…"
        />
        <DateFilter
          label="Desde"
          value={dateRange.from ?? ""}
          onChange={(value) => setDateRange({ ...dateRange, from: value || null })}
        />
        <DateFilter
          label="Hasta"
          value={dateRange.to ?? ""}
          onChange={(value) => setDateRange({ ...dateRange, to: value || null })}
        />
        <StatusFilter
          statuses={statusOptions}
          selected={selectedStatuses}
          onChange={setSelectedStatuses}
        />
        <SelectFilter
          label="Producto"
          value={productoFilter}
          onChange={setProductoFilter}
          options={productos}
        />
        {showVendedorFilter && (
          <SelectFilter
            label="Vendedor"
            value={vendedorFilter}
            onChange={setVendedorFilter}
            options={vendedores}
          />
        )}
        <SelectFilter
          label="Moneda"
          value={currencyFilter}
          onChange={(value) => setCurrencyFilter(value as CurrencyCode | "all")}
          options={MONEDA_OPTIONS}
          allLabel="Todas"
          className="sm:w-32"
        />
      </FilterBar>

      <VentasTable
        data={displayData}
        isLoading={loading}
        onEdit={canEdit ? (item) => openForm(item) : undefined}
        onAddCotizacion={canEdit ? (item) => openForm(item, true) : undefined}
        onDelete={
          canDelete ? (id) => setDeleteId(id) : undefined
        }
        onDetail={handleOpenDetail}
      />

      <VentaFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={editingItem ? handleUpdate : handleCreate}
        initialData={editingItem}
        autoNewCotizacion={autoNewCotizacion}
        onCotizacionesSaved={() => void loadData()}
      />

      <SaleDetailDrawer
        sale={selectedSale}
        isOpen={!!selectedSale}
        onClose={handleCloseDetail}
        readOnly={!canEdit}
      />

      <ConfirmDialog
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Eliminar gestión"
        message="¿Seguro que deseas eliminar esta gestión y sus cotizaciones? Esta acción no se puede deshacer."
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
