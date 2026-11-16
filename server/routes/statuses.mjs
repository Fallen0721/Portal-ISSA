import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getPool } from "../db.mjs";
import { catalogManagerRoles } from "../permissions.mjs";
import {
  assertCatalogPortal,
  asyncHandler,
  mapStatusGestion,
  normalizeText,
  portalForArea,
  requireRole,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

export const statusesRouter = Router();

const VALID_AREAS = ["comercial", "personas", "danos", "fia", "fia_viaje"];
const VALID_RESULTS = ["pendiente", "ganada", "perdida", "cancelada"];

// Tablas (y columna de status) que usan los status de cada área.
const recordTablesForArea = (area) =>
  area === "comercial"
    ? [["ventas", "estado_venta"]]
    : area === "personas"
      ? [["ventas_vida", "estado"], ["ventas_salud", "estado"]]
      : area === "danos"
        ? [["ventas_generales", "estado"]]
        : area === "fia"
          ? [["ventas_fia_salud", "estado"], ["ventas_fia_vida", "estado"]]
          : [["ventas_fia_viaje", "estado"]];

const isStatusInUse = async (area, nombre) => {
  for (const [table, column] of recordTablesForArea(area)) {
    const [used] = await getPool().query(
      `SELECT id FROM ${table} WHERE ${column} = ? LIMIT 1`,
      [nombre],
    );
    if (used[0]) return true;
  }
  return false;
};

statusesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const area = normalizeText(req.query.area);

    if (area) {
      // Portal ISSA: los status se listan en el orden del proceso (contacto →
      // cotización → trámite → compañía → pago/emisión → final) en vez de
      // alfabético. FIA conserva su orden.
      const issaOrder = ["comercial", "personas", "danos"].includes(area);
      const [rows] = await getPool().query(
        issaOrder
          ? `
            SELECT *
            FROM estados_gestion
            WHERE area = ? AND activo = 1
            ORDER BY
              etapa IS NULL,
              CASE
                WHEN etapa LIKE '%COMERCIAL%' THEN 1
                WHEN etapa LIKE '%COTIZ%' THEN 2
                WHEN etapa LIKE '%TR_MITE%' OR etapa LIKE '%DOCUMENT%' OR etapa LIKE '%INSPECC%' THEN 3
                WHEN etapa LIKE '%COMPA%' THEN 4
                WHEN etapa LIKE '%PAGO%' THEN 5
                WHEN etapa LIKE '%EMISI%' THEN 6
                WHEN etapa LIKE '%POSTVENTA%' THEN 7
                WHEN etapa LIKE '%FINAL%' THEN 9
                ELSE 8
              END,
              etapa ASC,
              FIELD(nombre,
                'Primer contacto realizado', 'Cita programada', 'Presentación realizada',
                'Pendiente información para cotizar', 'Cotización en proceso', 'Cotización presentada',
                'Ajuste de cotización', 'Seguimiento de cotización', 'Pendiente decisión del cliente',
                'Solicitud en llenado', 'Pendiente documentación', 'Documentación completa',
                'Inspección pendiente', 'Inspección realizada', 'Requerimientos adicionales',
                'En revisión interna', 'Ingresado a compañía', 'En evaluación por compañía',
                'Aprobado por compañía', 'Pago pendiente', 'Pago recibido', 'Póliza emitida',
                'Póliza entregada', 'Cerrado', 'No tomado por el cliente', 'Cancelado por compañía'
              ) = 0,
              FIELD(nombre,
                'Primer contacto realizado', 'Cita programada', 'Presentación realizada',
                'Pendiente información para cotizar', 'Cotización en proceso', 'Cotización presentada',
                'Ajuste de cotización', 'Seguimiento de cotización', 'Pendiente decisión del cliente',
                'Solicitud en llenado', 'Pendiente documentación', 'Documentación completa',
                'Inspección pendiente', 'Inspección realizada', 'Requerimientos adicionales',
                'En revisión interna', 'Ingresado a compañía', 'En evaluación por compañía',
                'Aprobado por compañía', 'Pago pendiente', 'Pago recibido', 'Póliza emitida',
                'Póliza entregada', 'Cerrado', 'No tomado por el cliente', 'Cancelado por compañía'
              ),
              nombre ASC
            `
          : `
            SELECT *
            FROM estados_gestion
            WHERE area = ? AND activo = 1
            ORDER BY etapa IS NULL, etapa ASC, nombre ASC
            `,
        [area],
      );
      return res.json(rows.map(mapStatusGestion));
    }

    const [rows] = await getPool().query(
      `
      SELECT *
      FROM estados_gestion
      ORDER BY
        CASE tipo_estado
          WHEN 'prospecto' THEN 1
          WHEN 'venta' THEN 2
          ELSE 3
        END,
        nombre ASC
      `,
    );

    res.json(rows.map(mapStatusGestion));
  }),
);

