import { randomUUID } from "node:crypto";
import { Router } from "express";
import { getPool } from "../db.mjs";
import { catalogManagerRoles } from "../permissions.mjs";
import {
  assertCatalogPortal,
  asyncHandler,
  mapCatalogItem,
  requireRole,
  requireText,
  resolveCatalogPortal,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

// Catálogo simple aislado por portal (columna `portal`): canal, tipo de
// gestión, vendedores y ramos. Cada gerente/admin de portal administra solo
// los ítems de su portal; el admin global, los de ambos.
export const createPortalCatalogRouter = ({ table, duplicateMessage, notFoundMessage }) => {
  const router = Router();

  const findItem = async (id) => {
    const [rows] = await getPool().query(`SELECT * FROM ${table} WHERE id = ? LIMIT 1`, [id]);
    return rows[0] ?? null;
  };

  const assertUniqueName = async (nombre, portal, excludeId = null) => {
    const [dup] = await getPool().query(
      `SELECT id FROM ${table} WHERE LOWER(nombre) = LOWER(?) AND portal = ? AND id != ? LIMIT 1`,
      [nombre, portal, excludeId ?? ""],
    );
    return !dup[0];
  };

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const portal = resolveCatalogPortal(req);
      const [rows] = await getPool().query(
        `SELECT * FROM ${table} WHERE portal = ? ORDER BY nombre ASC`,
        [portal],
      );
      res.json(rows.map(mapCatalogItem));
    }),
  );

  router.post(
    "/",
    requireRole(catalogManagerRoles),
    asyncHandler(async (req, res) => {
      const nombre = requireText(req.body?.nombre, "El nombre", 190);
      const portal = resolveCatalogPortal(req);
      assertCatalogPortal(req.user, portal);

      if (!(await assertUniqueName(nombre, portal))) {
        return sendError(res, 409, duplicateMessage);
      }

      const id = randomUUID();
      const ts = toDbDateTime(new Date());
      await getPool().query(
        `INSERT INTO ${table} (id, nombre, portal, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?)`,
        [id, nombre, portal, ts, ts],
      );

      res.status(201).json(mapCatalogItem(await findItem(id)));
    }),
  );

  router.put(
    "/:id",
    requireRole(catalogManagerRoles),
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      const nombre = requireText(req.body?.nombre, "El nombre", 190);

      const current = await findItem(id);
      if (!current) return sendError(res, 404, notFoundMessage);
      assertCatalogPortal(req.user, current.portal);

      if (!(await assertUniqueName(nombre, current.portal, id))) {
        return sendError(res, 409, duplicateMessage);
      }

      await getPool().query(
        `UPDATE ${table} SET nombre = ?, actualizado_en = ? WHERE id = ?`,
        [nombre, toDbDateTime(new Date()), id],
      );

      res.json(mapCatalogItem(await findItem(id)));
    }),
  );

  router.delete(
    "/:id",
    requireRole(catalogManagerRoles),
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      const current = await findItem(id);
      if (!current) return sendError(res, 404, notFoundMessage);
      assertCatalogPortal(req.user, current.portal);

      await getPool().query(`DELETE FROM ${table} WHERE id = ?`, [id]);
      res.json({ ok: true });
    }),
  );

  return router;
};
