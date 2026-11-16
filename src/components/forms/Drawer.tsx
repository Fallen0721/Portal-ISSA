import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { useEffect, useRef } from 'react';

interface DrawerProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    width?: 'md' | 'lg' | 'xl';
    /**
     * Si es false, el panel no se cierra con Escape ni con clic fuera: solo con
     * la X o los botones del contenido. Los formularios lo usan para no perder
     * lo escrito por un clic accidental.
     */
    dismissible?: boolean;
}

export const Drawer = ({ isOpen, onClose, title, children, width = 'md', dismissible = true }: DrawerProps) => {
    const contentRef = useRef<HTMLDivElement>(null);

    // El contenido queda montado entre aperturas: cada vez que se abre debe
    // empezar arriba y no donde quedó la vez anterior.
    useEffect(() => {
        if (isOpen && contentRef.current) contentRef.current.scrollTop = 0;
    }, [isOpen]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || !dismissible) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, dismissible, onClose]);

    const widthClasses = {
        md: 'max-w-md',
        lg: 'max-w-lg',
        xl: 'max-w-xl',
    };

    return (
        <>
            <div
                className={clsx(
                    "fixed inset-0 bg-slate-900/50 z-40 transition-opacity duration-300",
                    isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
                )}
                onClick={dismissible ? onClose : undefined}
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                aria-hidden={!isOpen}
                className={clsx(
                    "fixed inset-y-0 right-0 z-50 w-full bg-white shadow-xl transform transition-transform duration-300 ease-in-out flex flex-col",
                    widthClasses[width],
                    isOpen ? "translate-x-0" : "translate-x-full"
                )}
            >
                <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
                    <h2 className="min-w-0 truncate text-xl font-bold text-slate-800" title={title}>{title}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar"
                        className="shrink-0 p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div ref={contentRef} className="flex-1 overflow-y-auto p-6">
                    {children}
                </div>
            </div>
        </>
    );
};
