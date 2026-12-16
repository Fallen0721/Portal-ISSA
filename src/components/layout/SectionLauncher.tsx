import { useEffect, useId, useRef } from "react";
import { LayoutGrid } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { clsx } from "clsx";
import { useAuth } from "../../hooks/useAuth";
import { buttonStyles } from "../ui/styles";
import { usePopover } from "../ui/usePopover";
import { HOME_NAV, isNavItemActive, navItemsFor } from "./navigation";

/** Botón de la barra superior que abre las secciones del portal según el rol. */
export const SectionLauncher = () => {
  const { user, portal } = useAuth();
  const { pathname } = useLocation();
  const { open, setOpen, toggle, containerRef, triggerRef } = usePopover();
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Al abrir, el foco va a la sección actual o a la primera.
  useEffect(() => {
    if (!open) return;
    const list = panelRef.current?.querySelector("ul");
    (list?.querySelector<HTMLElement>('[aria-current="page"]') ?? list?.querySelector<HTMLElement>("a"))?.focus();
  }, [open]);

  if (!user) return null;
  const items = navItemsFor(portal, user.role);
  const close = () => setOpen(false);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label="Secciones del portal"
        title="Secciones del portal"
        className={clsx(
          "flex h-9 w-9 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
          open ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
        )}
      >
        <LayoutGrid size={18} strokeWidth={1.75} />
      </button>

      {open && (
        <div
          id={panelId}
          ref={panelRef}
          role="dialog"
          aria-label="Secciones del portal"
          className="fixed inset-x-2 top-[54px] z-50 max-h-[calc(100dvh-70px)] animate-sp-pop overflow-y-auto rounded border border-slate-200 bg-white text-slate-900 shadow-lg sm:absolute sm:inset-x-auto sm:left-0 sm:top-[calc(100%+10px)] sm:w-[600px]"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-3">
            <p className="text-sm font-semibold">Secciones del portal</p>
            <Link
              to={HOME_NAV.to}
              onClick={close}
              aria-current={pathname === HOME_NAV.to ? "page" : undefined}
              className={clsx(buttonStyles.secondary, "h-8")}
            >
              <HOME_NAV.icon size={14} strokeWidth={1.75} />
              {HOME_NAV.label}
            </Link>
          </div>

          <nav aria-label="Secciones del portal" className="p-3">
            <ul className="grid gap-1 sm:grid-cols-2">
              {items.map((item) => {
                const active = isNavItemActive(item, pathname);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className={clsx(
                        "flex h-full items-start gap-3 rounded p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600",
                        active ? "bg-primary-50" : "hover:bg-slate-50",
                      )}
                    >
                      <item.icon size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary-700" />
                      <span className="min-w-0">
                        <span className="flex items-baseline gap-2 text-[14px] font-semibold leading-5">
                          {item.label}
                          {active && <span className="text-[12px] font-normal text-primary-700">Actual</span>}
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-[18px] text-slate-600">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      )}
    </div>
  );
};
