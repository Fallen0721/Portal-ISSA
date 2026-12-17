import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getPool } from "../db.mjs";
import {
  assertCatalogAreas,
  asyncHandler,
  mapCatalogItem,
  normalizeText,
  requireModule,
  resolveAreas as resolveAreasShared,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

const VALID_AREAS = ["comercial", "vida", "salud", "daños", "fia_salud", "fia_vida", "fia_viaje"];

const resolveAreas = (body) => resolveAreasShared(body, VALID_AREAS, "comercial");

// Fragmento SQL: pertenece al portal FIA si tiene alguna área fia_*.
const IS_FIA_AREA =
  "(FIND_IN_SET('fia_salud', area) > 0 OR FIND_IN_SET('fia_vida', area) > 0 OR FIND_IN_SET('fia_viaje', area) > 0)";

// Cláusula de portal para la vista de catálogo (sin `area` específica).
// `fia`: solo ítems con área FIA. `issa`: globales (sin área) o con área ISSA.
const portalWhere = (portal) =>
  portal === "fia"
    ? IS_FIA_AREA
    : `(area IS NULL OR area = '' OR NOT ${IS_FIA_AREA})`;

const normalizePortal = (value) =>
  value === "issa" || value === "fia" ? value : null;

export const productosRouter = Router();

// Valida que el usuario administre el portal del ítem existente.
const assertCanManageExisting = async (user, id) => {
  const [rows] = await getPool().query("SELECT area FROM catalogo_productos WHERE id = ? LIMIT 1", [id]);
  if (!rows[0]) return false;
  assertCatalogAreas(user, rows[0].area);
  return true;
};

productosRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const area = req.query.area;
    const compania = normalizeText(req.query.compania);
    // Un área fia_* implica portal FIA (filtro estricto, sin fallback global).
    const portal =
      normalizePortal(req.query.portal) ??
      (typeof area === "string" && area.startsWith("fia_") ? "fia" : null);
    const companiaClause = compania ? "AND (compania IS NULL OR compania = ?)" : "";
    const companiaParam = compania ? [compania] : [];

    if (area) {
      const [rows] = await getPool().query(
        `SELECT * FROM catalogo_productos WHERE FIND_IN_SET(?, area) > 0 ${companiaClause} ORDER BY nombre ASC`,
        [area, ...companiaParam],
      );
      // Área de ISSA sin productos asignados: se ofrece todo el catálogo, porque
      // una gestión no puede abrirse sin producto.
      if (rows.length > 0 || portal !== "issa") return res.json(rows.map(mapCatalogItem));
    }

    const whereParts = [];
    if (portal) whereParts.push(portalWhere(portal));
    if (compania) whereParts.push("(compania IS NULL OR compania = ?)");
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    const [rows] = await getPool().query(
      `SELECT * FROM catalogo_productos ${whereSql} ORDER BY nombre ASC`,
      companiaParam,
    );
    res.json(rows.map(mapCatalogItem));
  }),
);

productosRouter.post(
  "/",
  requireModule("catalogos", "total"),
  asyncHandler(async (req, res) => {
    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) return sendError(res, 400, "El nombre es obligatorio");
    if (nombre.length > 190) return sendError(res, 400, "El nombre no puede superar 190 caracteres");

    const areaStr = resolveAreas(req.body);
    assertCatalogAreas(req.user, areaStr);
    const compania = normalizeText(req.body?.compania) || null;

    const [dup] = await getPool().query(
      "SELECT id FROM catalogo_productos WHERE LOWER(nombre) = LOWER(?) LIMIT 1",
      [nombre],
    );
    if (dup[0]) return sendError(res, 409, "Ya existe un producto con ese nombre");

    const id = randomUUID();
    const ts = toDbDateTime(new Date());
    await getPool().query(
      "INSERT INTO catalogo_productos (id, nombre, area, compania, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?)",
      [id, nombre, areaStr, compania, ts, ts],
    );

    const [rows] = await getPool().query(
      "SELECT * FROM catalogo_productos WHERE id = ? LIMIT 1",
      [id],
    );
    res.status(201).json(mapCatalogItem(rows[0]));
  }),
);

productosRouter.put(
  "/:id",
  requireModule("catalogos", "total"),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!(await assertCanManageExisting(req.user, id))) return sendError(res, 404, "Producto no encontrado");
    const nombre = normalizeText(req.body?.nombre);
    if (!nombre) return sendError(res, 400, "El nombre es obligatorio");
    if (nombre.length > 190) return sendError(res, 400, "El nombre no puede superar 190 caracteres");

    const areaStr = resolveAreas(req.body);
    assertCatalogAreas(req.user, areaStr);
    const compania = normalizeText(req.body?.compania) || null;

    const [dup] = await getPool().query(
      "SELECT id FROM catalogo_productos WHERE LOWER(nombre) = LOWER(?) AND id != ? LIMIT 1",
      [nombre, id],
    );
    if (dup[0]) return sendError(res, 409, "Ya existe un producto con ese nombre");

    const ts = toDbDateTime(new Date());
    const [result] = await getPool().query(
      "UPDATE catalogo_productos SET nombre = ?, area = ?, compania = ?, actualizado_en = ? WHERE id = ?",
      [nombre, areaStr, compania, ts, id],
    );
    if (result.affectedRows === 0) return sendError(res, 404, "Producto no encontrado");

    const [rows] = await getPool().query(
      "SELECT * FROM catalogo_productos WHERE id = ? LIMIT 1",
      [id],
    );
    res.json(mapCatalogItem(rows[0]));
  }),
);

productosRouter.delete(
  "/:id",
  requireModule("catalogos", "total"),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!(await assertCanManageExisting(req.user, id))) return sendError(res, 404, "Producto no encontrado");
    const [result] = await getPool().query(
      "DELETE FROM catalogo_productos WHERE id = ?",
      [id],
    );
    if (result.affectedRows === 0) return sendError(res, 404, "Producto no encontrado");
    res.json({ ok: true });
  }),
);
