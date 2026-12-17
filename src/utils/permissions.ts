import type {
  AppPortal,
  AppUser,
  ModuleKey,
  ModuleLevel,
  Role,
  RoleScope,
} from "../types/models";

// Módulos y niveles que se pueden dar a un rol. La regla la aplica el API
// (server/permissions.mjs); aquí se usa para mostrar u ocultar.

export const ADMIN_ROLE = "admin";

const NIVELES: Record<ModuleLevel, number> = { ver: 1, editar: 2, total: 3 };

interface LevelOption {
  value: ModuleLevel;
  label: string;
}

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  levels: LevelOption[];
}

const GESTION: LevelOption[] = [
  { value: "ver", label: "Solo ver" },
  { value: "editar", label: "Crear y editar" },
  { value: "total", label: "Crear, editar y eliminar" },
];
const ACCESO: LevelOption[] = [{ value: "ver", label: "Con acceso" }];
const SOLICITUDES: LevelOption[] = [
  { value: "editar", label: "Solo sus solicitudes" },
  { value: "total", label: "Aprobar las de todos" },
];
const ADMINISTRAR: LevelOption[] = [{ value: "total", label: "Administrar" }];

export const MODULES_BY_PORTAL: Record<AppPortal, ModuleDefinition[]> = {
  issa: [
    { key: "dashboard", label: "Dashboard", levels: ACCESO },
    { key: "prospectos", label: "Prospectos", levels: GESTION },
    { key: "ventas", label: "Gestión Comercial", levels: GESTION },
    { key: "ventas_vida", label: "Personas: Vida", levels: GESTION },
    { key: "ventas_salud", label: "Personas: Salud", levels: GESTION },
    { key: "ventas_generales", label: "Riesgos Generales", levels: GESTION },
    { key: "cotizaciones", label: "Cotizaciones por compañía", levels: ACCESO },
    {
      key: "cotizador_viaje",
      label: "Cotizador de Viaje",
      levels: [{ value: "editar", label: "Cotizar" }],
    },
    {
      key: "cotizador_vehiculo",
      label: "Cotizador de Vehículo",
      levels: [
        { value: "editar", label: "Cotizar" },
        { value: "total", label: "Cotizar y cambiar tasas" },
      ],
    },
    { key: "permisos", label: "Permisos y vacaciones", levels: SOLICITUDES },
    { key: "catalogos", label: "Catálogos y metas", levels: ADMINISTRAR },
  ],
  fia: [
    { key: "dashboard", label: "Dashboard", levels: ACCESO },
    { key: "ventas_fia_salud", label: "FIA Salud", levels: GESTION },
    { key: "ventas_fia_vida", label: "FIA Vida", levels: GESTION },
    { key: "ventas_fia_viaje", label: "FIA Viaje", levels: GESTION },
    { key: "permisos", label: "Permisos y vacaciones", levels: SOLICITUDES },
    { key: "catalogos", label: "Catálogos y metas", levels: ADMINISTRAR },
  ],
};

export const SCOPE_LABELS: Record<RoleScope, string> = {
  propios: "Ve y modifica solo los suyos",
  ver_todos: "Ve los de todos, modifica solo los suyos",
  todos: "Ve y modifica los de todos",
};

export const isAdmin = (user: AppUser) => user.role === ADMIN_ROLE;

/** ¿El usuario tiene al menos `level` en el módulo? */
export const can = (user: AppUser, module: ModuleKey, level: ModuleLevel = "ver") => {
  const granted = user.modules[module];
  return isAdmin(user) || (granted !== undefined && NIVELES[granted] >= NIVELES[level]);
};

const LINEAS_ISSA = ["ventas", "ventas_vida", "ventas_salud", "ventas_generales"] as const;

/** Quien trabaja una línea recibe los prospectos que Comercial le envía. */
export const recibeProspectos = (modules: Role["modules"]) =>
  LINEAS_ISSA.some((linea) => modules[linea] === "editar" || modules[linea] === "total");

/** Prospectos: quien tiene el módulo y, además, quien los recibe en su línea. */
export const canOpenProspectos = (user: AppUser) =>
  can(user, "prospectos") || LINEAS_ISSA.some((linea) => can(user, linea, "editar"));

/** Ve y modifica los registros de todos (gerencia). */
export const canManageAll = (user: AppUser) => isAdmin(user) || user.scope === "todos";

/** Vendedor: solo lleva sus propios registros y se le asignan metas. */
export const isSeller = (user: AppUser, modules: readonly ModuleKey[]) =>
  !isAdmin(user) && user.scope === "propios" && modules.some((module) => can(user, module));
