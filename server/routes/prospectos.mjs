import { Router } from "express";
import { randomUUID } from "node:crypto";
import { STATUS_COTIZANDO_SQL, getPool, withTransaction } from "../db.mjs";
import { can, canManageAll, isAdmin } from "../permissions.mjs";
import {
  assertCommercialDateOrder,
  assertCurrency,
  assertDateOrder,
  assertValidEmail,
  asyncHandler,
  badRequest,
  canManageRecord,
  canViewRecord,
  getActiveUserIds,
  insertNotifications,
  mapBitacoraGestionEntry,
  normalizeEmail,
  normalizeText,
  optionalText,
  parseAmount,
  parseJson,
  requireText,
  resolveFechaProspecto,
  resolveOwnerFromVendorName,
  sendError,
  toDbDateTime,
} from "../helpers.mjs";
import {
  compararContactos,
  prepararContacto,
  telefonoValido,
} from "../prospectos-duplicados.mjs";
import { GESTIONES_ISSA, insertCotizacion } from "./cotizaciones-gestion.mjs";
import { assertVendorAllowed } from "./gestion-factory.mjs";
import { pushToUser } from "./sse.mjs";

// Prospectos del Portal ISSA. Comercial los registra y les da seguimiento; si
// el cliente quiere una línea que Comercial no lleva, lo envía a esa área. Al
// cotizar nace la gestión, enlazada por `prospecto_id`.

export const prospectosRouter = Router();

const TEXTO_MAX = 5000;
const MAX_COINCIDENCIAS = 6;
const MAX_COMPANIAS = 10;

const ESTADOS_CONTACTO = ["Nuevo", "Contactado", "Cita programada", "Presentación realizada"];
const CONVERTIDO = "Convertido";
const PERDIDO = "Perdido";

// `linea`: quién atiende al prospecto. Es la tabla de gestión y, a la vez, el
// módulo del rol. En Comercial ("ventas") lo lleva quien lo registró.
const COMERCIAL = "ventas";
const LINEAS = {
  ventas: { area: "comercial", ruta: (id) => `/ventas?sale=${id}` },
  ventas_vida: { area: "personas", ruta: (id) => `/personas/vida?gestion=${id}` },
  ventas_salud: { area: "personas", ruta: (id) => `/personas/salud?gestion=${id}` },
  ventas_generales: { area: "danos", ruta: (id) => `/danos?gestion=${id}` },
};
const TABLAS = Object.keys(LINEAS);
const nombreLinea = (linea) => GESTIONES_ISSA[linea].linea;

const leerLinea = (valor) => {
  const linea = normalizeText(valor);
  if (!TABLAS.includes(linea)) throw badRequest("Línea inválida");
  return linea;
};

const iso = (value) => (value ? new Date(value).toISOString() : null);

// ── Permisos ────────────────────────────────────────────────────────────────

/** El prospecto se envió a una línea que el usuario trabaja. */
const esDeSuLinea = (user, row) => row.linea !== COMERCIAL && can(user, row.linea, "editar");

/** Seguimiento, datos y conversión: quien lo lleva o el área que lo recibió. */
const puedeAtender = (user, row) =>
  (can(user, "prospectos", "editar") && canManageRecord(user, row.usuario_propietario_id)) ||
  esDeSuLinea(user, row);

const puedeVer = (user, row) =>
  (can(user, "prospectos") && canViewRecord(user, row.usuario_propietario_id)) ||
  esDeSuLinea(user, row);

const puedeEliminar = (user, row) =>
  can(user, "prospectos", "total") && canManageRecord(user, row.usuario_propietario_id);

const tieneAcceso = (user) =>
  can(user, "prospectos") || TABLAS.some((linea) => can(user, linea, "editar"));

prospectosRouter.use((req, res, next) =>
  tieneAcceso(req.user) ? next() : sendError(res, 403, "No autorizado"),
);

// ── Lectura ─────────────────────────────────────────────────────────────────

