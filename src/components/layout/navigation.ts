import {
  Building2,
  Calculator,
  CalendarDays,
  Car,
  FileText,
  House,
  LayoutDashboard,
  Shield,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { AppPortal, AppRole } from "../../types/models";

export interface NavItem {
  to: string;
  label: string;
  /** Qué se hace ahí: texto de la tarjeta en el inicio. */
  description?: string;
  icon: LucideIcon;
  roles: AppRole[];
  /** Prefijo de ruta que mantiene activa la sección (por defecto, `to`). */
  match?: string;
  /** Se abre desde el menú de la cuenta: no sale en el lanzador ni en el inicio. */
  inAccountMenu?: boolean;
}

export const NAV_BY_PORTAL: Record<AppPortal, NavItem[]> = {
  issa: [
    {
      to: "/dashboard",
      label: "Dashboard",
      description: "Indicadores, tendencias y reportes, con descarga en PDF.",
      icon: LayoutDashboard,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/personas/vida",
      match: "/personas",
      label: "Gestión Personas",
      description: "Prospectos, cotizaciones y pólizas de Vida y Salud.",
      icon: FileText,
      roles: ["personas"],
    },
    {
      to: "/danos",
      label: "Gestión Comercial",
      description: "Prospectos, cotizaciones y pólizas de riesgos generales.",
      icon: FileText,
      roles: ["daños"],
    },
    {
      to: "/ventas",
      label: "Gestión Comercial",
      description: "Prospectos, cotizaciones por compañía y cierres.",
      icon: FileText,
      roles: ["admin", "comercial", "gerente_comercial"],
    },
    {
      to: "/cotizaciones",
      label: "Cotizaciones",
      description: "Cuántas lleva cada compañía, con Excel para enviarles.",
      icon: Building2,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/cotizador",
      label: "Cotizador de Viaje",
      description: "Compara planes de viaje y conviértelos en venta.",
      icon: Calculator,
      roles: ["admin"],
    },
    {
      to: "/cuadro-vehiculos",
      label: "Cotizador de Vehículo",
      description: "Cuadro comparativo por aseguradora, individual o colectivo.",
      icon: Car,
      roles: ["admin", "daños", "comercial"],
    },
    {
      to: "/permisos",
      inAccountMenu: true,
      label: "Permisos",
      icon: CalendarDays,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/opciones",
      inAccountMenu: true,
      label: "Opciones",
      icon: SlidersHorizontal,
      roles: ["admin", "gerente_comercial"],
    },
    {
      to: "/usuarios",
      inAccountMenu: true,
      label: "Usuarios",
      icon: Shield,
      roles: ["admin"],
    },
  ],
  fia: [
    {
      to: "/dashboard",
      label: "Dashboard",
      description: "Indicadores de Salud, Vida y Viaje, con descarga en PDF.",
      icon: LayoutDashboard,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/salud",
      label: "Gestión FIA",
      description: "Gestiones y cotizaciones de Salud, Vida y Viaje.",
      icon: FileText,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/permisos",
      inAccountMenu: true,
      label: "Permisos",
      icon: CalendarDays,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/opciones",
      inAccountMenu: true,
      label: "Opciones",
      icon: SlidersHorizontal,
      roles: ["admin", "fia_admin", "fia_gerente"],
    },
    {
      to: "/fia/usuarios",
      inAccountMenu: true,
      label: "Usuarios",
      icon: Shield,
      roles: ["admin", "fia_admin"],
    },
  ],
};

export const HOME_NAV = { to: "/", label: "Inicio", icon: House };

const GESTION_FIA = ["/fia/salud", "/fia/vida", "/fia/viaje"];

const matchesPrefix = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export const isNavItemActive = (item: NavItem, pathname: string) =>
  item.to === "/fia/salud"
    ? pathname === "/fia" || GESTION_FIA.some((route) => matchesPrefix(pathname, route))
    : matchesPrefix(pathname, item.match ?? item.to);

const itemsFor = (portal: AppPortal, role: AppRole) =>
  NAV_BY_PORTAL[portal].filter((item) => item.roles.includes(role));

/** Secciones del rol: lanzador de la barra superior y tarjetas del inicio. */
export const navItemsFor = (portal: AppPortal, role: AppRole) =>
  itemsFor(portal, role).filter((item) => !item.inAccountMenu);

/** Sección abierta, venga del lanzador o del menú de la cuenta. */
export const currentItemFor = (portal: AppPortal, role: AppRole, pathname: string) =>
  itemsFor(portal, role).find((item) => isNavItemActive(item, pathname));

/** Permisos y configuración del rol, en el menú de la cuenta. */
export const accountItemsFor = (portal: AppPortal, role: AppRole) =>
  itemsFor(portal, role).filter((item) => item.inAccountMenu);
