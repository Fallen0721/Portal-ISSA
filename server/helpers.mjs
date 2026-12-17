import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { config } from "./config.mjs";
import { getPool } from "./db.mjs";
import {
  can,
  canManageOwnedRecord,
  canViewOwnedRecord,
  isAdmin,
  portals,
} from "./permissions.mjs";

// Error con código HTTP: el manejador global de index.mjs responde con ese
// status y mensaje en vez de un 500 genérico.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);

export const SESSION_DURATION_MS = config.sessionTtlDias * 24 * 60 * 60 * 1000;
export const VALID_RECORD_SOURCES = ["manual", "cotizacion"];
export const VALID_COMPENSATION_PLANS = [
  "none",
  "fusiona2_lempiras_estandar",
  "vida_universal_directa_cruzada_usd",
];

// Contraseñas: scrypt con sal ("s1$<sal>$<hash>"). Los hashes antiguos
// (SHA-256 sin sal) se siguen aceptando y se migran al iniciar sesión.
const SCRYPT_PREFIX = "s1$";

const legacyHash = (password) =>
  createHash("sha256").update(String(password).trim()).digest("hex");

export const hashPassword = (password) => {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(String(password).trim(), salt, 32).toString("hex");
  return `${SCRYPT_PREFIX}${salt}$${key}`;
};

export const isLegacyPasswordHash = (stored) =>
  !String(stored ?? "").startsWith(SCRYPT_PREFIX);

export const verifyPassword = (password, stored) => {
  const value = String(stored ?? "");
  if (!value.startsWith(SCRYPT_PREFIX)) {
    return value.length > 0 && legacyHash(password) === value;
  }

  const [salt, key] = value.slice(SCRYPT_PREFIX.length).split("$");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "hex");
  const actual = scryptSync(String(password).trim(), salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

export const PASSWORD_MIN_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const assertValidEmail = (email) => {
  if (!EMAIL_PATTERN.test(email)) throw badRequest("El correo no es válido");
};

export const assertValidPassword = (password) => {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw badRequest(
      `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres e incluir letras y números`,
    );
  }
};

export const normalizeText = (value) => String(value ?? "").trim();
export const normalizeEmail = (value) => normalizeText(value).toLowerCase();
export const normalizeUsername = (value) => normalizeText(value);
export const booleanToTinyInt = (value) => (value ? 1 : 0);
export const generateUsernameFromName = (value) => {
  const normalized = normalizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const words = normalized
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);

  if (words.length === 0) return "";
  if (words.length === 1) return words[0];

  return `${words[0][0]}${words[1]}`;
};

const pad2 = (value) => String(value).padStart(2, "0");

export const toDbDateTime = (value, fallback = new Date()) => {
  // Treat empty string the same as null/undefined so it doesn't silently fall
  // through to `new Date(value)` which would produce an Invalid Date.
  const normalized = value === "" ? undefined : value;
  // Una fecha sin hora ("2026-10-20", de un <input type="date">) es un día de
  // calendario: new Date() la interpretaría como medianoche UTC, que en UTC-6
  // cae el día anterior. Se fuerza la medianoche local.
  const date =
    normalized == null
      ? fallback
      : typeof normalized === "string" && /^\d{4}-\d{2}-\d{2}$/.test(normalized)
        ? new Date(`${normalized}T00:00:00`)
        : new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    throw badRequest("Fecha inválida");
  }

  // Se usan los componentes de hora LOCAL del servidor, no UTC: mysql2 lee los
  // DATETIME guardados interpretándolos como hora local (timezone "local" por
  // defecto). Usar toISOString() (UTC) aquí desincroniza escritura y lectura y
  // desplaza la fecha guardada (p. ej. a partir de las 6pm en UTC-6 se guarda
  // el día siguiente).
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
};

export const toNullableDbDateTime = (value) => {
  if (!value) return null;
  return toDbDateTime(value);
};

export const dateOnlyToDbDateTime = (value) => {
  if (!value) throw badRequest("Fecha inválida");
  return toDbDateTime(`${value}T00:00:00`);
};

// ── Validación de campos de registro ─────────────────────────────────────────
// Máximo de una columna DECIMAL(15,2).
export const MAX_AMOUNT = 9999999999999.99;

const checkLength = (text, label, maxLength) => {
  if (maxLength && text.length > maxLength) {
    throw badRequest(`${label} no puede superar ${maxLength} caracteres`);
  }
  return text;
};

