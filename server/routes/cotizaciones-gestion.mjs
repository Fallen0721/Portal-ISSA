import { randomUUID } from "node:crypto";
import { getPool, withTransaction } from "../db.mjs";
import {
  assertCurrency,
  asyncHandler,
  badRequest,
  canManageRecord,
  optionalText,
  parseAmount,
  requireText,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";

// Cotizaciones por compañía dentro de una misma gestión (ISSA y FIA).
// Un prospecto se cotiza con varias compañías; al decidirse por una, esa
// cotización queda "Aceptada", la gestión toma su compañía/producto/prima y
// las demás quedan rechazadas y bloqueadas.

export const COTIZACION_ESTADOS = [
  "En revisión interna",
  "Enviada al cliente",
  "Aceptada",
  "Rechazada",
];
// "Aceptada" solo se asigna con la acción de elegir compañía.
const ESTADOS_EDITABLES = ["En revisión interna", "Enviada al cliente", "Rechazada"];

const OBSERVACIONES_MAX = 5000;

const iso = (value) => (value ? new Date(value).toISOString() : null);

export const mapCotizacionGestion = (row) => ({
  id: row.id,
  registroId: row.registro_id,
  tipoCotizacion: row.tipo_cotizacion ?? null,
  compania: row.compania,
  producto: row.producto ?? null,
  moneda: row.moneda,
  sumaAsegurada: row.suma_asegurada != null ? Number(row.suma_asegurada) : null,
  prima: row.prima != null ? Number(row.prima) : null,
  fechaCotizacion: iso(row.fecha_cotizacion),
  estado: row.estado,
  elegida: Boolean(row.elegida),
  bloqueada: Boolean(row.bloqueada),
  observaciones: row.observaciones ?? null,
  usuarioId: row.usuario_id ?? null,
  nombreUsuario: row.nombre_completo ?? null,
  creadoEn: iso(row.creado_en),
  actualizadoEn: iso(row.actualizado_en),
});

const listRows = async (tabla, registroId, executor = getPool()) => {
  const [rows] = await executor.query(
    `SELECT c.*, u.nombre_completo
     FROM cotizaciones_gestion c
     LEFT JOIN usuarios u ON u.id = c.usuario_id
     WHERE c.registro_tabla = ? AND c.registro_id = ?
     ORDER BY c.creado_en ASC, c.fecha_cotizacion ASC`,
    [tabla, registroId],
  );
  return rows;
};

export const deleteCotizacionesFor = async (tabla, registroId) => {
  await getPool().query(
    "DELETE FROM cotizaciones_gestion WHERE registro_tabla = ? AND registro_id = ?",
    [tabla, registroId],
  );
};

export const getChosenCotizacion = async (tabla, registroId) => {
  const rows = await listRows(tabla, registroId);
  const chosen = rows.find((row) => row.elegida);
  return { chosen: chosen ? mapCotizacionGestion(chosen) : null, total: rows.length };
};

// Una gestión con varias cotizaciones debe tener la compañía elegida antes de
// pasar a un status ganado (Cerrado, Póliza emitida...).
export const assertWinnerChosen = async ({ tabla, registroId, resultado }) => {
  if (resultado !== "ganada" || !registroId) return;
  const { chosen, total } = await getChosenCotizacion(tabla, registroId);
  if (total > 0 && !chosen) {
    throw badRequest(
      "Esta gestión tiene cotizaciones con varias compañías: elige la compañía ganadora antes de cerrarla",
    );
  }
};

// Vida (ISSA y FIA) cotiza la prima básica; la neta = planeada + básica.
const TABLAS_VIDA = ["ventas_vida", "ventas_fia_vida"];

// Prima principal de cada tabla de gestión (para sembrar y para aplicar la
// cotización elegida).
const primaDeGestion = (tabla, record) => {
  if (tabla === "ventas") return record.primaNetaAnual ?? null;
  if (TABLAS_VIDA.includes(tabla)) return record.primaBasica ?? null;
  return record.primaNeta ?? null;
};

const aplicarCotizacionElegida = async (executor, tabla, registroId, cot) => {
  const ts = toDbDateTime(new Date());
  const prima = cot.prima ?? 0;
  const base = [cot.compania, cot.producto ?? "", cot.moneda, cot.suma_asegurada ?? 0];

  if (tabla === "ventas") {
    await executor.query(
      `UPDATE ventas SET compania = ?, producto = ?, moneda = ?, suma_asegurada = ?,
         prima_neta_anual = ?, actualizado_en = ? WHERE id = ?`,
      [...base, prima, ts, registroId],
    );
    return;
  }
  if (TABLAS_VIDA.includes(tabla)) {
    await executor.query(
      `UPDATE ${tabla} SET compania = ?, producto = ?, moneda = ?, suma_asegurada = ?,
         prima_basica = ?, prima_neta = COALESCE(prima_planeada, 0) + ?, actualizado_en = ?
       WHERE id = ?`,
      [...base, prima, prima, ts, registroId],
    );
    return;
  }
  await executor.query(
    `UPDATE ${tabla} SET compania = ?, producto = ?, moneda = ?, suma_asegurada = ?,
       prima_neta = ?, actualizado_en = ? WHERE id = ?`,
    [...base, prima, ts, registroId],
  );
};

const parseCotizacionBody = (body, current = null) => {
  const pick = (key, parse) => (body[key] !== undefined || !current ? parse(body[key]) : current[key]);

  const compania = pick("compania", (v) => requireText(v, "Compañía", 190));
  const producto = pick("producto", (v) => optionalText(v, "Producto", 190));
  const tipoCotizacion = pick("tipoCotizacion", (v) => optionalText(v, "Tipo de cotización", 190));
  const moneda = pick("moneda", (v) => requireText(v ?? "L", "Moneda", 10));
  assertCurrency(moneda);
  const sumaAsegurada = pick("sumaAsegurada", (v) => parseAmount(v, "Suma asegurada"));
  const prima = pick("prima", (v) => parseAmount(v, "Prima"));
  const fechaCotizacion =
    body.fechaCotizacion !== undefined || !current
      ? toDbDateTime(body.fechaCotizacion || undefined)
      : toDbDateTime(current.fechaCotizacion);
  const estado = pick("estado", (v) => optionalText(v, "Estado", 40) ?? "En revisión interna");
  if (!ESTADOS_EDITABLES.includes(estado)) {
    throw badRequest(
      estado === "Aceptada"
        ? 'Para aceptar una cotización usa "Elegir esta compañía"'
        : `Estado de cotización inválido: ${estado}`,
    );
  }
  const observaciones = pick("observaciones", (v) =>
    optionalText(v, "Observaciones", OBSERVACIONES_MAX),
  );

  return {
    compania,
    producto,
    tipoCotizacion,
    moneda,
    sumaAsegurada,
    prima,
    fechaCotizacion,
    estado,
    observaciones,
  };
};

/**
 * Monta en `router` las rutas /:id/cotizaciones de una tabla de gestión.
 * - guard(req, res, { write }) → boolean: permiso del módulo (responde 403).
 * - findRecord(id) → registro mapeado (camelCase) o null.
 * - canView(user, record) → boolean.
 */
export const attachCotizacionesRoutes = (router, { tabla, guard, findRecord, canView }) => {
  const access = async (req, res, { write }) => {
    if (!guard(req, res, { write })) return null;
    const record = await findRecord(req.params.id);
    if (!record) {
      sendError(res, 404, "Gestión no encontrada");
      return null;
    }
    const allowed = write
      ? canManageRecord(req.user, record.ownerUserId)
      : canView(req.user, record);
    if (!allowed) {
      sendError(res, 403, "No autorizado");
      return null;
    }
    return record;
  };

  const sendList = async (res, registroId, status = 200) => {
    const rows = await listRows(tabla, registroId);
    res.status(status).json(rows.map(mapCotizacionGestion));
  };

  const findCotizacion = async (registroId, cotId) => {
    const [rows] = await getPool().query(
      `SELECT * FROM cotizaciones_gestion
       WHERE id = ? AND registro_tabla = ? AND registro_id = ? LIMIT 1`,
      [cotId, tabla, registroId],
    );
    return rows[0] ?? null;
  };

  const assertEditable = (row) => {
    if (row.bloqueada) {
      throw badRequest(
        "Esta cotización está bloqueada porque ya se eligió otra compañía. Reabre la selección para modificarla",
      );
    }
    if (row.elegida) {
      throw badRequest(
        "Es la cotización elegida: reabre la selección para modificarla o eliminarla",
      );
    }
  };

  router.get(
    "/:id/cotizaciones",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: false });
      if (!record) return;
      await sendList(res, record.id);
    }),
  );

  router.post(
    "/:id/cotizaciones",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: true });
      if (!record) return;

      const fields = parseCotizacionBody(req.body ?? {});
      const existing = await listRows(tabla, record.id);
      if (existing.some((row) => row.elegida)) {
        throw badRequest(
          "Ya se eligió una compañía para esta gestión. Reabre la selección para cotizar con otra",
        );
      }
      if (
        existing.some(
          (row) => row.compania.toLowerCase() === fields.compania.toLowerCase() && !row.bloqueada,
        )
      ) {
        throw badRequest(`Ya existe una cotización con ${fields.compania} en esta gestión`);
      }

      const ts = toDbDateTime(new Date());
      const insert = (values) =>
        getPool().query(
          `INSERT INTO cotizaciones_gestion
            (id, registro_tabla, registro_id, tipo_cotizacion, compania, producto, moneda,
             suma_asegurada, prima, fecha_cotizacion, estado, elegida, bloqueada,
             observaciones, usuario_id, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
          values,
        );

      // Primera cotización adicional: la compañía que ya tenía la gestión se
      // registra también como cotización para poder compararlas y elegir.
      const recordCompania = String(record.compania ?? "").trim();
      const seedTs = toDbDateTime(new Date(Date.now() - 1000));
      if (
        existing.length === 0 &&
        recordCompania &&
        recordCompania.toLowerCase() !== fields.compania.toLowerCase()
      ) {
        await insert([
          randomUUID(),
          tabla,
          record.id,
          null,
          recordCompania,
          String(record.producto ?? "").trim() || null,
          record.moneda ?? "L",
          record.sumaAsegurada || null,
          primaDeGestion(tabla, record) || null,
          record.fechaCotizacion ? toDbDateTime(record.fechaCotizacion) : ts,
          "En revisión interna",
          null,
          req.user.id,
          // Un segundo antes: así la cotización original queda primera en la lista.
          seedTs,
          seedTs,
        ]);
      }

      await insert([
        randomUUID(),
        tabla,
        record.id,
        fields.tipoCotizacion,
        fields.compania,
        fields.producto,
        fields.moneda,
        fields.sumaAsegurada,
        fields.prima,
        fields.fechaCotizacion,
        fields.estado,
        fields.observaciones,
        req.user.id,
        ts,
        ts,
      ]);

      await sendList(res, record.id, 201);
    }),
  );

  router.put(
    "/:id/cotizaciones/:cotId",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: true });
      if (!record) return;

      const row = await findCotizacion(record.id, req.params.cotId);
      if (!row) return sendError(res, 404, "Cotización no encontrada");
      assertEditable(row);

      const current = mapCotizacionGestion(row);
      const fields = parseCotizacionBody(req.body ?? {}, current);
      const [dup] = await getPool().query(
        `SELECT id FROM cotizaciones_gestion
         WHERE registro_tabla = ? AND registro_id = ? AND id != ? AND LOWER(compania) = LOWER(?) LIMIT 1`,
        [tabla, record.id, row.id, fields.compania],
      );
      if (dup[0]) throw badRequest(`Ya existe una cotización con ${fields.compania} en esta gestión`);

      await getPool().query(
        `UPDATE cotizaciones_gestion
         SET tipo_cotizacion = ?, compania = ?, producto = ?, moneda = ?, suma_asegurada = ?,
             prima = ?, fecha_cotizacion = ?, estado = ?, observaciones = ?, actualizado_en = ?
         WHERE id = ?`,
        [
          fields.tipoCotizacion,
          fields.compania,
          fields.producto,
          fields.moneda,
          fields.sumaAsegurada,
          fields.prima,
          fields.fechaCotizacion,
          fields.estado,
          fields.observaciones,
          toDbDateTime(new Date()),
          row.id,
        ],
      );
      await sendList(res, record.id);
    }),
  );

  router.delete(
    "/:id/cotizaciones/:cotId",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: true });
      if (!record) return;

      const row = await findCotizacion(record.id, req.params.cotId);
      if (!row) return sendError(res, 404, "Cotización no encontrada");
      assertEditable(row);

      await getPool().query("DELETE FROM cotizaciones_gestion WHERE id = ?", [row.id]);
      await sendList(res, record.id);
    }),
  );

  // Elegir la compañía ganadora: la gestión toma sus datos y el resto queda
  // rechazado y bloqueado.
  router.post(
    "/:id/cotizaciones/:cotId/elegir",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: true });
      if (!record) return;

      const row = await findCotizacion(record.id, req.params.cotId);
      if (!row) return sendError(res, 404, "Cotización no encontrada");
      if (row.bloqueada) {
        throw badRequest("Ya se eligió otra compañía. Reabre la selección para cambiarla");
      }
      if (row.elegida) {
        return sendList(res, record.id);
      }
      if (!String(row.producto ?? "").trim()) {
        throw badRequest("Indica el producto de la cotización antes de elegirla");
      }

      await withTransaction(async (connection) => {
        const ts = toDbDateTime(new Date());
        await connection.query(
          `UPDATE cotizaciones_gestion
           SET estado = 'Rechazada', bloqueada = 1, elegida = 0, actualizado_en = ?
           WHERE registro_tabla = ? AND registro_id = ? AND id != ?`,
          [ts, tabla, record.id, row.id],
        );
        await connection.query(
          `UPDATE cotizaciones_gestion
           SET estado = 'Aceptada', elegida = 1, bloqueada = 0, actualizado_en = ?
           WHERE id = ?`,
          [ts, row.id],
        );
        await aplicarCotizacionElegida(connection, tabla, record.id, row);
      });

      await sendList(res, record.id);
    }),
  );

  // Deshacer la elección (mientras la gestión no esté ganada).
  router.post(
    "/:id/cotizaciones/reabrir",
    asyncHandler(async (req, res) => {
      const record = await access(req, res, { write: true });
      if (!record) return;

      if (record.resultadoComercial === "ganada") {
        throw badRequest("La gestión ya está cerrada como ganada; cambia su status antes de reabrir");
      }

      await getPool().query(
        `UPDATE cotizaciones_gestion
         SET estado = 'Enviada al cliente', elegida = 0, bloqueada = 0, actualizado_en = ?
         WHERE registro_tabla = ? AND registro_id = ? AND (elegida = 1 OR bloqueada = 1)`,
        [toDbDateTime(new Date()), tabla, record.id],
      );
      await sendList(res, record.id);
    }),
  );
};
