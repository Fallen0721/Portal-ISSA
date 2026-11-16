import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import {
  assertDateOrder,
  asyncHandler,
  badRequest,
  dateOnlyToDbDateTime,
  getActiveAdminIds,
  insertNotifications,
  mapPermiso,
  normalizeText,
  optionalText,
  requireText,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

export const permisosRouter = Router();

const PERMISO_TIPOS = ["PERMISO", "VACACIONES", "INCAPACIDAD", "OTRO"];
const PERMISO_STATUSES = ["SOLICITADO", "APROBADO", "RECHAZADO", "CANCELADO"];
const TEXT_MAX = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Quién administra las solicitudes de otros: el admin global (ambos portales)
// y el admin FIA (solo las del portal FIA).
const isPermisoManager = (user) => user.role === "admin" || user.role === "fia_admin";

const canManageOwnerPortal = (user, ownerPortal) =>
  user.role === "admin" || (user.role === "fia_admin" && ownerPortal === "fia");

const getUserPortal = async (userId) => {
  if (!userId) return null;
  const [rows] = await getPool().query(
    "SELECT portal FROM usuarios WHERE id = ? LIMIT 1",
    [userId],
  );
  return rows[0]?.portal ?? null;
};

const getUserRow = async (userId) => {
  const [rows] = await getPool().query(
    "SELECT id, nombre_completo, portal FROM usuarios WHERE id = ? LIMIT 1",
    [userId],
  );
  return rows[0] ?? null;
};

const assertEnum = (value, allowed, label) => {
  if (!allowed.includes(value)) throw badRequest(`${label} inválido`);
  return value;
};

// Días calendario inclusivos entre dos fechas "YYYY-MM-DD" (igual que el
// cálculo del formulario). El servidor no confía en el valor del cliente.
const calculateDays = (fechaInicio, fechaFin) => {
  const start = new Date(`${fechaInicio.slice(0, 10)}T00:00:00`);
  const end = new Date(`${fechaFin.slice(0, 10)}T00:00:00`);
  return Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
};

const resolveDates = (fechaInicioRaw, fechaFinRaw) => {
  const fechaInicio = dateOnlyToDbDateTime(normalizeText(fechaInicioRaw).slice(0, 10));
  const fechaFin = dateOnlyToDbDateTime(normalizeText(fechaFinRaw).slice(0, 10));
  assertDateOrder(
    fechaInicio,
    fechaFin,
    "La fecha final no puede ser anterior a la fecha de inicio",
  );
  return { fechaInicio, fechaFin, dias: calculateDays(fechaInicio, fechaFin) };
};

// Notifica a quienes aprueban: admins globales y, si el solicitante es de
// FIA, también a los admins FIA.
const getApproverIds = async (ownerPortal) => {
  const adminIds = await getActiveAdminIds();
  if (ownerPortal !== "fia") return adminIds;

  const [rows] = await getPool().query(
    "SELECT id FROM usuarios WHERE rol = 'fia_admin' AND activo = 1",
  );
  return [...new Set([...adminIds, ...rows.map((row) => row.id)])];
};

permisosRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    let sql = "SELECT p.* FROM solicitudes_permiso p LEFT JOIN usuarios u ON u.id = p.usuario_propietario_id";
    const params = [];
    const filters = [];

    if (req.user.role === "fia_admin") {
      filters.push("(u.portal = 'fia' OR p.usuario_propietario_id = ?)");
      params.push(req.user.id);
    } else if (req.user.role !== "admin") {
      filters.push("p.usuario_propietario_id = ?");
      params.push(req.user.id);
    }

    if (req.query.status) {
      filters.push("p.estado_solicitud = ?");
      params.push(req.query.status);
    }

    if (filters.length) {
      sql += ` WHERE ${filters.join(" AND ")}`;
    }

    sql += " ORDER BY p.creado_en DESC";

    const [rows] = await getPool().query(sql, params);
    res.json(rows.map(mapPermiso));
  }),
);

permisosRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const isManager = isPermisoManager(req.user);

    // Solo un administrador puede registrar una solicitud a nombre de otro.
    let owner = { id: req.user.id, nombre_completo: req.user.name, portal: req.user.portal };
    if (isManager && body.ownerUserId && body.ownerUserId !== req.user.id) {
      const target = await getUserRow(body.ownerUserId);
      if (!target) return sendError(res, 400, "El empleado seleccionado no existe");
      if (!canManageOwnerPortal(req.user, target.portal)) {
        return sendError(res, 403, "No autorizado");
      }
      owner = target;
    }

    const tipo = assertEnum(normalizeText(body.tipo), PERMISO_TIPOS, "Tipo de solicitud");
    const { fechaInicio, fechaFin, dias } = resolveDates(body.fechaInicio, body.fechaFin);
    const motivo = requireText(body.motivo, "El motivo", TEXT_MAX);
    const status = isManager
      ? assertEnum(normalizeText(body.status) || "SOLICITADO", PERMISO_STATUSES, "Estado")
      : "SOLICITADO";
    const empleado = isManager
      ? requireText(body.empleado || owner.nombre_completo, "El empleado", 190)
      : req.user.name;

    const id = randomUUID();
    const creadoEn = toDbDateTime(new Date());

    await getPool().query(
      `
      INSERT INTO solicitudes_permiso (
        id,
        empleado,
        departamento,
        tipo_solicitud,
        fecha_inicio,
        fecha_fin,
        dias,
        motivo,
        estado_solicitud,
        observaciones,
        usuario_propietario_id,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        empleado,
        optionalText(body.departamento, "Departamento", 190),
        tipo,
        fechaInicio,
        fechaFin,
        dias,
        motivo,
        status,
        optionalText(body.observaciones, "Observaciones", TEXT_MAX),
        owner.id,
        creadoEn,
        creadoEn,
      ],
    );

    if (!isManager) {
      const approverIds = await getApproverIds(req.user.portal);
      await insertNotifications(approverIds, {
        type: "permiso_solicitado",
        title: "Nueva solicitud de permiso",
        message: `${empleado} - ${tipo} (${dias} ${dias === 1 ? "día" : "días"})`,
        linkTo: "/permisos",
      });
    }

    const [rows] = await getPool().query("SELECT * FROM solicitudes_permiso WHERE id = ? LIMIT 1", [id]);
    res.status(201).json(mapPermiso(rows[0]));
  }),
);

permisosRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query(
      "SELECT * FROM solicitudes_permiso WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (!rows[0]) {
      return sendError(res, 404, "Solicitud no encontrada");
    }

    const currentPermiso = mapPermiso(rows[0]);
    const ownerPortal = await getUserPortal(currentPermiso.ownerUserId);
    const isManager = canManageOwnerPortal(req.user, ownerPortal);
    const isOwner = currentPermiso.ownerUserId === req.user.id;

    if (!isManager) {
      if (!isOwner) {
        return sendError(res, 403, "No autorizado");
      }
      if (currentPermiso.status !== "SOLICITADO") {
        return sendError(res, 400, "Solo puedes editar solicitudes en estado SOLICITADO");
      }
    }

    const body = req.body ?? {};
    const { fechaInicio, fechaFin, dias } = resolveDates(
      body.fechaInicio || currentPermiso.fechaInicio.slice(0, 10),
      body.fechaFin || currentPermiso.fechaFin.slice(0, 10),
    );

    await getPool().query(
      `
      UPDATE solicitudes_permiso
      SET
        empleado = ?,
        departamento = ?,
        tipo_solicitud = ?,
        fecha_inicio = ?,
        fecha_fin = ?,
        dias = ?,
        motivo = ?,
        estado_solicitud = ?,
        observaciones = ?,
        actualizado_en = ?
      WHERE id = ?
      `,
      [
        isManager && body.empleado !== undefined
          ? requireText(body.empleado, "El empleado", 190)
          : currentPermiso.empleado,
        body.departamento !== undefined
          ? optionalText(body.departamento, "Departamento", 190)
          : currentPermiso.departamento ?? null,
        body.tipo !== undefined
          ? assertEnum(normalizeText(body.tipo), PERMISO_TIPOS, "Tipo de solicitud")
          : currentPermiso.tipo,
        fechaInicio,
        fechaFin,
        dias,
        body.motivo !== undefined
          ? requireText(body.motivo, "El motivo", TEXT_MAX)
          : currentPermiso.motivo,
        isManager && body.status !== undefined
          ? assertEnum(normalizeText(body.status), PERMISO_STATUSES, "Estado")
          : currentPermiso.status,
        body.observaciones !== undefined
          ? optionalText(body.observaciones, "Observaciones", TEXT_MAX)
          : currentPermiso.observaciones ?? null,
        toDbDateTime(new Date()),
        req.params.id,
      ],
    );

    const [updatedRows] = await getPool().query(
      "SELECT * FROM solicitudes_permiso WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    res.json(mapPermiso(updatedRows[0]));
  }),
);

permisosRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query(
      "SELECT * FROM solicitudes_permiso WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (!rows[0]) {
      return sendError(res, 404, "Solicitud no encontrada");
    }

    const permiso = mapPermiso(rows[0]);
    const ownerPortal = await getUserPortal(permiso.ownerUserId);
    if (!canManageOwnerPortal(req.user, ownerPortal)) {
      if (permiso.ownerUserId !== req.user.id) {
        return sendError(res, 403, "No autorizado");
      }
      if (permiso.status !== "SOLICITADO") {
        return sendError(res, 400, "Solo puedes cancelar solicitudes en estado SOLICITADO");
      }
    }

    await getPool().query("DELETE FROM solicitudes_permiso WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  }),
);
