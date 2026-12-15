import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Drawer, FormActions } from "./Drawer";
import { FieldHint, InputField, SelectField } from "./FormFields";
import { cn } from "../ui/cn";
import { fieldStyles } from "../ui/styles";
import { CatalogItem } from "../../types/models";

interface AreaOption {
  value: string;
  label: string;
}

interface CatalogItemExtra {
  areas?: string[];
  compania?: string | null;
}

interface CatalogItemFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (nombre: string, extra?: CatalogItemExtra) => Promise<void> | void;
  initialData?: CatalogItem;
  entityLabel: string;
  areaOptions?: AreaOption[];
  /**
   * Si es false (ej. Compañías), el área es opcional: no se preselecciona ni
   * se bloquea el guardado sin ella — sin área significa "global/todas las
   * líneas". Default true (ej. Productos, donde siempre debe pertenecer a
   * al menos un área).
   */
  areaRequired?: boolean;
  /** Solo Productos (Plan): permite amarrar el plan a una compañía específica; vacío = genérico. */
  companiaOptions?: AreaOption[];
}

export const CatalogItemFormDrawer = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  entityLabel,
  areaOptions,
  areaRequired = true,
  companiaOptions,
}: CatalogItemFormDrawerProps) => {
  const [nombre, setNombre] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [compania, setCompania] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNombre(initialData?.nombre ?? "");
    // Si hay datos iniciales, usar sus áreas; de lo contrario, si el área es
    // obligatoria, preseleccionar la primera opción para evitar guardar sin
    // ninguna (si es opcional, se deja vacío = global).
    setAreas(
      initialData?.areas && initialData.areas.length > 0
        ? initialData.areas
        : areaRequired && areaOptions?.[0]
          ? [areaOptions[0].value]
          : [],
    );
    setCompania(initialData?.compania ?? "");
  }, [isOpen, initialData, areaOptions, areaRequired]);

  const toggleArea = (value: string) => {
    setAreas((prev) =>
      prev.includes(value) ? prev.filter((a) => a !== value) : [...prev, value],
    );
  };

  const blockedByMissingArea = areaRequired && !!areaOptions && areas.length === 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nombre.trim() || isSubmitting || blockedByMissingArea) return;
    setIsSubmitting(true);
    try {
      const extra: CatalogItemExtra = {};
      if (areaOptions) extra.areas = areas;
      if (companiaOptions) extra.compania = compania || null;
      await onSubmit(nombre.trim(), Object.keys(extra).length ? extra : undefined);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = initialData ? `Editar ${entityLabel}` : `Nuevo ${entityLabel}`;

  return (
    <Drawer dismissible={false} isOpen={isOpen} onClose={onClose} title={title} width="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField
          label="Nombre"
          value={nombre}
          maxLength={190}
          onChange={(e) => setNombre(e.target.value)}
          required
        />

        {areaOptions && (
          <div>
            <p className={fieldStyles.label}>
              Áreas {areaRequired ? "(una o más)" : "(opcional; vacío = todas las líneas)"}
            </p>
            <div className="flex flex-wrap gap-2">
              {areaOptions.map((opt) => {
                const checked = areas.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleArea(opt.value)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600",
                      checked
                        ? "border-primary-600 bg-primary-50 font-medium text-primary-800"
                        : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50",
                    )}
                  >
                    {checked ? <Check size={14} /> : null}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {blockedByMissingArea && (
              <p className={fieldStyles.error}>
                Selecciona al menos un área.
              </p>
            )}
          </div>
        )}

        {/* Solo tiene sentido amarrar el Plan a una compañía en las áreas FIA. */}
        {companiaOptions && areas.some((a) => a.startsWith("fia_")) && (
          <>
            <SelectField
              label="Compañía"
              value={compania}
              onChange={(e) => setCompania(e.target.value)}
              options={companiaOptions}
            />
            <FieldHint>Déjalo vacío para que el plan aparezca sin importar la compañía elegida.</FieldHint>
          </>
        )}

        <FormActions
          onCancel={onClose}
          submitLabel={initialData ? "Guardar cambios" : "Crear"}
          isSubmitting={isSubmitting}
          disabled={blockedByMissingArea}
        />
      </form>
    </Drawer>
  );
};
