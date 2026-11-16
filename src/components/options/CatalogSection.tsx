import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { CatalogItemFormDrawer } from "../forms/CatalogItemFormDrawer";
import { useToast } from "../../hooks/useToast";
import { CatalogItem } from "../../types/models";

interface AreaOption {
  value: string;
  label: string;
}

/** Agrupa el listado en secciones (ej. "Personas" vs "Riesgos Generales"), igual que Status por etapa. */
interface AreaGroup {
  label: string;
  areaValues: string[];
}

interface CatalogService {
  getAll(): Promise<CatalogItem[]>;
  create(nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem>;
  update(id: string, nombre: string, extra?: Record<string, unknown>): Promise<CatalogItem>;
  remove(id: string): Promise<void>;
}

interface CatalogSectionProps {
  title: string;
  description: string;
  entityLabel: string;
  service: CatalogService;
  badgeClassName?: string;
  areaOptions?: AreaOption[];
  areaLabels?: Record<string, string>;
  areaGroups?: AreaGroup[];
  /** false = área opcional (ej. Compañías); default true (ej. Productos). */
  areaRequired?: boolean;
  /** Solo Productos (Plan): permite amarrar el plan a una compañía específica. */
  companiaOptions?: AreaOption[];
}

const AREA_BADGE: Record<string, string> = {
  comercial: "bg-blue-100 text-blue-800",
  vida: "bg-emerald-100 text-emerald-800",
  salud: "bg-rose-100 text-rose-800",
  "daños": "bg-amber-100 text-amber-800",
  fia_salud: "bg-rose-100 text-rose-800",
  fia_vida: "bg-emerald-100 text-emerald-800",
  fia_viaje: "bg-sky-100 text-sky-800",
};

export const CatalogSection = ({
  title,
  description,
  entityLabel,
  service,
  badgeClassName = "bg-slate-100 text-slate-700",
  areaOptions,
  areaLabels,
  areaGroups,
  areaRequired,
  companiaOptions,
}: CatalogSectionProps) => {
  const { toast } = useToast();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | undefined>(undefined);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      setItems(await service.getAll());
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudieron cargar los datos",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [service]);

  const handleCreate = async (nombre: string, extra?: { areas?: string[]; compania?: string | null }) => {
    try {
      await service.create(nombre, extra);
      await loadData();
      toast(`${entityLabel} creado`, "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : `No se pudo crear el ${entityLabel.toLowerCase()}`,
        "error",
      );
      throw error;
    }
  };

  const handleUpdate = async (nombre: string, extra?: { areas?: string[]; compania?: string | null }) => {
    if (!editing) return;
    try {
      await service.update(editing.id, nombre, extra);
      await loadData();
      toast(`${entityLabel} actualizado`, "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : `No se pudo actualizar el ${entityLabel.toLowerCase()}`,
        "error",
      );
      throw error;
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await service.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast(`${entityLabel} eliminado`, "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : `No se pudo eliminar el ${entityLabel.toLowerCase()}`,
        "error",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setIsDrawerOpen(true);
  };

  const closeDrawer = () => {
    setIsDrawerOpen(false);
    setEditing(undefined);
  };

  // Cuando se define areaGroups (ej. Productos), se agrupa el listado en
  // secciones (Comercial / Personas / Riesgos Generales) en vez de mostrar
  // una sola lista plana, igual que Status por etapa.
  const groupedItems = useMemo(() => {
    if (!areaGroups) return null;

    const buckets = areaGroups.map((group) => ({
      label: group.label,
      data: items.filter((item) =>
        item.areas.some((a) => group.areaValues.includes(a)),
      ),
    }));

    const assigned = new Set(buckets.flatMap((b) => b.data.map((item) => item.id)));
    const sinArea = items.filter((item) => !assigned.has(item.id));
    if (sinArea.length > 0) buckets.push({ label: "Sin área asignada", data: sinArea });

    return buckets;
  }, [areaGroups, items]);

  const renderItemRow = (item: CatalogItem) => (
    <div
      key={item.id}
      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-medium text-slate-800">{item.nombre}</span>
        {item.areas.length > 0 && areaOptions && item.areas.map((a) => (
          <span
            key={a}
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${AREA_BADGE[a] ?? "bg-slate-100 text-slate-600"}`}
          >
            {areaLabels?.[a] ?? a}
          </span>
        ))}
        {companiaOptions && item.compania && (
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
            {item.compania}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-400">
          {new Date(item.createdAt).toLocaleDateString("es-HN")}
        </span>
        <button
          type="button"
          onClick={() => openEdit(item)}
          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          title="Editar"
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          onClick={() => void handleDelete(item.id)}
          disabled={deletingId === item.id}
          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
          title="Eliminar"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );

  const renderBlock = (blockTitle: string, data: CatalogItem[]) => (
    <section
      key={blockTitle}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
          {blockTitle}
        </h3>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClassName}`}>
          {data.length} {data.length === 1 ? "elemento" : "elementos"}
        </span>
      </div>

      {data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
          No hay elementos creados para esta categoría.
        </div>
      ) : (
        <div className="space-y-2">{data.map(renderItemRow)}</div>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-lg shadow-primary/30 hover:bg-primary-dark"
        >
          <Plus size={16} />
          {`Nuevo ${entityLabel}`}
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400">Cargando...</div>
      ) : groupedItems ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {groupedItems.map((group) => renderBlock(group.label, group.data))}
        </div>
      ) : (
        renderBlock(title, items)
      )}

      <CatalogItemFormDrawer
        isOpen={isDrawerOpen}
        onClose={closeDrawer}
        onSubmit={editing ? handleUpdate : handleCreate}
        initialData={editing}
        entityLabel={entityLabel}
        areaOptions={areaOptions}
        areaRequired={areaRequired}
        companiaOptions={companiaOptions}
      />
    </div>
  );
};
