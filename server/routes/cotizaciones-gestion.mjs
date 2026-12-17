import { randomUUID } from "node:crypto";
import { canManageAll } from "../permissions.mjs";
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
// las demás quedan descartadas y bloqueadas.

// Portal ISSA: cada gestión cotizada tiene siempre al menos una cotización
// registrada (la primera se crea sola), para poder responder a cada compañía
// cuántas se le han pedido. Una por compañía y gestión: cambiarla es un ajuste,
// no otra cotización, y queda en el historial.
export const GESTIONES_ISSA = {
  ventas: { linea: "Comercial", bitacora: "bitacora_ventas", bitacoraFk: "venta_id" },
  ventas_vida: { linea: "Vida", bitacora: "bitacora_vida", bitacoraFk: "registro_id" },
  ventas_salud: { linea: "Salud", bitacora: "bitacora_salud", bitacoraFk: "registro_id" },
  ventas_generales: {
    linea: "Riesgos Generales",
    bitacora: "bitacora_generales",
    bitacoraFk: "registro_id",
  },
};
const esIssa = (tabla) => Object.hasOwn(GESTIONES_ISSA, tabla);

const DECLINADA = "Declinada por la compañía";
const NO_ELEGIDA = "No elegida";

// "Aceptada" solo se asigna con la acción de elegir compañía.
const ESTADOS_EDITABLES_FIA = ["En revisión interna", "Enviada al cliente", "Rechazada"];
const ESTADOS_EDITABLES_ISSA = [
  "Solicitada",
  "En revisión interna",
  "Enviada al cliente",
  NO_ELEGIDA,
  DECLINADA,
];
const estadosEditables = (tabla) =>
  esIssa(tabla) ? ESTADOS_EDITABLES_ISSA : ESTADOS_EDITABLES_FIA;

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
// pasar a un status ganado (Cerrado, Póliza emitida...). En ISSA, si solo hay
// una, se da por aceptada sola (ver sincronizarCotizacion).
export const assertWinnerChosen = async ({ tabla, registroId, resultado }) => {
  if (resultado !== "ganada" || !registroId) return;
  const { chosen, total } = await getChosenCotizacion(tabla, registroId);
  if (total > (esIssa(tabla) ? 1 : 0) && !chosen) {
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

export const insertCotizacion = (cot, executor = getPool()) =>
  executor.query(
    `INSERT INTO cotizaciones_gestion
      (id, registro_tabla, registro_id, tipo_cotizacion, compania, producto, moneda,
       suma_asegurada, prima, fecha_cotizacion, estado, elegida, bloqueada,
       observaciones, usuario_id, creado_en, actualizado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    [
      randomUUID(),
      cot.tabla,
      cot.registroId,
      cot.tipoCotizacion ?? null,
      cot.compania,
      cot.producto ?? null,
      cot.moneda,
      cot.sumaAsegurada ?? null,
      cot.prima ?? null,
      cot.fechaCotizacion,
      cot.estado,
      cot.elegida ? 1 : 0,
      cot.observaciones ?? null,
      cot.usuarioId,
      cot.creadoEn,
      cot.creadoEn,
    ],
  );

const texto = (value) => String(value ?? "").trim();
const monto = (value, moneda) =>
  value
    ? `${moneda} ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "sin monto";
const dia = (value) => {
  const d = new Date(value);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

// Los movimientos de las cotizaciones quedan en el historial de la gestión
// (solo ISSA).
const registrarMovimiento = async (tabla, registroId, usuarioId, contenido) => {
  if (!esIssa(tabla)) return;
  const { bitacora, bitacoraFk } = GESTIONES_ISSA[tabla];
  await getPool().query(
    `INSERT INTO ${bitacora} (id, ${bitacoraFk}, usuario_id, tipo, contenido, datos_extra, creado_en)
     VALUES (?, ?, ?, 'cotizacion', ?, NULL, ?)`,
    [randomUUID(), registroId, usuarioId, contenido, toDbDateTime(new Date())],
  );
};

// Qué cambió entre dos versiones de una cotización, en texto para el historial.
const describirAjuste = (antes, despues) => {
  const cambios = [];
  const comparar = (label, a, b) => {
    if (a !== b) cambios.push(`${label}: ${a || "—"} → ${b || "—"}`);
  };
  comparar("compañía", texto(antes.compania), texto(despues.compania));
  comparar("producto", texto(antes.producto), texto(despues.producto));
  comparar("tipo", texto(antes.tipoCotizacion), texto(despues.tipoCotizacion));
  comparar("prima", monto(antes.prima, antes.moneda), monto(despues.prima, despues.moneda));
  comparar(
    "suma asegurada",
    monto(antes.sumaAsegurada, antes.moneda),
    monto(despues.sumaAsegurada, despues.moneda),
  );
  comparar("estado", texto(antes.estado), texto(despues.estado));
  comparar("fecha", dia(antes.fechaCotizacion), dia(despues.fechaCotizacion));
  return cambios.length ? `Cotización de ${antes.compania} ajustada. ${cambios.join("; ")}` : null;
};

// Estado con que se registra sola la cotización de una gestión, según el punto
// en que va el caso. Mismo criterio que la carga del historial (db.mjs).
const estadoSegunGestion = (record) => {
  if (record.resultadoComercial === "ganada") return "Aceptada";
  if (record.resultadoComercial === "cancelada") return DECLINADA;
  if (record.resultadoComercial === "perdida") return NO_ELEGIDA;
  return /en proceso|pendiente informaci[oó]n/i.test(record.status ?? "")
    ? "Solicitada"
    : "Enviada al cliente";
};

/**
 * ISSA: al guardar una gestión desde su formulario, mantiene al día su
 * cotización. Registra la primera cuando el caso ya está cotizado; si la
 * gestión tiene una sola (o una elegida), el cambio de producto o montos es un
 * ajuste de esa misma; y si se gana con una sola, queda aceptada.
 */
export const sincronizarCotizacion = async ({ tabla, record, previo = null, usuarioId }) => {
  if (!esIssa(tabla)) return;
  const ts = toDbDateTime(new Date());
  const rows = await listRows(tabla, record.id);

  if (rows.length === 0) {
    const compania = texto(record.compania);
    if (!compania || !record.fechaCotizacion) return;
    const estado = estadoSegunGestion(record);
    await insertCotizacion({
      tabla,
      registroId: record.id,
      compania,
      producto: texto(record.producto) || null,
      moneda: record.moneda,
      sumaAsegurada: record.sumaAsegurada || null,
      prima: primaDeGestion(tabla, record) || null,
      fechaCotizacion: toDbDateTime(record.fechaCotizacion),
      estado,
      elegida: estado === "Aceptada",
      usuarioId,
      creadoEn: ts,
    });
    return;
  }

  const unica = rows.length === 1;
  const row = rows.find((item) => item.elegida) ?? (unica ? rows[0] : null);
  if (!row) return;

  const antes = mapCotizacionGestion(row);
  const despues = { ...antes };
  // Solo lo que cambió en el formulario: guardar por otro motivo no pisa la
  // cotización.
  if (previo) {
    const primaAntes = primaDeGestion(tabla, previo) || 0;
    const primaAhora = primaDeGestion(tabla, record) || 0;
    if (texto(previo.producto) !== texto(record.producto)) {
      despues.producto = texto(record.producto) || null;
    }
    if (previo.moneda !== record.moneda) despues.moneda = record.moneda;
    if ((previo.sumaAsegurada || 0) !== (record.sumaAsegurada || 0)) {
      despues.sumaAsegurada = record.sumaAsegurada || null;
    }
    if (primaAntes !== primaAhora) despues.prima = primaAhora || null;
    if (
      unica &&
      record.fechaCotizacion &&
      previo.fechaCotizacion &&
      record.fechaCotizacion !== previo.fechaCotizacion
    ) {
      despues.fechaCotizacion = record.fechaCotizacion;
    }
  }
  const ajuste = describirAjuste(antes, despues);

  // Avances que siguen al status de la gestión: no son ajustes.
  let { estado, elegida } = antes;
  if (unica && !elegida) {
    if (record.resultadoComercial === "ganada") {
      estado = "Aceptada";
      elegida = true;
    } else if (estado === "Solicitada" && previo && previo.status !== record.status) {
      const siguiente = estadoSegunGestion(record);
      if (siguiente === "Enviada al cliente") estado = siguiente;
    }
  }

  if (!ajuste && estado === antes.estado && elegida === antes.elegida) return;
  await getPool().query(
    `UPDATE cotizaciones_gestion
     SET producto = ?, moneda = ?, suma_asegurada = ?, prima = ?, fecha_cotizacion = ?,
         estado = ?, elegida = ?, actualizado_en = ?
     WHERE id = ?`,
    [
      despues.producto,
      despues.moneda,
      despues.sumaAsegurada,
      despues.prima,
      toDbDateTime(despues.fechaCotizacion),
      estado,
      elegida ? 1 : 0,
      ts,
      row.id,
    ],
  );
  if (ajuste) await registrarMovimiento(tabla, record.id, usuarioId, ajuste);
};

// ISSA: tras cambiar las cotizaciones desde su panel, la gestión refleja la
// elegida o la única que tiene.
const alinearGestion = async (tabla, record) => {
  if (!esIssa(tabla)) return;
  const rows = await listRows(tabla, record.id);
  if (rows.length === 0) return;
  const elegida = rows.find((row) => row.elegida);
  if (elegida) {
    await aplicarCotizacionElegida(getPool(), tabla, record.id, elegida);
  } else if (rows.length === 1) {
    const [unica] = rows;
    // Lo que la cotización no trae todavía se conserva de la gestión.
    await aplicarCotizacionElegida(getPool(), tabla, record.id, {
      ...unica,
      producto: unica.producto ?? record.producto,
      suma_asegurada: unica.suma_asegurada ?? record.sumaAsegurada,
      prima: unica.prima ?? primaDeGestion(tabla, record),
    });
  } else {
    const actual = texto(record.compania).toLowerCase();
    if (!rows.some((row) => row.compania.toLowerCase() === actual)) {
      await aplicarCotizacionElegida(getPool(), tabla, record.id, rows[0]);
    }
  }
};

// ISSA: borrar una gestión cotizada la quita de los conteos por compañía. Solo
// los roles que llevan los registros de todos pueden hacerlo (registros por error).
export const assertGestionEliminable = async ({ tabla, registroId, user }) => {
  if (!esIssa(tabla) || canManageAll(user)) return;
  const { total } = await getChosenCotizacion(tabla, registroId);
  if (total > 0) {
    throw badRequest(
      "Esta gestión tiene cotizaciones registradas y cuenta en el reporte por compañía. Si no se concretó, márcala como no tomada por el cliente",
    );
  }
};

const parseCotizacionBody = (body, tabla, current = null) => {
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
  // La elegida sigue "Aceptada" aunque se ajusten sus datos.
  const estado = current?.elegida
    ? current.estado
    : pick("estado", (v) => optionalText(v, "Estado", 40) ?? estadosEditables(tabla)[0]);
  if (!current?.elegida && !estadosEditables(tabla).includes(estado)) {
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

  const assertEditable = (row, { permitirElegida = false } = {}) => {
    if (row.bloqueada) {
      throw badRequest(
        "Esta cotización está bloqueada porque ya se eligió otra compañía. Reabre la selección para modificarla",
      );
    }
    if (row.elegida && !permitirElegida) {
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

      const fields = parseCotizacionBody(req.body ?? {}, tabla);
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
      // Primera cotización adicional: la compañía que ya tenía la gestión se
      // registra también como cotización para poder compararlas y elegir.
      const recordCompania = String(record.compania ?? "").trim();
      const seedTs = toDbDateTime(new Date(Date.now() - 1000));
      if (
        existing.length === 0 &&
        recordCompania &&
        recordCompania.toLowerCase() !== fields.compania.toLowerCase()
      ) {
        await insertCotizacion({
          tabla,
          registroId: record.id,
          compania: recordCompania,
          producto: texto(record.producto) || null,
          moneda: record.moneda ?? "L",
          sumaAsegurada: record.sumaAsegurada || null,
          prima: primaDeGestion(tabla, record) || null,
          fechaCotizacion: record.fechaCotizacion ? toDbDateTime(record.fechaCotizacion) : ts,
          estado: estadosEditables(tabla)[0],
          usuarioId: req.user.id,
          // Un segundo antes: así la cotización original queda primera en la lista.
          creadoEn: seedTs,
        });
      }

      await insertCotizacion({
        ...fields,
        tabla,
        registroId: record.id,
        usuarioId: req.user.id,
        creadoEn: ts,
      });
      await alinearGestion(tabla, record);
      await registrarMovimiento(
        tabla,
        record.id,
        req.user.id,
        `Cotización agregada: ${fields.compania}, prima ${monto(fields.prima, fields.moneda)}`,
      );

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
      assertEditable(row, { permitirElegida: esIssa(tabla) });

      const current = mapCotizacionGestion(row);
      const fields = parseCotizacionBody(req.body ?? {}, tabla, current);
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
      await alinearGestion(tabla, record);
      const ajuste = describirAjuste(current, fields);
      if (ajuste) await registrarMovimiento(tabla, record.id, req.user.id, ajuste);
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
      if (esIssa(tabla) && record.fechaCotizacion) {
        const { total } = await getChosenCotizacion(tabla, record.id);
        if (total === 1) {
          throw badRequest(
            "Es la única cotización de una gestión ya cotizada: edítala en vez de eliminarla",
          );
        }
      }

      await getPool().query("DELETE FROM cotizaciones_gestion WHERE id = ?", [row.id]);
      await alinearGestion(tabla, record);
      await registrarMovimiento(
        tabla,
        record.id,
        req.user.id,
        `Cotización eliminada: ${row.compania}, prima ${monto(row.prima, row.moneda)}`,
      );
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
      if (row.estado === DECLINADA) {
        throw badRequest("La compañía declinó esta cotización: cambia su estado antes de elegirla");
      }
      if (!String(row.producto ?? "").trim()) {
        throw badRequest("Indica el producto de la cotización antes de elegirla");
      }

      await withTransaction(async (connection) => {
        const ts = toDbDateTime(new Date());
        await connection.query(
          `UPDATE cotizaciones_gestion
           SET estado = IF(estado = ?, estado, ?), bloqueada = 1, elegida = 0, actualizado_en = ?
           WHERE registro_tabla = ? AND registro_id = ? AND id != ?`,
          [DECLINADA, esIssa(tabla) ? NO_ELEGIDA : "Rechazada", ts, tabla, record.id, row.id],
        );
        await connection.query(
          `UPDATE cotizaciones_gestion
           SET estado = 'Aceptada', elegida = 1, bloqueada = 0, actualizado_en = ?
           WHERE id = ?`,
          [ts, row.id],
        );
        await aplicarCotizacionElegida(connection, tabla, record.id, row);
      });
      await registrarMovimiento(
        tabla,
        record.id,
        req.user.id,
        `Compañía elegida: ${row.compania}, prima ${monto(row.prima, row.moneda)}`,
      );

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
         SET estado = IF(estado = ?, estado, 'Enviada al cliente'), elegida = 0, bloqueada = 0,
             actualizado_en = ?
         WHERE registro_tabla = ? AND registro_id = ? AND (elegida = 1 OR bloqueada = 1)`,
        [DECLINADA, toDbDateTime(new Date()), tabla, record.id],
      );
      await registrarMovimiento(tabla, record.id, req.user.id, "Selección de compañía reabierta");
      await sendList(res, record.id);
    }),
  );
};