/** Gestiones nacidas de los prospectos, de las cuatro líneas: Map(id → filas). */
const listarGestiones = async (prospectoIds) => {
  const porProspecto = new Map(prospectoIds.map((id) => [id, []]));
  if (prospectoIds.length === 0) return porProspecto;
  const [rows] = await getPool().query(
    `${TABLAS.map(
      (tabla) => `
      SELECT '${tabla}' AS tabla, id, prospecto_id, producto, compania,
        ${tabla === COMERCIAL ? "estado_venta" : "estado"} AS status,
        resultado_comercial, fecha_cotizacion, usuario_propietario_id
      FROM ${tabla} WHERE prospecto_id IN (?)`,
    ).join(" UNION ALL ")}
     ORDER BY fecha_cotizacion ASC`,
    TABLAS.map(() => prospectoIds),
  );
  for (const row of rows) porProspecto.get(row.prospecto_id)?.push(row);
  return porProspecto;
};

const mapGestion = (user, row) => ({
  id: row.id,
  linea: row.tabla,
  producto: row.producto,
  compania: row.compania,
  status: row.status,
  resultadoComercial: row.resultado_comercial ?? "pendiente",
  fechaCotizacion: iso(row.fecha_cotizacion),
  // Solo se enlaza a quien puede abrirla en su módulo.
  ruta:
    can(user, row.tabla) && canViewRecord(user, row.usuario_propietario_id)
      ? LINEAS[row.tabla].ruta(row.id)
      : null,
});

const mapProspecto = (user, row, gestiones) => ({
  id: row.id,
  nombre: row.nombre,
  telefono: row.telefono,
  correo: row.correo ?? null,
  canal: row.canal,
  productoInteres: row.producto_interes ?? null,
  companiaInteres: normalizeText(parseJson(row.datos_previos, null)?.compania) || null,
  linea: row.linea,
  envioPendiente: Boolean(row.envio_pendiente),
  estado: row.estado,
  motivoPerdida: row.motivo_perdida ?? null,
  fechaIngreso: iso(row.fecha_ingreso),
  fechaConversion: iso(row.fecha_conversion),
  observaciones: row.observaciones ?? null,
  vendedor: row.vendedor_nombre,
  ownerUserId: row.usuario_propietario_id,
  proximaAccion: row.accion_contenido
    ? { contenido: row.accion_contenido, fecha: iso(row.accion_fecha) }
    : null,
  gestiones: gestiones.map((gestion) => mapGestion(user, gestion)),
  puedeAtender: puedeAtender(user, row),
  puedeEliminar: puedeEliminar(user, row) && gestiones.length === 0,
});

// La próxima acción es la actividad abierta del historial que vence primero.
const PROSPECTOS_SQL = `
  SELECT p.*, a.contenido AS accion_contenido, a.fecha_fin_aprox AS accion_fecha
  FROM prospectos p
  LEFT JOIN (
    SELECT registro_id, contenido, fecha_fin_aprox,
      ROW_NUMBER() OVER (PARTITION BY registro_id ORDER BY fecha_fin_aprox ASC, creado_en ASC) AS orden
    FROM bitacora_prospectos
    WHERE tipo = 'actividad' AND finalizada = 0
  ) a ON a.registro_id = p.id AND a.orden = 1`;

const buscar = async (id) => {
  const [rows] = await getPool().query(`${PROSPECTOS_SQL} WHERE p.id = ? LIMIT 1`, [id]);
  return rows[0] ?? null;
};

const leerProspecto = async (user, id) => {
  const [row, gestiones] = await Promise.all([buscar(id), listarGestiones([id])]);
  return mapProspecto(user, row, gestiones.get(id));
};

/** Carga el prospecto y revisa el permiso; responde el error y devuelve null. */
const cargar = async (req, res, permitido) => {
  const row = await buscar(req.params.id);
  if (!row) {
    sendError(res, 404, "Prospecto no encontrado");
    return null;
  }
  if (!permitido(req.user, row)) {
    sendError(res, 403, "No autorizado");
    return null;
  }
  return row;
};

// ── Historial y avisos ──────────────────────────────────────────────────────

