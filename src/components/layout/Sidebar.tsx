import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  Calculator,
  Car,
  Shield,
  Target,
  SlidersHorizontal,
  CalendarDays,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { AppPortal, AppRole, ROLE_LABELS } from "../../types/models";
import { useAuth } from "../../hooks/useAuth";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: AppRole[];
}

const NAV_BY_PORTAL: Record<AppPortal, NavItem[]> = {
  issa: [
    {
      to: "/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/personas/vida",
      label: "Gestión Personas",
      icon: FileText,
      roles: ["personas"],
    },
    {
      to: "/danos",
      label: "Gestión Comercial",
      icon: FileText,
      roles: ["daños"],
    },
    {
      to: "/ventas",
      label: "Gestión Comercial",
      icon: FileText,
      roles: ["admin", "comercial", "gerente_comercial"],
    },
    {
      to: "/cotizador",
      label: "Cotizador de Viaje",
      icon: Calculator,
      roles: ["admin"],
    },
    {
      to: "/cuadro-vehiculos",
      label: "Cotizador de Vehículo",
      icon: Car,
      roles: ["admin", "daños", "comercial"],
    },
    {
      to: "/permisos",
      label: "Permisos",
      icon: CalendarDays,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/opciones",
      label: "Opciones",
      icon: Target,
      roles: ["admin", "gerente_comercial"],
    },
    {
      to: "/usuarios",
      label: "Usuarios",
      icon: Shield,
      roles: ["admin"],
    },
  ],
  fia: [
    {
      to: "/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/salud",
      label: "Gestión FIA",
      icon: FileText,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/permisos",
      label: "Permisos",
      icon: CalendarDays,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/opciones",
      label: "Opciones",
      icon: SlidersHorizontal,
      roles: ["admin", "fia_admin", "fia_gerente"],
    },
    {
      to: "/fia/usuarios",
      label: "Usuarios",
      icon: Shield,
      roles: ["admin", "fia_admin"],
    },
  ],
};

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

export const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
  const { user, portal, canSwitchPortal, setActivePortal } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const navItems = NAV_BY_PORTAL[portal].filter((item) =>
    item.roles.includes(user.role),
  );

  const handleSwitchPortal = (next: AppPortal) => {
    if (next === portal) return;
    setActivePortal(next);
    navigate("/", { replace: true });
    if (window.innerWidth < 768) onClose();
  };

  const sidebarClasses = twMerge(
    "fixed inset-y-0 left-0 z-50 w-64 transform border-r border-slate-200 bg-white transition-transform duration-200 ease-in-out md:static md:translate-x-0",
    isOpen ? "translate-x-0" : "-translate-x-full",
  );

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden"
          onClick={onClose}
        />
      )}

      <aside className={sidebarClasses}>
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-6">
          <div className="leading-tight">
            <div className="text-xl font-bold tracking-tight text-primary">
              Portal{" "}
              <span className="text-accent">
                {portal === "fia" ? "FIA" : "ISSA"}
              </span>
            </div>
            {portal === "fia" && (
              <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                First Insurance Alliance
              </div>
            )}
          </div>
          <button onClick={onClose} className="text-slate-500 md:hidden">
            <X size={24} />
          </button>
        </div>

        {canSwitchPortal && (
          <div className="border-b border-slate-100 px-4 py-3">
            <div className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(["issa", "fia"] as AppPortal[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSwitchPortal(p)}
                  className={clsx(
                    "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
                    portal === p
                      ? "bg-primary text-white shadow-sm"
                      : "text-slate-500 hover:text-slate-700",
                  )}
                >
                  {p === "fia" ? "FIA" : "ISSA"}
                </button>
              ))}
            </div>
          </div>
        )}

        <nav className="space-y-1 p-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => {
                if (window.innerWidth < 768) onClose();
              }}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors",
                  isActive
                    ? "border-r-4 border-accent bg-primary/5 text-primary"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    size={20}
                    className={isActive ? "text-primary" : "text-slate-400"}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="absolute bottom-0 w-full border-t border-slate-100 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
              {getInitials(user.name)}
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
