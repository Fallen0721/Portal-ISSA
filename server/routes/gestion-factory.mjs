import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import {
  assertCommercialDateOrder,
  assertCurrency,
  assertDateOrder,
  assertProspectFields,
  resolveFechaProspecto,
  assertStatusExists,
  asyncHandler,
  badRequest,
  canManageRecord,
  canViewRecord,
  mapBitacoraGestionEntry,
  mapVentaGenerales,
  normalizeText,
  optionalText,
  parseAmount,
  portalForArea,
  requireText,
  resolveCommercialFields,
  resolveOwnerFromVendorName,
  sendError,
  toDbDateTime,
  toNullableDbDateTime,
} from "../helpers.mjs";
import {
  assertGestionEliminable,
  assertWinnerChosen,
  attachCotizacionesRoutes,
  deleteCotizacionesFor,
  getChosenCotizacion,
  sincronizarCotizacion,
} from "./cotizaciones-gestion.mjs";

const ELEVATED_ROLES = ["admin", "gerente_comercial", "fia_admin", "fia_gerente"];
// Roles que pueden elegir el nombre del vendedor (aunque no cambien el propietario).
const CAN_ASSIGN_VENDOR = [
  "admin",
  "gerente_comercial",
  "personas",
  "daños",
  "fia_admin",
  "fia_gerente",
  "fia_comercial",
];

const OBSERVACIONES_MAX = 5000;

// Campos de texto opcionales de compatibilidad (alianza/agente/oficial).
const LEGACY_TEXT_FIELDS = [
  { column: "agente", bodyKey: "agente", label: "Agente", maxLength: 190 },
  { column: "alianza", bodyKey: "alianza", label: "Alianza", maxLength: 190 },
  { column: "alianza_origen", bodyKey: "alianzaOrigen", label: "Origen de la alianza", maxLength: 190 },
  { column: "alianza_ubicacion", bodyKey: "alianzaUbicacion", label: "Ubicación de la alianza", maxLength: 190 },
  { column: "alianza_tipo", bodyKey: "alianzaTipo", label: "Tipo de alianza", maxLength: 40 },
  { column: "oficial_negocios", bodyKey: "oficialNegocios", label: "Oficial de negocios", maxLength: 190 },
];

// Convierte el valor crudo del body al tipo de columna declarado en `extraColumns`.
const convertExtraValue = (definition, value) => {
  const { type, label = definition.bodyKey } = definition;
  if (type === "number") {
    return parseAmount(value, label, {
      min: definition.min ?? 0,
      max: definition.max,
      integer: definition.integer,
    });
  }
  if (type === "date") return toNullableDbDateTime(value);
  return optionalText(value, label, definition.maxLength ?? 190);
};

// Para UPDATE: si el body no manda el campo, se conserva el valor actual.
// Los valores de fecha en `current` ya vienen como ISO string (post-mapeo),
// así que hay que volver a convertirlos a DATETIME de MySQL.
const extraUpdateValue = (definition, bodyValue, currentValue) => {
  if (bodyValue !== undefined) return convertExtraValue(definition, bodyValue);
  if (definition.type === "date") return currentValue ? toDbDateTime(currentValue) : null;
  return currentValue ?? null;
};

// Mapea las columnas extra de una fila de BD a los campos camelCase de Gestion.
const mapExtraColumns = (row, extraColumns) => {
  const result = {};
  for (const { column, bodyKey, type } of extraColumns) {
    const raw = row[column];
    if (type === "date") {
      result[bodyKey] = raw ? new Date(raw).toISOString() : null;
    } else if (type === "number") {
      result[bodyKey] = raw != null ? Number(raw) : null;
    } else {
      result[bodyKey] = raw ?? null;
    }
  }
  return result;
};

// Valida que el propietario elegido exista (evita un error de FK).
const assertUserExists = async (userId) => {
  const [rows] = await getPool().query("SELECT id FROM usuarios WHERE id = ? LIMIT 1", [userId]);
  if (!rows[0]) throw badRequest("El usuario propietario no existe");
};