const registrar = (executor, { id, usuarioId, tipo = "movimiento", contenido, datos = null }) =>
  executor.query(
    `INSERT INTO bitacora_prospectos
      (id, registro_id, usuario_id, tipo, contenido, datos_extra, creado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      id,
      usuarioId,
      tipo,
      contenido,
      datos ? JSON.stringify(datos) : null,
      toDbDateTime(new Date()),
    ],
  );

const insertarActividad = async (executor, { id, usuarioId, contenido, inicio, fin }) => {
  const entradaId = randomUUID();
  await executor.query(
    `INSERT INTO bitacora_prospectos
      (id, registro_id, usuario_id, tipo, contenido, fecha_inicio, fecha_fin_aprox, creado_en)
     VALUES (?, ?, ?, 'actividad', ?, ?, ?, ?)`,
    [entradaId, id, usuarioId, contenido, inicio, fin, toDbDateTime(new Date())],
  );
  return entradaId;
};

const avisar = async (usuarioIds, { title, message, prospectoId }) => {
  if (usuarioIds.length === 0) return;
  const aviso = { type: "prospecto", title, message, linkTo: `/prospectos?id=${prospectoId}` };
  await insertNotifications(usuarioIds, aviso);
  for (const usuarioId of usuarioIds) {
    pushToUser(usuarioId, {
      ...aviso,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      read: false,
    });
  }
};

/** Avisa a quien lleva el prospecto, si el movimiento lo hizo otra persona. */
const avisarPropietario = (req, row, title, message) =>
  avisar(row.usuario_propietario_id === req.user.id ? [] : [row.usuario_propietario_id], {
    title,
    message,
    prospectoId: row.id,
  });

// ── Duplicados ──────────────────────────────────────────────────────────────

/**
 * Prospectos y asegurados que se parecen al contacto, del más al menos
 * probable. Expone solo nombre, vendedor, línea y estado, porque puede ser de
 * otro vendedor.
 */
const buscarCoincidencias = async (user, contacto, excluirId) => {
  const propio = prepararContacto(contacto);
  const coincidencias = [];

  const [prospectos] = await getPool().query("SELECT * FROM prospectos WHERE id != ?", [
    excluirId ?? "",
  ]);
  for (const row of prospectos) {
    const resultado = compararContactos(propio, prepararContacto(row));
    if (!resultado) continue;
    coincidencias.push({
      ...resultado,
      tipo: "prospecto",
      id: puedeVer(user, row) ? row.id : null,
      nombre: row.nombre,
      vendedor: row.vendedor_nombre,
      linea: row.linea,
      estado: row.estado,
      fecha: iso(row.fecha_ingreso),
    });
  }

  // Las gestiones que nacieron de un prospecto ya salen con él.
  const [asegurados] = await getPool().query(
    TABLAS.map(
      (tabla) => `
      SELECT '${tabla}' AS linea, asegurado, MAX(vendedor_nombre) AS vendedor,
        COUNT(*) AS total, MAX(fecha_ingreso) AS fecha
      FROM ${tabla} WHERE prospecto_id IS NULL GROUP BY asegurado`,
    ).join(" UNION ALL "),
  );
  for (const row of asegurados) {
    const resultado = compararContactos(propio, prepararContacto({ nombre: row.asegurado }));
    if (!resultado) continue;
    const total = Number(row.total);
    coincidencias.push({
      ...resultado,
      tipo: "gestion",
      id: null,
      nombre: row.asegurado,
      vendedor: row.vendedor ?? "",
      linea: row.linea,
      estado: total === 1 ? "1 gestión" : `${total} gestiones`,
      fecha: iso(row.fecha),
    });
  }

  return coincidencias
    .sort(
      (a, b) =>
        Number(b.seguro) - Number(a.seguro) || b.peso - a.peso || b.fecha.localeCompare(a.fecha),
    )
    .slice(0, MAX_COINCIDENCIAS);
};

const revisarDuplicados = async (user, contacto, excluirId = null) => {
  const coincidencias = await buscarCoincidencias(user, contacto, excluirId);
  // Es la misma persona: solo la gerencia puede registrarla otra vez.
  const bloqueado = !canManageAll(user) && coincidencias.some((item) => item.seguro);
  return { coincidencias, bloqueado };
};

/**
 * Detiene el guardado (409) si se parece a otro y no se confirmó. Devuelve
 * null si se detuvo; si no, la nota para el historial ("" sin parecidos).
 */
const pasarDuplicados = async (req, res, contacto, excluirId) => {
  const { coincidencias, bloqueado } = await revisarDuplicados(req.user, contacto, excluirId);
  if (coincidencias.length === 0) return "";
  if (bloqueado || !req.body?.confirmarDuplicado) {
    const [primera] = coincidencias;
    res.status(409).json({
      message: bloqueado
        ? `${primera.nombre} ya está registrado como prospecto y lo lleva ${primera.vendedor}`
        : "Se parece a un registro que ya existe. Revísalo antes de guardar",
      coincidencias,
      bloqueado,
    });
    return null;
  }
  return `Guardado aunque se parece a: ${coincidencias
    .map((item) => `${item.nombre} (${item.motivos.join(", ").toLowerCase()})`)
    .join("; ")}`;
};

// ── Campos ──────────────────────────────────────────────────────────────────

const leerContacto = (body) => {
  const nombre = requireText(body.nombre, "El nombre del prospecto", 190);
  if (!/\p{L}/u.test(nombre)) throw badRequest("Escribe el nombre del prospecto");
  const telefono = requireText(body.telefono, "El teléfono", 80);
  if (!telefonoValido(telefono)) {
    throw badRequest("El teléfono debe tener al menos 8 dígitos. Si hay varios, sepáralos con /");
  }
  const correo = optionalText(normalizeEmail(body.correo), "El correo", 190);
  if (correo) assertValidEmail(correo);
  return { nombre, telefono, correo };
};

const leerDatos = (body) => ({
  canal: requireText(body.canal, "El canal", 80),
  productoInteres: optionalText(body.productoInteres, "El producto de interés", 190),
  observaciones: optionalText(body.observaciones, "Las observaciones", TEXTO_MAX),
});

// La gerencia puede asignar el prospecto a otro vendedor; el resto registra a
// su nombre.
const resolverVendedor = async (req, actual) => {
  const pedido = optionalText(req.body?.vendedor, "El vendedor", 190);
  if (!pedido || pedido === actual.nombre || !canManageAll(req.user)) return actual;
  await assertVendorAllowed(pedido, { portal: "issa", allowed: [] });
  const usuario = await resolveOwnerFromVendorName(pedido);
  return { id: usuario?.id ?? actual.id, nombre: usuario?.name ?? pedido };
};

const diaDe = (fechaDb) => fechaDb.slice(0, 10);
const hoy = () => diaDe(toDbDateTime(new Date()));
const assertNoFutura = (fechaDb, label) => {
  if (diaDe(fechaDb) > hoy()) throw badRequest(`${label} no puede ser futura`);
};

// ── Rutas ───────────────────────────────────────────────────────────────────

prospectosRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const [rows] = await getPool().query(`${PROSPECTOS_SQL} ORDER BY p.fecha_ingreso DESC`);
    const visibles = rows.filter((row) => puedeVer(req.user, row));
    const gestiones = await listarGestiones(visibles.map((row) => row.id));
    res.json(visibles.map((row) => mapProspecto(req.user, row, gestiones.get(row.id))));
  }),
);

// POST para no dejar nombres ni teléfonos en la URL.
prospectosRouter.post(
  "/duplicados",
  asyncHandler(async (req, res) => {
    const { nombre, telefono, correo, excluirId } = req.body ?? {};
    res.json(
      await revisarDuplicados(
        req.user,
        {
          nombre: normalizeText(nombre).slice(0, 190),
          telefono: normalizeText(telefono).slice(0, 80),
          correo: normalizeText(correo).slice(0, 190),
        },
        normalizeText(excluirId) || null,
      ),
    );
  }),
);

prospectosRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeVer);
    if (row) res.json(await leerProspecto(req.user, row.id));
  }),
);

prospectosRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    if (!can(req.user, "prospectos", "editar")) {
      return sendError(res, 403, "Los prospectos los registra Comercial");
    }
    const body = req.body ?? {};
    const contacto = leerContacto(body);
    const datos = leerDatos(body);
    const timestamp = toDbDateTime(new Date());
    const fechaIngreso = resolveFechaProspecto(body.fechaIngreso, timestamp);
    assertNoFutura(fechaIngreso, "La fecha de prospecto");

    const accion = optionalText(body.proximaAccion, "La próxima acción", TEXTO_MAX);
    if (Boolean(accion) !== Boolean(body.proximaAccionFecha)) {
      throw badRequest("La próxima acción necesita descripción y fecha");
    }
    const accionFecha = accion ? toDbDateTime(body.proximaAccionFecha) : null;
    if (accionFecha && diaDe(accionFecha) < hoy()) {
      throw badRequest("La fecha de la próxima acción ya pasó");
    }

    const vendedor = await resolverVendedor(req, { id: req.user.id, nombre: req.user.name });
    const nota = await pasarDuplicados(req, res, contacto);
    if (nota === null) return;

    const id = randomUUID();
    await withTransaction(async (connection) => {
      await connection.query(
        `INSERT INTO prospectos
          (id, nombre, telefono, correo, canal, producto_interes, linea, estado, fecha_ingreso,
           observaciones, vendedor_nombre, usuario_propietario_id, creado_en, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Nuevo', ?, ?, ?, ?, ?, ?)`,
        [
          id,
          contacto.nombre,
          contacto.telefono,
          contacto.correo,
          datos.canal,
          datos.productoInteres,
          COMERCIAL,
          fechaIngreso,
          datos.observaciones,
          vendedor.nombre,
          vendedor.id,
          timestamp,
          timestamp,
        ],
      );
      await registrar(connection, {
        id,
        usuarioId: req.user.id,
        contenido: nota ? `Prospecto registrado. ${nota}` : "Prospecto registrado",
      });
      if (accion) {
        await insertarActividad(connection, {
          id,
          usuarioId: req.user.id,
          contenido: accion,
          inicio: timestamp,
          fin: accionFecha,
        });
      }
    });

    const creado = await leerProspecto(req.user, id);
    await avisarPropietario(
      req,
      { id, usuario_propietario_id: vendedor.id },
      "Prospecto asignado",
      `${contacto.nombre} (${datos.canal})`,
    );
    res.status(201).json(creado);
  }),
);