export const requireText = (value, label, maxLength) => {
  const text = normalizeText(value);
  if (!text) throw badRequest(`${label} es obligatorio`);
  return checkLength(text, label, maxLength);
};

export const optionalText = (value, label, maxLength) => {
  const text = normalizeText(value);
  return text ? checkLength(text, label, maxLength) : null;
};

// Convierte un monto/cantidad del body. Vacío → null (o error si `required`).
export const parseAmount = (
  value,
  label,
  { required = false, min = 0, max = MAX_AMOUNT, integer = false } = {},
) => {
  if (value === undefined || value === null || value === "") {
    if (required) throw badRequest(`${label} es obligatorio`);
    return null;
  }

  const number = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) {
    throw badRequest(`${label} debe ser un número válido`);
  }
  if (integer && !Number.isInteger(number)) {
    throw badRequest(`${label} debe ser un número entero`);
  }
  if (number < min) throw badRequest(`${label} no puede ser menor que ${min}`);
  if (number > max) throw badRequest(`${label} excede el máximo permitido`);
  return number;
};

// Fechas ya convertidas con toDbDateTime ("YYYY-MM-DD HH:mm:ss"): se comparan
// como texto.
export const assertDateOrder = (start, end, message) => {
  if (start && end && end < start) throw badRequest(message);
};

export const VALID_CURRENCIES = ["L", "$"];

export const assertCurrency = (moneda) => {
  if (!VALID_CURRENCIES.includes(moneda)) throw badRequest("Moneda inválida");
};

// Un status nuevo (al crear o al cambiarlo) debe existir y estar activo en el
// catálogo de su área. Un status histórico se conserva mientras no cambie.
export const assertStatusExists = async (area, statusName) => {
  const [rows] = await getPool().query(
    "SELECT id FROM estados_gestion WHERE area = ? AND nombre = ? AND activo = 1 LIMIT 1",
    [area, statusName],
  );
  if (!rows[0]) {
    throw badRequest(`El status "${statusName}" no existe en el catálogo`);
  }
};

export const parseJson = (value, fallback) => {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export const sendError = (res, status, message) =>
  res.status(status).json({ message });

export const asyncHandler = (handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    next(error);
  }
};

// Usuario con los datos de su rol: lo que espera `mapUser`.
export const USER_SQL = `
  SELECT u.*, r.nombre AS rol_nombre, r.alcance AS rol_alcance, r.modulos AS rol_modulos
  FROM usuarios u
  LEFT JOIN roles r ON r.clave = u.rol`;

export const mapUser = (row) => ({
  id: row.id,
  username: row.nombre_usuario,
  name: row.nombre_completo,
  email: row.correo,
  role: row.rol,
  roleName: row.rol_nombre ?? row.rol,
  // Sin rol registrado no hay acceso a ningún módulo.
  scope: row.rol_alcance ?? "propios",
  modules: parseJson(row.rol_modulos, {}),
  portal: row.portal ?? "issa",
  isActive: Boolean(row.activo),
  createdAt: new Date(row.creado_en).toISOString(),
  updatedAt: new Date(row.actualizado_en).toISOString(),
});

export const mapRole = (row) => ({
  key: row.clave,
  name: row.nombre,
  portal: row.portal,
  scope: row.alcance,
  modules: parseJson(row.modulos, {}),
  isSystem: Boolean(row.es_sistema),
  userCount: Number(row.usuarios ?? 0),
});

export const mapVenta = (row) => ({
  id: row.id,
  no: row.numero_poliza,
  fechaIngreso: new Date(row.fecha_ingreso).toISOString(),
  fechaVigencia: row.fecha_vigencia
    ? new Date(row.fecha_vigencia).toISOString()
    : null,
  diasProceso: row.dias_proceso,
  asegurado: row.asegurado,
  tipo: row.tipo_venta,
  producto: row.producto,
  compania: row.compania,
  status: row.estado_venta,
  moneda: row.moneda,
  sumaAsegurada: Number(row.suma_asegurada ?? 0),
  primaNetaAnual: Number(row.prima_neta_anual ?? 0),
  canal: row.canal,
  alianza: row.alianza ?? undefined,
  alianzaOrigen: row.alianza_origen ?? null,
  alianzaUbicacion: row.alianza_ubicacion ?? null,
  alianzaTipo: row.alianza_tipo ?? null,
  vendedor: row.vendedor_nombre,
  ownerUserId: row.usuario_propietario_id,
  fechaCierre: row.fecha_cierre ? new Date(row.fecha_cierre).toISOString() : null,
  fechaCotizacion: row.fecha_cotizacion ? new Date(row.fecha_cotizacion).toISOString() : null,
  fechaIngresoCompania: row.fecha_ingreso_compania ? new Date(row.fecha_ingreso_compania).toISOString() : null,
  resultadoComercial: row.resultado_comercial ?? "pendiente",
  motivoPerdida: row.motivo_perdida ?? null,
  motivoCancelacion: row.motivo_cancelacion ?? null,
  observaciones: row.observaciones ?? undefined,
  prospectoId: row.prospecto_id ?? null,
  source: row.fuente_registro ?? undefined,
  cotizacionId: row.cotizacion_id ?? undefined,
  compensationPlan: row.plan_compensacion ?? "none",
  primaBasicaCompensable: row.prima_basica_compensable,
});