// El vendedor debe ser del catálogo del portal o un usuario del sistema. Se
// permite conservar el valor actual (histórico) y el nombre del propio usuario.
const assertVendorAllowed = async (vendorName, { portal, allowed }) => {
  if (!vendorName || allowed.includes(vendorName)) return;

  const [catalogRows] = await getPool().query(
    "SELECT id FROM catalogo_vendedores WHERE nombre = ? AND portal = ? LIMIT 1",
    [vendorName, portal],
  );
  if (catalogRows[0]) return;

  const [userRows] = await getPool().query(
    "SELECT id FROM usuarios WHERE LOWER(nombre_completo) = LOWER(?) AND activo = 1 LIMIT 1",
    [vendorName],
  );
  if (userRows[0]) return;

  throw badRequest(`El vendedor "${vendorName}" no existe en el catálogo`);
};

// Calcula la prima neta: si el front la manda, se respeta; de lo contrario,
// para productos de línea Vida, se deriva como prima_planeada + prima_basica.
const resolvePrimaNeta = (explicit, primaPlaneada, primaBasica) => {
  if (explicit !== null) return explicit;

  const planeada = primaPlaneada ?? 0;
  const basica = primaBasica ?? 0;
  if (planeada > 0 || basica > 0) return planeada + basica;

  return null;
};

