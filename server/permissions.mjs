// Roles y permisos por módulo. Los roles viven en la tabla `roles`; cada uno
// guarda su portal, su alcance y el nivel que tiene en cada módulo. El
// administrador no se configura: siempre tiene acceso total a ambos portales.
// El front repite esta lista en src/utils/permissions.ts.

export const ADMIN_ROLE = "admin";
export const portals = ["issa", "fia"];

const NIVELES = { ver: 1, editar: 2, total: 3 };
const GESTION = ["ver", "editar", "total"];

/**
 * Módulos por portal y los niveles que admite cada uno.
 * - Gestiones: ver / crear y editar / también eliminar.
 * - permisos: `editar` = sus solicitudes; `total` = aprueba las de su portal.
 * - cotizador_vehiculo: `total` agrega administrar las tasas.
 */
export const MODULOS = {
  issa: {
    dashboard: ["ver"],
    // Quien puede editar una línea recibe además los prospectos que Comercial
    // le envía, tenga o no este módulo (ver routes/prospectos.mjs).
    prospectos: GESTION,
    ventas: GESTION,
    ventas_vida: GESTION,
    ventas_salud: GESTION,
    ventas_generales: GESTION,
    cotizaciones: ["ver"],
    cotizador_viaje: ["editar"],
    cotizador_vehiculo: ["editar", "total"],
    permisos: ["editar", "total"],
    catalogos: ["total"],
  },
  fia: {
    dashboard: ["ver"],
    ventas_fia_salud: GESTION,
    ventas_fia_vida: GESTION,
    ventas_fia_viaje: GESTION,
    permisos: ["editar", "total"],
    catalogos: ["total"],
  },
};

/**
 * Qué registros alcanza dentro de sus módulos:
 * - propios: ve y modifica solo los suyos.
 * - ver_todos: ve los de todos, modifica solo los suyos.
 * - todos: ve y modifica los de todos.
 */
export const ALCANCES = ["propios", "ver_todos", "todos"];

// Roles con los que arranca el portal. Se siembran una vez: después se editan
// desde Usuarios > Roles.
export const ROLES_INICIALES = [
  { clave: ADMIN_ROLE, nombre: "Administrador", portal: "issa", alcance: "todos", modulos: {} },
  {
    clave: "gerente_comercial",
    nombre: "Gerente Comercial",
    portal: "issa",
    alcance: "todos",
    modulos: {
      dashboard: "ver",
      prospectos: "total",
      ventas: "total",
      ventas_vida: "ver",
      ventas_salud: "ver",
      ventas_generales: "ver",
      cotizaciones: "ver",
      permisos: "editar",
      catalogos: "total",
    },
  },
  {
    clave: "comercial",
    nombre: "Comercial",
    portal: "issa",
    alcance: "propios",
    modulos: {
      dashboard: "ver",
      prospectos: "editar",
      ventas: "editar",
      cotizaciones: "ver",
      cotizador_vehiculo: "editar",
      permisos: "editar",
    },
  },
  {
    clave: "personas",
    nombre: "Personas",
    portal: "issa",
    alcance: "ver_todos",
    modulos: {
      dashboard: "ver",
      ventas_vida: "total",
      ventas_salud: "total",
      cotizaciones: "ver",
      permisos: "editar",
    },
  },
  {
    clave: "daños",
    nombre: "Daños",
    portal: "issa",
    alcance: "ver_todos",
    modulos: {
      dashboard: "ver",
      ventas_generales: "total",
      cotizaciones: "ver",
      cotizador_vehiculo: "editar",
      permisos: "editar",
    },
  },
  {
    clave: "fia_admin",
    nombre: "Admin FIA",
    portal: "fia",
    alcance: "todos",
    modulos: {
      dashboard: "ver",
      ventas_fia_salud: "total",
      ventas_fia_vida: "total",
      ventas_fia_viaje: "total",
      permisos: "total",
      catalogos: "total",
    },
  },
  {
    clave: "fia_gerente",
    nombre: "Gerente FIA",
    portal: "fia",
    alcance: "todos",
    modulos: {
      dashboard: "ver",
      ventas_fia_salud: "total",
      ventas_fia_vida: "total",
      ventas_fia_viaje: "total",
      permisos: "editar",
      catalogos: "total",
    },
  },
  {
    clave: "fia_comercial",
    nombre: "Comercial FIA",
    portal: "fia",
    alcance: "propios",
    modulos: {
      dashboard: "ver",
      ventas_fia_salud: "total",
      ventas_fia_vida: "total",
      ventas_fia_viaje: "total",
      permisos: "editar",
    },
  },
];

export const isAdmin = (user) => user.role === ADMIN_ROLE;

/** ¿El usuario tiene al menos `nivel` en el módulo? */
export const can = (user, modulo, nivel = "ver") =>
  isAdmin(user) || (NIVELES[user.modules?.[modulo]] ?? 0) >= NIVELES[nivel];

/** Ve y modifica los registros de todos (gerencia). */
export const canManageAll = (user) => isAdmin(user) || user.scope === "todos";

export const canManageOwnedRecord = (user, ownerUserId) =>
  canManageAll(user) || user.id === ownerUserId;

export const canViewOwnedRecord = (user, ownerUserId) =>
  canManageAll(user) || user.scope === "ver_todos" || user.id === ownerUserId;
