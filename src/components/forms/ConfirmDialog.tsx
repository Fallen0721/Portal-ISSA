import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { buttonStyles } from "../ui/styles";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

export const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  isDestructive = false,
}: ConfirmDialogProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const buttons = () => panelRef.current?.querySelectorAll<HTMLElement>("button") ?? [];
    buttons()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const [first, last] = Array.from(buttons());
      if (!first || !last) return;
      event.preventDefault();
      (document.activeElement === first ? last : first).focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Al body: dentro de un panel con transform, `fixed` se ubicaría respecto a él.
  return createPortal(
    <div data-confirm-dialog className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 animate-fade-in bg-slate-900/50" onClick={onClose} />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md animate-modal-in overflow-hidden rounded bg-white shadow-2xl"
      >
        <div className="px-5 py-4">
          <h3 id={titleId} className="text-[16px] font-semibold leading-[22px] text-slate-900">
            {title}
          </h3>
          <p className="mt-2 text-[14px] leading-5 text-slate-600">{message}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            {cancelText}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={isDestructive ? buttonStyles.danger : buttonStyles.primary}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
