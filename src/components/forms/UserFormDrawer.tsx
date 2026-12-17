import { useEffect, useState } from "react";
import { Drawer, FormActions } from "./Drawer";
import { CheckboxField, FieldHint, InputField, SelectField } from "./FormFields";
import {
  APP_PORTALS,
  AppPortal,
  AppUser,
  PORTAL_LABELS,
  Role,
  UserMutationInput,
} from "../../types/models";
import { RolesService } from "../../services/roles.service";
import { SegmentedControl } from "../ui/SegmentedControl";
import { textStyles } from "../ui/styles";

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

const EMPTY_FORM: UserFormState = {
  username: "",
  name: "",
  email: "",
  role: "",
  password: "",
  isActive: true,
};

export const UserFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
}: UserFormDrawerProps) => {
  const [formData, setFormData] = useState<UserFormState>(EMPTY_FORM);
  const [portal, setPortal] = useState<AppPortal>("issa");
  const [roles, setRoles] = useState<Role[]>([]);
  const [rolesError, setRolesError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRolesError("");
    RolesService.getAll()
      .then(setRoles)
      .catch(() => setRolesError("No se pudieron cargar los roles. Cierra y vuelve a abrir."));
  }, [isOpen]);

  useEffect(() => {
    setPortal(initialData?.portal ?? "issa");
    setFormData(
      initialData
        ? {
            username: initialData.username,
            name: initialData.name,
            email: initialData.email,
            role: initialData.role,
            password: "",
            isActive: initialData.isActive,
          }
        : EMPTY_FORM,
    );
  }, [initialData, isOpen]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    const saved = await onSubmit({
      username: formData.username,
      name: formData.name,
      email: formData.email,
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

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Editar usuario" : "Nuevo usuario"}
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
          label="Nombre de usuario"
          value={formData.username}
          readOnly
          placeholder="Se genera automáticamente"
          title={initialData ? "El nombre de usuario no cambia al editar" : "Si ya existe, se agrega un número al final"}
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
        <FieldHint>Mínimo 8 caracteres, con letras y números.</FieldHint>

        <InputField
          label="Correo"
          type="email"
          value={formData.email}
          onChange={(event) => handleChange("email", event.target.value)}
          maxLength={190}
          required
        />

        <div className="space-y-1.5">
          <span className={textStyles.label}>Portal</span>
          <div>
            <SegmentedControl
              ariaLabel="Portal"
              options={APP_PORTALS.map((value) => ({ value, label: PORTAL_LABELS[value] }))}
              value={portal}
              onChange={(value) => {
                setPortal(value);
                handleChange("role", "");
              }}
            />
          </div>
        </div>

        <SelectField
          label="Rol"
          value={formData.role}
          onChange={(event) => handleChange("role", event.target.value)}
          options={roles
            .filter((role) => role.portal === portal)
            .map((role) => ({ value: role.key, label: role.name }))}
          error={rolesError || undefined}
          required
        />
        <FieldHint>El rol define a qué módulos entra. Se configuran en la pestaña Roles.</FieldHint>

        <CheckboxField
          label="Usuario activo"
          hint="Un usuario inactivo no puede iniciar sesión."
          checked={formData.isActive}
          onChange={(event) => handleChange("isActive", event.target.checked)}
        />

        <FormActions
          onCancel={onClose}
          submitLabel={initialData ? "Guardar cambios" : "Crear usuario"}
          isSubmitting={isSubmitting}
        />
      </form>
    </Drawer>
  );
};