prospectosRouter.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;

    const body = req.body ?? {};
    const contacto = leerContacto(body);
    const datos = leerDatos(body);
    const fechaActual = toDbDateTime(row.fecha_ingreso);
    const fechaIngreso = resolveFechaProspecto(body.fechaIngreso, fechaActual);
    assertNoFutura(fechaIngreso, "La fecha de prospecto");
    assertCommercialDateOrder({
      prospecto: fechaIngreso,
      ingreso: row.fecha_conversion ? toDbDateTime(row.fecha_conversion) : null,
    });
    const vendedor = await resolverVendedor(req, {
      id: row.usuario_propietario_id,
      nombre: row.vendedor_nombre,
    });

    // Se vuelve a revisar solo si cambió algo que identifica a la persona.
    let nota = "";
    if (["nombre", "telefono", "correo"].some((c) => (contacto[c] ?? "") !== (row[c] ?? ""))) {
      nota = await pasarDuplicados(req, res, contacto, row.id);
      if (nota === null) return;
    }

    await getPool().query(
      `UPDATE prospectos
       SET nombre = ?, telefono = ?, correo = ?, canal = ?, producto_interes = ?, observaciones = ?,
           fecha_ingreso = ?, vendedor_nombre = ?, usuario_propietario_id = ?, actualizado_en = ?
       WHERE id = ?`,
      [
        contacto.nombre,
        contacto.telefono,
        contacto.correo,
        datos.canal,
        datos.productoInteres,
        datos.observaciones,
        fechaIngreso,
        vendedor.nombre,
        vendedor.id,
        toDbDateTime(new Date()),
        row.id,
      ],
    );

    const cambios = [
      ["nombre", row.nombre, contacto.nombre],
      ["teléfono", row.telefono || "sin teléfono", contacto.telefono],
      ["vendedor", row.vendedor_nombre, vendedor.nombre],
    ]
      .filter(([, antes, despues]) => antes !== despues)
      .map(([campo, antes, despues]) => `${campo}: ${antes} → ${despues}`);
    if (cambios.length > 0) {
      await registrar(getPool(), {
        id: row.id,
        usuarioId: req.user.id,
        contenido: [`Datos actualizados. ${cambios.join("; ")}`, nota].filter(Boolean).join(". "),
      });
    }
    if (vendedor.id !== row.usuario_propietario_id) {
      await avisarPropietario(
        req,
        { id: row.id, usuario_propietario_id: vendedor.id },
        "Prospecto asignado",
        `${contacto.nombre} (${datos.canal})`,
      );
    }
    res.json(await leerProspecto(req.user, row.id));
  }),
);

