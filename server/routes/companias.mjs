import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getPool } from "../db.mjs";
import { catalogManagerRoles } from "../permissions.mjs";
import {
  assertCatalogAreas,
  asyncHandler,
  mapCatalogItem,
  normalizeText,
  requireRole,
  resolveAreas,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

// Sin `area`, una compañía ISSA es visible en todas las líneas ISSA. Las áreas
// fia_* aíslan la compañía al Portal FIA (filtro estricto, sin fallback global).
const VALID_AREAS = ["comercial", "vida", "salud", "daños", "fia_salud", "fia_vida", "fia_viaje"];

const IS_FIA_AREA =
  "(FIND_IN_SET('fia_salud', area) > 0 OR FIND_IN_SET('fia_vida', area) > 0 OR FIND_IN_SET('fia_viaje', area) > 0)";

const portalWhere = (portal) =>
  portal === "fia"
    ? IS_FIA_AREA
    : `(area IS NULL OR area = '' OR NOT ${IS_FIA_AREA})`;

const normalizePortal = (value) =>
  value === "issa" || value === "fia" ? value : null;

export const companiasRouter = Router();

// Valida que el usuario administre el portal del ítem existente.
const assertCanManageExisting = async (user, id) => {
  const [rows] = await getPool().query("SELECT area FROM catalogo_companias WHERE id = ? LIMIT 1", [id]);
  if (!rows[0]) return false;
  assertCatalogAreas(user, rows[0].area);
  return true;
};

companiasRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const area = req.query.area;
    const portal =
      normalizePortal(req.query.portal) ??
      (typeof area === "string" && area.startsWith("fia_") ? "fia" : null);

    if (area) {
      // Un área fia_* no trae las compañías globales (estricto); un área ISSA sí.
      const nullFallback = area.startsWith("fia_")
        ? ""
        : "area IS NULL OR area = '' OR ";
      const [rows] = await getPool().query(
        `SELECT * FROM catalogo_companias WHERE ${nullFallback}FIND_IN_SET(?, area) > 0 ORDER BY nombre ASC`,
        [area],
      );
      return res.json(rows.map(mapCatalogItem));
    }

    const whereSql = portal ? `WHERE ${portalWhere(portal)}` : "";
    const [rows] = await getPool().query(
      `SELECT * FROM catalogo_companias ${whereSql} ORDER BY nombre ASC`,
    );
    res.json(rows.map(mapCatalogItem));
  }),
);

companiasRouter.post(
  "/",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) return sendError(res, 400, "El nombre es obligatorio");
    if (nombre.length > 190) return sendError(res, 400, "El nombre no puede superar 190 caracteres");

    const [dup] = await getPool().query(
      "SELECT id FROM catalogo_companias WHERE LOWER(nombre) = LOWER(?) LIMIT 1",
      [nombre],
    );
    if (dup[0]) return sendError(res, 409, "Ya existe una compañía con ese nombre");

    // Sin áreas seleccionadas, la compañía queda global (visible en todas las
    // líneas) para no forzar una selección en catálogos que hoy no la usan.
    const hasAreaInput = Array.isArray(req.body?.areas) || typeof req.body?.area === "string";
    const areaStr = hasAreaInput ? resolveAreas(req.body, VALID_AREAS, null) : null;
    assertCatalogAreas(req.user, areaStr);

    const id = randomUUID();
    const ts = toDbDateTime(new Date());
    await getPool().query(
      "INSERT INTO catalogo_companias (id, nombre, area, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?)",
      [id, nombre, areaStr, ts, ts],
    );

    const [rows] = await getPool().query(
      "SELECT * FROM catalogo_companias WHERE id = ? LIMIT 1",
      [id],
    );
    res.status(201).json(mapCatalogItem(rows[0]));
  }),
);

companiasRouter.put(
  "/:id",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!(await assertCanManageExisting(req.user, id))) return sendError(res, 404, "Compañía no encontrada");
    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) return sendError(res, 400, "El nombre es obligatorio");
    if (nombre.length > 190) return sendError(res, 400, "El nombre no puede superar 190 caracteres");

    const [dup] = await getPool().query(
      "SELECT id FROM catalogo_companias WHERE LOWER(nombre) = LOWER(?) AND id != ? LIMIT 1",
      [nombre, id],
    );
    if (dup[0]) return sendError(res, 409, "Ya existe una compañía con ese nombre");

    const hasAreaInput = Array.isArray(req.body?.areas) || typeof req.body?.area === "string";
    const areaStr = hasAreaInput ? resolveAreas(req.body, VALID_AREAS, null) : null;
    assertCatalogAreas(req.user, areaStr);

    const ts = toDbDateTime(new Date());
    const [result] = await getPool().query(
      "UPDATE catalogo_companias SET nombre = ?, area = ?, actualizado_en = ? WHERE id = ?",
      [nombre, areaStr, ts, id],
    );
    if (result.affectedRows === 0) return sendError(res, 404, "Compañía no encontrada");

    const [rows] = await getPool().query(
      "SELECT * FROM catalogo_companias WHERE id = ? LIMIT 1",
      [id],
    );
    res.json(mapCatalogItem(rows[0]));
  }),
);

companiasRouter.delete(
  "/:id",
  requireRole(catalogManagerRoles),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!(await assertCanManageExisting(req.user, id))) return sendError(res, 404, "Compañía no encontrada");
    const [result] = await getPool().query(
      "DELETE FROM catalogo_companias WHERE id = ?",
      [id],
    );
    if (result.affectedRows === 0) return sendError(res, 404, "Compañía no encontrada");
    res.json({ ok: true });
  }),
);
