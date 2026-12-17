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
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { AppPortal, AppUser, ModuleKey } from "../../types/models";
import { can, canOpenProspectos, isAdmin } from "../../utils/permissions";

export interface NavItem {
  to: string;
  label: string;
  /** Qué se hace ahí: texto de la tarjeta en el inicio. */
  description?: string;
  icon: LucideIcon;
  /** La ve quien tenga acceso a alguno de estos módulos. Sin módulos: solo el administrador. */
  modules?: ModuleKey[];
  /** Regla propia, cuando no basta con los módulos. */
  allow?: (user: AppUser) => boolean;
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
      modules: ["dashboard"],
    },
    {
      to: "/prospectos",
      label: "Prospectos",
      description: "Primer contacto, citas y seguimiento hasta cotizar.",
      icon: UserPlus,
      allow: canOpenProspectos,
    },
    {
      to: "/personas",
      label: "Gestión Personas",
      description: "Cotizaciones y pólizas de Vida y Salud.",
      icon: FileText,
      modules: ["ventas_vida", "ventas_salud"],
    },
    {
      to: "/danos",
      label: "Riesgos Generales",
      description: "Cotizaciones y pólizas de riesgos generales.",
      icon: FileText,
      modules: ["ventas_generales"],
    },
    {
      to: "/ventas",
      label: "Gestión Comercial",
      description: "Cotizaciones por compañía, trámite y cierres.",
      icon: FileText,
      modules: ["ventas"],
    },
    {
      to: "/cotizaciones",
      label: "Cotizaciones",
      description: "Cuántas lleva cada compañía, con Excel para enviarles.",
      icon: Building2,
      modules: ["cotizaciones"],
    },
    {
      to: "/cotizador",
      label: "Cotizador de Viaje",
      description: "Compara planes de viaje y conviértelos en venta.",
      icon: Calculator,
      modules: ["cotizador_viaje"],
    },
    {
      to: "/cuadro-vehiculos",
      label: "Cotizador de Vehículo",
      description: "Cuadro comparativo por aseguradora, individual o colectivo.",
      icon: Car,
      modules: ["cotizador_vehiculo"],
    },
    {
      to: "/permisos",
      inAccountMenu: true,
      label: "Permisos",
      icon: CalendarDays,
      modules: ["permisos"],
    },
    {
      to: "/opciones",
      inAccountMenu: true,
      label: "Catálogos",
      icon: SlidersHorizontal,
      modules: ["catalogos"],
    },
    {
      to: "/usuarios",
      inAccountMenu: true,
      label: "Usuarios y roles",
      icon: Shield,
    },
  ],
  fia: [
    {
      to: "/dashboard",
      label: "Dashboard",
      description: "Indicadores de Salud, Vida y Viaje, con descarga en PDF.",
      icon: LayoutDashboard,
      modules: ["dashboard"],
    },
    {
      to: "/fia",
      label: "Gestión FIA",
      description: "Gestiones y cotizaciones de Salud, Vida y Viaje.",
      icon: FileText,
      modules: ["ventas_fia_salud", "ventas_fia_vida", "ventas_fia_viaje"],
    },
    {
      to: "/permisos",
      inAccountMenu: true,
      label: "Permisos",
      icon: CalendarDays,
      modules: ["permisos"],
    },
    {
      to: "/fia/opciones",
      inAccountMenu: true,
      label: "Catálogos",
      icon: SlidersHorizontal,
      modules: ["catalogos"],
    },
    {
      to: "/fia/usuarios",
      inAccountMenu: true,
      label: "Usuarios y roles",
      icon: Shield,
    },
  ],
};

export const HOME_NAV = { to: "/", label: "Inicio", icon: House };

const GESTION_FIA = ["/fia/salud", "/fia/vida", "/fia/viaje"];

const matchesPrefix = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export const isNavItemActive = (item: NavItem, pathname: string) =>
  item.to === "/fia"
    ? pathname === "/fia" || GESTION_FIA.some((route) => matchesPrefix(pathname, route))
    : matchesPrefix(pathname, item.to);

const itemsFor = (portal: AppPortal, user: AppUser) =>
  NAV_BY_PORTAL[portal].filter((item) => {
    if (item.allow) return item.allow(user);
    return item.modules ? item.modules.some((module) => can(user, module)) : isAdmin(user);
  });

/** Secciones del rol: lanzador de la barra superior y tarjetas del inicio. */
export const navItemsFor = (portal: AppPortal, user: AppUser) =>
  itemsFor(portal, user).filter((item) => !item.inAccountMenu);

/** Sección abierta, venga del lanzador o del menú de la cuenta. */
export const currentItemFor = (portal: AppPortal, user: AppUser, pathname: string) =>
  itemsFor(portal, user).find((item) => isNavItemActive(item, pathname));

/** Permisos y configuración del rol, en el menú de la cuenta. */
export const accountItemsFor = (portal: AppPortal, user: AppUser) =>
  itemsFor(portal, user).filter((item) => item.inAccountMenu);
