import type { MouseEvent, ReactNode } from "react";
import { Pencil, Trash2, Eye, type LucideIcon } from "lucide-react";
import { buttonStyles } from "../ui/styles";

interface RowActionButtonProps {
  onClick: () => void;
  icon: LucideIcon;
  title: string;
  danger?: boolean;
}

/** Botón de ícono para una fila: no dispara el clic de la fila. */
export const RowActionButton = ({ onClick, icon: Icon, title, danger = false }: RowActionButtonProps) => (
  <button
    type="button"
    onClick={(event: MouseEvent) => {
      event.stopPropagation();
      onClick();
    }}
    className={danger ? buttonStyles.iconDanger : buttonStyles.icon}
    title={title}
    aria-label={title}
  >
    <Icon size={15} strokeWidth={1.75} />
  </button>
);

interface RowActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  onView?: () => void;
  customActions?: ReactNode;
}

export const RowActions = ({ onEdit, onDelete, onView, customActions }: RowActionsProps) => (
  <div className="flex items-center justify-end gap-0.5">
    {customActions}
    {onView && <RowActionButton icon={Eye} onClick={onView} title="Ver detalles" />}
    {onEdit && <RowActionButton icon={Pencil} onClick={onEdit} title="Editar" />}
    {onDelete && <RowActionButton icon={Trash2} onClick={onDelete} title="Eliminar" danger />}
  </div>
);