export const mapPermiso = (row) => ({
  id: row.id,
  empleado: row.empleado,
  departamento: row.departamento ?? undefined,
  tipo: row.tipo_solicitud,
  fechaInicio: new Date(row.fecha_inicio).toISOString(),
  fechaFin: new Date(row.fecha_fin).toISOString(),
  dias: row.dias,
  motivo: row.motivo,
  status: row.estado_solicitud,
  observaciones: row.observaciones ?? undefined,
  creadoEn: new Date(row.creado_en).toISOString(),
  ownerUserId: row.usuario_propietario_id ?? undefined,
});

export const mapCotizacion = (row) => ({
  id: row.id,
  ownerUserId: row.usuario_propietario_id,
  status: row.estado_cotizacion,
  formData: parseJson(row.datos_formulario, {}),
  selectedPlanId: row.plan_seleccionado,
  quotes: parseJson(row.cotizaciones_generadas, []),
  recommendedQuoteId: row.cotizacion_recomendada_id ?? undefined,
  createdAt: new Date(row.creado_en).toISOString(),
  updatedAt: new Date(row.actualizado_en).toISOString(),
  convertedVentaId:
    row.venta_convertida_id ?? row.prospecto_convertido_id ?? undefined,
});

const mapGestionRow = (row) => ({
  id: row.id,
  no: row.numero_poliza ?? null,
  fechaIngreso: new Date(row.fecha_ingreso).toISOString(),
  fechaVigencia: row.fecha_vigencia ? new Date(row.fecha_vigencia).toISOString() : null,
  fechaCierre: row.fecha_cierre ? new Date(row.fecha_cierre).toISOString() : null,
  fechaCotizacion: row.fecha_cotizacion ? new Date(row.fecha_cotizacion).toISOString() : null,
  fechaIngresoCompania: row.fecha_ingreso_compania ? new Date(row.fecha_ingreso_compania).toISOString() : null,
  resultadoComercial: row.resultado_comercial ?? "pendiente",
  motivoPerdida: row.motivo_perdida ?? null,
  motivoCancelacion: row.motivo_cancelacion ?? null,
  asegurado: row.asegurado,
  tipo: row.tipo,
  tipoGestion: row.tipo_gestion ?? undefined,
  producto: row.producto,
  ramo: row.ramo ?? undefined,
  compania: row.compania,
  status: row.estado,
  moneda: row.moneda,
  sumaAsegurada: Number(row.suma_asegurada ?? 0),
  primaNeta: row.prima_neta != null ? Number(row.prima_neta) : null,
  primaPlaneada: row.prima_planeada != null ? Number(row.prima_planeada) : 0,
  primaBasica: row.prima_basica != null ? Number(row.prima_basica) : null,
  creadoPor: row.creado_por_nombre,
  vendedor: row.vendedor_nombre ?? row.creado_por_nombre,
  agente: row.agente ?? null,
  alianza: row.alianza ?? null,
  alianzaOrigen: row.alianza_origen ?? null,
  alianzaUbicacion: row.alianza_ubicacion ?? null,
  alianzaTipo: row.alianza_tipo ?? null,
  oficialNegocios: row.oficial_negocios ?? undefined,
  canal: row.canal,
  ownerUserId: row.usuario_propietario_id,
  observaciones: row.observaciones ?? undefined,
  prospectoId: row.prospecto_id ?? null,
});

export const mapVentaVida = mapGestionRow;
export const mapVentaSalud = mapGestionRow;
export const mapVentaGenerales = mapGestionRow;

