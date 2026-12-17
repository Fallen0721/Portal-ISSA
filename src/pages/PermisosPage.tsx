import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { PermisosService } from "../services/permisos.service";
import { PERMISO_STATUS_LABELS,
  PermisoLaboral,
  PermisoMutationInput,
  PermisoStatus,
} from "../types/models";
import { PermisosTable } from "../components/tables/PermisosTable";
import { SelectFilter } from "../components/filters/fields";
import { FilterBar } from "../components/ui/FilterBar";
import { PageHeader } from "../components/ui/PageHeader";
import { buttonStyles } from "../components/ui/styles";
import { PermisoFormDrawer } from "../components/forms/PermisoFormDrawer";
import { ConfirmDialog } from "../components/forms/ConfirmDialog";
import { useToast } from "../hooks/useToast";
import { useAuth } from "../hooks/useAuth";
import { can } from "../utils/permissions";

export const PermisosPage = () => {
  const { user } = useAuth();
  const canApprove = user !== null && can(user, "permisos", "total");
  const [data, setData] = useState<PermisoLaboral[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<PermisoStatus | "">("");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PermisoLaboral | undefined>(undefined);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { toast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await PermisosService.getAll({
        status: filterStatus || undefined,
      });
      setData(result);
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudieron cargar las solicitudes",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [filterStatus]);

  const handleCreate = async (item: PermisoMutationInput) => {
    try {
      await PermisosService.create(item);
      await loadData();
      toast("Solicitud creada", "success");
      return true;
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo crear la solicitud",
        "error",
      );
      return false;
    }
  };

  const handleUpdate = async (item: PermisoMutationInput) => {
    if (!editingItem) return false;

    try {
      await PermisosService.update(editingItem.id, item);
      await loadData();
      toast("Solicitud actualizada", "success");
      return true;
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar la solicitud",
        "error",
      );
      return false;
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    try {
      await PermisosService.remove(deleteId);
      await loadData();
      setDeleteId(null);
      toast("Solicitud eliminada", "success");
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la solicitud",
        "error",
      );
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={canApprove ? "Permisos y vacaciones" : "Mis solicitudes"}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingItem(undefined);
              setIsDrawerOpen(true);
            }}
            className={buttonStyles.primary}
          >
            <Plus size={15} />
            Nueva solicitud
          </button>
        }
      />

      <FilterBar
        resultLabel={`${data.length} ${data.length === 1 ? "solicitud" : "solicitudes"}`}
        onReset={() => setFilterStatus("")}
        canReset={filterStatus !== ""}
      >
        <SelectFilter
          label="Status"
          value={filterStatus || "all"}
          onChange={(value) => setFilterStatus(value === "all" ? "" : (value as PermisoStatus))}
          options={Object.values(PermisoStatus).map((status) => ({
            value: status,
            label: PERMISO_STATUS_LABELS[status],
          }))}
        />
      </FilterBar>

      <PermisosTable
        data={data}
        isLoading={loading}
        onEdit={(item) => {
          setEditingItem(item);
          setIsDrawerOpen(true);
        }}
        onDelete={(id) => setDeleteId(id)}
      />

      <PermisoFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={editingItem ? handleUpdate : handleCreate}
        initialData={editingItem}
      />

      <ConfirmDialog
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Eliminar solicitud"
        message="Se eliminará esta solicitud. No se puede deshacer."
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
