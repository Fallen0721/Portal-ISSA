import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import { portalForRole } from "../permissions.mjs";
import {
  assertPortal,
  assertRole,
  assertValidEmail,
  assertValidPassword,
  asyncHandler,
  booleanToTinyInt,
  buildUserSearchClause,
  generateUsernameFromName,
  getUserById,
  hashPassword,
  normalizeEmail,
  normalizeText,
  requireRole,
  requireText,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

export const usersRouter = Router();

// Roles que pueden administrar usuarios y hasta qué portal alcanzan.
const USER_MANAGER_ROLES = ["admin", "fia_admin"];

// Valida que el portal recibido sea coherente con el rol y con quien lo edita.
// Devuelve el portal efectivo o lanza un Error con mensaje para el cliente.
const resolveTargetPortal = (actor, role, requestedPortal) => {
  const rolePortal = portalForRole(role);

  if (actor.role === "fia_admin") {
    if (rolePortal !== "fia") {
      throw new Error("Un Admin FIA solo puede gestionar usuarios del portal FIA");
    }
    return "fia";
  }

  // admin: puede cualquier portal, pero debe coincidir con el rol elegido
  // (salvo `admin`, que es global y se ancla a ISSA).
  const portal = requestedPortal || rolePortal;
  assertPortal(portal);
  if (role !== "admin" && portal !== rolePortal) {
    throw new Error("El portal no corresponde al rol seleccionado");
  }
  return portal;
};

// Genera un username libre a partir del nombre: "jperez", "jperez2", ...
const generateUniqueUsername = async (name) => {
  const base = generateUsernameFromName(name);
  if (!base) return "";

  const [rows] = await getPool().query(
    "SELECT LOWER(nombre_usuario) AS username FROM usuarios WHERE LOWER(nombre_usuario) LIKE ?",
    [`${base}%`],
  );
  const taken = new Set(rows.map((row) => row.username));
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}${suffix}`)) suffix += 1;
  return `${base}${suffix}`;
};

usersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    // admin y gerente_comercial ven todos los usuarios de su ámbito.
    // personas, daños y los roles FIA solo leen la lista (la necesitan para el
    // dropdown "Vendedor" en Gestión).
    const readerRoles = [
      "admin",
      "gerente_comercial",
      "personas",
      "daños",
      "fia_admin",
      "fia_gerente",
      "fia_comercial",
    ];
    if (!readerRoles.includes(req.user.role)) {
      return sendError(res, 403, "No autorizado");
    }

    const search = normalizeText(req.query.search);
    const { sql, params } = buildUserSearchClause(search);

    // El admin global ve todos los portales (o filtra con ?portal=). El resto
    // solo ve usuarios de su propio portal.
    const filters = [];
    const filterParams = [];
    if (req.user.role === "admin") {
      const requestedPortal = normalizeText(req.query.portal);
      if (requestedPortal === "issa" || requestedPortal === "fia") {
        filters.push("portal = ?");
        filterParams.push(requestedPortal);
      }
    } else {
      filters.push("portal = ?");
      filterParams.push(req.user.portal);
    }

    const searchClause = sql ? sql.replace(/^\s*WHERE\s+/i, "") : "";
    const whereParts = [...filters];
    if (searchClause) whereParts.push(`(${searchClause})`);
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    const [rows] = await getPool().query(
      `
      SELECT *
      FROM usuarios
      ${whereSql}
      ORDER BY nombre_completo ASC
      `,
      [...filterParams, ...params],
    );

    res.json(rows.map((row) => ({
      id: row.id,
      username: row.nombre_usuario,
      name: row.nombre_completo,
      email: row.correo,
      role: row.rol,
      portal: row.portal ?? "issa",
      isActive: Boolean(row.activo),
      createdAt: new Date(row.creado_en).toISOString(),
      updatedAt: new Date(row.actualizado_en).toISOString(),
    })));
  }),
);

usersRouter.post(
  "/",
  requireRole(USER_MANAGER_ROLES),
  asyncHandler(async (req, res) => {
    const name = requireText(req.body?.name, "El nombre", 160);
    const username = await generateUniqueUsername(name);
    const email = normalizeEmail(req.body?.email);
    const password = normalizeText(req.body?.password);
    const role = normalizeText(req.body?.role);
    // Un usuario nuevo queda activo salvo que se indique lo contrario.
    const isActive = req.body?.isActive === undefined ? true : Boolean(req.body.isActive);

    if (!username || !email || !password || !role) {
      return sendError(res, 400, "Todos los campos requeridos deben completarse");
    }

    assertValidEmail(email);
    assertValidPassword(password);
    assertRole(role);

    let portal;
    try {
      portal = resolveTargetPortal(req.user, role, normalizeText(req.body?.portal));
    } catch (error) {
      return sendError(res, 400, error.message);
    }

    const [duplicates] = await getPool().query(
      `
      SELECT id
      FROM usuarios
      WHERE LOWER(correo) = LOWER(?)
      LIMIT 1
      `,
      [email],
    );

    if (duplicates[0]) {
      return sendError(res, 409, "Ya existe un usuario con ese correo");
    }

    const timestamp = toDbDateTime(new Date());
    const id = randomUUID();
    await getPool().query(
      `
      INSERT INTO usuarios (
        id,
        nombre_usuario,
        nombre_completo,
        correo,
        rol,
        portal,
        hash_contrasena,
        activo,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [id, username, name, email, role, portal, hashPassword(password), booleanToTinyInt(isActive), timestamp, timestamp],
    );

    const createdUser = await getUserById(id);
    res.status(201).json(createdUser);
  }),
);

