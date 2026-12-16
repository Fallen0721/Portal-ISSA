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

export type NavGroupId = "comercial" | "equipo";

/** Grupos de tarjetas del inicio, en orden. */
export const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: "comercial", label: "Comercial" },
  { id: "equipo", label: "Equipo y configuración" },
];

export interface NavItem {
  to: string;
  label: string;
  /** Qué se hace ahí: texto de la tarjeta en el inicio. */
  description: string;
  group: NavGroupId;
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
      description: "Indicadores, tendencias y reportes, con descarga en PDF.",
      group: "comercial",
      icon: LayoutDashboard,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/personas/vida",
      match: "/personas",
      label: "Gestión Personas",
      description: "Prospectos, cotizaciones y pólizas de Vida y Salud.",
      group: "comercial",
      icon: FileText,
      roles: ["personas"],
    },
    {
      to: "/danos",
      label: "Gestión Comercial",
      description: "Prospectos, cotizaciones y pólizas de riesgos generales.",
      group: "comercial",
      icon: FileText,
      roles: ["daños"],
    },
    {
      to: "/ventas",
      label: "Gestión Comercial",
      description: "Prospectos, cotizaciones por compañía y cierres.",
      group: "comercial",
      icon: FileText,
      roles: ["admin", "comercial", "gerente_comercial"],
    },
    {
      to: "/cotizaciones",
      label: "Cotizaciones",
      description: "Cuántas lleva cada compañía, con Excel para enviarles.",
      group: "comercial",
      icon: Building2,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/cotizador",
      label: "Cotizador de Viaje",
      description: "Compara planes de viaje y conviértelos en venta.",
      group: "comercial",
      icon: Calculator,
      roles: ["admin"],
    },
    {
      to: "/cuadro-vehiculos",
      label: "Cotizador de Vehículo",
      description: "Cuadro comparativo por aseguradora, individual o colectivo.",
      group: "comercial",
      icon: Car,
      roles: ["admin", "daños", "comercial"],
    },
    {
      to: "/permisos",
      label: "Permisos",
      description: "Solicitudes de permisos y vacaciones.",
      group: "equipo",
      icon: CalendarDays,
      roles: ["admin", "comercial", "gerente_comercial", "personas", "daños"],
    },
    {
      to: "/opciones",
      label: "Opciones",
      description: "Metas, status y catálogos de las gestiones.",
      group: "equipo",
      icon: SlidersHorizontal,
      roles: ["admin", "gerente_comercial"],
    },
    {
      to: "/usuarios",
      label: "Usuarios",
      description: "Acceso, roles y credenciales.",
      group: "equipo",
      icon: Shield,
      roles: ["admin"],
    },
  ],
  fia: [
    {
      to: "/dashboard",
      label: "Dashboard",
      description: "Indicadores de Salud, Vida y Viaje, con descarga en PDF.",
      group: "comercial",
      icon: LayoutDashboard,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/salud",
      label: "Gestión FIA",
      description: "Gestiones y cotizaciones de Salud, Vida y Viaje.",
      group: "comercial",
      icon: FileText,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/permisos",
      label: "Permisos",
      description: "Solicitudes de permisos y vacaciones.",
      group: "equipo",
      icon: CalendarDays,
      roles: ["admin", "fia_admin", "fia_gerente", "fia_comercial"],
    },
    {
      to: "/fia/opciones",
      label: "Opciones",
      description: "Metas, status y catálogos de las gestiones.",
      group: "equipo",
      icon: SlidersHorizontal,
      roles: ["admin", "fia_admin", "fia_gerente"],
    },
    {
      to: "/fia/usuarios",
      label: "Usuarios",
      description: "Acceso, roles y credenciales.",
      group: "equipo",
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

/** Secciones del portal que puede abrir un rol. */
export const navItemsFor = (portal: AppPortal, role: AppRole) =>
  NAV_BY_PORTAL[portal].filter((item) => item.roles.includes(role));