// Bitácora genérica de gestión (Riesgos Generales, Vida, Salud). Análoga a la
// bitácora de ventas pero referenciando el registro por `registroId` en vez
// de `ventaId`, porque cada área tiene su propia tabla de gestión.
export const mapBitacoraGestionEntry = (row) => ({
  id: row.id,
  registroId: row.registro_id,
  usuarioId: row.usuario_id ?? null,
  nombreUsuario: row.nombre_completo ?? null,
  tipo: row.tipo,
  contenido: row.contenido,
  datosExtra: row.datos_extra ?? null,
  fechaInicio: row.fecha_inicio ? new Date(row.fecha_inicio).toISOString() : null,
  fechaFinAprox: row.fecha_fin_aprox ? new Date(row.fecha_fin_aprox).toISOString() : null,
  finalizada: Boolean(row.finalizada),
  finalizadaEn: row.finalizada_en ? new Date(row.finalizada_en).toISOString() : null,
  creadoEn: new Date(row.creado_en).toISOString(),
});

export const mapMeta = (row) => ({
  id: row.id,
  vendedorId: row.vendedor_id,
  mes: row.mes,
  año: row.anio,
  tipo: row.tipo_meta,
  manualPercentage:
    row.porcentaje_manual === null ? null : Number(row.porcentaje_manual),
  manualValue: row.valor_manual === null ? null : Number(row.valor_manual),
});

export const mapStatusGestion = (row) => ({
  id: row.id,
  tipo: row.tipo_estado,
  area: row.area ?? "comercial",
  etapa: row.etapa ?? null,
  resultado: row.resultado ?? "pendiente",
  marcaCotizacion: Boolean(row.marca_cotizacion),
  marcaIngresoCompania: Boolean(row.marca_ingreso_compania),
  esCierre: Boolean(row.es_cierre),
  nombre: row.nombre,
  createdAt: new Date(row.creado_en).toISOString(),
  updatedAt: new Date(row.actualizado_en).toISOString(),
});

// Normaliza y valida el listado de áreas recibido desde el frontend para un
// catálogo con dimensión de línea (Productos, Compañías). Acepta `areas`
// (string[]) o, para compatibilidad, `area` (string CSV). Devuelve una cadena
// CSV lista para guardar en BD (ej. "vida,salud"), o `fallbackArea` si no se
// recibió ninguna área válida.
export const resolveAreas = (body, validAreas, fallbackArea) => {
  let list = [];
  if (Array.isArray(body?.areas)) {
    list = body.areas;
  } else if (typeof body?.area === "string" && body.area) {
    list = body.area.split(",").map((a) => a.trim());
  }
  const valid = list.map((a) => normalizeText(a)).filter((a) => validAreas.includes(a));
  return valid.length ? valid.join(",") : fallbackArea;
};

export const mapCatalogItem = (row) => ({
  id: row.id,
  nombre: row.nombre,
  // Portal al que pertenece el ítem (catálogos sin `area`: canal, tipo gestión,
  // vendedores, ramos). Los que usan `area` no traen esta columna.
  portal: row.portal ?? "issa",
  // Almacenado como CSV ("vida,salud"); se expone como array al frontend.
  areas: row.area
    ? row.area.split(",").map((a) => a.trim()).filter(Boolean)
    : [],
  // Solo aplica a Productos (Plan): compañía específica a la que pertenece,
  // o null si es un plan genérico (visible sin importar la compañía elegida).
  compania: row.compania ?? null,
  createdAt: new Date(row.creado_en).toISOString(),
});

export const mapNotification = (row) => ({
  id: row.id,
  type: row.tipo_notificacion,
  title: row.titulo,
  message: row.mensaje,
  createdAt: new Date(row.creado_en).toISOString(),
  read: Boolean(row.leida),
  linkTo: row.ruta_destino ?? undefined,
});

export const mapVehicleRate = (row) => ({
  id: row.id,
  companyId: row.compania_id,
  mode: row.modalidad,
  vehicleType: row.tipo_vehiculo,
  origin: row.origen ?? null,
  insuredValueMin:
    row.suma_asegurada_min === null ? null : Number(row.suma_asegurada_min),
  insuredValueMax:
    row.suma_asegurada_max === null ? null : Number(row.suma_asegurada_max),
  rate: Number(row.tasa),
  createdAt: new Date(row.creado_en).toISOString(),
  updatedAt: new Date(row.actualizado_en).toISOString(),
});

