import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import { isAdmin } from "../permissions.mjs";
import {
  assertValidEmail,
  assertValidPassword,
  asyncHandler,
  badRequest,
  booleanToTinyInt,
  buildUserSearchClause,
  generateUsernameFromName,
  getUserById,
  hashPassword,
  mapUser,
  normalizeEmail,
  normalizeText,
  requireAdmin,
  requireText,
  sendError,
  toDbDateTime,
  USER_SQL,
} from "../helpers.mjs";

export const usersRouter = Router();

// El portal del usuario es el de su rol (el administrador, global, se ancla a ISSA).
const getRolePortal = async (role) => {
  const [rows] = await getPool().query("SELECT portal FROM roles WHERE clave = ? LIMIT 1", [role]);
  if (!rows[0]) throw badRequest("El rol seleccionado no existe");
  return rows[0].portal;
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
    // Todos leen la lista de su portal: alimenta el selector "Vendedor".
    const search = normalizeText(req.query.search);
    const { sql, params } = buildUserSearchClause(search);

    // El admin global ve todos los portales (o filtra con ?portal=). El resto
    // solo ve usuarios de su propio portal.
    const filters = [];
    const filterParams = [];
    if (isAdmin(req.user)) {
      const requestedPortal = normalizeText(req.query.portal);
      if (requestedPortal === "issa" || requestedPortal === "fia") {
        filters.push("u.portal = ?");
        filterParams.push(requestedPortal);
      }
    } else {
      filters.push("u.portal = ?");
      filterParams.push(req.user.portal);
    }

    const searchClause = sql ? sql.replace(/^\s*WHERE\s+/i, "") : "";
    const whereParts = [...filters];
    if (searchClause) whereParts.push(`(${searchClause})`);
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    const [rows] = await getPool().query(
      `
      ${USER_SQL}
      ${whereSql}
      ORDER BY u.nombre_completo ASC
      `,
      [...filterParams, ...params],
    );

    res.json(rows.map(mapUser));
  }),
);

usersRouter.post(
  "/",
  requireAdmin,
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

    const portal = await getRolePortal(role);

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
  requireAdmin,
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      return sendError(res, 404, "Usuario no encontrado");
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

    const portal = await getRolePortal(role);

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
  requireAdmin,
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const currentUser = await getUserById(userId);
    if (!currentUser) {
      return sendError(res, 404, "Usuario no encontrado");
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
