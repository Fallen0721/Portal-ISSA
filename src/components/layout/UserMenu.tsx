import { useEffect, useState } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { clsx } from "clsx";
import { useAuth } from "../../hooks/useAuth";
import { ROLE_LABELS } from "../../types/models";
import { buttonStyles } from "../ui/styles";
import { usePopover } from "../ui/usePopover";
import { accountItemsFor, isNavItemActive } from "./navigation";

const menuItemClass =
  "flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500";

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

const Avatar = ({ name, large = false }: { name: string; large?: boolean }) => (
  <span
    aria-hidden
    className={clsx(
      "flex shrink-0 items-center justify-center rounded-full bg-accent-bright font-semibold text-shell",
      large ? "h-10 w-10 text-sm" : "h-[30px] w-[30px] text-[11px]",
    )}
  >
    {getInitials(name)}
  </span>
);

/** Identidad, permisos, configuración según el rol y cierre de sesión (con confirmación en el mismo menú). */
export const UserMenu = () => {
  const { user, portal, logout } = useAuth();
  const { pathname } = useLocation();
  const { open, setOpen, toggle, containerRef, triggerRef } = usePopover();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) setConfirming(false);
  }, [open]);

  if (!user) return null;
  const roleLabel = ROLE_LABELS[user.role];
  const links = accountItemsFor(portal, user.role);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Cuenta de ${user.name}`}
        className={clsx(
          "flex items-center gap-2.5 rounded py-1 pl-1 pr-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 md:pr-2",
          open ? "bg-white/10" : "hover:bg-white/10",
        )}
      >
        <Avatar name={user.name} />
        <span className="hidden leading-tight md:block">
          <span className="block max-w-[180px] truncate text-[13px] font-medium text-white">{user.name}</span>
          <span className="block text-[11px] text-white/60">{roleLabel}</span>
        </span>
        <ChevronDown
          size={14}
          className={clsx("hidden text-white/50 transition-transform md:block", open && "rotate-180")}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Cuenta"
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-72 max-w-[calc(100vw-24px)] animate-sp-pop overflow-hidden rounded border border-slate-200 bg-white text-slate-900 shadow-lg"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
            <Avatar name={user.name} large />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email || user.username}</p>
              <p className="mt-1 text-xs text-slate-600">{roleLabel}</p>
            </div>
          </div>

          {confirming ? (
            <div className="p-4">
              <p className="text-sm font-semibold">¿Cerrar la sesión?</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Tendrás que volver a ingresar tu usuario y contraseña.
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setConfirming(false)}
                  className={clsx(buttonStyles.secondary, "flex-1")}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className={clsx(buttonStyles.danger, "flex-1")}
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          ) : (
            <>
              {links.length > 0 && (
                <nav aria-label="Permisos y configuración" className="border-b border-slate-100 p-1.5">
                  {links.map((item) => {
                    const active = isNavItemActive(item, pathname);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          menuItemClass,
                          active ? "bg-primary-50 text-primary-700" : "text-slate-800 hover:bg-slate-100",
                        )}
                      >
                        <item.icon
                          size={16}
                          strokeWidth={1.75}
                          className={active ? "text-primary-600" : "text-slate-500"}
                        />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              )}
              <div className="p-1.5">
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className={clsx(menuItemClass, "text-red-700 hover:bg-red-50")}
                >
                  <LogOut size={16} strokeWidth={1.75} />
                  Cerrar sesión
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