export const mapVehicleQuoteHistory = (row) => ({
  id: row.id,
  ownerUserId: row.usuario_propietario_id,
  createdByName: row.nombre_usuario_generador,
  createdByEmail: row.correo_usuario_generador,
  customerName: row.nombre_asegurado,
  mode: row.modalidad,
  vehicles: parseJson(row.vehiculos_json, []),
  quotes: parseJson(row.cotizaciones_json, []),
  totalInsuredValue: Number(row.valor_asegurado_total ?? 0),
  createdAt: new Date(row.creado_en).toISOString(),
});

export const sanitizeCompensationFields = () => ({
  compensationPlan: "none",
  primaBasicaCompensable: null,
});

export const assertPortal = (portal) => {
  if (!portals.includes(portal)) {
    throw badRequest("Portal inválido");
  }
};

// Portal efectivo para operar catálogos: el que venga en query/body si es válido,
// si no el del usuario (el admin, global, cae en 'issa' salvo que lo especifique).
export const resolveCatalogPortal = (req) => {
  const requested = normalizeText(req.query?.portal || req.body?.portal);
  if (portals.includes(requested)) return requested;
  return isAdmin(req.user) ? "issa" : req.user.portal;
};

// Portal de un área de catálogo/status: "fia", "fia_viaje", "fia_salud,..." →
// fia; cualquier otra → issa.
export const portalForArea = (area) =>
  String(area ?? "")
    .split(",")
    .some((item) => item.trim().startsWith("fia"))
    ? "fia"
    : "issa";

// Solo el administrador maneja catálogos de ambos portales; el resto,
// únicamente los de su portal.
export const assertCatalogPortal = (user, portal) => {
  if (!isAdmin(user) && user.portal !== portal) {
    throw new HttpError(403, "No autorizado para administrar catálogos de otro portal");
  }
};

// Catálogos con varias áreas (CSV): cada área debe ser del portal permitido.
// Sin áreas, el ítem es global de ISSA.
export const assertCatalogAreas = (user, areaCsv) => {
  const areas = String(areaCsv ?? "").split(",").map((area) => area.trim()).filter(Boolean);
  if (areas.length === 0) return assertCatalogPortal(user, "issa");
  for (const area of areas) {
    assertCatalogPortal(user, portalForArea(area));
  }
};

export const assertSource = (source) => {
  if (source && !VALID_RECORD_SOURCES.includes(source)) {
    throw badRequest("Fuente inválida");
  }
};

export const assertCompensationPlan = (plan) => {
  if (plan && !VALID_COMPENSATION_PLANS.includes(plan)) {
    throw badRequest("Plan de compensación inválido");
  }
};

export const createSession = async (usuarioId) => {
  const sessionId = randomUUID();
  const creadoEn = new Date();
  const expiraEn = new Date(creadoEn.getTime() + SESSION_DURATION_MS);

  await getPool().query(
    `
    INSERT INTO sesiones (id, usuario_id, creado_en, expira_en)
    VALUES (?, ?, ?, ?)
    `,
    [
      sessionId,
      usuarioId,
      toDbDateTime(creadoEn),
      toDbDateTime(expiraEn),
    ],
  );

  return { sessionId, expiraEn };
};

export const setSessionCookie = (res, sessionId, expiraEn) => {
  res.cookie(config.sessionCookieName, sessionId, {
    httpOnly: true,
    sameSite: config.sessionCookieSameSite,
    secure: config.sessionCookieSecure,
    expires: expiraEn,
    path: "/",
    ...(config.sessionCookieDomain
      ? { domain: config.sessionCookieDomain }
      : {}),
  });
};

export const clearSessionCookie = (res) => {
  res.clearCookie(config.sessionCookieName, {
    httpOnly: true,
    sameSite: config.sessionCookieSameSite,
    secure: config.sessionCookieSecure,
    path: "/",
    ...(config.sessionCookieDomain
      ? { domain: config.sessionCookieDomain }
      : {}),
  });
};

export const getCurrentUserFromRequest = async (req) => {
  const sessionId = req.cookies?.[config.sessionCookieName];
  if (!sessionId) return null;

  const [rows] = await getPool().query(
    `
    ${USER_SQL}
    INNER JOIN sesiones s ON s.usuario_id = u.id
    WHERE s.id = ? AND s.expira_en > NOW()
    LIMIT 1
    `,
    [sessionId],
  );

  const row = rows[0];
  if (!row || !row.activo) {
    return null;
  }

  return mapUser(row);
};