// Avance del contacto, pérdida y reapertura. "Convertido" solo sale al convertir.
prospectosRouter.put(
  "/:id/estado",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;

    const estado = requireText(req.body?.estado, "El estado", 40);
    if (estado !== PERDIDO && !ESTADOS_CONTACTO.includes(estado)) {
      throw badRequest(`Estado inválido: ${estado}`);
    }
    // Si su única gestión se eliminó, vuelve a llevarse como prospecto.
    if (
      row.estado === CONVERTIDO &&
      (await listarGestiones([row.id])).get(row.id).length > 0
    ) {
      throw badRequest("Ya tiene gestiones: su avance se lleva en ellas");
    }
    const motivo =
      estado === PERDIDO
        ? requireText(req.body?.motivoPerdida, "El motivo de pérdida", 190)
        : null;

    if (estado !== row.estado || motivo !== (row.motivo_perdida ?? null)) {
      // Perdido ya no espera respuesta del área que lo recibió; reabierto, sí.
      const pendiente = estado !== PERDIDO && row.linea !== COMERCIAL;
      await getPool().query(
        `UPDATE prospectos
         SET estado = ?, motivo_perdida = ?, envio_pendiente = ?, actualizado_en = ?
         WHERE id = ?`,
        [estado, motivo, pendiente ? 1 : 0, toDbDateTime(new Date()), row.id],
      );
      const texto = motivo ? `${estado} (${motivo})` : estado;
      await registrar(getPool(), {
        id: row.id,
        usuarioId: req.user.id,
        tipo: "estado",
        contenido: `Estado cambiado: ${row.estado} → ${texto}`,
        datos: { de: row.estado, a: texto },
      });
      if (estado === PERDIDO) {
        await avisarPropietario(req, row, "Prospecto perdido", `${row.nombre}: ${motivo}`);
      }
    }
    res.json(await leerProspecto(req.user, row.id));
  }),
);

