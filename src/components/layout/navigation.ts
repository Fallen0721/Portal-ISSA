import {
  Calculator,
  CalendarDays,
  Car,
  FileText,
  LayoutDashboard,
  Shield,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { AppPortal, AppRole } from "../../types/models";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: AppRole[];
  /** Prefijo de ruta que mantiene activa la pestaña (por defecto, `to`). */
  match?: string;
}

export const NAV_BY_PORTAL: Record<AppPortal, NavItem[]> = {
  issa: [
    {
      to: "/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/personas/vida",
      match: "/personas",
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
      icon: SlidersHorizontal,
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

const GESTION_FIA = ["/fia/salud", "/fia/vida", "/fia/viaje"];

const matchesPrefix = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export const isNavItemActive = (item: NavItem, pathname: string) =>
  item.to === "/fia/salud"
    ? pathname === "/fia" || GESTION_FIA.some((route) => matchesPrefix(pathname, route))
    : matchesPrefix(pathname, item.match ?? item.to);
