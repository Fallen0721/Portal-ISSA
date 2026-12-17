import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import { isAdmin } from "../permissions.mjs";
import {
  assertCatalogPortal,
  asyncHandler,
  mapMeta,
  MAX_AMOUNT,
  parseAmount,
  requireModule,
  requireText,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

export const metasRouter = Router();

// Las metas se administran desde Catálogos: cada rol, las de su portal; el
// administrador, ambas.
const requireMetas = requireModule("catalogos", "total");

// Portal al que pertenece un tipo de meta: los de FIA llevan prefijo "fia_".
const portalForMetaType = (tipo) => (String(tipo).startsWith("fia_") ? "fia" : "issa");

metasRouter.get(
  "/",
  requireMetas,
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query(
      "SELECT * FROM metas_mensuales ORDER BY anio DESC, mes DESC",
    );
    const filtered = rows.filter(
      (row) => isAdmin(req.user) || portalForMetaType(row.tipo_meta) === req.user.portal,
    );
    res.json(filtered.map(mapMeta));
  }),
);

metasRouter.get(
  "/vendedor/:vendedorId/mes-actual",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const [rows] = await getPool().query(
      `
      SELECT *
      FROM metas_mensuales
      WHERE vendedor_id = ? AND mes = ? AND anio = ?
      ORDER BY creado_en DESC
      `,
      [req.params.vendedorId, now.getMonth() + 1, now.getFullYear()],
    );
    res.json(rows.map(mapMeta));
  }),
);

metasRouter.post(
  "/",
  requireMetas,
  asyncHandler(async (req, res) => {
    const id = randomUUID();
    const timestamp = toDbDateTime(new Date());
    const tipo = requireText(req.body?.tipo, "El tipo de meta", 80);
    const mes = parseAmount(req.body?.mes, "El mes", { required: true, min: 1, max: 12, integer: true });
    const anio = parseAmount(req.body?.año, "El año", { required: true, min: 2000, max: 2100, integer: true });
    // DECIMAL(8,2) y DECIMAL(15,2) respectivamente.
    const manualPercentage = parseAmount(req.body?.manualPercentage, "El porcentaje manual", { max: 999999.99 });
    const manualValue = parseAmount(req.body?.manualValue, "El valor manual", { max: MAX_AMOUNT });

    // Cada gerente asigna metas solo de su portal y a usuarios de su portal.
    const metaPortal = portalForMetaType(tipo);
    assertCatalogPortal(req.user, metaPortal);
    const [vendedorRows] = await getPool().query(
      "SELECT portal FROM usuarios WHERE id = ? LIMIT 1",
      [req.body?.vendedorId ?? ""],
    );
    if (!vendedorRows[0]) {
      return sendError(res, 400, "El vendedor seleccionado no existe");
    }
    if (vendedorRows[0].portal !== metaPortal) {
      return sendError(res, 400, "El vendedor no pertenece al portal de esta meta");
    }

    const [duplicates] = await getPool().query(
      `
      SELECT id
      FROM metas_mensuales
      WHERE vendedor_id = ? AND mes = ? AND anio = ? AND tipo_meta = ?
      LIMIT 1
      `,
      [req.body?.vendedorId, mes, anio, tipo],
    );

    if (duplicates[0]) {
      return sendError(res, 409, "Este tipo de meta ya está asignado");
    }

    await getPool().query(
      `
      INSERT INTO metas_mensuales (
        id,
        vendedor_id,
        mes,
        anio,
        tipo_meta,
        porcentaje_manual,
        valor_manual,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        req.body?.vendedorId,
        mes,
        anio,
        tipo,
        manualPercentage,
        manualValue,
        timestamp,
        timestamp,
      ],
    );

    const [rows] = await getPool().query("SELECT * FROM metas_mensuales WHERE id = ? LIMIT 1", [id]);
    res.status(201).json(mapMeta(rows[0]));
  }),
);

metasRouter.delete(
  "/:id",
  requireMetas,
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query(
      "SELECT tipo_meta FROM metas_mensuales WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (!rows[0]) return sendError(res, 404, "Meta no encontrada");
    assertCatalogPortal(req.user, portalForMetaType(rows[0].tipo_meta));

    await getPool().query("DELETE FROM metas_mensuales WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  }),
);
