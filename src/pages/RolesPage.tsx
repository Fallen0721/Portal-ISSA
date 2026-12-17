import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "../components/forms/ConfirmDialog";
import { RoleFormDrawer } from "../components/forms/RoleFormDrawer";
import { UsuariosHeader } from "../components/layout/UsuariosHeader";
import { Column, DataTable } from "../components/tables/DataTable";
import { RowActions } from "../components/tables/RowActions";
import { buttonStyles } from "../components/ui/styles";
import { useToast } from "../hooks/useToast";
import { RolesService } from "../services/roles.service";
import { PORTAL_LABELS, Role, RoleInput } from "../types/models";
import { ADMIN_ROLE, MODULES_BY_PORTAL, recibeProspectos, SCOPE_LABELS } from "../utils/permissions";

type RoleRow = Role & { id: string };

const modulosDe = (role: Role) =>
  MODULES_BY_PORTAL[role.portal]
    .map((module) => {
      if (role.modules[module.key]) return module.label;
      return module.key === "prospectos" && recibeProspectos(role.modules)
        ? "Prospectos (los que le envían)"
        : null;
    })
    .filter(Boolean)
    .join(", ");

const mensaje = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

export const RolesPage = () => {
  const { toast } = useToast();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Role | undefined>(undefined);
  const [toDelete, setToDelete] = useState<Role | null>(null);

  const loadData = async () => {
    try {
      const items = await RolesService.getAll();
      setRoles(items.map((role) => ({ ...role, id: role.key })));
    } catch (error) {
      toast(mensaje(error, "No se pudieron cargar los roles"), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openForm = (role?: Role) => {
    setEditing(role);
    setIsDrawerOpen(true);
  };

  const handleSubmit = async (input: RoleInput) => {
    try {
      if (editing) await RolesService.update(editing.key, input);
      else await RolesService.create(input);
      await loadData();
      toast(editing ? "Rol actualizado" : "Rol creado", "success");
      return true;
    } catch (error) {
      toast(mensaje(error, "No se pudo guardar el rol"), "error");
      return false;
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await RolesService.remove(toDelete.key);
      await loadData();
      toast("Rol eliminado", "success");
    } catch (error) {
      toast(mensaje(error, "No se pudo eliminar el rol"), "error");
    } finally {
      setToDelete(null);
    }
  };

  const columns: Column<RoleRow>[] = [
    { header: "Rol", cell: (role) => <span className="font-semibold">{role.name}</span> },
    {
      header: "Portal",
      cell: (role) => (role.key === ADMIN_ROLE ? "Ambos" : PORTAL_LABELS[role.portal]),
    },
    {
      header: "Módulos",
      cell: (role) => (
        <span className="block min-w-[16rem] max-w-[34rem] text-[13px] text-slate-600">
          {role.key === ADMIN_ROLE ? "Acceso total, incluidos usuarios y roles" : modulosDe(role)}
        </span>
      ),
    },
    {
      header: "Registros",
      cell: (role) => <span className="text-[13px]">{SCOPE_LABELS[role.scope]}</span>,
    },
    { header: "Usuarios", className: "text-right tabular-nums", cell: (role) => role.userCount },
    {
      header: "Acciones",
      className: "text-right",
      stickyEnd: true,
      cell: (role) =>
        role.key === ADMIN_ROLE ? null : (
          <RowActions
            onEdit={() => openForm(role)}
            onDelete={role.isSystem ? undefined : () => setToDelete(role)}
          />
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <UsuariosHeader
        action={
          <button type="button" onClick={() => openForm()} className={buttonStyles.primary}>
            <Plus size={15} />
            Nuevo rol
          </button>
        }
      />

      <DataTable data={roles} columns={columns} isLoading={loading} emptyMessage="No hay roles" />

      <RoleFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={handleSubmit}
        initialData={editing}
      />

      <ConfirmDialog
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        title="Eliminar rol"
        message={`Se eliminará el rol "${toDelete?.name ?? ""}". No se puede deshacer.`}
        confirmText="Eliminar"
        isDestructive
      />
    </div>
  );
};