export const requireAuth = asyncHandler(async (req, res, next) => {
  const user = await getCurrentUserFromRequest(req);
  if (!user) {
    clearSessionCookie(res);
    return sendError(res, 401, "Se requiere iniciar sesión");
  }

  req.user = user;
  next();
});

/** Deja pasar solo al administrador. */
export const requireAdmin = (req, res, next) =>
  isAdmin(req.user) ? next() : sendError(res, 403, "No autorizado");

/** Exige al menos `nivel` en un módulo del rol. */
export const requireModule = (modulo, nivel = "ver") => (req, res, next) =>
  can(req.user, modulo, nivel) ? next() : sendError(res, 403, "No autorizado");

export const canManageRecord = canManageOwnedRecord;
export const canViewRecord = canViewOwnedRecord;

export const buildUserSearchClause = (search) => {
  if (!search) {
    return { sql: "", params: [] };
  }

  const query = `%${search.trim().toLowerCase()}%`;
  return {
    sql: `
      WHERE
        LOWER(u.nombre_completo) LIKE ? OR
        LOWER(u.correo) LIKE ? OR
        LOWER(u.nombre_usuario) LIKE ? OR
        LOWER(r.nombre) LIKE ?
    `,
    params: [query, query, query, query],
  };
};

export const getUserById = async (id, executor = getPool()) => {
  const [rows] = await executor.query(`${USER_SQL} WHERE u.id = ? LIMIT 1`, [id]);
  return rows[0] ? mapUser(rows[0]) : null;
};

// Indica si un status (por área + nombre) está marcado como de cierre, para
// auto-llenar la fecha de cierre cuando la gestión llega a ese estado.
export const isClosingStatus = async (area, statusName, executor = getPool()) => {
  const nombre = normalizeText(statusName);
  if (!nombre) return false;

  const [rows] = await executor.query(
    "SELECT es_cierre FROM estados_gestion WHERE area = ? AND nombre = ? LIMIT 1",
    [area, nombre],
  );

  return Boolean(rows[0]?.es_cierre);
};

export const getStatusAutomation = async (
  area,
  statusName,
  executor = getPool(),
) => {
  const nombre = normalizeText(statusName);
  if (!nombre) {
    return {
      resultado: "pendiente",
      marcaCotizacion: false,
      marcaIngresoCompania: false,
      esCierre: false,
    };
  }

  const [rows] = await executor.query(
    `SELECT etapa, resultado, marca_cotizacion, marca_ingreso_compania, es_cierre
     FROM estados_gestion WHERE area = ? AND nombre = ? LIMIT 1`,
    [area, nombre],
  );
  const row = rows[0];
  return {
    found: Boolean(row),
    etapa: row?.etapa ?? null,
    resultado: row?.resultado ?? "pendiente",
    marcaCotizacion: Boolean(row?.marca_cotizacion),
    marcaIngresoCompania: Boolean(row?.marca_ingreso_compania),
    esCierre: Boolean(row?.es_cierre),
  };
};

