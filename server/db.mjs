import mysql from "mysql2/promise";
import { createHash, randomUUID } from "node:crypto";
import { config } from "./config.mjs";
import { ROLES_INICIALES } from "./permissions.mjs";

let pool;

const pad2 = (value) => String(value).padStart(2, "0");

// Se usan componentes de hora LOCAL (no UTC): mysql2 lee los DATETIME
// interpretándolos como hora local del servidor, así que escribir en UTC
// aquí desincroniza escritura y lectura y desplaza la fecha guardada.
const now = () => {
  const date = new Date();
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
};

const hashPassword = (password) =>
  createHash("sha256").update(password.trim()).digest("hex");

const createConnectionConfig = (withDatabase) => ({
  host: config.mysqlHost,
  port: config.mysqlPort,
  user: config.mysqlUser,
  password: config.mysqlPassword,
  charset: "utf8mb4",
  ...(config.mysqlSsl
    ? { ssl: { rejectUnauthorized: true, ca: config.mysqlSslCa } }
    : {}),
  ...(withDatabase ? { database: config.mysqlDatabase } : {}),
});

// Portal FIA (Salud, Vida, Viaje) — tablas de gestión con la misma forma
// canónica de ventas_vida/ventas_salud/ventas_generales, sin los campos de
// compat de alianza/agente/oficial de negocios (FIA no los usa), más las
// columnas propias de cada sub-línea. Se definen como constantes porque se
// necesitan tanto en `schemaStatements` (bootstrap de instalaciones nuevas)
// como en `runMigrations` (para que un entorno productivo existente, que
// arranca con DB_BOOTSTRAP_ENABLED=false y por lo tanto nunca corre
// `schemaStatements`, también las cree la primera vez que despliega FIA).
const ventasFiaSaludSql = `
  CREATE TABLE IF NOT EXISTS ventas_fia_salud (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    fecha_cierre         DATETIME NULL,
    fecha_cotizacion     DATETIME NULL,
    fecha_ingreso_compania DATETIME NULL,
    resultado_comercial  VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    motivo_perdida       VARCHAR(190) NULL,
    motivo_cancelacion   VARCHAR(190) NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    tipo_gestion         VARCHAR(120) NULL,
    producto             VARCHAR(190) NOT NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_neta           DECIMAL(15,2) NULL,
    prima_planeada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_basica         DECIMAL(15,2) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    vendedor_nombre      VARCHAR(190) NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    deducible            DECIMAL(15,2) NULL,
    fecha_renovacion     DATETIME NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_fia_salud_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_fia_salud_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_fia_salud_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

const ventasFiaVidaSql = `
  CREATE TABLE IF NOT EXISTS ventas_fia_vida (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    fecha_cierre         DATETIME NULL,
    fecha_cotizacion     DATETIME NULL,
    fecha_ingreso_compania DATETIME NULL,
    resultado_comercial  VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    motivo_perdida       VARCHAR(190) NULL,
    motivo_cancelacion   VARCHAR(190) NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    tipo_gestion         VARCHAR(120) NULL,
    producto             VARCHAR(190) NOT NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_neta           DECIMAL(15,2) NULL,
    prima_planeada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_basica         DECIMAL(15,2) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    vendedor_nombre      VARCHAR(190) NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    fecha_renovacion     DATETIME NULL,
    producto_detalle     VARCHAR(190) NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_fia_vida_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_fia_vida_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_fia_vida_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

const ventasFiaViajeSql = `
  CREATE TABLE IF NOT EXISTS ventas_fia_viaje (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    fecha_cierre         DATETIME NULL,
    fecha_cotizacion     DATETIME NULL,
    fecha_ingreso_compania DATETIME NULL,
    resultado_comercial  VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    motivo_perdida       VARCHAR(190) NULL,
    motivo_cancelacion   VARCHAR(190) NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    tipo_gestion         VARCHAR(120) NULL,
    producto             VARCHAR(190) NOT NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_neta           DECIMAL(15,2) NULL,
    prima_planeada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_basica         DECIMAL(15,2) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    vendedor_nombre      VARCHAR(190) NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    tipo_poliza          VARCHAR(60) NULL,
    destino              VARCHAR(190) NULL,
    fecha_salida         DATETIME NULL,
    fecha_regreso        DATETIME NULL,
    cantidad_viajeros    INT NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_fia_viaje_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_fia_viaje_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_fia_viaje_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

const schemaStatements = [
  `
  CREATE TABLE IF NOT EXISTS usuarios (
    id CHAR(36) PRIMARY KEY,
    nombre_usuario VARCHAR(100) NOT NULL UNIQUE,
    nombre_completo VARCHAR(160) NOT NULL,
    correo VARCHAR(190) NOT NULL UNIQUE,
    rol VARCHAR(60) NOT NULL,
    portal VARCHAR(10) NOT NULL DEFAULT 'issa',
    hash_contrasena VARCHAR(128) NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS sesiones (
    id CHAR(36) PRIMARY KEY,
    usuario_id CHAR(36) NOT NULL,
    creado_en DATETIME NOT NULL,
    expira_en DATETIME NOT NULL,
    INDEX idx_sesiones_usuario_id (usuario_id),
    INDEX idx_sesiones_expira_en (expira_en),
    CONSTRAINT fk_sesiones_usuario
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS ventas (
    id CHAR(36) PRIMARY KEY,
    numero_poliza VARCHAR(120) NOT NULL,
    fecha_ingreso DATETIME NOT NULL,
    fecha_vigencia DATETIME NULL,
    dias_proceso INT NOT NULL DEFAULT 0,
    asegurado VARCHAR(190) NOT NULL,
    tipo_venta VARCHAR(80) NOT NULL,
    producto VARCHAR(190) NOT NULL,
    compania VARCHAR(190) NOT NULL,
    estado_venta VARCHAR(80) NOT NULL,
    moneda VARCHAR(10) NOT NULL,
    suma_asegurada DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_neta_anual DECIMAL(15,2) NOT NULL DEFAULT 0,
    canal VARCHAR(80) NOT NULL,
    alianza VARCHAR(190) NULL,
    alianza_origen VARCHAR(190) NULL,
    alianza_ubicacion VARCHAR(190) NULL,
    alianza_tipo VARCHAR(40) NULL,
    vendedor_nombre VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    observaciones TEXT NULL,
    fuente_registro VARCHAR(40) NULL,
    cotizacion_id CHAR(36) NULL,
    plan_compensacion VARCHAR(80) NULL,
    prima_basica_compensable DECIMAL(15,2) NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    INDEX idx_ventas_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS solicitudes_permiso (
    id CHAR(36) PRIMARY KEY,
    empleado VARCHAR(190) NOT NULL,
    departamento VARCHAR(190) NULL,
    tipo_solicitud VARCHAR(80) NOT NULL,
    fecha_inicio DATETIME NOT NULL,
    fecha_fin DATETIME NOT NULL,
    dias INT NOT NULL,
    motivo TEXT NOT NULL,
    estado_solicitud VARCHAR(80) NOT NULL,
    observaciones TEXT NULL,
    usuario_propietario_id CHAR(36) NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    INDEX idx_solicitudes_permiso_usuario_propietario_id (usuario_propietario_id),
    CONSTRAINT fk_solicitudes_permiso_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS cotizaciones_viaje (
    id CHAR(36) PRIMARY KEY,
    usuario_propietario_id CHAR(36) NOT NULL,
    estado_cotizacion VARCHAR(80) NOT NULL,
    plan_seleccionado VARCHAR(80) NOT NULL,
    datos_formulario JSON NOT NULL,
    cotizaciones_generadas JSON NOT NULL,
    cotizacion_recomendada_id VARCHAR(190) NULL,
    venta_convertida_id CHAR(36) NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    INDEX idx_cotizaciones_viaje_usuario_propietario_id (usuario_propietario_id),
    CONSTRAINT fk_cotizaciones_viaje_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS borradores_cotizacion_viaje (
    usuario_propietario_id CHAR(36) PRIMARY KEY,
    paso INT NOT NULL,
    plan_seleccionado VARCHAR(80) NULL,
    datos_formulario JSON NOT NULL,
    cotizacion_actual_id CHAR(36) NULL,
    actualizado_en DATETIME NOT NULL,
    CONSTRAINT fk_borradores_cotizacion_viaje_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS clientes (
    id CHAR(36) PRIMARY KEY,
    correo VARCHAR(190) NOT NULL UNIQUE,
    telefono VARCHAR(50) NOT NULL,
    nombre VARCHAR(190) NOT NULL,
    ultima_actividad_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS cliente_cotizaciones (
    cliente_id CHAR(36) NOT NULL,
    cotizacion_id CHAR(36) NOT NULL,
    PRIMARY KEY (cliente_id, cotizacion_id),
    CONSTRAINT fk_cliente_cotizaciones_cliente
      FOREIGN KEY (cliente_id) REFERENCES clientes(id)
      ON DELETE CASCADE,
    CONSTRAINT fk_cliente_cotizaciones_cotizacion
      FOREIGN KEY (cotizacion_id) REFERENCES cotizaciones_viaje(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS cliente_ventas (
    cliente_id CHAR(36) NOT NULL,
    venta_id CHAR(36) NOT NULL,
    PRIMARY KEY (cliente_id, venta_id),
    CONSTRAINT fk_cliente_ventas_cliente
      FOREIGN KEY (cliente_id) REFERENCES clientes(id)
      ON DELETE CASCADE,
    CONSTRAINT fk_cliente_ventas_venta
      FOREIGN KEY (venta_id) REFERENCES ventas(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS metas_mensuales (
    id CHAR(36) PRIMARY KEY,
    vendedor_id CHAR(36) NOT NULL,
    mes INT NOT NULL,
    anio INT NOT NULL,
    tipo_meta VARCHAR(80) NOT NULL,
    porcentaje_manual DECIMAL(8,2) NULL,
    valor_manual DECIMAL(15,2) NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    UNIQUE KEY uq_metas_vendedor_periodo_tipo (vendedor_id, mes, anio, tipo_meta),
    INDEX idx_metas_mensuales_vendedor_id (vendedor_id),
    CONSTRAINT fk_metas_mensuales_usuario
      FOREIGN KEY (vendedor_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS estados_gestion (
    id CHAR(36) PRIMARY KEY,
    tipo_estado VARCHAR(20) NOT NULL,
    area VARCHAR(60) NOT NULL DEFAULT 'comercial',
    etapa VARCHAR(120) NULL,
    resultado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    marca_cotizacion TINYINT(1) NOT NULL DEFAULT 0,
    marca_ingreso_compania TINYINT(1) NOT NULL DEFAULT 0,
    es_cierre TINYINT(1) NOT NULL DEFAULT 0,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    nombre VARCHAR(190) NOT NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    UNIQUE KEY uq_estados_gestion_area_nombre (area, nombre)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS notificaciones (
    id CHAR(36) PRIMARY KEY,
    usuario_id CHAR(36) NOT NULL,
    tipo_notificacion VARCHAR(80) NOT NULL,
    titulo VARCHAR(190) NOT NULL,
    mensaje TEXT NOT NULL,
    ruta_destino VARCHAR(255) NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0,
    creado_en DATETIME NOT NULL,
    INDEX idx_notificaciones_usuario_id (usuario_id),
    INDEX idx_notificaciones_creado_en (creado_en),
    CONSTRAINT fk_notificaciones_usuario
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS borradores_cuadro_vehiculos (
    usuario_propietario_id CHAR(36) PRIMARY KEY,
    modo VARCHAR(40) NOT NULL,
    nombre_cliente VARCHAR(190) NOT NULL,
    vehiculos_json JSON NOT NULL,
    actualizado_en DATETIME NOT NULL,
    CONSTRAINT fk_borradores_cuadro_vehiculos_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS tasas_cotizador_vehiculos (
    id CHAR(36) PRIMARY KEY,
    compania_id VARCHAR(60) NOT NULL,
    modalidad VARCHAR(20) NOT NULL,
    tipo_vehiculo VARCHAR(60) NOT NULL,
    origen VARCHAR(20) NULL,
    suma_asegurada_min DECIMAL(15,2) NULL,
    suma_asegurada_max DECIMAL(15,2) NULL,
    tasa DECIMAL(10,6) NOT NULL,
    creado_en DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL,
    INDEX idx_tasas_vehiculos_compania (compania_id),
    INDEX idx_tasas_vehiculos_modalidad (modalidad),
    INDEX idx_tasas_vehiculos_tipo (tipo_vehiculo)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS historial_cotizaciones_vehiculos (
    id CHAR(36) PRIMARY KEY,
    usuario_propietario_id CHAR(36) NOT NULL,
    nombre_usuario_generador VARCHAR(190) NOT NULL,
    correo_usuario_generador VARCHAR(190) NOT NULL,
    nombre_asegurado VARCHAR(190) NOT NULL,
    modalidad VARCHAR(20) NOT NULL,
    vehiculos_json JSON NOT NULL,
    cotizaciones_json JSON NOT NULL,
    valor_asegurado_total DECIMAL(15,2) NOT NULL DEFAULT 0,
    creado_en DATETIME NOT NULL,
    INDEX idx_historial_cotizaciones_vehiculos_usuario (usuario_propietario_id),
    INDEX idx_historial_cotizaciones_vehiculos_creado_en (creado_en),
    CONSTRAINT fk_historial_cotizaciones_vehiculos_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_productos (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_companias (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_canales (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_vendedores (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_ramos (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS ventas_vida (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    producto             VARCHAR(190) NOT NULL,
    ramo                 VARCHAR(190) NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_planeada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_basica         DECIMAL(15,2) NULL,
    agente               VARCHAR(190) NULL,
    alianza              VARCHAR(190) NULL,
    alianza_origen       VARCHAR(190) NULL,
    alianza_ubicacion    VARCHAR(190) NULL,
    alianza_tipo         VARCHAR(40)  NULL,
    oficial_negocios     VARCHAR(190) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_vida_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_vida_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_vida_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS ventas_salud (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    producto             VARCHAR(190) NOT NULL,
    ramo                 VARCHAR(190) NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_planeada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_basica         DECIMAL(15,2) NULL,
    agente               VARCHAR(190) NULL,
    alianza              VARCHAR(190) NULL,
    alianza_origen       VARCHAR(190) NULL,
    alianza_ubicacion    VARCHAR(190) NULL,
    alianza_tipo         VARCHAR(40)  NULL,
    oficial_negocios     VARCHAR(190) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_salud_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_salud_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_salud_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS ventas_generales (
    id                   CHAR(36) PRIMARY KEY,
    numero_poliza        VARCHAR(120) NULL,
    fecha_ingreso        DATETIME NOT NULL,
    fecha_vigencia       DATETIME NULL,
    fecha_cierre         DATETIME NULL,
    asegurado            VARCHAR(190) NOT NULL,
    tipo                 VARCHAR(80) NOT NULL,
    tipo_gestion         VARCHAR(120) NULL,
    producto             VARCHAR(190) NOT NULL,
    ramo                 VARCHAR(190) NULL,
    compania             VARCHAR(190) NOT NULL,
    estado               VARCHAR(80) NOT NULL,
    moneda               VARCHAR(10) NOT NULL,
    suma_asegurada       DECIMAL(15,2) NOT NULL DEFAULT 0,
    prima_neta           DECIMAL(15,2) NULL,
    prima_planeada       DECIMAL(15,2) NULL,
    prima_basica         DECIMAL(15,2) NULL,
    agente               VARCHAR(190) NULL,
    alianza              VARCHAR(190) NULL,
    alianza_origen       VARCHAR(190) NULL,
    alianza_ubicacion    VARCHAR(190) NULL,
    alianza_tipo         VARCHAR(40)  NULL,
    oficial_negocios     VARCHAR(190) NULL,
    canal                VARCHAR(80) NOT NULL,
    observaciones        TEXT NULL,
    vendedor_nombre      VARCHAR(190) NULL,
    creado_por_nombre    VARCHAR(190) NOT NULL,
    usuario_propietario_id CHAR(36) NOT NULL,
    creado_en            DATETIME NOT NULL,
    actualizado_en       DATETIME NOT NULL,
    INDEX idx_ventas_generales_usuario_propietario_id (usuario_propietario_id),
    INDEX idx_ventas_generales_fecha_ingreso (fecha_ingreso),
    CONSTRAINT fk_ventas_generales_usuario
      FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
      ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_tipos (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS catalogo_tipos_gestion (
    id            CHAR(36) PRIMARY KEY,
    nombre        VARCHAR(190) NOT NULL UNIQUE,
    creado_en     DATETIME NOT NULL,
    actualizado_en DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS bitacora_ventas (
    id               CHAR(36) PRIMARY KEY,
    venta_id         CHAR(36) NOT NULL,
    usuario_id       CHAR(36) NULL,
    tipo             VARCHAR(20) NOT NULL,
    contenido        TEXT NOT NULL,
    datos_extra      JSON NULL,
    fecha_inicio     DATETIME NULL,
    fecha_fin_aprox  DATETIME NULL,
    finalizada       TINYINT(1) NOT NULL DEFAULT 0,
    finalizada_en    DATETIME NULL,
    creado_en        DATETIME NOT NULL,
    INDEX idx_bitacora_ventas_venta_id (venta_id),
    INDEX idx_bitacora_ventas_creado_en (creado_en),
    CONSTRAINT fk_bitacora_ventas_venta
      FOREIGN KEY (venta_id) REFERENCES ventas(id) ON DELETE CASCADE,
    CONSTRAINT fk_bitacora_ventas_usuario
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  ventasFiaSaludSql,
  ventasFiaVidaSql,
  ventasFiaViajeSql,
  `
  CREATE TABLE IF NOT EXISTS bitacora_fia_salud (
    id              CHAR(36) PRIMARY KEY,
    registro_id     CHAR(36) NOT NULL,
    usuario_id      CHAR(36) NULL,
    tipo            VARCHAR(20) NOT NULL,
    contenido       TEXT NOT NULL,
    datos_extra     JSON NULL,
    fecha_inicio    DATETIME NULL,
    fecha_fin_aprox DATETIME NULL,
    finalizada      TINYINT(1) NOT NULL DEFAULT 0,
    finalizada_en   DATETIME NULL,
    creado_en       DATETIME NOT NULL,
    INDEX idx_bitacora_fia_salud_registro_id (registro_id),
    INDEX idx_bitacora_fia_salud_creado_en   (creado_en),
    CONSTRAINT fk_bitacora_fia_salud_registro
      FOREIGN KEY (registro_id) REFERENCES ventas_fia_salud(id) ON DELETE CASCADE,
    CONSTRAINT fk_bitacora_fia_salud_usuario
      FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)          ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS bitacora_fia_vida (
    id              CHAR(36) PRIMARY KEY,
    registro_id     CHAR(36) NOT NULL,
    usuario_id      CHAR(36) NULL,
    tipo            VARCHAR(20) NOT NULL,
    contenido       TEXT NOT NULL,
    datos_extra     JSON NULL,
    fecha_inicio    DATETIME NULL,
    fecha_fin_aprox DATETIME NULL,
    finalizada      TINYINT(1) NOT NULL DEFAULT 0,
    finalizada_en   DATETIME NULL,
    creado_en       DATETIME NOT NULL,
    INDEX idx_bitacora_fia_vida_registro_id (registro_id),
    INDEX idx_bitacora_fia_vida_creado_en   (creado_en),
    CONSTRAINT fk_bitacora_fia_vida_registro
      FOREIGN KEY (registro_id) REFERENCES ventas_fia_vida(id) ON DELETE CASCADE,
    CONSTRAINT fk_bitacora_fia_vida_usuario
      FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)         ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
  `
  CREATE TABLE IF NOT EXISTS bitacora_fia_viaje (
    id              CHAR(36) PRIMARY KEY,
    registro_id     CHAR(36) NOT NULL,
    usuario_id      CHAR(36) NULL,
    tipo            VARCHAR(20) NOT NULL,
    contenido       TEXT NOT NULL,
    datos_extra     JSON NULL,
    fecha_inicio    DATETIME NULL,
    fecha_fin_aprox DATETIME NULL,
    finalizada      TINYINT(1) NOT NULL DEFAULT 0,
    finalizada_en   DATETIME NULL,
    creado_en       DATETIME NOT NULL,
    INDEX idx_bitacora_fia_viaje_registro_id (registro_id),
    INDEX idx_bitacora_fia_viaje_creado_en   (creado_en),
    CONSTRAINT fk_bitacora_fia_viaje_registro
      FOREIGN KEY (registro_id) REFERENCES ventas_fia_viaje(id) ON DELETE CASCADE,
    CONSTRAINT fk_bitacora_fia_viaje_usuario
      FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)          ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `,
];

const defaultProductoSeeds = [
  "Vida y Gastos Médicos Colectivo",
  "Accidentes Personales Colectivo",
  "Vida y Gastos Médicos PYME",
  "Saldo de Deudas Colectivo",
  "Accidente Estudiantil",
  "Garantía Estudiantil",
  "Vida Colectivo",
  "Vida PYME",
  "Gastos Médicos Individual",
  "Accidentes Personales",
  "Vida Universal",
  "Vida Temporal",
  "Mascotas",
  "Incendio Residencial",
  "Construcción",
  "Contra Robo",
  "Automóvil",
  "Equipo y Maquinaria Contratista",
  "Rotura de Maquinaria",
  "Todo Riesgo Incendio",
  "Todo Riesgo Montaje",
  "Todo Riesgo Energía",
  "Equipo Electrónico",
  "Dinero y Valores",
  "Casco Marítimo",
  "Transporte",
  "Calderas",
  "Aviones",
];

const defaultCompaniaSeeds = [
  "ASSA",
  "Seguros Crefisa",
  "Seguros Continental",
  "Seguros Lafise",
  "Seguros Atlantida",
  "Seguros del Pais",
  "MAPFRE",
  "Davivienda",
  "Ficohsa",
  "PALIG",
];

const defaultCanalSeeds = [
  "VENTA DIRECTA",
  "REFERIDOS",
  "REDES SOCIALES",
  "VENTA CRUZADA",
  "Fusiona2",
];

const defaultVehicleRateSeeds = [
  ...["individual", "colectivo"].flatMap((modalidad) => [
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "turismo", tasa: 0.026 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "camioneta", tasa: 0.023 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "pickup", tasa: 0.023 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "microbus", tasa: 0.027 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "panel", tasa: 0.027 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "camion", tasa: 0.0295 },
    { companiaId: "ficohsa", modalidad, tipoVehiculo: "cabezal", tasa: 0.034 },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "turismo",
      sumaAseguradaMax: 399999.99,
      tasa: 0.026,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "turismo",
      sumaAseguradaMin: 400000,
      tasa: 0.024,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "camioneta",
      sumaAseguradaMax: 399999.99,
      tasa: 0.026,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "camioneta",
      sumaAseguradaMin: 400000,
      tasa: 0.024,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "pickup",
      sumaAseguradaMax: 399999.99,
      tasa: 0.026,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "pickup",
      sumaAseguradaMin: 400000,
      tasa: 0.024,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "microbus",
      sumaAseguradaMax: 399999.99,
      tasa: 0.028,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "microbus",
      sumaAseguradaMin: 400000,
      tasa: 0.027,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "panel",
      sumaAseguradaMax: 399999.99,
      tasa: 0.028,
    },
    {
      companiaId: "davivienda",
      modalidad,
      tipoVehiculo: "panel",
      sumaAseguradaMin: 400000,
      tasa: 0.027,
    },
    { companiaId: "davivienda", modalidad, tipoVehiculo: "camion", tasa: 0.029 },
  ]),
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "turismo", tasa: 0.025 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "camioneta", tasa: 0.025 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "pickup", tasa: 0.026 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "microbus", tasa: 0.03 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "panel", tasa: 0.026 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "camion", tasa: 0.038 },
  { companiaId: "mapfre", modalidad: "individual", tipoVehiculo: "cabezal", tasa: 0.038 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "turismo", origen: "agencia", tasa: 0.0215 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "turismo", origen: "importado", tasa: 0.0225 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "camioneta", origen: "agencia", tasa: 0.021 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "camioneta", origen: "importado", tasa: 0.0225 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "pickup", origen: "agencia", tasa: 0.0215 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "pickup", origen: "importado", tasa: 0.022 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "microbus", origen: "agencia", tasa: 0.024 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "microbus", origen: "importado", tasa: 0.025 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "panel", origen: "agencia", tasa: 0.0215 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "panel", origen: "importado", tasa: 0.022 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "camion", origen: "agencia", tasa: 0.024 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "camion", origen: "importado", tasa: 0.025 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "motocicleta", origen: "agencia", tasa: 0.04 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "motocicleta", origen: "importado", tasa: 0.05 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "blindado", origen: "agencia", tasa: 0.03 },
  { companiaId: "crefisa", modalidad: "individual", tipoVehiculo: "blindado", origen: "importado", tasa: 0.03 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "turismo", tasa: 0.0215 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "camioneta", tasa: 0.0215 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "pickup", tasa: 0.0215 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "microbus", tasa: 0.025 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "panel", tasa: 0.0215 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "camion", tasa: 0.035 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "cabezal", tasa: 0.055 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "transporte_publico", tasa: 0.055 },
  { companiaId: "continental", modalidad: "individual", tipoVehiculo: "camion_carga_pesada", tasa: 0.035 },
];

// Status de Gestión Comercial de la primera versión, sin etapa y repetidos.
const STATUS_REPETIDOS = [
  "No contactado",
  "No interesado",
  "Cotización enviada",
  "Ajustes de cotización",
  "Interesado - pendiente decisión",
  "Documentos pendientes",
  "Requerimientos adicionales (exámenes/documentos)",
  "Aprobado por la compañía",
  "Nuevo",
  "Trámite cancelado por la compañía",
];

// Catálogos de partida del Portal FIA, tal como vienen en PORTAL INTERNO FIA.docx.
const FIA_CATALOGOS = {
  companias: [
    ["BUPA", "fia_salud"],
    ["BEST DOCTOR'S", "fia_salud,fia_viaje"],
    ["VUMI", "fia_salud,fia_viaje"],
    ["REDBRIDGE", "fia_salud,fia_vida,fia_viaje"],
    ["AMERICAN FIDELITY", "fia_salud,fia_vida,fia_viaje"],
    ["BMI", "fia_salud,fia_vida,fia_viaje"],
  ],
  productosVida: ["Indexado", "Universal", "Término"],
  // Los planes de Salud y Viaje los carga FIA por compañía; mientras tanto, uno
  // genérico para que se pueda registrar la gestión (el plan es obligatorio).
  planProvisional: "Plan por definir",
  canales: ["Agente Externo", "Redes Sociales", "Referidos", "Venta Cruzada", "Venta Directa"],
  tiposGestion: [
    "Negocio Nuevo",
    "Renovación",
    "Mejora",
    "Inclusión",
    "Exclusión",
    "Re-cotización",
    "Endoso",
    "Revisión de Mercado",
  ],
};

// Solo llena lo que está vacío: si FIA ya cargó un catálogo, no se toca.
const sembrarCatalogosFia = async () => {
  const vacio = async (tabla, where) => {
    const [rows] = await pool.query(`SELECT 1 FROM ${tabla} WHERE ${where} LIMIT 1`);
    return rows.length === 0;
  };
  const insertar = (tabla, columna, filas) =>
    Promise.all(
      filas.map(([nombre, valor]) =>
        pool.query(
          `INSERT IGNORE INTO ${tabla} (id, nombre, ${columna}, creado_en, actualizado_en)
           VALUES (UUID(), ?, ?, NOW(), NOW())`,
          [nombre, valor],
        ),
      ),
    );

  if (await vacio("catalogo_companias", "area LIKE '%fia\\_%'")) {
    await insertar("catalogo_companias", "area", FIA_CATALOGOS.companias);
  }
  if (await vacio("catalogo_productos", "FIND_IN_SET('fia_vida', area) > 0")) {
    await insertar(
      "catalogo_productos",
      "area",
      FIA_CATALOGOS.productosVida.map((nombre) => [nombre, "fia_vida"]),
    );
  }
  const lineasSinPlan = [];
  for (const linea of ["fia_salud", "fia_viaje"]) {
    if (await vacio("catalogo_productos", `FIND_IN_SET('${linea}', area) > 0`)) lineasSinPlan.push(linea);
  }
  if (lineasSinPlan.length > 0) {
    await insertar("catalogo_productos", "area", [
      [FIA_CATALOGOS.planProvisional, lineasSinPlan.join(",")],
    ]);
  }
  for (const [tabla, nombres] of [
    ["catalogo_canales", FIA_CATALOGOS.canales],
    ["catalogo_tipos_gestion", FIA_CATALOGOS.tiposGestion],
  ]) {
    if (await vacio(tabla, "portal = 'fia'")) {
      await insertar(tabla, "portal", nombres.map((nombre) => [nombre, "fia"]));
    }
  }
};

const migrationStatements = [
  `
  UPDATE ventas
  SET estado_venta = 'Nuevo'
  WHERE estado_venta = 'NUEVA'
  `,
  `
  UPDATE ventas
  SET estado_venta = 'Ingresado a compañía'
  WHERE estado_venta = 'INGRESADA'
  `,
  `
  UPDATE ventas
  SET estado_venta = 'Aprobado por compañía'
  WHERE estado_venta = 'APROBADA'
  `,
  `
  UPDATE ventas
  SET estado_venta = 'Cancelado por compañía'
  WHERE estado_venta IN ('CANCELADO POR COMPAÑIA', 'CANCELADO POR COMPAÑÍA')
  `,
  `
  UPDATE ventas
  SET estado_venta = 'No tomado por el cliente'
  WHERE estado_venta = 'NO_TOMADO POR CLIENTE'
  `,
  `
  UPDATE ventas
  SET estado_venta = 'Primer contacto realizado'
  WHERE estado_venta IN ('ASIGNACIÓN', 'ASIGNACION')
  `,
];

const ensureColumnExists = async (tableName, columnName, definition) => {
  const [rows] = await pool.query(`SHOW COLUMNS FROM \`${tableName}\` LIKE ?`, [
    columnName,
  ]);

  if (rows.length > 0) {
    return;
  }

  await pool.query(
    `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`,
  );
};

const ensureColumnDefinition = async (tableName, columnName, definition) => {
  await ensureColumnExists(tableName, columnName, definition);
  await pool.query(
    `ALTER TABLE \`${tableName}\` MODIFY COLUMN \`${columnName}\` ${definition}`,
  );
};

/** Status con que nace una gestión al cotizar un prospecto, según el área. */
export const STATUS_COTIZANDO_SQL = `
  SELECT nombre FROM estados_gestion
  WHERE area = ? AND activo = 1 AND marca_cotizacion = 1 AND resultado = 'pendiente'
  ORDER BY nombre = 'Cotización en proceso' DESC, etapa LIKE '%COTIZ%' DESC, nombre ASC
  LIMIT 1`;

// Migraciones de columnas: siempre se ejecutan (son idempotentes) para que
// los entornos de producción con DB_BOOTSTRAP_ENABLED=false reciban los
// ALTER TABLE y CREATE TABLE necesarios al arrancar el servidor.
// Réplica de la forma de bitacora_ventas para una tabla de gestión dada.
// Usado tanto para el fix retroactivo de personas/daños como para FIA, ya
// que las migraciones de columnas corren siempre (bootstrap o no).
const bitacoraGestionTableSql = (bitacoraTable, gestionTable) => `
  CREATE TABLE IF NOT EXISTS ${bitacoraTable} (
    id              CHAR(36) PRIMARY KEY,
    registro_id     CHAR(36) NOT NULL,
    usuario_id      CHAR(36) NULL,
    tipo            VARCHAR(20) NOT NULL,
    contenido       TEXT NOT NULL,
    datos_extra     JSON NULL,
    fecha_inicio    DATETIME NULL,
    fecha_fin_aprox DATETIME NULL,
    finalizada      TINYINT(1) NOT NULL DEFAULT 0,
    finalizada_en   DATETIME NULL,
    creado_en       DATETIME NOT NULL,
    INDEX idx_${bitacoraTable}_registro_id (registro_id),
    INDEX idx_${bitacoraTable}_creado_en   (creado_en),
    CONSTRAINT fk_${bitacoraTable}_registro
      FOREIGN KEY (registro_id) REFERENCES ${gestionTable}(id) ON DELETE CASCADE,
    CONSTRAINT fk_${bitacoraTable}_usuario
      FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)        ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

// Ejecuta una migración de datos una sola vez (registrada por nombre).
const runOnce = async (name, migrate) => {
  const [rows] = await pool.query(
    "SELECT nombre FROM migraciones_aplicadas WHERE nombre = ? LIMIT 1",
    [name],
  );
  if (rows[0]) return;

  await migrate();
  await pool.query(
    "INSERT INTO migraciones_aplicadas (nombre, aplicada_en) VALUES (?, NOW())",
    [name],
  );
};

// ── Módulo Prospectos (Portal ISSA, dic-2026) ───────────────────────────────
// Antes un prospecto era una gestión sin fecha de cotización. Ahora tiene su
// propia tabla y la gestión nace al cotizar, enlazada por `prospecto_id`.

const GESTIONES_CON_PROSPECTO = [
  { tabla: "ventas", columnaStatus: "estado_venta", area: "comercial", bitacora: "bitacora_ventas", fk: "venta_id" },
  { tabla: "ventas_vida", columnaStatus: "estado", area: "personas", bitacora: "bitacora_vida", fk: "registro_id" },
  { tabla: "ventas_salud", columnaStatus: "estado", area: "personas", bitacora: "bitacora_salud", fk: "registro_id" },
  { tabla: "ventas_generales", columnaStatus: "estado", area: "danos", bitacora: "bitacora_generales", fk: "registro_id" },
];

const estadoDeProspecto = (status, resultado) => {
  if (resultado === "perdida") return "Perdido";
  if (status === "Cita programada" || status === "Presentación realizada") return status;
  return status === "No contactado" ? "Nuevo" : "Contactado";
};

// Pasa a Prospectos una gestión que seguía en etapa de contacto. Sin
// cotizaciones, se mueve entera (con su historial y una copia de respaldo); con
// cotizaciones, se queda como gestión y se le crea su prospecto.
const separarProspecto = async (connection, linea, row, cotizaciones) => {
  const { tabla, columnaStatus, area, bitacora, fk } = linea;
  const status = row[columnaStatus];
  const conCotizaciones = cotizaciones.length > 0;
  const prospectoId = conCotizaciones ? randomUUID() : row.id;
  const [[{ ahora }]] = await connection.query("SELECT NOW() AS ahora");
  const estado = conCotizaciones ? "Convertido" : estadoDeProspecto(status, row.resultado_comercial);

  await connection.query(
    `INSERT INTO prospectos
      (id, nombre, telefono, correo, canal, producto_interes, linea, envio_pendiente, estado,
       motivo_perdida, fecha_ingreso, fecha_conversion, observaciones, datos_previos,
       vendedor_nombre, usuario_propietario_id, creado_en, actualizado_en)
     VALUES (?, ?, '', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      prospectoId,
      row.asegurado,
      row.canal,
      row.producto?.trim() || null,
      tabla,
      tabla !== "ventas" && !conCotizaciones && estado !== "Perdido" ? 1 : 0,
      estado,
      estado === "Perdido" ? row.motivo_perdida || status : null,
      row.fecha_ingreso,
      conCotizaciones ? cotizaciones[0].fecha_cotizacion : null,
      row.observaciones,
      conCotizaciones ? null : JSON.stringify(row),
      row.vendedor_nombre || row.creado_por_nombre || "",
      row.usuario_propietario_id,
      row.creado_en,
      ahora,
    ],
  );

  if (conCotizaciones) {
    // Un caso ya perdido conserva su status.
    const [[cotizando]] = await connection.query(STATUS_COTIZANDO_SQL, [area]);
    const abierta = row.resultado_comercial === "pendiente";
    const nuevo = (abierta && cotizando?.nombre) || status;
    await connection.query(
      `UPDATE ${tabla} SET prospecto_id = ?, fecha_cotizacion = ?, ${columnaStatus} = ? WHERE id = ?`,
      [prospectoId, cotizaciones[0].fecha_cotizacion, nuevo, row.id],
    );
    await connection.query(
      `INSERT INTO ${bitacora} (id, ${fk}, tipo, contenido, datos_extra, creado_en)
       VALUES (UUID(), ?, 'estado', ?, ?, ?)`,
      [
        row.id,
        `Status cambiado: ${status} → ${nuevo}. La gestión ya tenía cotizaciones y quedó enlazada a su prospecto`,
        JSON.stringify({ de: status, a: nuevo }),
        ahora,
      ],
    );
    return;
  }

  const [historial] = await connection.query(`SELECT * FROM ${bitacora} WHERE ${fk} = ?`, [row.id]);
  await connection.query(
    `INSERT INTO respaldo_prospectos_movidos (id, registro_tabla, registro, historial, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [row.id, tabla, JSON.stringify(row), JSON.stringify(historial), ahora],
  );
  await connection.query(
    `INSERT INTO bitacora_prospectos
      (id, registro_id, usuario_id, tipo, contenido, datos_extra, fecha_inicio, fecha_fin_aprox,
       finalizada, finalizada_en, creado_en)
     SELECT id, ${fk}, usuario_id, tipo, contenido, datos_extra, fecha_inicio, fecha_fin_aprox,
       finalizada, finalizada_en, creado_en
     FROM ${bitacora} WHERE ${fk} = ?`,
    [row.id],
  );
  await connection.query(
    `INSERT INTO bitacora_prospectos (id, registro_id, tipo, contenido, creado_en)
     VALUES (UUID(), ?, 'movimiento', ?, ?)`,
    [row.id, `Pasó de Gestiones a Prospectos. Tenía el status "${status}"`, ahora],
  );
  await connection.query("UPDATE notificaciones SET ruta_destino = ? WHERE ruta_destino = ?", [
    `/prospectos?id=${row.id}`,
    `/ventas?sale=${row.id}`,
  ]);
  await connection.query(`DELETE FROM ${tabla} WHERE id = ?`, [row.id]);
};

const migrarProspectos = async () => {
  // Las primeras versiones del portal tenían otra tabla "prospectos", que ya no
  // se usa. Se aparta con sus datos para no mezclarla con la nueva.
  const [tablaAntigua] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'prospectos'
       AND COLUMN_NAME = 'nombre_prospecto' LIMIT 1`,
  );
  if (tablaAntigua[0]) await pool.query("RENAME TABLE prospectos TO prospectos_antiguos");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS prospectos (
      id                     CHAR(36) PRIMARY KEY,
      nombre                 VARCHAR(190) NOT NULL,
      telefono               VARCHAR(80) NOT NULL DEFAULT '',
      correo                 VARCHAR(190) NULL,
      canal                  VARCHAR(80) NOT NULL DEFAULT '',
      producto_interes       VARCHAR(190) NULL,
      linea                  VARCHAR(40) NOT NULL DEFAULT 'ventas',
      envio_pendiente        TINYINT(1) NOT NULL DEFAULT 0,
      estado                 VARCHAR(40) NOT NULL,
      motivo_perdida         VARCHAR(190) NULL,
      fecha_ingreso          DATETIME NOT NULL,
      fecha_conversion       DATETIME NULL,
      observaciones          TEXT NULL,
      datos_previos          JSON NULL,
      vendedor_nombre        VARCHAR(190) NOT NULL,
      usuario_propietario_id CHAR(36) NOT NULL,
      creado_en              DATETIME NOT NULL,
      actualizado_en         DATETIME NOT NULL,
      INDEX idx_prospectos_propietario (usuario_propietario_id),
      INDEX idx_prospectos_linea (linea, envio_pendiente),
      CONSTRAINT fk_prospectos_propietario
        FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.query(bitacoraGestionTableSql("bitacora_prospectos", "prospectos"));
  await pool.query(`
    CREATE TABLE IF NOT EXISTS respaldo_prospectos_movidos (
      id             CHAR(36) PRIMARY KEY,
      registro_tabla VARCHAR(40) NOT NULL,
      registro       JSON NOT NULL,
      historial      JSON NULL,
      creado_en      DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  for (const { tabla } of GESTIONES_CON_PROSPECTO) {
    await ensureColumnExists(tabla, "prospecto_id", "CHAR(36) NULL");
    const [indices] = await pool.query(
      `SELECT 1 FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
      [tabla, `idx_${tabla}_prospecto`],
    );
    if (!indices[0]) {
      await pool.query(`ALTER TABLE ${tabla} ADD INDEX idx_${tabla}_prospecto (prospecto_id)`);
    }
  }

  // Los roles que ya existen reciben el módulo con el mismo nivel que tienen en
  // Gestión Comercial: es Comercial quien registra los prospectos.
  await runOnce("2026-12-17_modulo_prospectos_roles", async () => {
    const [roles] = await pool.query("SELECT clave, modulos FROM roles WHERE portal = 'issa'");
    for (const rol of roles) {
      const modulos = typeof rol.modulos === "string" ? JSON.parse(rol.modulos) : (rol.modulos ?? {});
      if (!modulos.ventas || modulos.prospectos) continue;
      await pool.query("UPDATE roles SET modulos = ? WHERE clave = ?", [
        JSON.stringify({ ...modulos, prospectos: modulos.ventas }),
        rol.clave,
      ]);
    }
  });

  await runOnce("2026-12-17_separar_prospectos", async () => {
    for (const linea of GESTIONES_CON_PROSPECTO) {
      const { tabla, columnaStatus, area } = linea;
      // Ya cotizadas, ganadas o declinadas por una compañía: son gestiones a las
      // que solo les faltaba la fecha (p. ej. las del cotizador de viaje).
      await pool.query(
        `UPDATE ${tabla} v
         LEFT JOIN estados_gestion e ON e.area = ? AND e.nombre = v.${columnaStatus}
         SET v.fecha_cotizacion = v.fecha_ingreso
         WHERE v.fecha_cotizacion IS NULL
           AND (
             v.resultado_comercial IN ('ganada', 'cancelada')
             OR v.${columnaStatus} = 'Cerrado'
             OR (e.marca_cotizacion = 1 AND v.resultado_comercial = 'pendiente')
             ${tabla === "ventas" ? "OR v.cotizacion_id IS NOT NULL" : ""}
           )`,
        [area],
      );

      const [pendientes] = await pool.query(`SELECT * FROM ${tabla} WHERE fecha_cotizacion IS NULL`);
      for (const row of pendientes) {
        const [cotizaciones] = await pool.query(
          `SELECT fecha_cotizacion FROM cotizaciones_gestion
           WHERE registro_tabla = ? AND registro_id = ? ORDER BY fecha_cotizacion ASC`,
          [tabla, row.id],
        );
        await withTransaction((connection) =>
          separarProspecto(connection, linea, row, cotizaciones),
        );
      }
    }
    // La etapa de contacto ya no es un status de gestión: deja de ofrecerse.
    await pool.query(
      `UPDATE estados_gestion SET activo = 0
       WHERE area IN ('comercial', 'personas', 'danos')
         AND etapa = 'ETAPA COMERCIAL' AND marca_cotizacion = 0 AND resultado = 'pendiente'`,
    );
  });
};

const runMigrations = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS migraciones_aplicadas (
      nombre      VARCHAR(120) PRIMARY KEY,
      aplicada_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Roles con permisos por módulo (ver permissions.mjs). usuarios.rol = clave.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS roles (
      clave          VARCHAR(60) PRIMARY KEY,
      nombre         VARCHAR(60) NOT NULL,
      portal         VARCHAR(10) NOT NULL,
      alcance        VARCHAR(20) NOT NULL,
      modulos        JSON NOT NULL,
      es_sistema     TINYINT(1) NOT NULL DEFAULT 0,
      creado_en      DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await runOnce("2026-12-17_seed_roles", async () => {
    for (const { clave, nombre, portal, alcance, modulos } of ROLES_INICIALES) {
      await pool.query(
        `INSERT IGNORE INTO roles
          (clave, nombre, portal, alcance, modulos, es_sistema, creado_en, actualizado_en)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [clave, nombre, portal, alcance, JSON.stringify(modulos), now(), now()],
      );
    }
  });

  // Tablas nuevas que pueden no existir en instalaciones antiguas.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS catalogo_vendedores (
      id            CHAR(36) PRIMARY KEY,
      nombre        VARCHAR(190) NOT NULL UNIQUE,
      creado_en     DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  // Tablas de gestión FIA: se crean aquí también (no solo en schemaStatements)
  // para que un entorno productivo con DB_BOOTSTRAP_ENABLED=false —que nunca
  // corre schemaStatements— las reciba al desplegar FIA por primera vez.
  await pool.query(ventasFiaSaludSql);
  await pool.query(ventasFiaVidaSql);
  await pool.query(ventasFiaViajeSql);
  // Fix retroactivo: bitacora_generales/salud/vida solo existían en un script
  // de migración suelto (database/migrations/2026-07-20_bitacora_gestiones.sql),
  // no en el bootstrap/migraciones automáticas. Las de FIA se crean aquí
  // desde el inicio para no repetir ese gap.
  await pool.query(bitacoraGestionTableSql("bitacora_generales", "ventas_generales"));
  await pool.query(bitacoraGestionTableSql("bitacora_salud", "ventas_salud"));
  await pool.query(bitacoraGestionTableSql("bitacora_vida", "ventas_vida"));
  await pool.query(bitacoraGestionTableSql("bitacora_fia_salud", "ventas_fia_salud"));
  await pool.query(bitacoraGestionTableSql("bitacora_fia_vida", "ventas_fia_vida"));
  await pool.query(bitacoraGestionTableSql("bitacora_fia_viaje", "ventas_fia_viaje"));

  // Portal ISSA / Portal FIA — cada usuario pertenece a un portal. Instalaciones
  // previas quedan en 'issa'; el rol legacy `fia` pasa a portal 'fia' + rol
  // `fia_comercial`. La UPDATE es idempotente (tras la primera corrida ya no
  // quedan filas con rol='fia').
  await ensureColumnExists(
    "usuarios",
    "portal",
    "VARCHAR(10) NOT NULL DEFAULT 'issa'",
  );
  await pool.query(
    "UPDATE usuarios SET portal = 'fia', rol = 'fia_comercial' WHERE rol = 'fia'",
  );

  await ensureColumnExists(
    "cotizaciones_viaje",
    "venta_convertida_id",
    "CHAR(36) NULL",
  );
  await ensureColumnExists(
    "metas_mensuales",
    "porcentaje_manual",
    "DECIMAL(8,2) NULL",
  );
  await ensureColumnExists(
    "metas_mensuales",
    "valor_manual",
    "DECIMAL(15,2) NULL",
  );
  await ensureColumnExists("ventas", "fecha_cierre", "DATETIME NULL");
  await ensureColumnExists("ventas", "fecha_cotizacion", "DATETIME NULL");
  await ensureColumnExists("ventas", "fecha_ingreso_compania", "DATETIME NULL");
  await ensureColumnExists("ventas", "resultado_comercial", 'VARCHAR(20) NOT NULL DEFAULT "pendiente"');
  await ensureColumnExists("ventas", "motivo_perdida", "VARCHAR(190) NULL");
  await ensureColumnExists("ventas", "motivo_cancelacion", "VARCHAR(190) NULL");
  await ensureColumnExists("ventas", "alianza", "VARCHAR(190) NULL");
  await ensureColumnExists("ventas", "alianza_origen", "VARCHAR(190) NULL");
  await ensureColumnExists("ventas", "alianza_ubicacion", "VARCHAR(190) NULL");
  await ensureColumnExists("ventas", "alianza_tipo", "VARCHAR(40) NULL");
  await ensureColumnExists("ventas", "plan_compensacion", "VARCHAR(80) NULL");
  await ensureColumnExists("ventas", "prima_basica_compensable", "DECIMAL(15,2) NULL");
  await ensureColumnExists("bitacora_ventas", "fecha_inicio", "DATETIME NULL");
  await ensureColumnExists("bitacora_ventas", "fecha_fin_aprox", "DATETIME NULL");
  await ensureColumnExists("bitacora_ventas", "finalizada", "TINYINT(1) NOT NULL DEFAULT 0");
  await ensureColumnExists("bitacora_ventas", "finalizada_en", "DATETIME NULL");
  await ensureColumnExists("catalogo_productos", "area", 'VARCHAR(60) NOT NULL DEFAULT "comercial"');
  // Plan (Producto) puede quedar amarrado a una sola compañía específica —
  // NULL significa "genérico", visible sin importar la compañía elegida.
  await ensureColumnExists("catalogo_productos", "compania", "VARCHAR(190) NULL");
  // Compañías por línea de negocio (mismo patrón CSV que catalogo_productos.area).
  // NULL/vacío = visible en todas las líneas, así que comercial/personas/daños
  // no se ven afectados por este cambio.
  await ensureColumnExists("catalogo_companias", "area", "VARCHAR(160) NULL");

  // Aislamiento de catálogos por portal (ISSA / FIA). Los catálogos sin `area`
  // (canal, tipo de gestión, vendedores, ramos) llevan una columna `portal`;
  // las filas existentes quedan en 'issa'. La unicidad pasa de `nombre` a
  // `(nombre, portal)` para que un mismo nombre pueda existir en ambos portales.
  for (const tabla of [
    "catalogo_canales",
    "catalogo_tipos_gestion",
    "catalogo_vendedores",
    "catalogo_ramos",
  ]) {
    await ensureColumnExists(tabla, "portal", "VARCHAR(10) NOT NULL DEFAULT 'issa'");

    const [compositeIdx] = await pool.query(
      `SHOW INDEX FROM ${tabla} WHERE Key_name = 'uq_${tabla}_nombre_portal'`,
    );
    if (compositeIdx.length === 0) {
      // Elimina cualquier índice UNIQUE que cubra solo `nombre`.
      const [idxRows] = await pool.query(`SHOW INDEX FROM ${tabla}`);
      const byName = new Map();
      for (const r of idxRows) {
        if (r.Non_unique === 0 && r.Key_name !== "PRIMARY") {
          if (!byName.has(r.Key_name)) byName.set(r.Key_name, []);
          byName.get(r.Key_name).push(r.Column_name);
        }
      }
      for (const [keyName, cols] of byName) {
        if (cols.length === 1 && cols[0] === "nombre") {
          await pool.query(`ALTER TABLE ${tabla} DROP INDEX \`${keyName}\``);
        }
      }
      await pool.query(
        `ALTER TABLE ${tabla} ADD UNIQUE KEY uq_${tabla}_nombre_portal (nombre, portal)`,
      );
    }
  }

  // Nuevos campos de gestión Personas (Vida/Salud) y Daños (incluyendo ventas_generales
  // por si fue creada antes de que se añadieran estas columnas al schema).
  for (const tabla of ["ventas_vida", "ventas_salud", "ventas_generales"]) {
    // Columnas "core" que pueden faltar si la tabla fue creada con un schema antiguo
    await ensureColumnDefinition(tabla, "asegurado",        'VARCHAR(190) NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "tipo",             'VARCHAR(80)  NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "producto",         'VARCHAR(190) NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "compania",         'VARCHAR(190) NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "estado",           'VARCHAR(80)  NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "moneda",           'VARCHAR(10)  NOT NULL DEFAULT "L"');
    await ensureColumnDefinition(tabla, "suma_asegurada",   "DECIMAL(15,2) NOT NULL DEFAULT 0");
    await ensureColumnDefinition(tabla, "canal",            'VARCHAR(80)  NOT NULL DEFAULT ""');
    await ensureColumnDefinition(tabla, "observaciones",    "TEXT NULL");
    await ensureColumnDefinition(tabla, "usuario_propietario_id", 'CHAR(36) NOT NULL DEFAULT ""');
    // Columnas adicionales / nuevas
    await ensureColumnDefinition(tabla, "fecha_vigencia",   "DATETIME NULL");
    await ensureColumnDefinition(tabla, "fecha_cierre",     "DATETIME NULL");
    await ensureColumnDefinition(tabla, "fecha_cotizacion", "DATETIME NULL");
    await ensureColumnDefinition(tabla, "fecha_ingreso_compania", "DATETIME NULL");
    await ensureColumnDefinition(tabla, "resultado_comercial", 'VARCHAR(20) NOT NULL DEFAULT "pendiente"');
    await ensureColumnDefinition(tabla, "motivo_perdida", "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "motivo_cancelacion", "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "tipo_gestion",     "VARCHAR(120) NULL");
    await ensureColumnDefinition(tabla, "ramo",             "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "prima_neta",       "DECIMAL(15,2) NULL");
    await ensureColumnDefinition(tabla, "prima_planeada",   "DECIMAL(15,2) NOT NULL DEFAULT 0");
    await ensureColumnDefinition(tabla, "prima_basica",     "DECIMAL(15,2) NULL");
    await ensureColumnDefinition(tabla, "agente",           "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "alianza",          "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "alianza_origen",   "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "alianza_ubicacion","VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "alianza_tipo",     "VARCHAR(40) NULL");
    await ensureColumnDefinition(tabla, "oficial_negocios", "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "vendedor_nombre",  "VARCHAR(190) NULL");
    await ensureColumnDefinition(tabla, "creado_por_nombre",'VARCHAR(190) NOT NULL DEFAULT ""');
  }

  // Status por área y agrupación por etapa (lo existente queda como 'comercial')
  await ensureColumnExists(
    "estados_gestion",
    "area",
    'VARCHAR(60) NOT NULL DEFAULT "comercial"',
  );
  await ensureColumnExists("estados_gestion", "etapa", "VARCHAR(120) NULL");
  await ensureColumnExists(
    "estados_gestion",
    "resultado",
    'VARCHAR(20) NOT NULL DEFAULT "pendiente"',
  );
  await ensureColumnExists(
    "estados_gestion",
    "marca_cotizacion",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumnExists(
    "estados_gestion",
    "marca_ingreso_compania",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumnExists(
    "estados_gestion",
    "activo",
    "TINYINT(1) NOT NULL DEFAULT 1",
  );
  await ensureColumnExists(
    "estados_gestion",
    "es_cierre",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );

  // La unicidad pasa de (tipo_estado, nombre) a (area, nombre) para que cada
  // área (comercial/personas/danos) pueda tener nombres de status repetidos.
  const [areaNombreIdx] = await pool.query(
    "SHOW INDEX FROM estados_gestion WHERE Key_name = 'uq_estados_gestion_area_nombre'",
  );
  if (areaNombreIdx.length === 0) {
    const [tipoNombreIdx] = await pool.query(
      "SHOW INDEX FROM estados_gestion WHERE Key_name = 'uq_estados_gestion_tipo_nombre'",
    );
    if (tipoNombreIdx.length > 0) {
      await pool.query(
        "ALTER TABLE estados_gestion DROP INDEX uq_estados_gestion_tipo_nombre",
      );
    }
    await pool.query(
      "ALTER TABLE estados_gestion ADD UNIQUE KEY uq_estados_gestion_area_nombre (area, nombre)",
    );
  }

  const workflowStatuses = [
    ["comercial", "ETAPA COMERCIAL", "Primer contacto realizado", "pendiente", 0, 0, 0],
    ["comercial", "ETAPA COMERCIAL", "Cita programada", "pendiente", 0, 0, 0],
    ["comercial", "ETAPA COMERCIAL", "Presentación realizada", "pendiente", 0, 0, 0],
    ...["comercial", "personas", "danos"].flatMap((area) => [
      [area, "ETAPA COTIZACIÓN", "Pendiente información para cotizar", "pendiente", 1, 0, 0],
      [area, "ETAPA COTIZACIÓN", "Cotización en proceso", "pendiente", 1, 0, 0],
      [area, "ETAPA COTIZACIÓN", "Ajuste de cotización", "pendiente", 1, 0, 0],
      [area, "ETAPA COTIZACIÓN", "Cotización presentada", "pendiente", 1, 0, 0],
      [area, "ETAPA COTIZACIÓN", "Seguimiento de cotización", "pendiente", 1, 0, 0],
      [area, "ETAPA COTIZACIÓN", "Pendiente decisión del cliente", "pendiente", 1, 0, 0],
    ]),
    ...["comercial", "personas"].flatMap((area) => [
      [area, area === "comercial" ? "ETAPA TRÁMITE" : "ETAPA DOCUMENTACIÓN", "Solicitud en llenado", "pendiente", 1, 0, 0],
      [area, area === "comercial" ? "ETAPA TRÁMITE" : "ETAPA DOCUMENTACIÓN", "Requerimientos adicionales", "pendiente", 1, 0, 0],
      [area, area === "comercial" ? "ETAPA TRÁMITE" : "ETAPA DOCUMENTACIÓN", "En revisión interna", "pendiente", 1, 0, 0],
      [area, area === "comercial" ? "ETAPA TRÁMITE" : "ETAPA DOCUMENTACIÓN", "Ingresado a compañía", "pendiente", 1, 1, 0],
    ]),
    ["danos", "ETAPA DOCUMENTACIÓN / INSPECCIÓN", "Pendiente documentación", "pendiente", 1, 0, 0],
    ["danos", "ETAPA DOCUMENTACIÓN / INSPECCIÓN", "Documentación completa", "pendiente", 1, 0, 0],
    ["danos", "ETAPA DOCUMENTACIÓN / INSPECCIÓN", "Inspección pendiente", "pendiente", 1, 0, 0],
    ["danos", "ETAPA DOCUMENTACIÓN / INSPECCIÓN", "Inspección realizada", "pendiente", 1, 0, 0],
    ["danos", "ETAPA DOCUMENTACIÓN / INSPECCIÓN", "Ingresado a compañía", "pendiente", 1, 1, 0],
    ...["comercial", "personas", "danos"].flatMap((area) => [
      [area, "ETAPA COMPAÑÍA", "En evaluación por compañía", "pendiente", 1, 1, 0],
      [area, "ETAPA COMPAÑÍA", "Aprobado por compañía", "pendiente", 1, 1, 0],
    ]),
    ["comercial", "ETAPA PAGO", "Pago pendiente", "pendiente", 1, 1, 0],
    ["comercial", "ETAPA PAGO", "Pago recibido", "ganada", 1, 1, 1],
    ["comercial", "ETAPA POSTVENTA", "Póliza emitida", "ganada", 1, 1, 1],
    ["comercial", "ETAPA POSTVENTA", "Póliza entregada", "ganada", 1, 1, 1],
    ...["personas", "danos"].flatMap((area) => [
      [area, "ETAPA EMISIÓN", "Pago pendiente", "pendiente", 1, 1, 0],
      [area, "ETAPA EMISIÓN", "Pago recibido", "pendiente", 1, 1, 0],
      [area, "ETAPA EMISIÓN", "Póliza emitida", "pendiente", 1, 1, 0],
      [area, "ETAPA EMISIÓN", "Póliza entregada", "pendiente", 1, 1, 0],
    ]),
    ...["comercial", "personas", "danos"].flatMap((area) => [
      [area, "ETAPA FINAL", "Cerrado", "ganada", 1, 1, 1],
      [area, "ETAPA FINAL", "No tomado por el cliente", "perdida", 1, 0, 1],
      [area, "ETAPA FINAL", "Cancelado por compañía", "cancelada", 1, 1, 1],
    ]),
    // Portal FIA — pipeline según PORTAL INTERNO FIA.docx. "fia" cubre Salud y
    // Vida (mismo pipeline de 5 etapas, igual que "personas" cubre vida+salud
    // con una sola área de status); "fia_viaje" tiene su propio pipeline más
    // corto (sin Documentación ni Compañía).
    ["fia", "ETAPA COTIZACIÓN", "Pendiente Cotizar", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Cotización Solicitada", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Esperando Respuesta Compañía", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Cotización Recibida", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Cotización Presentada", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Seguimiento de Cotización", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Ajuste de Cotización", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COTIZACIÓN", "Pendiente Cliente", "pendiente", 1, 0, 0],
    ["fia", "ETAPA DOCUMENTACIÓN", "Pendiente Documentos", "pendiente", 1, 0, 0],
    ["fia", "ETAPA DOCUMENTACIÓN", "Pendiente Solicitud en Llenado", "pendiente", 1, 0, 0],
    ["fia", "ETAPA DOCUMENTACIÓN", "Pendiente Exámenes", "pendiente", 1, 0, 0],
    ["fia", "ETAPA DOCUMENTACIÓN", "Requerimiento Adicional", "pendiente", 1, 0, 0],
    ["fia", "ETAPA COMPAÑÍA", "Ingresado a Compañía", "pendiente", 1, 1, 0],
    ["fia", "ETAPA COMPAÑÍA", "En Evaluación", "pendiente", 1, 1, 0],
    ["fia", "ETAPA COMPAÑÍA", "Aprobado", "pendiente", 1, 1, 0],
    ["fia", "ETAPA COMPAÑÍA", "Rechazado", "pendiente", 1, 1, 0],
    ["fia", "ETAPA EMISIÓN", "Pendiente Emisión", "pendiente", 1, 1, 0],
    ["fia", "ETAPA EMISIÓN", "Póliza Emitida", "pendiente", 1, 1, 0],
    ["fia", "ETAPA EMISIÓN", "Póliza Entregada", "pendiente", 1, 1, 0],
    ["fia", "ETAPA FINAL", "Cerrado", "ganada", 1, 1, 1],
    ["fia", "ETAPA FINAL", "No Tomado por el Cliente", "perdida", 1, 0, 1],
    ["fia", "ETAPA FINAL", "Trámite Cancelado por la Compañía", "cancelada", 1, 1, 1],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Pendiente Cotizar", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Cotización Solicitada", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Cotización Recibida", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Cotización Presentada", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Seguimiento de Cotización", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA COTIZACIÓN", "Pendiente Cliente", "pendiente", 1, 0, 0],
    ["fia_viaje", "ETAPA EMISIÓN", "Pendiente Emisión", "pendiente", 1, 1, 0],
    ["fia_viaje", "ETAPA EMISIÓN", "Póliza Emitida", "pendiente", 1, 1, 0],
    ["fia_viaje", "ETAPA EMISIÓN", "Póliza Entregada", "pendiente", 1, 1, 0],
    ["fia_viaje", "ETAPA FINAL", "Cerrado", "ganada", 1, 1, 1],
    ["fia_viaje", "ETAPA FINAL", "No Tomado por el Cliente", "perdida", 1, 0, 1],
    ["fia_viaje", "ETAPA FINAL", "Trámite Cancelado por la Compañía", "cancelada", 1, 1, 1],
  ];

  // Las semillas y la normalización de status corren UNA sola vez: antes
  // corrían en cada arranque y pisaban lo que el gerente configuraba en
  // Opciones → Status (y reactivaban status eliminados).
  await runOnce("2026-10-27_seed_workflow_statuses", async () => {
    for (const [area, etapa, nombre, resultado, cotizacion, compania, cierre] of workflowStatuses) {
      await pool.query(
        `INSERT IGNORE INTO estados_gestion
          (id, tipo_estado, area, etapa, resultado, marca_cotizacion,
           marca_ingreso_compania, es_cierre, activo, nombre, creado_en, actualizado_en)
         VALUES (UUID(), 'gestion', ?, ?, ?, ?, ?, ?, 1, ?, NOW(), NOW())`,
        [area, etapa, resultado, cotizacion, compania, cierre, nombre],
      );
    }

    await pool.query(`
      UPDATE estados_gestion
      SET
        marca_cotizacion = CASE
          WHEN LOWER(COALESCE(etapa, '')) LIKE '%cotiz%' OR LOWER(nombre) LIKE '%cotiz%' THEN 1
          ELSE marca_cotizacion
        END,
        marca_ingreso_compania = CASE
          WHEN LOWER(COALESCE(etapa, '')) LIKE '%compa%' OR LOWER(COALESCE(etapa, '')) LIKE '%emisi%'
            OR LOWER(COALESCE(etapa, '')) LIKE '%final%' OR LOWER(nombre) LIKE 'ingresado a compa%' THEN 1
          ELSE marca_ingreso_compania
        END,
        resultado = CASE
        WHEN LOWER(nombre) IN ('cerrado', 'pago recibido', 'póliza emitida', 'poliza emitida', 'póliza entregada', 'poliza entregada', 'nuevo', 'nueva') THEN 'ganada'
        WHEN LOWER(nombre) LIKE 'no tomado%' THEN 'perdida'
        WHEN LOWER(nombre) LIKE 'cancelado por compa%' OR LOWER(nombre) LIKE 'trámite cancelado por%compa%' THEN 'cancelada'
        ELSE resultado
      END
    `);
  });

  // Corrección puntual: estos status de Gestión Comercial estaban como
  // "pendiente" (el patrón anterior no reconocía "por la compañía").
  await runOnce("2026-10-27_fix_status_resultados_comercial_v2", async () => {
    await pool.query(
      `UPDATE estados_gestion SET resultado = 'cancelada', es_cierre = 1
       WHERE area = 'comercial' AND nombre = 'Trámite cancelado por la compañía'`,
    );
    await pool.query(
      `UPDATE estados_gestion SET resultado = 'perdida', es_cierre = 1
       WHERE area = 'comercial' AND nombre = 'No interesado'`,
    );
  });

  // ── Cambios ISSA nov-2026 ────────────────────────────────────────────────
  // Varias cotizaciones (una por compañía) dentro de una misma gestión.
  // `registro_tabla` + `registro_id` apuntan a la gestión (ventas,
  // ventas_vida, ventas_salud o ventas_generales); sin FK porque es polimórfica
  // y la limpieza al borrar la gestión la hace el router.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cotizaciones_gestion (
      id               CHAR(36) PRIMARY KEY,
      registro_tabla   VARCHAR(40) NOT NULL,
      registro_id      CHAR(36) NOT NULL,
      tipo_cotizacion  VARCHAR(190) NULL,
      compania         VARCHAR(190) NOT NULL,
      producto         VARCHAR(190) NULL,
      moneda           VARCHAR(10) NOT NULL DEFAULT 'L',
      suma_asegurada   DECIMAL(15,2) NULL,
      prima            DECIMAL(15,2) NULL,
      fecha_cotizacion DATETIME NOT NULL,
      estado           VARCHAR(40) NOT NULL,
      elegida          TINYINT(1) NOT NULL DEFAULT 0,
      bloqueada        TINYINT(1) NOT NULL DEFAULT 0,
      observaciones    TEXT NULL,
      usuario_id       CHAR(36) NULL,
      creado_en        DATETIME NOT NULL,
      actualizado_en   DATETIME NOT NULL,
      INDEX idx_cotizaciones_gestion_registro (registro_tabla, registro_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Catálogo de tipos de cotización (aislado por portal, lo administra el
  // gerente desde Opciones).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS catalogo_tipos_cotizacion (
      id             CHAR(36) PRIMARY KEY,
      nombre         VARCHAR(190) NOT NULL,
      portal         VARCHAR(10) NOT NULL DEFAULT 'issa',
      creado_en      DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL,
      UNIQUE KEY uq_catalogo_tipos_cotizacion_nombre_portal (nombre, portal)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await runOnce("2026-11-15_seed_tipos_cotizacion", async () => {
    for (const nombre of ["Nueva", "Renovación", "Ajuste / Endoso", "Comparativo"]) {
      await pool.query(
        `INSERT IGNORE INTO catalogo_tipos_cotizacion (id, nombre, portal, creado_en, actualizado_en)
         VALUES (UUID(), ?, 'issa', NOW(), NOW())`,
        [nombre],
      );
    }
  });
  // FIA también registra cotizaciones por compañía: mismos tipos de partida.
  await runOnce("2026-11-25_seed_tipos_cotizacion_fia", async () => {
    for (const nombre of ["Nueva", "Renovación", "Ajuste / Endoso", "Comparativo"]) {
      await pool.query(
        `INSERT IGNORE INTO catalogo_tipos_cotizacion (id, nombre, portal, creado_en, actualizado_en)
         VALUES (UUID(), ?, 'fia', NOW(), NOW())`,
        [nombre],
      );
    }
  });

  // Personas y Daños también prospectan: reciben la etapa comercial (antes
  // todos sus status eran de cotización en adelante, lo que obligaba a tener
  // producto y compañía desde el primer registro).
  await runOnce("2026-11-15_etapa_comercial_personas_danos", async () => {
    for (const area of ["personas", "danos"]) {
      for (const nombre of [
        "Primer contacto realizado",
        "Cita programada",
        "Presentación realizada",
      ]) {
        await pool.query(
          `INSERT IGNORE INTO estados_gestion
            (id, tipo_estado, area, etapa, resultado, marca_cotizacion,
             marca_ingreso_compania, es_cierre, activo, nombre, creado_en, actualizado_en)
           VALUES (UUID(), 'gestion', ?, 'ETAPA COMERCIAL', 'pendiente', 0, 0, 0, 1, ?, NOW(), NOW())`,
          [area, nombre],
        );
      }
    }
  });

  // "Fecha de ingreso" = fecha_cotizacion (paso de prospecto a gestión). Los
  // registros que ya estaban en cotización o más adelante sin esa fecha la
  // toman de su fecha de registro, para que cuenten como gestión.
  await runOnce("2026-11-15_backfill_fecha_ingreso_gestion", async () => {
    for (const [tabla, columna, area] of [
      ["ventas", "estado_venta", "comercial"],
      ["ventas_vida", "estado", "personas"],
      ["ventas_salud", "estado", "personas"],
      ["ventas_generales", "estado", "danos"],
    ]) {
      await pool.query(
        `UPDATE ${tabla} v
         LEFT JOIN estados_gestion e ON e.area = ? AND e.nombre = v.${columna}
         SET v.fecha_cotizacion = v.fecha_ingreso
         WHERE v.fecha_cotizacion IS NULL
           AND (
             (e.marca_cotizacion = 1 AND e.resultado IN ('pendiente', 'ganada'))
             OR e.resultado = 'ganada'
             OR v.${columna} = 'Cerrado'
           )`,
        [area],
      );
    }
  });

  // ── Cotizaciones por compañía (ISSA, dic-2026) ───────────────────────────
  // "Rechazada" mezclaba dos cosas; en ISSA las descartadas por elegir otra
  // compañía pasan a "No elegida".
  await runOnce("2026-12-15_estado_no_elegida_issa", async () => {
    await pool.query(
      `UPDATE cotizaciones_gestion SET estado = 'No elegida'
       WHERE estado = 'Rechazada'
         AND registro_tabla IN ('ventas', 'ventas_vida', 'ventas_salud', 'ventas_generales')`,
    );
  });

  // Toda gestión ya cotizada tiene su cotización registrada, con la compañía que
  // tiene hoy. Solo agrega filas (reconocibles por la observación) y omite las
  // gestiones que ya tenían cotizaciones.
  await runOnce("2026-12-15_cotizaciones_desde_historial_issa", async () => {
    for (const [tabla, columnaStatus, columnaPrima] of [
      ["ventas", "estado_venta", "prima_neta_anual"],
      ["ventas_vida", "estado", "prima_basica"],
      ["ventas_salud", "estado", "prima_neta"],
      ["ventas_generales", "estado", "prima_neta"],
    ]) {
      await pool.query(
        `INSERT INTO cotizaciones_gestion
          (id, registro_tabla, registro_id, compania, producto, moneda, suma_asegurada, prima,
           fecha_cotizacion, estado, elegida, bloqueada, observaciones, usuario_id,
           creado_en, actualizado_en)
         SELECT UUID(), ?, v.id, TRIM(v.compania), NULLIF(TRIM(v.producto), ''), v.moneda,
           NULLIF(v.suma_asegurada, 0), NULLIF(v.${columnaPrima}, 0),
           COALESCE(v.fecha_cotizacion, v.fecha_ingreso),
           CASE
             WHEN v.resultado_comercial = 'ganada' THEN 'Aceptada'
             WHEN v.resultado_comercial = 'cancelada' THEN 'Declinada por la compañía'
             WHEN v.resultado_comercial = 'perdida' THEN 'No elegida'
             WHEN v.${columnaStatus} LIKE '%en proceso%'
               OR v.${columnaStatus} LIKE '%pendiente informaci%' THEN 'Solicitada'
             ELSE 'Enviada al cliente'
           END,
           IF(v.resultado_comercial = 'ganada', 1, 0), 0,
           'Registrada desde el historial de la gestión', v.usuario_propietario_id, NOW(), NOW()
         FROM ${tabla} v
         WHERE v.fecha_cotizacion IS NOT NULL
           AND TRIM(v.compania) <> ''
           AND NOT EXISTS (
             SELECT 1 FROM cotizaciones_gestion c
             WHERE c.registro_tabla = ? AND c.registro_id = v.id
           )`,
        [tabla, tabla],
      );
    }
  });

  await migrarProspectos();

  // Los status de la primera versión quedaron repetidos con los del flujo actual
  // ("Ajustes de cotización" / "Ajuste de cotización"...). Salen de los
  // formularios y de Catálogos, pero no se borran: las gestiones que los tienen
  // los conservan con su resultado. Si el gerente les puso etapa, los adoptó y
  // se respetan.
  await runOnce("2026-12-17_retirar_status_repetidos", async () => {
    await pool.query(
      `UPDATE estados_gestion SET activo = 0, actualizado_en = NOW()
       WHERE area = 'comercial' AND COALESCE(etapa, '') = '' AND nombre IN (?)`,
      [STATUS_REPETIDOS],
    );
  });

  await runOnce("2026-12-17_catalogos_fia", sembrarCatalogosFia);

  for (const [tabla, columna, area] of [
    ["ventas", "estado_venta", "comercial"],
    ["ventas_vida", "estado", "personas"],
    ["ventas_salud", "estado", "personas"],
    ["ventas_generales", "estado", "danos"],
    ["ventas_fia_salud", "estado", "fia"],
    ["ventas_fia_vida", "estado", "fia"],
    ["ventas_fia_viaje", "estado", "fia_viaje"],
  ]) {
    await pool.query(
      `UPDATE ${tabla} v
       LEFT JOIN estados_gestion e ON e.area = ? AND e.nombre = v.${columna}
       SET v.resultado_comercial = COALESCE(e.resultado, v.resultado_comercial, 'pendiente')`,
      [area],
    );
  }
};

const createPool = () => {
  pool = mysql.createPool({
    ...createConnectionConfig(true),
    waitForConnections: true,
    // En Vercel puede haber varias instancias a la vez: pocas conexiones cada una.
    connectionLimit: config.isServerless ? 3 : 10,
    namedPlaceholders: true,
    decimalNumbers: true,
  });
  // NOW() (sesiones, bitácora) debe usar la misma zona que Node.
  pool.pool.on("connection", (connection) => {
    connection.query("SET time_zone = ?", [config.appUtcOffset]);
  });
};

/**
 * Solo conecta, sin crear tablas ni migrar (Vercel): ahí el esquema se prepara
 * una vez con `npm run db:preparar`, no en cada arranque de la función.
 */
export const connectDatabase = async () => {
  if (!pool) createPool();
  await pool.query("SELECT 1");
};

export const initializeDatabase = async () => {
  createPool();

  if (!config.dbBootstrapEnabled) {
    await pool.query("SELECT 1");
    // Las migraciones de columnas corren siempre, incluso en producción sin
    // bootstrap completo, para que los ALTER TABLE se apliquen automáticamente.
    await runMigrations();
    return;
  }

  const connection = await mysql.createConnection(createConnectionConfig(false));
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.mysqlDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await connection.end();

  await pool.query("SELECT 1");

  for (const statement of schemaStatements) {
    await pool.query(statement);
  }

  await runMigrations();

  for (const nombre of defaultProductoSeeds) {
    await pool.query(
      `INSERT IGNORE INTO catalogo_productos (id, nombre, creado_en, actualizado_en) VALUES (?, ?, ?, ?)`,
      [randomUUID(), nombre, now(), now()],
    );
  }

  for (const nombre of defaultCompaniaSeeds) {
    await pool.query(
      `INSERT IGNORE INTO catalogo_companias (id, nombre, creado_en, actualizado_en) VALUES (?, ?, ?, ?)`,
      [randomUUID(), nombre, now(), now()],
    );
  }

  for (const nombre of defaultCanalSeeds) {
    await pool.query(
      `INSERT IGNORE INTO catalogo_canales (id, nombre, creado_en, actualizado_en) VALUES (?, ?, ?, ?)`,
      [randomUUID(), nombre, now(), now()],
    );
  }

  for (const rate of defaultVehicleRateSeeds) {
    const [duplicates] = await pool.query(
      `
      SELECT id
      FROM tasas_cotizador_vehiculos
      WHERE compania_id = ?
        AND modalidad = ?
        AND tipo_vehiculo = ?
        AND (
          (origen IS NULL AND ? IS NULL) OR
          origen = ?
        )
        AND (
          (suma_asegurada_min IS NULL AND ? IS NULL) OR
          suma_asegurada_min = ?
        )
        AND (
          (suma_asegurada_max IS NULL AND ? IS NULL) OR
          suma_asegurada_max = ?
        )
      LIMIT 1
      `,
      [
        rate.companiaId,
        rate.modalidad,
        rate.tipoVehiculo,
        rate.origen ?? null,
        rate.origen ?? null,
        rate.sumaAseguradaMin ?? null,
        rate.sumaAseguradaMin ?? null,
        rate.sumaAseguradaMax ?? null,
        rate.sumaAseguradaMax ?? null,
      ],
    );

    if (duplicates[0]) {
      continue;
    }

    await pool.query(
      `
      INSERT INTO tasas_cotizador_vehiculos (
        id,
        compania_id,
        modalidad,
        tipo_vehiculo,
        origen,
        suma_asegurada_min,
        suma_asegurada_max,
        tasa,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        randomUUID(),
        rate.companiaId,
        rate.modalidad,
        rate.tipoVehiculo,
        rate.origen ?? null,
        rate.sumaAseguradaMin ?? null,
        rate.sumaAseguradaMax ?? null,
        rate.tasa,
        now(),
        now(),
      ],
    );
  }

  for (const statement of migrationStatements) {
    await pool.query(statement);
  }

  const [rows] = await pool.query("SELECT COUNT(*) AS total FROM usuarios");
  if (rows[0].total === 0) {
    const timestamp = now();
    await pool.query(
      `
      INSERT INTO usuarios (
        id,
        nombre_usuario,
        nombre_completo,
        correo,
        rol,
        hash_contrasena,
        activo,
        creado_en,
        actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        randomUUID(),
        "Admin",
        "Administrador General",
        "admin@portalissa.local",
        "admin",
        hashPassword("Passw0rd26."),
        1,
        timestamp,
        timestamp,
      ],
    );
  }
};

export const getPool = () => {
  if (!pool) {
    throw new Error("La base de datos no ha sido inicializada");
  }

  return pool;
};

export const withTransaction = async (callback) => {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const cleanupExpiredSessions = async () => {
  if (!pool) return;
  await pool.query("DELETE FROM sesiones WHERE expira_en <= NOW()");
};