statusesRouter.post(
  "/",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const area = normalizeText(req.body?.area).toLowerCase() || "comercial";
    if (!VALID_AREAS.includes(area)) {
      return sendError(res, 400, "El área del status es inválida");
    }
    assertCatalogPortal(req.user, portalForArea(area));

    const tipo = normalizeText(req.body?.tipo).toLowerCase();

    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) {
      return sendError(res, 400, "El nombre del status es obligatorio");
    }
    if (nombre.length > 80) {
      return sendError(res, 400, "El nombre del status no puede superar 80 caracteres");
    }

    const etapa = normalizeText(req.body?.etapa) || null;
    if (etapa && etapa.length > 120) {
      return sendError(res, 400, "La etapa no puede superar 120 caracteres");
    }
    const resultado = normalizeText(req.body?.resultado).toLowerCase() || "pendiente";
    if (!VALID_RESULTS.includes(resultado)) {
      return sendError(res, 400, "El resultado del status es inválido");
    }
    const marcaCotizacion = req.body?.marcaCotizacion ? 1 : 0;
    const marcaIngresoCompania = req.body?.marcaIngresoCompania ? 1 : 0;
    const esCierre = req.body?.esCierre ? 1 : 0;
    const tipoEstado = ["prospecto", "venta"].includes(tipo) ? tipo : "gestion";

    const [duplicates] = await getPool().query(
      "SELECT id FROM estados_gestion WHERE area = ? AND LOWER(nombre) = LOWER(?) LIMIT 1",
      [area, nombre],
    );
    if (duplicates[0]) {
      return sendError(res, 409, "Ese nombre de status ya existe en esta área");
    }

    const id = randomUUID();
    const timestamp = toDbDateTime(new Date());

    await getPool().query(
      `
      INSERT INTO estados_gestion (
        id,
        tipo_estado,
        area,
        etapa,
        resultado,
        marca_cotizacion,
        marca_ingreso_compania,
        es_cierre,
        nombre,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [id, tipoEstado, area, etapa, resultado, marcaCotizacion, marcaIngresoCompania, esCierre, nombre, timestamp, timestamp],
    );

    const [rows] = await getPool().query(
      "SELECT * FROM estados_gestion WHERE id = ? LIMIT 1",
      [id],
    );

    res.status(201).json(mapStatusGestion(rows[0]));
  }),
);

statusesRouter.put(
  "/:id",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const [current] = await getPool().query(
      "SELECT * FROM estados_gestion WHERE id = ? LIMIT 1",
      [id],
    );
    if (!current[0]) {
      return sendError(res, 404, "Status no encontrado");
    }

    const area =
      normalizeText(req.body?.area).toLowerCase() || current[0].area || "comercial";
    if (!VALID_AREAS.includes(area)) {
      return sendError(res, 400, "El área del status es inválida");
    }
    assertCatalogPortal(req.user, portalForArea(current[0].area));
    assertCatalogPortal(req.user, portalForArea(area));

    const tipo = normalizeText(req.body?.tipo).toLowerCase();

    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) {
      return sendError(res, 400, "El nombre del status es obligatorio");
    }
    if (nombre.length > 80) {
      return sendError(res, 400, "El nombre del status no puede superar 80 caracteres");
    }

    const inUse = await isStatusInUse(current[0].area, current[0].nombre);
    if (inUse && area !== current[0].area) {
      return sendError(res, 409, "No se puede cambiar de área un status asociado a registros");
    }

    const etapa = normalizeText(req.body?.etapa) || null;
    if (etapa && etapa.length > 120) {
      return sendError(res, 400, "La etapa no puede superar 120 caracteres");
    }
    const resultado = normalizeText(req.body?.resultado).toLowerCase() || "pendiente";
    if (!VALID_RESULTS.includes(resultado)) {
      return sendError(res, 400, "El resultado del status es inválido");
    }
    const marcaCotizacion = req.body?.marcaCotizacion ? 1 : 0;
    const marcaIngresoCompania = req.body?.marcaIngresoCompania ? 1 : 0;
    const esCierre = req.body?.esCierre ? 1 : 0;
    const tipoEstado = ["prospecto", "venta"].includes(tipo) ? tipo : "gestion";

    const [duplicates] = await getPool().query(
      "SELECT id FROM estados_gestion WHERE area = ? AND LOWER(nombre) = LOWER(?) AND id != ? LIMIT 1",
      [area, nombre, id],
    );
    if (duplicates[0]) {
      return sendError(res, 409, "Ese nombre de status ya existe en esta área");
    }

    const timestamp = toDbDateTime(new Date());

    await getPool().query(
      `
      UPDATE estados_gestion
      SET tipo_estado = ?, area = ?, etapa = ?, resultado = ?, marca_cotizacion = ?,
          marca_ingreso_compania = ?, es_cierre = ?, nombre = ?, actualizado_en = ?
      WHERE id = ?
      `,
      [tipoEstado, area, etapa, resultado, marcaCotizacion, marcaIngresoCompania, esCierre, nombre, timestamp, id],
    );

    // Los registros guardan el nombre del status: al renombrarlo o cambiar su
    // resultado se actualizan para que no queden huérfanos ni desalineados.
    if (inUse) {
      for (const [table, column] of recordTablesForArea(area)) {
        await getPool().query(
          `UPDATE ${table} SET ${column} = ?, resultado_comercial = ? WHERE ${column} = ?`,
          [nombre, resultado, current[0].nombre],
        );
      }
    }

    const [rows] = await getPool().query(
      "SELECT * FROM estados_gestion WHERE id = ? LIMIT 1",
      [id],
    );

    res.json(mapStatusGestion(rows[0]));
  }),
);

statusesRouter.delete(
  "/:id",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const [statuses] = await getPool().query(
      "SELECT area, nombre FROM estados_gestion WHERE id = ? LIMIT 1",
      [id],
    );
    const status = statuses[0];
    if (!status) return sendError(res, 404, "Status no encontrado");

    assertCatalogPortal(req.user, portalForArea(status.area));

    if (await isStatusInUse(status.area, status.nombre)) {
      return sendError(res, 409, "No se puede eliminar un status asociado a registros históricos");
    }

    const [result] = await getPool().query(
      "DELETE FROM estados_gestion WHERE id = ?",
      [id],
    );

    if (result.affectedRows === 0) {
      return sendError(res, 404, "Status no encontrado");
    }

    res.json({ ok: true });
  }),
);