// Enviar a otra área o devolver a Comercial.
prospectosRouter.put(
  "/:id/linea",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;

    const linea = leerLinea(req.body?.linea);
    const nota = optionalText(req.body?.nota, "La nota", TEXTO_MAX);
    if (row.estado === PERDIDO) throw badRequest("Reabre el prospecto antes de enviarlo");
    if (!telefonoValido(row.telefono)) {
      throw badRequest("Completa el teléfono antes de enviar el prospecto");
    }
    const devuelto = linea === COMERCIAL;
    if (linea === row.linea && (devuelto || row.envio_pendiente)) {
      throw badRequest(`Ya está en ${nombreLinea(linea)}`);
    }

    await getPool().query(
      "UPDATE prospectos SET linea = ?, envio_pendiente = ?, actualizado_en = ? WHERE id = ?",
      [linea, devuelto ? 0 : 1, toDbDateTime(new Date()), row.id],
    );
    const accion = devuelto ? "Devuelto a Comercial" : `Enviado a ${nombreLinea(linea)}`;
    await registrar(getPool(), {
      id: row.id,
      usuarioId: req.user.id,
      contenido: nota ? `${accion}. ${nota}` : accion,
    });

    // Quien lo devuelve deja de verlo: la respuesta se arma igual, con lo que
    // acaba de hacer.
    const actualizado = await leerProspecto(req.user, row.id);
    if (devuelto) {
      const detalle = nota ? `${row.nombre}: ${nota}` : row.nombre;
      await avisarPropietario(req, row, "Prospecto devuelto a Comercial", detalle);
    } else {
      const destinatarios = await getActiveUserIds(
        (user) => user.id !== req.user.id && !isAdmin(user) && can(user, linea, "editar"),
      );
      await avisar(destinatarios, {
        title: `Prospecto para ${nombreLinea(linea)}`,
        message: `${row.nombre}, enviado por ${req.user.name}`,
        prospectoId: row.id,
      });
    }
    res.json(actualizado);
  }),
);

// Datos que se conservan al convertir un prospecto que antes era una gestión.
const COLUMNAS_PREVIAS = [
  "numero_poliza",
  "fecha_vigencia",
  "ramo",
  "tipo_gestion",
  "agente",
  "oficial_negocios",
  "alianza",
  "alianza_origen",
  "alianza_ubicacion",
  "alianza_tipo",
];

const columnasPrevias = (linea, previos) => {
  const columnas = COLUMNAS_PREVIAS.filter((columna) => previos?.[columna]).map((columna) => [
    columna,
    columna === "fecha_vigencia" ? toDbDateTime(previos[columna]) : previos[columna],
  ]);
  // En Gestión Comercial el número de póliza es obligatorio, aunque vacío.
  if (linea === COMERCIAL && !previos?.numero_poliza) columnas.push(["numero_poliza", ""]);
  return columnas;
};

