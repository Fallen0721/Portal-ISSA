import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getPool } from "../db.mjs";
import { ADMIN_ROLE, ALCANCES, MODULOS } from "../permissions.mjs";
import {
  assertPortal,
  asyncHandler,
  badRequest,
  mapRole,
  normalizeText,
  requireAdmin,
  requireText,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

// Roles del portal. Solo el administrador los ve y los cambia.
export const rolesRouter = Router();
rolesRouter.use(requireAdmin);

const ROLES_SQL = `
  SELECT r.*, (SELECT COUNT(*) FROM usuarios u WHERE u.rol = r.clave) AS usuarios
  FROM roles r`;

const findRole = async (clave) => {
  const [rows] = await getPool().query(`${ROLES_SQL} WHERE r.clave = ? LIMIT 1`, [clave]);
  return rows[0] ? mapRole(rows[0]) : null;
};

const assertUniqueName = async (nombre, excludeKey = "") => {
  const [rows] = await getPool().query(
    "SELECT clave FROM roles WHERE LOWER(nombre) = LOWER(?) AND clave <> ? LIMIT 1",
    [nombre, excludeKey],
  );
  if (rows[0]) throw badRequest("Ya existe un rol con ese nombre");
};

// Solo módulos del portal del rol y niveles que cada módulo admite.
const parseModules = (value, portal) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw badRequest("Los módulos del rol son inválidos");
  }
  const modulos = {};
  for (const [modulo, nivel] of Object.entries(value)) {
    if (!nivel) continue;
    const niveles = Object.hasOwn(MODULOS[portal], modulo) ? MODULOS[portal][modulo] : [];
    if (!niveles.includes(nivel)) throw badRequest("Los módulos del rol son inválidos");
    modulos[modulo] = nivel;
  }
  if (Object.keys(modulos).length === 0) {
    throw badRequest("Da acceso al menos a un módulo");
  }
  return modulos;
};

const parseScope = (value) => {
  const alcance = normalizeText(value);
  if (!ALCANCES.includes(alcance)) throw badRequest("El alcance del rol es inválido");
  return alcance;
};

rolesRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const [rows] = await getPool().query(`${ROLES_SQL} ORDER BY r.portal DESC, r.nombre ASC`);
    res.json(rows.map(mapRole));
  }),
);

rolesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const nombre = requireText(req.body?.name, "El nombre", 60);
    const portal = normalizeText(req.body?.portal);
    assertPortal(portal);
    const alcance = parseScope(req.body?.scope);
    const modulos = parseModules(req.body?.modules, portal);
    await assertUniqueName(nombre);

    const clave = `rol_${randomUUID()}`;
    const timestamp = toDbDateTime(new Date());
    await getPool().query(
      `INSERT INTO roles (clave, nombre, portal, alcance, modulos, es_sistema, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [clave, nombre, portal, alcance, JSON.stringify(modulos), timestamp, timestamp],
    );
    res.status(201).json(await findRole(clave));
  }),
);

rolesRouter.put(
  "/:key",
  asyncHandler(async (req, res) => {
    const current = await findRole(req.params.key);
    if (!current) return sendError(res, 404, "Rol no encontrado");
    if (current.key === ADMIN_ROLE) {
      return sendError(res, 400, "El rol Administrador siempre tiene acceso total");
    }

    // El portal no cambia: los usuarios del rol ya pertenecen a él.
    const nombre = requireText(req.body?.name, "El nombre", 60);
    const alcance = parseScope(req.body?.scope);
    const modulos = parseModules(req.body?.modules, current.portal);
    await assertUniqueName(nombre, current.key);

    await getPool().query(
      "UPDATE roles SET nombre = ?, alcance = ?, modulos = ?, actualizado_en = ? WHERE clave = ?",
      [nombre, alcance, JSON.stringify(modulos), toDbDateTime(new Date()), current.key],
    );
    res.json(await findRole(current.key));
  }),
);

rolesRouter.delete(
  "/:key",
  asyncHandler(async (req, res) => {
    const current = await findRole(req.params.key);
    if (!current) return sendError(res, 404, "Rol no encontrado");
    if (current.isSystem) {
      return sendError(res, 400, "Los roles iniciales del portal no se pueden eliminar");
    }
    if (current.userCount > 0) {
      return sendError(res, 409, "Hay usuarios con este rol. Cámbiales el rol antes de eliminarlo");
    }

    await getPool().query("DELETE FROM roles WHERE clave = ?", [current.key]);
    res.json({ ok: true });
  }),
);