export const resolveCommercialFields = async ({
  area,
  status,
  body,
  current = {},
  timestamp = toDbDateTime(new Date()),
  // Portal ISSA: los prospectos viven en su propio módulo, así que toda
  // gestión está al menos en cotización y su fecha (columna fecha_cotizacion)
  // no puede quedar vacía.
  prospectRules = false,
}) => {
  const automation = await getStatusAutomation(area, status);
  const advancesToGestion =
    automation.marcaCotizacion &&
    (!prospectRules || ["pendiente", "ganada"].includes(automation.resultado));
  let fechaCotizacion =
    body?.fechaCotizacion !== undefined
      ? toNullableDbDateTime(body.fechaCotizacion)
      : current.fechaCotizacion
        ? toDbDateTime(current.fechaCotizacion)
        : advancesToGestion
          ? timestamp
          : null;
  if (prospectRules && !fechaCotizacion) {
    fechaCotizacion = current.fechaCotizacion
      ? toDbDateTime(current.fechaCotizacion)
      : timestamp;
  }
  const fechaIngresoCompania =
    body?.fechaIngresoCompania !== undefined
      ? toNullableDbDateTime(body.fechaIngresoCompania)
      : current.fechaIngresoCompania
        ? toDbDateTime(current.fechaIngresoCompania)
        : automation.marcaIngresoCompania
          ? timestamp
          : null;
  let fechaCierre =
    body?.fechaCierre !== undefined
      ? toNullableDbDateTime(body.fechaCierre)
      : current.fechaCierre
        ? toDbDateTime(current.fechaCierre)
        : automation.esCierre
          ? timestamp
          : null;
  let fechaIngresoCompaniaFinal = fechaIngresoCompania;
  if (prospectRules && automation.found) {
    // El formulario manda las fechas vacías cuando el usuario no las toca: un
    // status de cierre debe registrar su fecha igual (si no, la venta no
    // cuenta en el mes en que se cerró). Al volver a un status abierto, la
    // fecha de cierre deja de aplicar.
    if (automation.esCierre && !fechaCierre) {
      fechaCierre = current.fechaCierre ? toDbDateTime(current.fechaCierre) : timestamp;
    }
    if (!automation.esCierre) fechaCierre = null;
    if (automation.marcaIngresoCompania && advancesToGestion && !fechaIngresoCompaniaFinal) {
      fechaIngresoCompaniaFinal = current.fechaIngresoCompania
        ? toDbDateTime(current.fechaIngresoCompania)
        : timestamp;
    }
  }

  // Si el status ya no está en el catálogo (renombrado o eliminado), se
  // conserva el resultado que tenía el registro en vez de volverlo "pendiente".
  const resultadoComercial =
    !automation.found && current.resultadoComercial
      ? current.resultadoComercial
      : automation.resultado;
  const motivoPerdida =
    resultadoComercial === "perdida"
      ? normalizeText(body?.motivoPerdida ?? current.motivoPerdida) || null
      : null;
  const motivoCancelacion =
    resultadoComercial === "cancelada"
      ? normalizeText(body?.motivoCancelacion ?? current.motivoCancelacion) || null
      : null;

  if (resultadoComercial === "perdida" && !motivoPerdida) {
    throw badRequest("El motivo de pérdida es obligatorio");
  }
  if (resultadoComercial === "cancelada" && !motivoCancelacion) {
    throw badRequest("El motivo de cancelación es obligatorio");
  }
  if (motivoPerdida && motivoPerdida.length > 190) {
    throw badRequest("El motivo de pérdida no puede superar 190 caracteres");
  }
  if (motivoCancelacion && motivoCancelacion.length > 190) {
    throw badRequest("El motivo de cancelación no puede superar 190 caracteres");
  }

  return {
    fechaCotizacion,
    fechaIngresoCompania: fechaIngresoCompaniaFinal,
    fechaCierre,
    resultadoComercial,
    motivoPerdida,
    motivoCancelacion,
    automation,
  };
};

// Portal ISSA: producto y compañía se exigen desde la etapa de cotización
// (salvo que el caso se pierda o cancele).
export const assertProspectFields = ({ automation, producto, compania }) => {
  const requiresData =
    automation.marcaCotizacion &&
    ["pendiente", "ganada"].includes(automation.resultado);
  if (!requiresData) return;
  if (!normalizeText(producto)) {
    throw badRequest("El producto es obligatorio a partir de la etapa de cotización");
  }
  if (!normalizeText(compania)) {
    throw badRequest("La compañía es obligatoria a partir de la etapa de cotización");
  }
};

// Una venta con la póliza ya emitida (ver requierePoliza en
// src/utils/commercialWorkflow.ts). "Pago recibido" también cuenta como ganada,
// pero ahí la compañía todavía no emite.
const requierePoliza = ({ resultado, esCierre, etapa }, status) =>
  resultado === "ganada" &&
  !/pago/i.test(`${etapa ?? ""} ${status}`) &&
  (esCierre || /emisi|final/i.test(etapa ?? ""));

// Portal ISSA: no se cierra una venta sin número de póliza ni vigencia. Las que
// ya estaban cerradas sin esos datos se pueden seguir editando; lo que no se
// puede es borrárselos a una que los tiene.
export const assertDatosPoliza = ({ automation, status, poliza, fechaVigencia, current = null }) => {
  if (!requierePoliza(automation, status)) return;
  const entra = !current || current.status !== status;
  const faltan = [
    !normalizeText(poliza) && (entra || normalizeText(current.no)) && "el número de póliza",
    !fechaVigencia && (entra || current.fechaVigencia) && "la fecha de vigencia",
  ].filter(Boolean);
  if (faltan.length > 0) {
    throw badRequest(`Para el status "${status}" falta ${faltan.join(" y ")}`);
  }
};

