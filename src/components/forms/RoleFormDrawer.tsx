import { useEffect, useState } from "react";
import { Drawer, FormActions } from "./Drawer";
import { FieldHint, InputField, SelectField } from "./FormFields";
import { SegmentedControl } from "../ui/SegmentedControl";
import { fieldStyles, textStyles } from "../ui/styles";
import { useToast } from "../../hooks/useToast";
import {
  APP_PORTALS,
  ModuleKey,
  ModuleLevel,
  PORTAL_LABELS,
  Role,
  RoleInput,
  RoleScope,
} from "../../types/models";
import { MODULES_BY_PORTAL, recibeProspectos, SCOPE_LABELS } from "../../utils/permissions";

interface RoleFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** Devuelve false si el guardado falló: el panel queda abierto con lo escrito. */
  onSubmit: (role: RoleInput) => Promise<boolean>;
  initialData?: Role;
}

const EMPTY_FORM: RoleInput = { name: "", portal: "issa", scope: "propios", modules: {} };

const SCOPE_OPTIONS = (Object.keys(SCOPE_LABELS) as RoleScope[]).map((value) => ({
  value,
  label: SCOPE_LABELS[value],
}));

/** Alta y edición de un rol: nombre, portal, alcance y nivel en cada módulo. */
export const RoleFormDrawer = ({ isOpen, onClose, onSubmit, initialData }: RoleFormDrawerProps) => {
  const { toast } = useToast();
  const [formData, setFormData] = useState<RoleInput>(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setFormData(
      initialData
        ? {
            name: initialData.name,
            portal: initialData.portal,
            scope: initialData.scope,
            modules: { ...initialData.modules },
          }
        : EMPTY_FORM,
    );
  }, [initialData, isOpen]);

  const setModule = (key: ModuleKey, level: ModuleLevel | "") => {
    setFormData((current) => {
      const modules = { ...current.modules };
      if (level) modules[key] = level;
      else delete modules[key];
      return { ...current, modules };
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (Object.keys(formData.modules).length === 0) {
      toast("Da acceso al menos a un módulo", "error");
      return;
    }
    setIsSubmitting(true);
    const saved = await onSubmit(formData);
    setIsSubmitting(false);
    if (saved) onClose();
  };

  return (
    <Drawer
      dismissible={false}
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? "Editar rol" : "Nuevo rol"}
      width="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          label="Nombre del rol"
          maxLength={60}
          value={formData.name}
          onChange={(event) => setFormData({ ...formData, name: event.target.value })}
          required
        />

        {initialData ? (
          <InputField label="Portal" value={PORTAL_LABELS[formData.portal]} disabled readOnly />
        ) : (
          <div className="space-y-1.5">
            <span className={textStyles.label}>Portal</span>
            <div>
              <SegmentedControl
                ariaLabel="Portal"
                options={APP_PORTALS.map((value) => ({ value, label: PORTAL_LABELS[value] }))}
                value={formData.portal}
                // Cada portal tiene sus módulos: al cambiar se empieza de cero.
                onChange={(portal) => setFormData({ ...formData, portal, modules: {} })}
              />
            </div>
          </div>
        )}

        <SelectField
          label="Registros de las gestiones"
          value={formData.scope}
          onChange={(event) => setFormData({ ...formData, scope: event.target.value as RoleScope })}
          options={SCOPE_OPTIONS}
          required
        />

        <fieldset>
          <legend className={textStyles.sectionTitle}>Acceso por módulo</legend>
          <ul className="mt-2 divide-y divide-slate-100 rounded border border-slate-200">
            {MODULES_BY_PORTAL[formData.portal].map((module) => (
              <li
                key={module.key}
                className="flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <label htmlFor={`modulo-${module.key}`} className="text-[14px] leading-5 text-slate-900">
                  {module.label}
                </label>
                <select
                  id={`modulo-${module.key}`}
                  value={formData.modules[module.key] ?? ""}
                  onChange={(event) => setModule(module.key, event.target.value as ModuleLevel | "")}
                  className={`${fieldStyles.select} sm:max-w-[230px]`}
                >
                  <option value="">
                    {module.key === "prospectos" && recibeProspectos(formData.modules)
                      ? "Solo los que le envían"
                      : "Sin acceso"}
                  </option>
                  {module.levels.map((level) => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <FieldHint>
            El dashboard y los reportes muestran solo las líneas de gestión que el rol tenga aquí.
          </FieldHint>
        </fieldset>

        <FormActions
          onCancel={onClose}
          submitLabel={initialData ? "Guardar cambios" : "Crear rol"}
          isSubmitting={isSubmitting}
        />
      </form>
    </Drawer>
  );
};
