import { Router } from "express";
import { randomUUID } from "node:crypto";
import { getPool } from "../db.mjs";
import { can, canManageAll, isAdmin } from "../permissions.mjs";
import {
  assertCommercialDateOrder,
  assertDatosPoliza,
  assertCompensationPlan,
  resolveFechaProspecto,
  assertCurrency,
  assertSource,
  assertStatusExists,
  asyncHandler,
  optionalText,
  parseAmount,
  requireText,
  canManageRecord,
  canViewRecord,
  getActiveUserIds,
  insertNotifications,
  mapVenta,
  normalizeText,
  resolveOwnerFromVendorName,
  resolveCommercialFields,
  sanitizeCompensationFields,
  sendError,
  toDbDateTime,
  toNullableDbDateTime,
  upsertClienteDesdeCotizacion,
  mapCotizacion,
} from "../helpers.mjs";
import { pushToUser } from "./sse.mjs";
import {
  assertGestionEliminable,
  assertWinnerChosen,
  attachCotizacionesRoutes,
  deleteCotizacionesFor,
  getChosenCotizacion,
  sincronizarCotizacion,
} from "./cotizaciones-gestion.mjs";

export const ventasRouter = Router();

const VENTAS_AREA = "comercial";
const OBSERVACIONES_MAX = 5000;

// Valida y normaliza los campos editables de una venta. `current` (en PUT)
// aporta el valor cuando el body no manda el campo; un campo obligatorio que
// sí viene en el body debe tener valor.
const parseVentaFields = async (body, current = null) => {
  const required = (key, label, maxLength) =>
    body[key] !== undefined || !current
      ? requireText(body[key], label, maxLength)
      : current[key];
  const optional = (key, label, maxLength) =>
    body[key] !== undefined || !current
      ? optionalText(body[key], label, maxLength) ?? ""
      : current[key] ?? "";
  const amount = (key, label, options) =>
    body[key] !== undefined || !current
      ? parseAmount(body[key], label, options) ?? 0
      : current[key];

  const status = required("status", "Status", 80);
  if (!current || status !== current.status) {
    await assertStatusExists(VENTAS_AREA, status);
  }

  const moneda = required("moneda", "Moneda", 10);
  if (body.moneda !== undefined || !current) assertCurrency(moneda);

  const canal = required("canal", "Canal", 80);
  const alianzaField = (key, label, maxLength) => {
    if (canal !== "Fusiona2") return null;
    if (body[key] !== undefined) return optionalText(body[key], label, maxLength);
    return current?.[key] ?? null;
  };

  return {
    no:
      body.no !== undefined || !current
        ? optionalText(body.no, "No. de póliza", 120) ?? ""
        : current.no,
    asegurado: required("asegurado", "Asegurado", 190),
    tipo: required("tipo", "Tipo", 80),
    // Opcionales en cualquier status. Se guardan como "" porque las columnas
    // son NOT NULL.
    producto: optional("producto", "Producto", 190),
    compania: optional("compania", "Compañía", 190),
    status,
    moneda,
    canal,
    sumaAsegurada: amount("sumaAsegurada", "Suma asegurada"),
    primaNetaAnual: amount("primaNetaAnual", "Prima neta anual"),
    diasProceso: amount("diasProceso", "Días de proceso", { integer: true, max: 100000 }),
    alianza: alianzaField("alianza", "Alianza", 190),
    alianzaOrigen: alianzaField("alianzaOrigen", "Origen de la alianza", 190),
    alianzaUbicacion: alianzaField("alianzaUbicacion", "Ubicación de la alianza", 190),
    alianzaTipo: alianzaField("alianzaTipo", "Tipo de alianza", 40),
    observaciones:
      body.observaciones !== undefined || !current
        ? optionalText(body.observaciones, "Observaciones", OBSERVACIONES_MAX)
        : current.observaciones ?? null,
    // null/"" en el body borra la fecha; ausente la conserva.
    fechaVigencia:
      body.fechaVigencia !== undefined || !current
        ? toNullableDbDateTime(body.fechaVigencia)
        : current.fechaVigencia
          ? toDbDateTime(current.fechaVigencia)
          : null,
  };
};

ventasRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    if (!can(req.user, "ventas")) {
      return sendError(res, 403, "No autorizado");
    }

    const [rows] = await getPool().query(
      "SELECT * FROM ventas ORDER BY fecha_ingreso DESC",
    );

    const ventas = rows
      .map(mapVenta)
      .filter((venta) => canViewRecord(req.user, venta.ownerUserId));

    res.json(ventas);
  }),
);

ventasRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!can(req.user, "ventas")) {
      return sendError(res, 403, "No autorizado");
    }

    const [rows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [req.params.id]);
    const row = rows[0];
    if (!row) {
      return res.status(404).json(null);
    }

    const venta = mapVenta(row);
    if (!canViewRecord(req.user, venta.ownerUserId)) {
      return sendError(res, 403, "No autorizado");
    }

    res.json(venta);
  }),
);

ventasRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!can(req.user, "ventas", "editar")) {
      return sendError(res, 403, "No autorizado");
    }

    const source = req.body?.source;
    const compensation = sanitizeCompensationFields();
    assertSource(source);
    assertCompensationPlan(req.body?.compensationPlan ?? compensation.compensationPlan);

    const resolvedOwner =
      isAdmin(req.user)
        ? await resolveOwnerFromVendorName(req.body?.vendedor)
        : null;
    const ownerUserId =
      isAdmin(req.user)
        ? req.body?.ownerUserId ?? resolvedOwner?.id ?? req.user.id
        : req.user.id;
    const vendorName =
      isAdmin(req.user)
        ? normalizeText(resolvedOwner?.name ?? req.body?.vendedor) || req.user.name
        : req.user.name;
    const fields = await parseVentaFields(req.body ?? {});
    const id = randomUUID();
    const timestamp = toDbDateTime(new Date());
    // Fecha de prospecto (columna fecha_ingreso): hoy por defecto, editable para
    // registrar casos que empezaron en meses anteriores.
    const fechaProspecto = resolveFechaProspecto(req.body?.fechaIngreso, timestamp);
    const status = fields.status;
    const commercial = await resolveCommercialFields({
      area: VENTAS_AREA,
      status,
      body: req.body,
      timestamp,
      prospectRules: true,
    });
    assertDatosPoliza({
      automation: commercial.automation,
      status,
      poliza: fields.no,
      fechaVigencia: fields.fechaVigencia,
    });
    assertCommercialDateOrder({
      prospecto: fechaProspecto,
      ingreso: commercial.fechaCotizacion,
      cierre: commercial.fechaCierre,
    });

    await getPool().query(
      `
      INSERT INTO ventas (
        id,
        numero_poliza,
        fecha_ingreso,
        fecha_vigencia,
        fecha_cotizacion,
        fecha_ingreso_compania,
        fecha_cierre,
        resultado_comercial,
        motivo_perdida,
        motivo_cancelacion,
        dias_proceso,
        asegurado,
        tipo_venta,
        producto,
        compania,
        estado_venta,
        moneda,
        suma_asegurada,
        prima_neta_anual,
        canal,
        alianza,
        alianza_origen,
        alianza_ubicacion,
        alianza_tipo,
        vendedor_nombre,
        usuario_propietario_id,
        observaciones,
        fuente_registro,
        cotizacion_id,
        plan_compensacion,
        prima_basica_compensable,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`,
      [
        id,
        fields.no,
        fechaProspecto,
        fields.fechaVigencia,
        commercial.fechaCotizacion,
        commercial.fechaIngresoCompania,
        commercial.fechaCierre,
        commercial.resultadoComercial,
        commercial.motivoPerdida,
        commercial.motivoCancelacion,
        fields.diasProceso,
        fields.asegurado,
        fields.tipo,
        fields.producto,
        fields.compania,
        status,
        fields.moneda,
        fields.sumaAsegurada,
        fields.primaNetaAnual,
        fields.canal,
        fields.alianza,
        fields.alianzaOrigen,
        fields.alianzaUbicacion,
        fields.alianzaTipo,
        vendorName,
        ownerUserId,
        fields.observaciones,
        source ?? null,
        req.body?.cotizacionId ?? null,
        compensation.compensationPlan,
        compensation.primaBasicaCompensable,
        timestamp,
        timestamp,
      ],
    );

    if (req.body?.cotizacionId) {
      const [quoteRows] = await getPool().query(
        "SELECT * FROM cotizaciones_viaje WHERE id = ? LIMIT 1",
        [req.body.cotizacionId],
      );
      if (quoteRows[0]) {
        await upsertClienteDesdeCotizacion(mapCotizacion(quoteRows[0]), { ventaId: id });
      }
    }

    await insertNotifications(
      [req.user.id],
      {
        type: "venta_nueva",
        title: "Nueva venta registrada",
        message: `${fields.asegurado} - ${fields.producto || "Sin producto"} (${fields.moneda} ${Number(fields.primaNetaAnual ?? 0)})`,
        linkTo: "/ventas",
      },
    );

    const [rows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [id]);
    const creada = mapVenta(rows[0]);
    await sincronizarCotizacion({ tabla: "ventas", record: creada, usuarioId: req.user.id });
    res.status(201).json(creada);
  }),
);

ventasRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [req.params.id]);
    if (!rows[0]) {
      return sendError(res, 404, "Venta no encontrada");
    }

    const currentVenta = mapVenta(rows[0]);
    if (!can(req.user, "ventas", "editar") || !canManageRecord(req.user, currentVenta.ownerUserId)) {
      return sendError(res, 403, "No autorizado");
    }

    const resolvedOwner =
      isAdmin(req.user)
        ? await resolveOwnerFromVendorName(req.body?.vendedor ?? currentVenta.vendedor)
        : null;
    const compensation = sanitizeCompensationFields();
    const nextOwnerId =
      isAdmin(req.user)
        ? req.body?.ownerUserId ?? resolvedOwner?.id ?? currentVenta.ownerUserId
        : currentVenta.ownerUserId;
    const vendorName =
      isAdmin(req.user)
        ? normalizeText(resolvedOwner?.name ?? req.body?.vendedor) || currentVenta.vendedor
        : currentVenta.vendedor;

    const fields = await parseVentaFields(req.body ?? {}, currentVenta);
    // Con una cotización elegida, compañía y producto los define esa
    // cotización (las demás quedaron bloqueadas).
    const { chosen, total } = await getChosenCotizacion("ventas", currentVenta.id);
    if (chosen) {
      fields.compania = chosen.compania;
      fields.producto = chosen.producto ?? fields.producto;
    } else if (total > 0 && currentVenta.compania) {
      // La compañía se cambia en las cotizaciones, no en la gestión.
      fields.compania = currentVenta.compania;
    }
    const fechaProspecto = resolveFechaProspecto(
      req.body?.fechaIngreso,
      toDbDateTime(currentVenta.fechaIngreso),
    );
    const nextStatus = fields.status;
    const commercial = await resolveCommercialFields({
      area: VENTAS_AREA,
      status: nextStatus,
      body: req.body,
      current: currentVenta,
      prospectRules: true,
    });
    assertDatosPoliza({
      automation: commercial.automation,
      status: nextStatus,
      poliza: fields.no,
      fechaVigencia: fields.fechaVigencia,
      current: currentVenta,
    });
    assertCommercialDateOrder({
      prospecto: fechaProspecto,
      ingreso: commercial.fechaCotizacion,
      cierre: commercial.fechaCierre,
    });
    await assertWinnerChosen({
      tabla: "ventas",
      registroId: currentVenta.id,
      resultado: commercial.resultadoComercial,
    });

    await getPool().query(
      `
      UPDATE ventas
      SET
        numero_poliza = ?,
        fecha_ingreso = ?,
        fecha_vigencia = ?,
        fecha_cotizacion = ?,
        fecha_ingreso_compania = ?,
        fecha_cierre = ?,
        resultado_comercial = ?,
        motivo_perdida = ?,
        motivo_cancelacion = ?,
        dias_proceso = ?,
        asegurado = ?,
        tipo_venta = ?,
        producto = ?,
        compania = ?,
        estado_venta = ?,
        moneda = ?,
        suma_asegurada = ?,
        prima_neta_anual = ?,
        canal = ?,
        alianza = ?,
        alianza_origen = ?,
        alianza_ubicacion = ?,
        alianza_tipo = ?,
        vendedor_nombre = ?,
        usuario_propietario_id = ?,
        observaciones = ?,
        fuente_registro = ?,
        cotizacion_id = ?,
        plan_compensacion = ?,
        prima_basica_compensable = ?,
        actualizado_en = ?
      WHERE id = ?
      `,
      [
        fields.no,
        fechaProspecto,
        fields.fechaVigencia,
        commercial.fechaCotizacion,
        commercial.fechaIngresoCompania,
        commercial.fechaCierre,
        commercial.resultadoComercial,
        commercial.motivoPerdida,
        commercial.motivoCancelacion,
        fields.diasProceso,
        fields.asegurado,
        fields.tipo,
        fields.producto,
        fields.compania,
        nextStatus,
        fields.moneda,
        fields.sumaAsegurada,
        fields.primaNetaAnual,
        fields.canal,
        fields.alianza,
        fields.alianzaOrigen,
        fields.alianzaUbicacion,
        fields.alianzaTipo,
        vendorName,
        nextOwnerId,
        fields.observaciones,
        req.body?.source ?? currentVenta.source ?? null,
        req.body?.cotizacionId ?? currentVenta.cotizacionId ?? null,
        compensation.compensationPlan,
        compensation.primaBasicaCompensable,
        toDbDateTime(new Date()),
        req.params.id,
      ],
    );

    // Auto-log y notificaciones cuando cambia el estado de la venta
    const prevStatus = rows[0].estado_venta;
    if (prevStatus !== nextStatus) {
      const [estadoRows] = await getPool().query(
        "SELECT tipo_estado FROM estados_gestion WHERE area = ? AND nombre = ? LIMIT 1",
        [VENTAS_AREA, nextStatus],
      );
      const tipoEstado = estadoRows[0]?.tipo_estado ?? null;

      await getPool().query(
        `INSERT INTO bitacora_ventas (id, venta_id, usuario_id, tipo, contenido, datos_extra, creado_en)
         VALUES (UUID(), ?, ?, 'estado', ?, ?, NOW())`,
        [
          req.params.id,
          req.user.id,
          `Status cambiado: ${prevStatus} → ${nextStatus}`,
          JSON.stringify({ de: prevStatus, a: nextStatus, tipoEstado }),
        ],
      );

      // Notificar a la gerencia (roles que llevan las ventas de todos), sin
      // contar al administrador ni a quien hace el cambio.
      const gerenteIds = await getActiveUserIds(
        (user) =>
          user.id !== req.user.id && !isAdmin(user) && canManageAll(user) && can(user, "ventas"),
      );
      if (gerenteIds.length > 0) {
        const notifTitle = "Cambio de status";
        const notifMessage = `${currentVenta.asegurado} (${vendorName}) → ${nextStatus}`;
        const notifLink = `/ventas?sale=${req.params.id}`;
        const notifCreatedAt = new Date().toISOString();
        const timestamp = toDbDateTime(new Date());

        for (const gerenteId of gerenteIds) {
          const notifId = randomUUID();
          await getPool().query(
            `INSERT INTO notificaciones (id, usuario_id, tipo_notificacion, titulo, mensaje, ruta_destino, leida, creado_en)
             VALUES (?, ?, 'cambio_status', ?, ?, ?, 0, ?)`,
            [notifId, gerenteId, notifTitle, notifMessage, notifLink, timestamp],
          );
          pushToUser(gerenteId, {
            id: notifId,
            type: "cambio_status",
            title: notifTitle,
            message: notifMessage,
            createdAt: notifCreatedAt,
            read: false,
            linkTo: notifLink,
          });
        }
      }
    }

    const [updatedRows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [req.params.id]);
    const actualizada = mapVenta(updatedRows[0]);
    await sincronizarCotizacion({
      tabla: "ventas",
      record: actualizada,
      previo: currentVenta,
      usuarioId: req.user.id,
    });
    res.json(actualizada);
  }),
);

ventasRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [req.params.id]);
    if (!rows[0]) {
      return res.json({ ok: true });
    }

    const venta = mapVenta(rows[0]);
    if (!can(req.user, "ventas", "total") || !canManageRecord(req.user, venta.ownerUserId)) {
      return sendError(res, 403, "No autorizado");
    }

    await assertGestionEliminable({ tabla: "ventas", registroId: venta.id, user: req.user });
    await getPool().query("DELETE FROM ventas WHERE id = ?", [req.params.id]);
    await deleteCotizacionesFor("ventas", req.params.id);
    res.json({ ok: true });
  }),
);

attachCotizacionesRoutes(ventasRouter, {
  tabla: "ventas",
  guard: (req, res, { write }) => {
    if (!can(req.user, "ventas", write ? "editar" : "ver")) {
      sendError(res, 403, "No autorizado");
      return false;
    }
    return true;
  },
  findRecord: async (id) => {
    const [rows] = await getPool().query("SELECT * FROM ventas WHERE id = ? LIMIT 1", [id]);
    return rows[0] ? mapVenta(rows[0]) : null;
  },
  canView: (user, record) => canViewRecord(user, record.ownerUserId),
});
