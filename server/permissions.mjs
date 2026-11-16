export const roles = [
  "admin",
  "comercial",
  "daños",
  "personas",
  "gerente_comercial",
  "fia_admin",
  "fia_gerente",
  "fia_comercial",
];

export const portals = ["issa", "fia"];

/** Roles que pertenecen a cada portal. `admin` es global (anclado a ISSA). */
export const rolesByPortal = {
  issa: ["admin", "comercial", "daños", "personas", "gerente_comercial"],
  fia: ["fia_admin", "fia_gerente", "fia_comercial"],
};

export const portalForRole = (role) =>
  rolesByPortal.fia.includes(role) ? "fia" : "issa";

// Roles que administran los catálogos y "Opciones" (Status, Productos, Compañías,
// Canal, Ramos, Tipo Gestión, Vendedores). `admin` tiene control total; cada
// gerente administra la configuración de su portal.
export const catalogManagerRoles = [
  "admin",
  "gerente_comercial",
  "fia_gerente",
  "fia_admin",
];

export const getPermissionMap = (role) => {
  const noMetas = { view: false, create: false, edit: false };

  const maps = {
    admin: {
      dashboard: true,
      ventas: { view: true, create: true, edit: true, delete: true },
      cotizador_viaje: { view: true, create: true, edit: true, convert: true },
      cotizador_vehiculo: { view: true, create: true, edit: true, delete: true, manageRates: true },
      permisos: { view: true, create: true, edit: true, delete: true },
      usuarios: { view: true, create: true, edit: true, delete: true },
      metas: noMetas,
    },
    gerente_comercial: {
      dashboard: true,
      ventas: { view: true, create: true, edit: true, delete: true },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: false, create: false, edit: false, delete: false, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: { view: true, create: true, edit: true },
    },
    comercial: {
      dashboard: true,
      ventas: { view: true, create: true, edit: true, delete: false },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: true, create: true, edit: true, delete: true, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: noMetas,
    },
    daños: {
      dashboard: false,
      ventas: { view: false, create: false, edit: false, delete: false },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: true, create: true, edit: true, delete: true, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: noMetas,
    },
    personas: {
      dashboard: true,
      ventas: { view: true, create: true, edit: true, delete: true },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: false, create: false, edit: false, delete: false, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: noMetas,
    },
    fia_admin: {
      dashboard: true,
      ventas: { view: false, create: false, edit: false, delete: false },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: false, create: false, edit: false, delete: false, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: true },
      usuarios: { view: true, create: true, edit: true, delete: true },
      metas: noMetas,
    },
    fia_gerente: {
      dashboard: true,
      ventas: { view: false, create: false, edit: false, delete: false },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: false, create: false, edit: false, delete: false, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: noMetas,
    },
    fia_comercial: {
      dashboard: true,
      ventas: { view: false, create: false, edit: false, delete: false },
      cotizador_viaje: {
        view: false,
        create: false,
        edit: false,
        convert: false,
      },
      cotizador_vehiculo: { view: false, create: false, edit: false, delete: false, manageRates: false },
      permisos: { view: true, create: true, edit: true, delete: false },
      usuarios: { view: false, create: false, edit: false, delete: false },
      metas: noMetas,
    },
  };

  return maps[role];
};

export const canManageOwnedRecord = (user, ownerUserId) =>
  user.role === "admin" ||
  user.role === "fia_admin" ||
  user.role === "gerente_comercial" ||
  user.role === "fia_gerente" ||
  (["comercial", "personas", "daños", "fia_comercial"].includes(user.role) &&
    user.id === ownerUserId);

export const canViewOwnedRecord = (user, ownerUserId) =>
  !["comercial", "personas", "fia_comercial"].includes(user.role) ||
  user.id === ownerUserId;
