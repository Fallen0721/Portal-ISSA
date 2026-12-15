import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "../forms/ConfirmDialog";
import { StatusFormDrawer } from "../forms/StatusFormDrawer";
import { EmptyNotice } from "../ui/EmptyNotice";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatusGlyph } from "../ui/StatusText";
import { buttonStyles, surface } from "../ui/styles";
import { gestionMark } from "../../utils/statusTone";
import { OptionRow, OptionsBlock, OptionsSkeleton, SectionHeader } from "./OptionsList";
import { useToast } from "../../hooks/useToast";
import { ResultadoComercial, StatusArea, StatusGestion, StatusGestionInput } from "../../types/models";
import { StatusesService } from "../../services/statuses.service";

const ALL_AREA_TABS: { value: StatusArea; label: string }[] = [
  { value: "comercial", label: "Comercial" },
  { value: "personas", label: "Personas (Vida / Salud)" },
  { value: "danos", label: "Daños (Riesgos Generales)" },
  { value: "fia", label: "FIA (Salud / Vida)" },
  { value: "fia_viaje", label: "FIA Viaje" },
];

const RESULTADO_LABELS: Record<ResultadoComercial, string> = {
  pendiente: "Pendiente",
  ganada: "Ganada",
  perdida: "Perdida",
  cancelada: "Cancelada",
};

interface StatusSectionProps {
  /** Restringe las áreas configurables (default: todas). */
  areas?: StatusArea[];
}

export const StatusSection = ({ areas }: StatusSectionProps) => {
  const { toast } = useToast();
  const AREA_TABS = areas
    ? ALL_AREA_TABS.filter((t) => areas.includes(t.value))
    : ALL_AREA_TABS;
  const [area, setArea] = useState<StatusArea>(AREA_TABS[0]?.value ?? "comercial");
  const [statuses, setStatuses] = useState<StatusGestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingStatus, setEditingStatus] = useState<StatusGestion | undefined>(undefined);
  const [toDelete, setToDelete] = useState<StatusGestion | null>(null);

  const loadData = async (targetArea: StatusArea) => {
    setLoading(true);
    try {
      setStatuses(await StatusesService.getAll(targetArea));
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudieron cargar los status",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(area);
  }, [area]);

  const grouped = useMemo(() => {
    const map = new Map<string, StatusGestion[]>();
    for (const s of statuses) {
      const key = s.etapa || "Sin etapa";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return map;
  }, [statuses]);

  const etapaSuggestions = useMemo(
    () =>
      Array.from(
        new Set(statuses.map((s) => s.etapa).filter((e): e is string => Boolean(e))),
      ),
    [statuses],
  );

  const handleCreate = async (input: StatusGestionInput) => {
    try {
      await StatusesService.create(input);
      await loadData(area);
      toast("Status creado", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo crear el status", "error");
      throw error;
    }
  };

  const handleUpdate = async (input: StatusGestionInput) => {
    if (!editingStatus) return;
    try {
      await StatusesService.update(editingStatus.id, input);
      await loadData(area);
      toast("Status actualizado", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo actualizar el status", "error");
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const { id } = toDelete;
    setToDelete(null);
    try {
      await StatusesService.remove(id);
      setStatuses((prev) => prev.filter((s) => s.id !== id));
      toast("Status eliminado", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo eliminar el status", "error");
    }
  };

  const openEdit = (status: StatusGestion) => {
    setEditingStatus(status);
    setIsDrawerOpen(true);
  };

  const closeDrawer = () => {
    setIsDrawerOpen(false);
    setEditingStatus(undefined);
  };

  const renderBlock = (title: string, data: StatusGestion[]) => (
    <OptionsBlock key={title} title={title} count={data.length} emptyMessage="Sin status en esta etapa.">
      {data.map((status) => (
        <OptionRow
          key={status.id}
          onEdit={() => openEdit(status)}
          onDelete={() => setToDelete(status)}
        >
          <p className="flex items-baseline gap-2 text-[14px] leading-[18px] text-slate-900">
            <StatusGlyph
              {...gestionMark({ resultadoComercial: status.resultado })}
              className="translate-y-px"
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">{status.nombre}</span>
          </p>
          <p className="pl-[18px] text-[12px] leading-4 text-slate-500">
            {RESULTADO_LABELS[status.resultado]}
            {status.esCierre ? " · Cierra la gestión" : ""}
          </p>
        </OptionRow>
      ))}
    </OptionsBlock>
  );

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Status"
        description="Status disponibles en las gestiones, por área y etapa."
        action={
          <button type="button" onClick={() => setIsDrawerOpen(true)} className={buttonStyles.primary}>
            <Plus size={15} />
            Agregar
          </button>
        }
      />

      {AREA_TABS.length > 1 ? (
        <SegmentedControl ariaLabel="Área" options={AREA_TABS} value={area} onChange={setArea} />
      ) : null}

      {loading ? (
        <OptionsSkeleton />
      ) : statuses.length === 0 ? (
        <div className={surface}>
          <EmptyNotice title="Sin status en esta área" description="Agrega el primero para usarlo en las gestiones." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {Array.from(grouped.entries()).map(([title, data]) => renderBlock(title, data))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={() => void handleDelete()}
        title="Eliminar status"
        message={`Se eliminará "${toDelete?.nombre ?? ""}". Solo se puede si ninguna gestión lo usa.`}
        confirmText="Eliminar"
        isDestructive
      />

      <StatusFormDrawer
        isOpen={isDrawerOpen}
        onClose={closeDrawer}
        onSubmit={editingStatus ? handleUpdate : handleCreate}
        initialData={editingStatus}
        area={area}
        etapaSuggestions={etapaSuggestions}
      />
    </div>
  );
};