// Abre la gestión en la línea elegida, con una cotización por compañía.
prospectosRouter.post(
  "/:id/convertir",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;

    const body = req.body ?? {};
    const linea = leerLinea(body.linea);
    if (!can(req.user, linea, "editar")) {
      return sendError(
        res,
        403,
        `No puedes abrir gestiones de ${nombreLinea(linea)}: envía el prospecto a esa área`,
      );
    }
    if (row.estado === PERDIDO) throw badRequest("Reabre el prospecto antes de convertirlo");
    if (!telefonoValido(row.telefono)) {
      throw badRequest("Completa el teléfono del prospecto antes de convertirlo");
    }

    const tipo = requireText(body.tipo, "El tipo", 80);
    const producto = requireText(body.producto, "El producto", 190);
    const companias = [];
    for (const valor of Array.isArray(body.companias) ? body.companias : []) {
      const compania = requireText(valor, "La compañía", 190);
      if (!companias.some((otra) => otra.toLowerCase() === compania.toLowerCase())) {
        companias.push(compania);
      }
    }
    if (companias.length === 0) throw badRequest("Elige al menos una compañía");
    if (companias.length > MAX_COMPANIAS) {
      throw badRequest(`Elige como máximo ${MAX_COMPANIAS} compañías`);
    }
    const moneda = requireText(body.moneda ?? "L", "La moneda", 10);
    assertCurrency(moneda);
    const sumaAsegurada = parseAmount(body.sumaAsegurada, "La suma asegurada");

    const timestamp = toDbDateTime(new Date());
    const fechaIngreso = toDbDateTime(row.fecha_ingreso);
    const fechaCotizacion = resolveFechaProspecto(body.fechaCotizacion, timestamp);
    assertNoFutura(fechaCotizacion, "La fecha de cotización");
    assertCommercialDateOrder({ prospecto: fechaIngreso, ingreso: fechaCotizacion });

    const [[cotizando]] = await getPool().query(STATUS_COTIZANDO_SQL, [LINEAS[linea].area]);
    if (!cotizando) {
      throw badRequest(`Falta un status de cotización en Catálogos para ${nombreLinea(linea)}`);
    }

    const gestionId = randomUUID();
    const primera = row.estado !== CONVERTIDO;
    const columnas = [
      ["id", gestionId],
      ["prospecto_id", row.id],
      ["fecha_ingreso", fechaIngreso],
      ["fecha_cotizacion", fechaCotizacion],
      ["resultado_comercial", "pendiente"],
      ["asegurado", row.nombre],
      ["producto", producto],
      ["compania", companias[0]],
      ["moneda", moneda],
      ["suma_asegurada", sumaAsegurada ?? 0],
      ["canal", row.canal],
      ["observaciones", row.observaciones],
      ["vendedor_nombre", row.vendedor_nombre],
      ["creado_en", timestamp],
      ["actualizado_en", timestamp],
      // Son de la gestión que el prospecto fue antes: valen para la primera que
      // abre en esa misma línea.
      ...columnasPrevias(
        linea,
        primera && linea === row.linea ? parseJson(row.datos_previos, null) : null,
      ),
      // En Comercial sigue siendo de su vendedor. En las demás líneas la
      // gestiona quien la abre, y conserva el vendedor que trajo al cliente.
      ...(linea === COMERCIAL
        ? [
            ["usuario_propietario_id", row.usuario_propietario_id],
            ["tipo_venta", tipo],
            ["estado_venta", cotizando.nombre],
            ["fuente_registro", "manual"],
            ["plan_compensacion", "none"],
          ]
        : [
            ["usuario_propietario_id", req.user.id],
            ["creado_por_nombre", req.user.name],
            ["tipo", tipo],
            ["estado", cotizando.nombre],
          ]),
    ];

    await withTransaction(async (connection) => {
      await connection.query(
        `INSERT INTO ${linea} (${columnas.map(([columna]) => columna).join(", ")})
         VALUES (${columnas.map(() => "?").join(", ")})`,
        columnas.map(([, valor]) => valor),
      );
      for (const [indice, compania] of companias.entries()) {
        await insertCotizacion(
          {
            tabla: linea,
            registroId: gestionId,
            compania,
            producto,
            moneda,
            sumaAsegurada,
            fechaCotizacion,
            estado: "Solicitada",
            usuarioId: req.user.id,
            // Un segundo entre ellas: la lista respeta el orden elegido.
            creadoEn: toDbDateTime(new Date(Date.now() + indice * 1000)),
          },
          connection,
        );
      }
      const { bitacora, bitacoraFk } = GESTIONES_ISSA[linea];
      await connection.query(
        `INSERT INTO ${bitacora} (id, ${bitacoraFk}, usuario_id, tipo, contenido, creado_en)
         VALUES (?, ?, ?, 'cotizacion', ?, ?)`,
        [
          randomUUID(),
          gestionId,
          req.user.id,
          `Abierta desde el prospecto. Se cotiza con ${companias.join(", ")}`,
          timestamp,
        ],
      );
      await connection.query(
        `UPDATE prospectos
         SET estado = ?, fecha_conversion = COALESCE(fecha_conversion, ?),
             envio_pendiente = IF(linea = ?, 0, envio_pendiente), actualizado_en = ?
         WHERE id = ?`,
        [CONVERTIDO, fechaCotizacion, linea, timestamp, row.id],
      );
      if (primera) {
        await registrar(connection, {
          id: row.id,
          usuarioId: req.user.id,
          tipo: "estado",
          contenido: `Estado cambiado: ${row.estado} → ${CONVERTIDO}`,
          datos: { de: row.estado, a: CONVERTIDO },
        });
      }
      await registrar(connection, {
        id: row.id,
        usuarioId: req.user.id,
        contenido: `Gestión abierta en ${nombreLinea(linea)}: ${producto}, con ${companias.join(", ")}`,
      });
    });

    await avisarPropietario(
      req,
      row,
      "Tu prospecto ya se está cotizando",
      `${row.nombre}: ${producto} en ${nombreLinea(linea)}`,
    );
    res.status(201).json({
      prospecto: await leerProspecto(req.user, row.id),
      ruta: LINEAS[linea].ruta(gestionId),
    });
  }),
);

prospectosRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeEliminar);
    if (!row) return;
    const gestiones = await listarGestiones([row.id]);
    if (gestiones.get(row.id).length > 0) {
      throw badRequest("Tiene gestiones abiertas a partir de él: no se puede eliminar");
    }
    await getPool().query("DELETE FROM prospectos WHERE id = ?", [row.id]);
    res.json({ ok: true });
  }),
);

// ── Bitácora ────────────────────────────────────────────────────────────────

const ENTRADAS_SQL = `
  SELECT b.*, u.nombre_completo
  FROM bitacora_prospectos b
  LEFT JOIN usuarios u ON b.usuario_id = u.id`;

const leerEntrada = async (entradaId) => {
  const [rows] = await getPool().query(`${ENTRADAS_SQL} WHERE b.id = ? LIMIT 1`, [entradaId]);
  return mapBitacoraGestionEntry(rows[0]);
};

prospectosRouter.get(
  "/:id/bitacora",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeVer);
    if (!row) return;
    const [rows] = await getPool().query(
      `${ENTRADAS_SQL} WHERE b.registro_id = ? ORDER BY b.creado_en DESC`,
      [row.id],
    );
    res.json(rows.map(mapBitacoraGestionEntry));
  }),
);

prospectosRouter.post(
  "/:id/bitacora",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;
    const contenido = requireText(req.body?.contenido, "El contenido", TEXTO_MAX);
    if (!req.body?.fechaInicio) throw badRequest("Fecha de inicio requerida");
    if (!req.body?.fechaFinAprox) throw badRequest("Fecha de fin aproximada requerida");
    const inicio = toDbDateTime(req.body.fechaInicio);
    const fin = toDbDateTime(req.body.fechaFinAprox);
    assertDateOrder(inicio, fin, "La fecha de fin no puede ser anterior a la fecha de inicio");

    const entradaId = await insertarActividad(getPool(), {
      id: row.id,
      usuarioId: req.user.id,
      contenido,
      inicio,
      fin,
    });
    res.status(201).json(await leerEntrada(entradaId));
  }),
);

prospectosRouter.put(
  "/:id/bitacora/:entradaId/finalizar",
  asyncHandler(async (req, res) => {
    const row = await cargar(req, res, puedeAtender);
    if (!row) return;
    const [result] = await getPool().query(
      `UPDATE bitacora_prospectos SET finalizada = 1, finalizada_en = ?
       WHERE id = ? AND registro_id = ? AND tipo = 'actividad'`,
      [toDbDateTime(new Date()), req.params.entradaId, row.id],
    );
    if (result.affectedRows === 0) return sendError(res, 404, "Actividad no encontrada");
    res.json(await leerEntrada(req.params.entradaId));
  }),
);
