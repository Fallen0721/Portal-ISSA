import { useEffect, useMemo, useState } from "react";
import { Plus, UserCheck, UserX } from "lucide-react";
import { DataTable, Column } from "../components/tables/DataTable";
import { RowActionButton, RowActions } from "../components/tables/RowActions";
import { TwoLines } from "../components/tables/gestionCells";
import { SearchFilter, SelectFilter } from "../components/filters/fields";
import { FilterBar } from "../components/ui/FilterBar";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusText } from "../components/ui/StatusText";
import { buttonStyles } from "../components/ui/styles";
import { UserFormDrawer } from "../components/forms/UserFormDrawer";
import { useToast } from "../hooks/useToast";
import { useAuth } from "../hooks/useAuth";
import {
  AppUser,
  PORTAL_LABELS,
  ROLE_LABELS,
  UserMutationInput,
} from "../types/models";
import { UsersService } from "../services/auth.service";

export const UsuariosPage = () => {
  const { toast } = useToast();
  const { refreshUser, canSwitchPortal } = useAuth();
  const [data, setData] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [portalFilter, setPortalFilter] = useState<"all" | "issa" | "fia">("all");
  const [editingItem, setEditingItem] = useState<AppUser | undefined>(undefined);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const users = await UsersService.getAll(search);
      setData(
        canSwitchPortal && portalFilter !== "all"
          ? users.filter((u) => u.portal === portalFilter)
          : users,
      );
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudieron cargar usuarios",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, portalFilter]);

  const handleCreate = async (input: UserMutationInput) => {
    try {
      await UsersService.create(input);
      await loadData();
      toast("Usuario creado", "success");
      return true;
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "No se pudo crear el usuario",
        "error",
      );
      return false;
    }
  };

  const handleUpdate = async (input: UserMutationInput) => {
    if (!editingItem) return false;

    try {
      await UsersService.update(editingItem.id, input);
      refreshUser();
      await loadData();
      toast("Usuario actualizado", "success");
      return true;
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el usuario",
        "error",
      );
      return false;
    }
  };

  const handleToggleActive = async (user: AppUser) => {
    try {
      await UsersService.toggleActive(user.id);
      refreshUser();
      await loadData();
      toast(
        user.isActive ? "Usuario desactivado" : "Usuario activado",
        "success",
      );
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado del usuario",
        "error",
      );
    }
  };

  const columns = useMemo<Column<AppUser>[]>(() => {
    return [
      {
        header: "Usuario",
        cell: (user) => (
          <TwoLines main={user.name} sub={`${user.username} · ${user.email}`} />
        ),
      },
      {
        header: "Rol",
        cell: (user) => ROLE_LABELS[user.role],
      },
      ...(canSwitchPortal
        ? [
            {
              header: "Portal",
              cell: (user: AppUser) => PORTAL_LABELS[user.portal],
            },
          ]
        : []),
      {
        header: "Estado",
        cell: (user) => (
          <StatusText kind={user.isActive ? "full" : "empty"} tone={user.isActive ? "positive" : "neutral"}>
            {user.isActive ? "Activo" : "Inactivo"}
          </StatusText>
        ),
      },
      {
        header: "Acciones",
        className: "text-right",
        stickyEnd: true,
        cell: (user) => (
          <RowActions
            onEdit={() => {
              setEditingItem(user);
              setIsDrawerOpen(true);
            }}
            customActions={
              <RowActionButton
                icon={user.isActive ? UserX : UserCheck}
                onClick={() => void handleToggleActive(user)}
                title={user.isActive ? "Desactivar" : "Activar"}
              />
            }
          />
        ),
      },
    ];
  }, [canSwitchPortal]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Usuarios"
        description="Acceso, roles y credenciales"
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
            Nuevo usuario
          </button>
        }
      />

      <FilterBar
        resultLabel={`${data.length} ${data.length === 1 ? "usuario" : "usuarios"}`}
        onReset={() => {
          setSearch("");
          setPortalFilter("all");
        }}
        canReset={search !== "" || portalFilter !== "all"}
      >
        <SearchFilter
          value={search}
          onChange={setSearch}
          placeholder="Nombre, usuario, correo o rol"
        />
        {canSwitchPortal && (
          <SelectFilter
            label="Portal"
            value={portalFilter}
            onChange={(value) => setPortalFilter(value as "all" | "issa" | "fia")}
            options={[
              { value: "issa", label: PORTAL_LABELS.issa },
              { value: "fia", label: PORTAL_LABELS.fia },
            ]}
          />
        )}
      </FilterBar>

      <DataTable
        data={data}
        columns={columns}
        isLoading={loading}
        emptyMessage="No hay usuarios con estos filtros"
      />

      <UserFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSubmit={editingItem ? handleUpdate : handleCreate}
        initialData={editingItem}
      />
    </div>
  );
};
