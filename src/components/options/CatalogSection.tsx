import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { CatalogItemFormDrawer } from "../forms/CatalogItemFormDrawer";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { buttonStyles } from "../ui/styles";
import { formatDate } from "../../utils/dates";
import { OptionRow, OptionsBlock, OptionsSkeleton, SectionHeader } from "./OptionsList";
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
  areaOptions?: AreaOption[];
  areaLabels?: Record<string, string>;
  areaGroups?: AreaGroup[];
  /** false = área opcional (ej. Compañías); default true (ej. Productos). */
  areaRequired?: boolean;
  /** Solo Productos (Plan): permite amarrar el plan a una compañía específica. */
  companiaOptions?: AreaOption[];
}

export const CatalogSection = ({
  title,
  description,
  entityLabel,
  service,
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
  const [toDelete, setToDelete] = useState<CatalogItem | null>(null);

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

  const handleDelete = async () => {
    if (!toDelete) return;
    const { id } = toDelete;
    setToDelete(null);
    try {
      await service.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast(`${entityLabel} eliminado`, "success");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : `No se pudo eliminar el ${entityLabel.toLowerCase()}`,
        "error",
      );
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

  const renderBlock = (blockTitle: string, data: CatalogItem[]) => (
    <OptionsBlock
      key={blockTitle}
      title={blockTitle}
      count={data.length}
      emptyMessage="Sin elementos en esta categoría."
    >
      {data.map((item) => {
        const detalle = [
          ...(areaOptions ? item.areas.map((a) => areaLabels?.[a] ?? a) : []),
          ...(companiaOptions && item.compania ? [item.compania] : []),
        ].join(" · ");
        return (
          <OptionRow
            key={item.id}
            meta={formatDate(item.createdAt)}
            onEdit={() => openEdit(item)}
            onDelete={() => setToDelete(item)}
          >
            <p className="text-[14px] leading-[18px] text-slate-900 [overflow-wrap:anywhere]">{item.nombre}</p>
            {detalle ? <p className="text-[12px] leading-4 text-slate-500">{detalle}</p> : null}
          </OptionRow>
        );
      })}
    </OptionsBlock>
  );

  return (
    <div className="space-y-4">
      <SectionHeader
        title={title}
        description={description}
        action={
          <button type="button" onClick={() => setIsDrawerOpen(true)} className={buttonStyles.primary}>
            <Plus size={15} />
            Agregar
          </button>
        }
      />

      {loading ? (
        <OptionsSkeleton />
      ) : groupedItems ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {groupedItems.map((group) => renderBlock(group.label, group.data))}
        </div>
      ) : (
        renderBlock(title, items)
      )}

      <ConfirmDialog
        isOpen={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={() => void handleDelete()}
        title={`Eliminar ${entityLabel.toLowerCase()}`}
        message={`Se eliminará "${toDelete?.nombre ?? ""}" del catálogo.`}
        confirmText="Eliminar"
        isDestructive
      />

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