export const createGestionRouter = ({
  tableName,
  area,
  allowedRoles,
  bitacoraTable,
  // Columnas propias de una línea (ej. FIA Salud: deducible, fecha_renovacion).
  // Cada entrada: { column, bodyKey, type: "date" | "number" | "string", label,
  // maxLength?, min?, max?, integer? }.
  extraColumns = [],
  // Reglas de orden entre fechas extra: { start, end, message } (bodyKeys).
  dateRules = [],
  // FIA no usa los campos de compat de alianza/agente/ramo/oficial de negocios.
  includeLegacyFields = true,
  // Si es true, el rol operativo (ej. fia_comercial) solo ve sus propias
  // gestiones; gerente/admin ven todas (paridad con Gestión Comercial de ISSA).
  restrictViewByOwner = false,
  // Portal ISSA: prospectos sin producto/compañía hasta cotizar, fecha de
  // prospecto editable y varias cotizaciones (una por compañía) por gestión.
  prospectMode = false,
  // Varias cotizaciones (una por compañía) por gestión, con elección de la
  // compañía ganadora. Va con prospectMode en ISSA; FIA lo activa sin las
  // reglas de prospecto.
  cotizacionesPorCompania = prospectMode,
}) => {
  const router = Router();
  const portal = portalForArea(area);
  const map = (row) => ({
    ...mapVentaGenerales(row),
    ...mapExtraColumns(row, extraColumns),
  });

  const guard = (req, res) => {
    if (!allowedRoles.includes(req.user.role)) {
      sendError(res, 403, "No autorizado");
      return false;
    }
    return true;
  };

  const canView = (user, record) =>
    !restrictViewByOwner || canViewRecord(user, record.ownerUserId);

  // Resuelve el vendedor/propietario.
  // - Elevated (admin/gerente): pueden cambiar propietario Y nombre de vendedor.
  // - personas/daños/roles FIA: pueden elegir el nombre del vendedor del catálogo
  //   pero el propietario siempre es su propio usuario.
  // - Resto: tanto propietario como nombre de vendedor quedan como fallback.
  const resolveOwner = async (req, fallbackOwnerId, fallbackVendorName) => {
    const requestedVendor = optionalText(req.body?.vendedor, "Vendedor", 190);
    const allowed = [fallbackVendorName, req.user.name].filter(Boolean);

    if (ELEVATED_ROLES.includes(req.user.role)) {
      await assertVendorAllowed(requestedVendor, { portal, allowed });
      const resolved = await resolveOwnerFromVendorName(requestedVendor);
      const ownerUserId = req.body?.ownerUserId ?? resolved?.id ?? fallbackOwnerId;
      if (ownerUserId !== fallbackOwnerId) await assertUserExists(ownerUserId);
      const vendorName =
        normalizeText(resolved?.name ?? requestedVendor) || fallbackVendorName;
      return { ownerUserId, vendorName };
    }

    if (CAN_ASSIGN_VENDOR.includes(req.user.role)) {
      // Guardar el nombre elegido del catálogo, pero el propietario sigue siendo
      // el usuario que está creando/editando.
      await assertVendorAllowed(requestedVendor, { portal, allowed });
      return {
        ownerUserId: fallbackOwnerId,
        vendorName: requestedVendor || fallbackVendorName,
      };
    }

    return { ownerUserId: fallbackOwnerId, vendorName: fallbackVendorName };
  };

  // Registra en la bitácora el cambio de status (paridad con el historial de Ventas).
  const logStatusChange = async (registroId, prevStatus, nextStatus, usuarioId) => {
    if (!bitacoraTable || prevStatus === nextStatus) return;

    const [estadoRows] = await getPool().query(
      "SELECT tipo_estado FROM estados_gestion WHERE area = ? AND nombre = ? LIMIT 1",
      [area, nextStatus],
    );
    const tipoEstado = estadoRows[0]?.tipo_estado ?? null;

    await getPool().query(
      `INSERT INTO ${bitacoraTable} (id, registro_id, usuario_id, tipo, contenido, datos_extra, creado_en)
       VALUES (?, ?, ?, 'estado', ?, ?, ?)`,
      [
        randomUUID(),
        registroId,
        usuarioId,
        `Status cambiado: ${prevStatus} → ${nextStatus}`,
        JSON.stringify({ de: prevStatus, a: nextStatus, tipoEstado }),
        toDbDateTime(new Date()),
      ],
    );
  };

  const assertDateRules = (columns) => {
    const byBodyKey = new Map(
      extraColumns.map(({ column, bodyKey }) => [
        bodyKey,
        columns.find(([name]) => name === column)?.[1] ?? null,
      ]),
    );
    for (const { start, end, message } of dateRules) {
      assertDateOrder(byBodyKey.get(start), byBodyKey.get(end), message);
    }
  };

  const findRecord = async (id) => {
    const [rows] = await getPool().query(
      `SELECT * FROM ${tableName} WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? map(rows[0]) : null;
  };

  router.get(
    "/",
    asyncHandler(async (req, res) => {
      if (!guard(req, res)) return;

      const [rows] = await getPool().query(
        `SELECT * FROM ${tableName} ORDER BY fecha_ingreso DESC`,
      );
      res.json(rows.map(map).filter((gestion) => canView(req.user, gestion)));
    }),
  );

  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      if (!guard(req, res)) return;

      const gestion = await findRecord(req.params.id);
      if (!gestion) return res.status(404).json(null);
      if (!canView(req.user, gestion)) {
        return sendError(res, 403, "No autorizado");
      }
      res.json(gestion);
    }),
  );

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      if (!guard(req, res)) return;

      const body = req.body ?? {};
      const asegurado = requireText(body.asegurado, "Asegurado", 190);
      const tipo = requireText(body.tipo, "Tipo", 80);
      const producto = prospectMode
        ? optionalText(body.producto, "Producto", 190) ?? ""
        : requireText(body.producto, "Producto", 190);
      const compania = prospectMode
        ? optionalText(body.compania, "Compañía", 190) ?? ""
        : requireText(body.compania, "Compañía", 190);
      const canal = requireText(body.canal, "Canal", 80);
      const moneda = requireText(body.moneda, "Moneda", 10);
      assertCurrency(moneda);
      const status = requireText(body.status, "Status", 80);
      await assertStatusExists(area, status);

      const { ownerUserId, vendorName } = await resolveOwner(
        req,
        req.user.id,
        req.user.name,
      );

      const id = randomUUID();
      const timestamp = toDbDateTime(new Date());

      const primaPlaneada = parseAmount(body.primaPlaneada, "Prima planeada") ?? 0;
      const primaBasica = parseAmount(body.primaBasica, "Prima básica");
      const primaNeta = resolvePrimaNeta(
        parseAmount(body.primaNeta, "Prima neta"),
        primaPlaneada,
        primaBasica,
      );

      const commercial = await resolveCommercialFields({
        area,
        status,
        body,
        timestamp,
        prospectRules: prospectMode,
      });
      const fechaProspecto = prospectMode
        ? resolveFechaProspecto(body.fechaIngreso, timestamp)
        : timestamp;
      if (prospectMode) {
        assertProspectFields({ automation: commercial.automation, producto, compania });
        assertCommercialDateOrder({
          prospecto: fechaProspecto,
          ingreso: commercial.fechaCotizacion,
          cierre: commercial.fechaCierre,
        });
      }

      const columns = [
        ["id", id],
        ["numero_poliza", optionalText(body.no, "No. de póliza", 120)],
        ["fecha_ingreso", fechaProspecto],
        ["fecha_vigencia", toNullableDbDateTime(body.fechaVigencia)],
        ["fecha_cotizacion", commercial.fechaCotizacion],
        ["fecha_ingreso_compania", commercial.fechaIngresoCompania],
        ["fecha_cierre", commercial.fechaCierre],
        ["resultado_comercial", commercial.resultadoComercial],
        ["motivo_perdida", commercial.motivoPerdida],
        ["motivo_cancelacion", commercial.motivoCancelacion],
        ["asegurado", asegurado],
        ["tipo", tipo],
        ["tipo_gestion", optionalText(body.tipoGestion, "Tipo de gestión", 120)],
        ["producto", producto],
        ...(includeLegacyFields ? [["ramo", optionalText(body.ramo, "Ramo", 190)]] : []),
        ["compania", compania],
        ["estado", status],
        ["moneda", moneda],
        ["suma_asegurada", parseAmount(body.sumaAsegurada, "Suma asegurada") ?? 0],
        ["prima_neta", primaNeta],
        ["prima_planeada", primaPlaneada],
        ["prima_basica", primaBasica],
        ...(includeLegacyFields
          ? LEGACY_TEXT_FIELDS.map(({ column, bodyKey, label, maxLength }) => [
              column,
              optionalText(body[bodyKey], label, maxLength),
            ])
          : []),
        ["canal", canal],
        ["observaciones", optionalText(body.observaciones, "Observaciones", OBSERVACIONES_MAX)],
        ["vendedor_nombre", vendorName],
        ["creado_por_nombre", req.user.name],
        ["usuario_propietario_id", ownerUserId],
        ...extraColumns.map((definition) => [
          definition.column,
          convertExtraValue(definition, body[definition.bodyKey]),
        ]),
        ["creado_en", timestamp],
        ["actualizado_en", timestamp],
      ];
      assertDateRules(columns);

      const columnNames = columns.map(([name]) => name);
      const values = columns.map(([, value]) => value);

      await getPool().query(
        `INSERT INTO ${tableName} (${columnNames.join(", ")}) VALUES (${columnNames.map(() => "?").join(", ")})`,
        values,
      );

      const creada = await findRecord(id);
      await sincronizarCotizacion({ tabla: tableName, record: creada, usuarioId: req.user.id });
      res.status(201).json(creada);
    }),
  );

  router.put(
    "/:id",
    asyncHandler(async (req, res) => {
      if (!guard(req, res)) return;

      const current = await findRecord(req.params.id);
      if (!current) return sendError(res, 404, "Registro no encontrado");
      if (!canManageRecord(req.user, current.ownerUserId)) {
        return sendError(res, 403, "No autorizado");
      }

      const body = req.body ?? {};
      // Campo obligatorio: si viene en el body debe tener valor; si no, se conserva.
      const requiredOrCurrent = (key, label, maxLength) =>
        body[key] !== undefined ? requireText(body[key], label, maxLength) : current[key];
      const optionalOrCurrent = (key, label, maxLength) =>
        body[key] !== undefined ? optionalText(body[key], label, maxLength) : (current[key] ?? null);
      const amountOrCurrent = (key, label) =>
        body[key] !== undefined ? parseAmount(body[key], label) : (current[key] ?? null);

      const moneda = requiredOrCurrent("moneda", "Moneda", 10);
      if (body.moneda !== undefined) assertCurrency(moneda);

      const status = requiredOrCurrent("status", "Status", 80);
      if (status !== current.status) await assertStatusExists(area, status);

      const { ownerUserId, vendorName } = await resolveOwner(
        req,
        current.ownerUserId,
        current.vendedor,
      );

      const primaPlaneada = amountOrCurrent("primaPlaneada", "Prima planeada") ?? 0;
      const primaBasica = amountOrCurrent("primaBasica", "Prima básica");
      const primaNeta = resolvePrimaNeta(
        amountOrCurrent("primaNeta", "Prima neta"),
        primaPlaneada,
        primaBasica,
      );

      const commercial = await resolveCommercialFields({
        area,
        status,
        body,
        current,
        prospectRules: prospectMode,
      });

      let producto = prospectMode
        ? (optionalOrCurrent("producto", "Producto", 190) ?? "")
        : requiredOrCurrent("producto", "Producto", 190);
      let compania = prospectMode
        ? (optionalOrCurrent("compania", "Compañía", 190) ?? "")
        : requiredOrCurrent("compania", "Compañía", 190);
      const fechaProspecto = prospectMode
        ? resolveFechaProspecto(body.fechaIngreso, toDbDateTime(current.fechaIngreso))
        : toDbDateTime(current.fechaIngreso);
      if (cotizacionesPorCompania) {
        // Con una cotización elegida, compañía y producto los define ella.
        const { chosen, total } = await getChosenCotizacion(tableName, current.id);
        if (chosen) {
          compania = chosen.compania;
          producto = chosen.producto ?? producto;
        } else if (prospectMode && total > 0 && current.compania) {
          // ISSA: la compañía se cambia en las cotizaciones, no en la gestión.
          compania = current.compania;
        }
        await assertWinnerChosen({
          tabla: tableName,
          registroId: current.id,
          resultado: commercial.resultadoComercial,
        });
      }
      if (prospectMode) {
        assertProspectFields({ automation: commercial.automation, producto, compania });
        assertCommercialDateOrder({
          prospecto: fechaProspecto,
          ingreso: commercial.fechaCotizacion,
          cierre: commercial.fechaCierre,
        });
      }

      const columns = [
        ["numero_poliza", optionalOrCurrent("no", "No. de póliza", 120)],
        ["fecha_ingreso", fechaProspecto],
        [
          "fecha_vigencia",
          body.fechaVigencia !== undefined
            ? toNullableDbDateTime(body.fechaVigencia)
            : current.fechaVigencia
              ? toDbDateTime(current.fechaVigencia)
              : null,
        ],
        ["fecha_cotizacion", commercial.fechaCotizacion],
        ["fecha_ingreso_compania", commercial.fechaIngresoCompania],
        ["fecha_cierre", commercial.fechaCierre],
        ["resultado_comercial", commercial.resultadoComercial],
        ["motivo_perdida", commercial.motivoPerdida],
        ["motivo_cancelacion", commercial.motivoCancelacion],
        ["asegurado", requiredOrCurrent("asegurado", "Asegurado", 190)],
        ["tipo", requiredOrCurrent("tipo", "Tipo", 80)],
        ["tipo_gestion", optionalOrCurrent("tipoGestion", "Tipo de gestión", 120)],
        ["producto", producto],
        ...(includeLegacyFields ? [["ramo", optionalOrCurrent("ramo", "Ramo", 190)]] : []),
        ["compania", compania],
        ["estado", status],
        ["moneda", moneda],
        ["suma_asegurada", amountOrCurrent("sumaAsegurada", "Suma asegurada") ?? 0],
        ["prima_neta", primaNeta],
        ["prima_planeada", primaPlaneada],
        ["prima_basica", primaBasica],
        ...(includeLegacyFields
          ? LEGACY_TEXT_FIELDS.map(({ column, bodyKey, label, maxLength }) => [
              column,
              optionalOrCurrent(bodyKey, label, maxLength),
            ])
          : []),
        ["canal", requiredOrCurrent("canal", "Canal", 80)],
        ["observaciones", optionalOrCurrent("observaciones", "Observaciones", OBSERVACIONES_MAX)],
        ["vendedor_nombre", vendorName],
        ["usuario_propietario_id", ownerUserId],
        ...extraColumns.map((definition) => [
          definition.column,
          extraUpdateValue(definition, body[definition.bodyKey], current[definition.bodyKey]),
        ]),
        ["actualizado_en", toDbDateTime(new Date())],
      ];
      assertDateRules(columns);

      const setClause = columns.map(([name]) => `${name} = ?`).join(", ");
      const values = columns.map(([, value]) => value);

      await getPool().query(
        `UPDATE ${tableName} SET ${setClause} WHERE id = ?`,
        [...values, req.params.id],
      );

      await logStatusChange(req.params.id, current.status, status, req.user.id);

      const actualizada = await findRecord(req.params.id);
      await sincronizarCotizacion({
        tabla: tableName,
        record: actualizada,
        previo: current,
        usuarioId: req.user.id,
      });
      res.json(actualizada);
    }),
  );

  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      if (!guard(req, res)) return;

      const current = await findRecord(req.params.id);
      if (!current) return sendError(res, 404, "Registro no encontrado");
      if (!canManageRecord(req.user, current.ownerUserId)) {
        return sendError(res, 403, "No autorizado");
      }

      await assertGestionEliminable({
        tabla: tableName,
        registroId: current.id,
        user: req.user,
      });
      await getPool().query(`DELETE FROM ${tableName} WHERE id = ?`, [
        req.params.id,
      ]);
      if (cotizacionesPorCompania) await deleteCotizacionesFor(tableName, req.params.id);
      res.json({ ok: true });
    }),
  );

  if (bitacoraTable) {
    // Leer la bitácora requiere poder ver el registro; escribir en ella,
    // poder gestionarlo (propietario o gerente/admin).
    const getRegistroAndCheckAccess = async (req, res, { write }) => {
      if (!guard(req, res)) return null;

      const registro = await findRecord(req.params.id);
      if (!registro) {
        sendError(res, 404, "Registro no encontrado");
        return null;
      }
      const allowed = write
        ? canManageRecord(req.user, registro.ownerUserId)
        : canView(req.user, registro);
      if (!allowed) {
        sendError(res, 403, "No autorizado");
        return null;
      }
      return registro;
    };

    // GET /:id/bitacora
    router.get(
      "/:id/bitacora",
      asyncHandler(async (req, res) => {
        const registro = await getRegistroAndCheckAccess(req, res, { write: false });
        if (!registro) return;

        const [rows] = await getPool().query(
          `SELECT b.*, u.nombre_completo
           FROM ${bitacoraTable} b
           LEFT JOIN usuarios u ON b.usuario_id = u.id
           WHERE b.registro_id = ?
           ORDER BY b.creado_en DESC`,
          [req.params.id],
        );

        res.json(rows.map(mapBitacoraGestionEntry));
      }),
    );

    // POST /:id/bitacora  (crear actividad)
    router.post(
      "/:id/bitacora",
      asyncHandler(async (req, res) => {
        const registro = await getRegistroAndCheckAccess(req, res, { write: true });
        if (!registro) return;

        const contenido = requireText(req.body?.contenido, "El contenido", OBSERVACIONES_MAX);
        if (!req.body?.fechaInicio) return sendError(res, 400, "Fecha de inicio requerida");
        if (!req.body?.fechaFinAprox) return sendError(res, 400, "Fecha de fin aproximada requerida");

        const fechaInicio = toDbDateTime(req.body.fechaInicio);
        const fechaFinAprox = toDbDateTime(req.body.fechaFinAprox);
        assertDateOrder(
          fechaInicio,
          fechaFinAprox,
          "La fecha de fin no puede ser anterior a la fecha de inicio",
        );

        const entradaId = randomUUID();
        const ahora = toDbDateTime(new Date());

        await getPool().query(
          `INSERT INTO ${bitacoraTable}
             (id, registro_id, usuario_id, tipo, contenido, datos_extra, fecha_inicio, fecha_fin_aprox, finalizada, finalizada_en, creado_en)
           VALUES (?, ?, ?, 'actividad', ?, NULL, ?, ?, 0, NULL, ?)`,
          [entradaId, req.params.id, req.user.id, contenido, fechaInicio, fechaFinAprox, ahora],
        );

        const [newRows] = await getPool().query(
          `SELECT b.*, u.nombre_completo
           FROM ${bitacoraTable} b
           LEFT JOIN usuarios u ON b.usuario_id = u.id
           WHERE b.id = ? LIMIT 1`,
          [entradaId],
        );

        res.status(201).json(mapBitacoraGestionEntry(newRows[0]));
      }),
    );

    // PUT /:id/bitacora/:entradaId/finalizar
    router.put(
      "/:id/bitacora/:entradaId/finalizar",
      asyncHandler(async (req, res) => {
        const registro = await getRegistroAndCheckAccess(req, res, { write: true });
        if (!registro) return;

        const ahora = toDbDateTime(new Date());
        const [result] = await getPool().query(
          `UPDATE ${bitacoraTable}
           SET finalizada = 1, finalizada_en = ?
           WHERE id = ? AND registro_id = ? AND tipo = 'actividad'`,
          [ahora, req.params.entradaId, req.params.id],
        );

        if (result.affectedRows === 0) {
          return sendError(res, 404, "Actividad no encontrada");
        }

        const [rows] = await getPool().query(
          `SELECT b.*, u.nombre_completo
           FROM ${bitacoraTable} b
           LEFT JOIN usuarios u ON b.usuario_id = u.id
           WHERE b.id = ? LIMIT 1`,
          [req.params.entradaId],
        );

        res.json(mapBitacoraGestionEntry(rows[0]));
      }),
    );
  }

  if (cotizacionesPorCompania) {
    attachCotizacionesRoutes(router, {
      tabla: tableName,
      guard: (req, res) => guard(req, res),
      findRecord,
      canView,
    });
  }

  return router;
};
