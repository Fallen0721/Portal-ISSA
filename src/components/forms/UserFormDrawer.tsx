import { useEffect, useMemo, useState } from "react";
import { Drawer } from "./Drawer";
import { InputField, SelectField } from "./FormFields";
import {
  AppPortal,
  AppRole,
  AppUser,
  PORTAL_LABELS,
  ROLES_BY_PORTAL,
  ROLE_LABELS,
  UserMutationInput,
} from "../../types/models";
import { useAuth } from "../../hooks/useAuth";

const DIACRITICS = /[̀-ͯ]/g;

const generateUsernameFromName = (value: string) => {
  const normalized = value
    .trim()
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .toLowerCase();
  const words = normalized
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);

  if (words.length === 0) return "";
  if (words.length === 1) return words[0];

  return `${words[0][0]}${words[1]}`;
};

interface UserFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Devuelve false si el guardado falló: el panel queda abierto con lo escrito. */
  onSubmit: (user: UserMutationInput) => Promise<boolean> | boolean;
  initialData?: AppUser;
}

interface UserFormState extends UserMutationInput {
  password: string;
}

export const UserFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
}: UserFormDrawerProps) => {
  const { user: currentUser } = useAuth();

  // El admin global puede elegir portal; un Admin FIA solo administra FIA.
  const canChoosePortal = currentUser?.role === "admin";
  const lockedPortal: AppPortal =
    currentUser?.role === "fia_admin" ? "fia" : "issa";

  const emptyForm: UserFormState = useMemo(() => {
    const portal: AppPortal = canChoosePortal ? "issa" : lockedPortal;
    return {
      username: "",
      name: "",
      email: "",
      portal,
      role: ROLES_BY_PORTAL[portal][0],
      password: "",
      isActive: true,
    };
  }, [canChoosePortal, lockedPortal]);

  const [formData, setFormData] = useState<UserFormState>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialData) {
      setFormData({
        username: initialData.username,
        name: initialData.name,
        email: initialData.email,
        portal: initialData.portal,
        role: initialData.role,
        password: "",
        isActive: initialData.isActive,
      });
      return;
    }

    setFormData(emptyForm);
  }, [initialData, isOpen, emptyForm]);

  const roleOptions = ROLES_BY_PORTAL[formData.portal];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    const saved = await onSubmit({
      username: formData.username,
      name: formData.name,
      email: formData.email,
      portal: formData.portal,
      role: formData.role,
      password: formData.password,
      isActive: formData.isActive,
    });
    setIsSubmitting(false);
    if (saved) onClose();
  };

  const handleChange = <K extends keyof UserFormState>(
    field: K,
    value: UserFormState[K],
  ) => {
    setFormData((current) => ({ ...current, [field]: value }));
  };

  const handlePortalChange = (portal: AppPortal) => {
    setFormData((current) => ({
      ...current,
      portal,
      role: ROLES_BY_PORTAL[portal].includes(current.role)
        ? current.role
        : ROLES_BY_PORTAL[portal][0],
    }));
  };

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Editar Usuario" : "Nuevo Usuario"}
      width="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          label="Nombre completo"
          maxLength={160}
          value={formData.name}
          onChange={(event) => {
            const name = event.target.value;
            setFormData((current) => ({
              ...current,
              name,
              username: initialData ? current.username : generateUsernameFromName(name),
            }));
          }}
          required
        />
        <InputField
          label="Username"
          value={formData.username}
          readOnly
          className="opacity-80"
          placeholder="Se genera automáticamente"
          title={initialData ? "El username no cambia al editar" : "Si ya existe, se agrega un número al final"}
          disabled
        />

        <InputField
          label={initialData ? "Nueva contraseña" : "Contraseña"}
          type="password"
          value={formData.password}
          onChange={(event) => handleChange("password", event.target.value)}
          minLength={8}
          pattern="(?=.*[A-Za-z])(?=.*\d).{8,}"
          title="Mínimo 8 caracteres, con letras y números"
          autoComplete="new-password"
          placeholder={
            initialData ? "Déjala vacía para conservar la actual" : ""
          }
          required={!initialData}
        />

        <InputField
          label="Correo"
          type="email"
          value={formData.email}
          onChange={(event) => handleChange("email", event.target.value)}
          maxLength={190}
          required
        />

        {canChoosePortal && (
          <SelectField
            label="Portal"
            value={formData.portal}
            onChange={(event) =>
              handlePortalChange(event.target.value as AppPortal)
            }
            options={(Object.keys(PORTAL_LABELS) as AppPortal[]).map((p) => ({
              value: p,
              label: PORTAL_LABELS[p],
            }))}
          />
        )}

        <SelectField
          label="Rol"
          value={formData.role}
          onChange={(event) =>
            handleChange("role", event.target.value as AppRole)
          }
          options={roleOptions.map((role) => ({
            value: role,
            label: ROLE_LABELS[role],
          }))}
        />

        <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={formData.isActive}
            onChange={(event) => handleChange("isActive", event.target.checked)}
          />
          Usuario activo
        </label>

        <div className="flex justify-end gap-3 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-primary px-4 py-2 text-white shadow-lg shadow-primary/30 hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Guardando..." : initialData ? "Actualizar" : "Crear Usuario"}
          </button>
        </div>
      </form>
    </Drawer>
  );
};
