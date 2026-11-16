import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { clsx } from "clsx";
import { ChevronDown, Download, Filter } from "lucide-react";
import { exportVentasToExcel } from "../utils/exportExcel";
import { VentasService } from "../services/ventas.service";
import {
  CurrencyCode,
  StatusGestion,
  Venta,
  VentaMutationInput,
} from "../types/models";
import { VentasTable } from "../components/tables/VentasTable";
import { TableToolbar } from "../components/tables/TableToolbar";
import { GlobalFilters } from "../components/filters/GlobalFilters";
import { useGlobalFilters } from "../components/filters/useGlobalFilters";
import { VentaFormDrawer } from "../components/forms/VentaFormDrawer";
import { SaleDetailDrawer } from "../components/drawers/SaleDetailDrawer";
import { ConfirmDialog } from "../components/forms/ConfirmDialog";
import { useToast } from "../hooks/useToast.tsx";
import { useAuth } from "../hooks/useAuth";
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

const StatusMultiSelect = ({
  options,
  selected,
  onChange,
}: {
  options: StatusGestion[];
  selected: string[];
  onChange: (v: string[]) => void;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const toggle = (nombre: string) =>
    onChange(
      selected.includes(nombre)
        ? selected.filter((s) => s !== nombre)
        : [...selected, nombre],
    );

  const statusGroups = useMemo(() => {
    const groups = new Map<string, StatusGestion[]>();
    for (const status of options) {
      const etapa = status.etapa || "Sin etapa";
      groups.set(etapa, [...(groups.get(etapa) ?? []), status]);
    }
    return Array.from(groups.entries());
  }, [options]);

  const label =
    selected.length === 0
      ? "Todos los status"
      : `${selected.length} etapa${selected.length !== 1 ? "s" : ""}`;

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
        <ChevronDown
          size={14}
          className={clsx("transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-64 rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-xs font-semibold text-slate-500">
              Filtrar por status
            </span>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs text-primary hover:underline"
              >
                Limpiar
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto py-1">
            {statusGroups.length === 0 ? (
              <div className="px-3 py-4 text-sm text-slate-400">
                No hay status disponibles
              </div>
            ) : statusGroups.map(([groupLabel, items]) =>
              items.length === 0 ? null : (
                <div key={groupLabel}>
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {groupLabel}
                  </div>
                  {items.map((s) => (
                    <label
                      key={s.id}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-slate-50"
                    >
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
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const VentasPage = () => {
  const [data, setData] = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  const { search, dateRange } = useGlobalFilters();
  const { toast } = useToast();
  const { user, permissions } = useAuth();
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

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold text-slate-800">
          Gestión Comercial y Ventas
        </h2>
        <GlobalFilters
          searchPlaceholder="Buscar por asegurado, póliza, producto, compañía o vendedor..."
          secondaryValue={currencyFilter}
          onSecondaryChange={(value) =>
            setCurrencyFilter(value as CurrencyCode | "all")
          }
          secondaryOptions={[
            { value: "all", label: "Todas las monedas" },
            { value: "L", label: "Lempiras" },
            { value: "$", label: "Dólares" },
          ]}
          statusSlot={
            <StatusMultiSelect
              options={statusOptions}
              selected={selectedStatuses}
              onChange={setSelectedStatuses}
            />
          }
          extraRow={
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="text-sm font-medium text-slate-500">
                  Producto:
                </span>
                <select
                  value={productoFilter}
                  onChange={(e) => setProductoFilter(e.target.value)}
                  className="min-w-0 max-w-[16rem] truncate rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">Todos</option>
                  {productos.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              {user?.role === "gerente_comercial" && vendedores.length > 0 && (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-sm font-medium text-slate-500">
                    Vendedor:
                  </span>
                  <select
                    value={vendedorFilter}
                    onChange={(e) => setVendedorFilter(e.target.value)}
                    className="min-w-0 max-w-[16rem] truncate rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="all">Todos</option>
                    {vendedores.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          }
        />
      </div>

      <TableToolbar
        title={`Gestiones registradas (${displayData.length})`}
        onCreated={
          permissions?.ventas.create
            ? () => {
                setEditingItem(undefined);
                setAutoNewCotizacion(false);
                setIsDrawerOpen(true);
              }
            : undefined
        }
        actionLabel="Nueva Gestión"
      >
        {permissions?.ventas.view && (
          <button
            onClick={() => exportVentasToExcel(displayData)}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <Download size={16} />
            Exportar Excel
          </button>
        )}
      </TableToolbar>

      <VentasTable
        data={displayData}
        isLoading={loading}
        onEdit={
          permissions?.ventas.edit
            ? (item) => {
                setEditingItem(item);
                setAutoNewCotizacion(false);
                setIsDrawerOpen(true);
              }
            : undefined
        }
        onAddCotizacion={
          permissions?.ventas.edit
            ? (item) => {
                setEditingItem(item);
                setAutoNewCotizacion(true);
                setIsDrawerOpen(true);
              }
            : undefined
        }
        onDelete={
          permissions?.ventas.delete ? (id) => setDeleteId(id) : undefined
        }
        onDetail={handleOpenDetail}
      />

      <VentaFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={editingItem ? handleUpdate : handleCreate}
        initialData={editingItem}
        autoNewCotizacion={autoNewCotizacion}
      />

      <SaleDetailDrawer
        sale={selectedSale}
        isOpen={!!selectedSale}
        onClose={handleCloseDetail}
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
