import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../ui/cn";
import { buttonStyles } from "../ui/styles";

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** Línea de contexto bajo el título. */
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  /** md 480 px, lg 640 px, xl 880 px. */
  width?: "md" | "lg" | "xl";
  /**
   * Si es false, el panel no se cierra con Escape ni con clic fuera: solo con
   * la X o los botones del contenido. Los formularios lo usan para no perder
   * lo escrito por un clic accidental.
   */
  dismissible?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const WIDTHS = {
  md: "sm:max-w-[480px]",
  lg: "sm:max-w-[640px]",
  xl: "sm:max-w-[880px]",
};

export const Drawer = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  width = "md",
  dismissible = true,
}: DrawerProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ onClose, dismissible });
  latest.current = { onClose, dismissible };

  useEffect(() => {
    if (!isOpen) return;
    const panel = panelRef.current;
    // El contenido queda montado entre aperturas: cada vez que se abre debe
    // empezar arriba y no donde quedó la vez anterior.
    if (contentRef.current) contentRef.current.scrollTop = 0;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (!panel?.contains(previouslyFocused)) panel?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      // Un diálogo de confirmación abierto encima maneja su propio teclado.
      if (!panel || document.querySelector("[data-confirm-dialog]")) return;
      if (event.key === "Escape" && latest.current.dismissible) {
        latest.current.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  return createPortal(
    <>
      <div
        aria-hidden
        className={cn(
          "fixed inset-0 z-40 bg-slate-900/40 transition-opacity duration-200",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={dismissible ? onClose : undefined}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-hidden={!isOpen}
        tabIndex={-1}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white text-slate-900 transition-[transform,opacity,visibility] duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] focus:outline-none",
          WIDTHS[width],
          isOpen ? "visible translate-x-0 animate-drawer-in opacity-100 shadow-2xl" : "invisible translate-x-6 opacity-0",
        )}
      >
        <div className="flex min-h-14 items-center gap-3 border-b border-slate-200 px-5 py-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-semibold leading-[22px] text-slate-900" title={title}>
              {title}
            </h2>
            {subtitle ? (
              <div className="mt-0.5 text-[12px] leading-4 tracking-[0.32px] text-slate-600">{subtitle}</div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className={cn(buttonStyles.icon, "-mr-1.5 h-8 w-8")}
          >
            <X size={16} />
          </button>
        </div>

        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col p-5 [&>form]:flex [&>form]:flex-1 [&>form]:flex-col">
            {children}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
};

/**
 * Barra de acciones de un formulario dentro del Drawer: queda fija abajo
 * mientras el contenido se desplaza.
 */
export const DrawerFooter = ({ children }: { children: React.ReactNode }) => (
  <>
    <div className="flex-1" aria-hidden />
    <div className="sticky bottom-0 z-10 -mx-5 !-mb-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
      {children}
    </div>
  </>
);

/** Cancelar y guardar, al pie de un formulario dentro del Drawer. */
export const FormActions = ({
  onCancel,
  submitLabel,
  isSubmitting = false,
  disabled = false,
}: {
  onCancel: () => void;
  submitLabel: string;
  isSubmitting?: boolean;
  disabled?: boolean;
}) => (
  <DrawerFooter>
    <button type="button" onClick={onCancel} className={buttonStyles.secondary}>
      Cancelar
    </button>
    <button type="submit" disabled={isSubmitting || disabled} className={buttonStyles.primary}>
      {isSubmitting ? "Guardando..." : submitLabel}
    </button>
  </DrawerFooter>
);

/** Grupo de campos con título dentro de un formulario. */
export const FormSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <fieldset className="min-w-0 space-y-4 border-t border-slate-200 pt-5 first-of-type:border-t-0 first-of-type:pt-0">
    <legend className="sr-only">{title}</legend>
    <p aria-hidden className="!mt-0 text-[14px] font-semibold leading-[18px] tracking-[0.16px] text-slate-900">
      {title}
    </p>
    {children}
  </fieldset>
);