// Fecha de prospecto (columna fecha_ingreso) editable. El formulario siempre
// manda el día ("YYYY-MM-DD"); si es el mismo día del valor actual se conserva
// la hora original para no alterar el orden de los registros.
export const resolveFechaProspecto = (bodyValue, fallbackDbValue) => {
  if (!bodyValue) return fallbackDbValue;
  const next = toDbDateTime(bodyValue);
  return next.slice(0, 10) === String(fallbackDbValue).slice(0, 10) ? fallbackDbValue : next;
};

// Orden de las tres fechas del caso, comparadas por día:
// prospecto ≤ ingreso (paso a gestión) ≤ cierre.
const dayKey = (value) => (value ? String(value).slice(0, 10) : null);
export const assertCommercialDateOrder = ({ prospecto, ingreso, cierre }) => {
  const p = dayKey(prospecto);
  const i = dayKey(ingreso);
  const c = dayKey(cierre);
  if (p && i && i < p) {
    throw badRequest("La fecha de cotización no puede ser anterior a la fecha de prospecto");
  }
  if (c && (i ?? p) && c < (i ?? p)) {
    throw badRequest(
      i
        ? "La fecha de cierre no puede ser anterior a la fecha de cotización"
        : "La fecha de cierre no puede ser anterior a la fecha de prospecto",
    );
  }
};

export const resolveOwnerFromVendorName = async (vendedor) => {
  const nombre = normalizeText(vendedor);
  if (!nombre) return null;

  const [rows] = await getPool().query(
    "SELECT * FROM usuarios WHERE LOWER(nombre_completo) = LOWER(?) LIMIT 1",
    [nombre],
  );

  return rows[0] ? mapUser(rows[0]) : null;
};

/** Ids de los usuarios activos que cumplen una condición sobre su rol. */
export const getActiveUserIds = async (matches) => {
  const [rows] = await getPool().query(`${USER_SQL} WHERE u.activo = 1`);
  return rows.map(mapUser).filter(matches).map((user) => user.id);
};

export const insertNotifications = async (
  usuarioIds,
  notification,
  executor = getPool(),
) => {
  if (!usuarioIds.length) return;

  const timestamp = toDbDateTime(new Date());
  for (const usuarioId of usuarioIds) {
    await executor.query(
      `
      INSERT INTO notificaciones (
        id,
        usuario_id,
        tipo_notificacion,
        titulo,
        mensaje,
        ruta_destino,
        leida,
        creado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        randomUUID(),
        usuarioId,
        notification.type,
        notification.title,
        notification.message,
        notification.linkTo ?? null,
        0,
        timestamp,
      ],
    );
  }
};

export const upsertClienteDesdeCotizacion = async (
  cotizacion,
  extra = {},
  executor = getPool(),
) => {
  const correo = normalizeEmail(cotizacion.formData?.email);
  if (!correo) return null;

  const telefono = normalizeText(cotizacion.formData?.phone);
  const nombre = normalizeText(cotizacion.formData?.fullName);
  const ultimaActividadEn = toDbDateTime(new Date());
  const [existingRows] = await executor.query(
    "SELECT * FROM clientes WHERE correo = ? LIMIT 1",
    [correo],
  );

  const clienteId = existingRows[0]?.id ?? randomUUID();

  if (existingRows[0]) {
    await executor.query(
      `
      UPDATE clientes
      SET telefono = ?, nombre = ?, ultima_actividad_en = ?
      WHERE id = ?
      `,
      [telefono, nombre, ultimaActividadEn, clienteId],
    );
  } else {
    await executor.query(
      `
      INSERT INTO clientes (
        id,
        correo,
        telefono,
        nombre,
        ultima_actividad_en
      ) VALUES (?, ?, ?, ?, ?)
      `,
      [clienteId, correo, telefono, nombre, ultimaActividadEn],
    );
  }

  await executor.query(
    `
    INSERT IGNORE INTO cliente_cotizaciones (cliente_id, cotizacion_id)
    VALUES (?, ?)
    `,
    [clienteId, cotizacion.id],
  );

  if (extra.ventaId) {
    await executor.query(
      `
      INSERT IGNORE INTO cliente_ventas (cliente_id, venta_id)
      VALUES (?, ?)
      `,
      [clienteId, extra.ventaId],
    );
  }

  return clienteId;
};