usersRouter.put(
  "/:id",
  requireRole(USER_MANAGER_ROLES),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      return sendError(res, 404, "Usuario no encontrado");
    }

    if (req.user.role === "fia_admin" && existingUser.portal !== "fia") {
      return sendError(res, 403, "No autorizado");
    }

    const name = requireText(req.body?.name, "El nombre", 160);
    // El username es la credencial de acceso: editar el nombre o el correo no
    // debe cambiarlo.
    const username = existingUser.username;
    const email = normalizeEmail(req.body?.email);
    const password = normalizeText(req.body?.password);
    const role = normalizeText(req.body?.role);
    const isActive =
      req.body?.isActive === undefined ? existingUser.isActive : Boolean(req.body.isActive);

    if (!email || !role) {
      return sendError(res, 400, "Todos los campos requeridos deben completarse");
    }

    assertValidEmail(email);
    if (password) assertValidPassword(password);
    assertRole(role);

    let portal;
    try {
      portal = resolveTargetPortal(req.user, role, normalizeText(req.body?.portal));
    } catch (error) {
      return sendError(res, 400, error.message);
    }

    if (existingUser.id === req.user.id && (!isActive || role !== existingUser.role)) {
      return sendError(
        res,
        400,
        "No puedes desactivar tu propia cuenta ni cambiar tu rol actual",
      );
    }

    const [duplicates] = await getPool().query(
      `
      SELECT id
      FROM usuarios
      WHERE id <> ? AND LOWER(correo) = LOWER(?)
      LIMIT 1
      `,
      [userId, email],
    );

    if (duplicates[0]) {
      return sendError(res, 409, "Ya existe un usuario con ese correo");
    }

    const timestamp = toDbDateTime(new Date());
    await getPool().query(
      `
      UPDATE usuarios
      SET
        nombre_usuario = ?,
        nombre_completo = ?,
        correo = ?,
        rol = ?,
        portal = ?,
        activo = ?,
        actualizado_en = ?
      WHERE id = ?
      `,
      [username, name, email, role, portal, booleanToTinyInt(isActive), timestamp, userId],
    );

    if (password) {
      await getPool().query(
        "UPDATE usuarios SET hash_contrasena = ? WHERE id = ?",
        [hashPassword(password), userId],
      );
    }

    const updatedUser = await getUserById(userId);
    res.json(updatedUser);
  }),
);

usersRouter.post(
  "/:id/toggle-activo",
  requireRole(USER_MANAGER_ROLES),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const currentUser = await getUserById(userId);
    if (!currentUser) {
      return sendError(res, 404, "Usuario no encontrado");
    }

    if (req.user.role === "fia_admin" && currentUser.portal !== "fia") {
      return sendError(res, 403, "No autorizado");
    }

    if (currentUser.id === req.user.id) {
      return sendError(res, 400, "No puedes desactivar tu propia cuenta activa");
    }

    await getPool().query(
      "UPDATE usuarios SET activo = ?, actualizado_en = ? WHERE id = ?",
      [booleanToTinyInt(!currentUser.isActive), toDbDateTime(new Date()), userId],
    );

    const updatedUser = await getUserById(userId);
    res.json(updatedUser);
  }),
);
