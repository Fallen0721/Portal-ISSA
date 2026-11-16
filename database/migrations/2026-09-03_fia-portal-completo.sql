-- ============================================================================
--  Portal ISSA / Portal FIA — migración consolidada
--  Aplica TODO lo necesario cuando el servidor Node no corre runMigrations()
--  (p.ej. despliegue en Windows Server con IIS + SERVE/BOOTSTRAP deshabilitado).
--
--  Es idempotente: se puede ejecutar varias veces sin efectos secundarios.
--  Ejecutar conectado a la base `PortalIssa` (MySQL Workbench, HeidiSQL,
--  phpMyAdmin o `mysql -u root -p PortalIssa < este_archivo.sql`).
-- ============================================================================

USE `PortalIssa`;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. TABLAS DE GESTIÓN FIA  (Salud / Vida / Viaje)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ventas_fia_salud (
  id                     CHAR(36) PRIMARY KEY,
  numero_poliza          VARCHAR(120) NULL,
  fecha_ingreso          DATETIME NOT NULL,
  fecha_vigencia         DATETIME NULL,
  fecha_cierre           DATETIME NULL,
  fecha_cotizacion       DATETIME NULL,
  fecha_ingreso_compania DATETIME NULL,
  resultado_comercial    VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  motivo_perdida         VARCHAR(190) NULL,
  motivo_cancelacion     VARCHAR(190) NULL,
  asegurado              VARCHAR(190) NOT NULL,
  tipo                   VARCHAR(80) NOT NULL,
  tipo_gestion           VARCHAR(120) NULL,
  producto               VARCHAR(190) NOT NULL,
  compania               VARCHAR(190) NOT NULL,
  estado                 VARCHAR(80) NOT NULL,
  moneda                 VARCHAR(10) NOT NULL,
  suma_asegurada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_neta             DECIMAL(15,2) NULL,
  prima_planeada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_basica           DECIMAL(15,2) NULL,
  canal                  VARCHAR(80) NOT NULL,
  observaciones          TEXT NULL,
  vendedor_nombre        VARCHAR(190) NULL,
  creado_por_nombre      VARCHAR(190) NOT NULL,
  usuario_propietario_id CHAR(36) NOT NULL,
  deducible              DECIMAL(15,2) NULL,
  fecha_renovacion       DATETIME NULL,
  creado_en              DATETIME NOT NULL,
  actualizado_en         DATETIME NOT NULL,
  INDEX idx_ventas_fia_salud_usuario_propietario_id (usuario_propietario_id),
  INDEX idx_ventas_fia_salud_fecha_ingreso (fecha_ingreso),
  CONSTRAINT fk_ventas_fia_salud_usuario
    FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ventas_fia_vida (
  id                     CHAR(36) PRIMARY KEY,
  numero_poliza          VARCHAR(120) NULL,
  fecha_ingreso          DATETIME NOT NULL,
  fecha_vigencia         DATETIME NULL,
  fecha_cierre           DATETIME NULL,
  fecha_cotizacion       DATETIME NULL,
  fecha_ingreso_compania DATETIME NULL,
  resultado_comercial    VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  motivo_perdida         VARCHAR(190) NULL,
  motivo_cancelacion     VARCHAR(190) NULL,
  asegurado              VARCHAR(190) NOT NULL,
  tipo                   VARCHAR(80) NOT NULL,
  tipo_gestion           VARCHAR(120) NULL,
  producto               VARCHAR(190) NOT NULL,
  compania               VARCHAR(190) NOT NULL,
  estado                 VARCHAR(80) NOT NULL,
  moneda                 VARCHAR(10) NOT NULL,
  suma_asegurada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_neta             DECIMAL(15,2) NULL,
  prima_planeada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_basica           DECIMAL(15,2) NULL,
  canal                  VARCHAR(80) NOT NULL,
  observaciones          TEXT NULL,
  vendedor_nombre        VARCHAR(190) NULL,
  creado_por_nombre      VARCHAR(190) NOT NULL,
  usuario_propietario_id CHAR(36) NOT NULL,
  fecha_renovacion       DATETIME NULL,
  producto_detalle       VARCHAR(190) NULL,
  creado_en              DATETIME NOT NULL,
  actualizado_en         DATETIME NOT NULL,
  INDEX idx_ventas_fia_vida_usuario_propietario_id (usuario_propietario_id),
  INDEX idx_ventas_fia_vida_fecha_ingreso (fecha_ingreso),
  CONSTRAINT fk_ventas_fia_vida_usuario
    FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ventas_fia_viaje (
  id                     CHAR(36) PRIMARY KEY,
  numero_poliza          VARCHAR(120) NULL,
  fecha_ingreso          DATETIME NOT NULL,
  fecha_vigencia         DATETIME NULL,
  fecha_cierre           DATETIME NULL,
  fecha_cotizacion       DATETIME NULL,
  fecha_ingreso_compania DATETIME NULL,
  resultado_comercial    VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  motivo_perdida         VARCHAR(190) NULL,
  motivo_cancelacion     VARCHAR(190) NULL,
  asegurado              VARCHAR(190) NOT NULL,
  tipo                   VARCHAR(80) NOT NULL,
  tipo_gestion           VARCHAR(120) NULL,
  producto               VARCHAR(190) NOT NULL,
  compania               VARCHAR(190) NOT NULL,
  estado                 VARCHAR(80) NOT NULL,
  moneda                 VARCHAR(10) NOT NULL,
  suma_asegurada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_neta             DECIMAL(15,2) NULL,
  prima_planeada         DECIMAL(15,2) NOT NULL DEFAULT 0,
  prima_basica           DECIMAL(15,2) NULL,
  canal                  VARCHAR(80) NOT NULL,
  observaciones          TEXT NULL,
  vendedor_nombre        VARCHAR(190) NULL,
  creado_por_nombre      VARCHAR(190) NOT NULL,
  usuario_propietario_id CHAR(36) NOT NULL,
  tipo_poliza            VARCHAR(60) NULL,
  destino                VARCHAR(190) NULL,
  fecha_salida           DATETIME NULL,
  fecha_regreso          DATETIME NULL,
  cantidad_viajeros      INT NULL,
  creado_en              DATETIME NOT NULL,
  actualizado_en         DATETIME NOT NULL,
  INDEX idx_ventas_fia_viaje_usuario_propietario_id (usuario_propietario_id),
  INDEX idx_ventas_fia_viaje_fecha_ingreso (fecha_ingreso),
  CONSTRAINT fk_ventas_fia_viaje_usuario
    FOREIGN KEY (usuario_propietario_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. BITÁCORA (historial) de cada gestión FIA
-- ----------------------------------------------------------------------------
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
  INDEX idx_bitacora_fia_salud_creado_en (creado_en),
  CONSTRAINT fk_bitacora_fia_salud_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_fia_salud(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_fia_salud_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX idx_bitacora_fia_vida_creado_en (creado_en),
  CONSTRAINT fk_bitacora_fia_vida_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_fia_vida(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_fia_vida_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX idx_bitacora_fia_viaje_creado_en (creado_en),
  CONSTRAINT fk_bitacora_fia_viaje_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_fia_viaje(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_fia_viaje_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. METAS MENSUALES  (compartida ISSA + FIA; `tipo_meta` distingue)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS metas_mensuales (
  id                CHAR(36) PRIMARY KEY,
  vendedor_id       CHAR(36) NOT NULL,
  mes               INT NOT NULL,
  anio              INT NOT NULL,
  tipo_meta         VARCHAR(80) NOT NULL,
  porcentaje_manual DECIMAL(8,2) NULL,
  valor_manual      DECIMAL(15,2) NULL,
  creado_en         DATETIME NOT NULL,
  actualizado_en    DATETIME NOT NULL,
  UNIQUE KEY uq_metas_vendedor_periodo_tipo (vendedor_id, mes, anio, tipo_meta),
  INDEX idx_metas_mensuales_vendedor_id (vendedor_id),
  CONSTRAINT fk_metas_mensuales_usuario
    FOREIGN KEY (vendedor_id) REFERENCES usuarios(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. COLUMNAS NUEVAS  (ALTER guardado — no falla si ya existen)
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS pi_add_col;
DROP PROCEDURE IF EXISTS pi_apply;
DELIMITER //

CREATE PROCEDURE pi_add_col(IN p_tabla VARCHAR(64), IN p_col VARCHAR(64), IN p_def TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_tabla AND COLUMN_NAME = p_col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_tabla, '` ADD COLUMN `', p_col, '` ', p_def);
    PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
  END IF;
END //

CREATE PROCEDURE pi_apply()
BEGIN
  DECLARE i INT DEFAULT 0;
  DECLARE tabla VARCHAR(64);
  DECLARE idx_name VARCHAR(128);

  -- 4.a  usuarios.portal
  CALL pi_add_col('usuarios', 'portal', "VARCHAR(10) NOT NULL DEFAULT 'issa' AFTER rol");

  -- 4.b  Catálogos sin `area`: columna `portal` + unicidad (nombre, portal)
  WHILE i < 4 DO
    SET tabla = ELT(i + 1,
      'catalogo_canales', 'catalogo_tipos_gestion',
      'catalogo_vendedores', 'catalogo_ramos');

    CALL pi_add_col(tabla, 'portal', "VARCHAR(10) NOT NULL DEFAULT 'issa'");

    IF NOT EXISTS (
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tabla
        AND INDEX_NAME = CONCAT('uq_', tabla, '_nombre_portal')
    ) THEN
      SET idx_name = NULL;
      SELECT s.INDEX_NAME INTO idx_name
      FROM information_schema.STATISTICS s
      WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = tabla
        AND s.NON_UNIQUE = 0 AND s.INDEX_NAME <> 'PRIMARY'
      GROUP BY s.INDEX_NAME
      HAVING COUNT(*) = 1 AND MAX(s.COLUMN_NAME) = 'nombre'
      LIMIT 1;

      IF idx_name IS NOT NULL THEN
        SET @ddl = CONCAT('ALTER TABLE `', tabla, '` DROP INDEX `', idx_name, '`');
        PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
      END IF;

      SET @ddl = CONCAT('ALTER TABLE `', tabla,
        '` ADD UNIQUE KEY uq_', tabla, '_nombre_portal (nombre, portal)');
      PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
    END IF;

    SET i = i + 1;
  END WHILE;

  -- 4.c  Columnas de Productos / Compañías por si el DB es antiguo
  CALL pi_add_col('catalogo_productos', 'area', "VARCHAR(60) NOT NULL DEFAULT 'comercial'");
  CALL pi_add_col('catalogo_productos', 'compania', 'VARCHAR(190) NULL');
  CALL pi_add_col('catalogo_companias', 'area', 'VARCHAR(160) NULL');

  -- 4.d  estados_gestion: columnas + unicidad (area, nombre) que necesita el
  --      INSERT del bloque 6. Si el DB nunca corrió migraciones, puede tener
  --      la unicidad vieja (tipo_estado, nombre).
  CALL pi_add_col('estados_gestion', 'area', "VARCHAR(60) NOT NULL DEFAULT 'comercial'");
  CALL pi_add_col('estados_gestion', 'etapa', 'VARCHAR(120) NULL');
  CALL pi_add_col('estados_gestion', 'resultado', "VARCHAR(20) NOT NULL DEFAULT 'pendiente'");
  CALL pi_add_col('estados_gestion', 'marca_cotizacion', 'TINYINT(1) NOT NULL DEFAULT 0');
  CALL pi_add_col('estados_gestion', 'marca_ingreso_compania', 'TINYINT(1) NOT NULL DEFAULT 0');
  CALL pi_add_col('estados_gestion', 'es_cierre', 'TINYINT(1) NOT NULL DEFAULT 0');
  CALL pi_add_col('estados_gestion', 'activo', 'TINYINT(1) NOT NULL DEFAULT 1');

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'estados_gestion'
      AND INDEX_NAME = 'uq_estados_gestion_area_nombre'
  ) THEN
    SET idx_name = NULL;
    SELECT s.INDEX_NAME INTO idx_name
    FROM information_schema.STATISTICS s
    WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = 'estados_gestion'
      AND s.NON_UNIQUE = 0 AND s.INDEX_NAME <> 'PRIMARY'
    GROUP BY s.INDEX_NAME
    HAVING COUNT(*) >= 1 AND SUM(s.COLUMN_NAME = 'nombre') = 1
    LIMIT 1;
    IF idx_name IS NOT NULL THEN
      SET @ddl = CONCAT('ALTER TABLE estados_gestion DROP INDEX `', idx_name, '`');
      PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
    END IF;
    ALTER TABLE estados_gestion ADD UNIQUE KEY uq_estados_gestion_area_nombre (area, nombre);
  END IF;
END //

DELIMITER ;

CALL pi_apply();
DROP PROCEDURE pi_apply;
DROP PROCEDURE pi_add_col;

-- ----------------------------------------------------------------------------
-- 5. BACKFILL  del rol legacy `fia`  ->  portal 'fia' + rol 'fia_comercial'
-- ----------------------------------------------------------------------------
SET @old_safe = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;
UPDATE usuarios SET portal = 'fia', rol = 'fia_comercial' WHERE rol = 'fia';
SET SQL_SAFE_UPDATES = @old_safe;

-- ----------------------------------------------------------------------------
-- 6. STATUS del pipeline FIA  (áreas 'fia' y 'fia_viaje')
--    Requiere el índice UNIQUE (area, nombre) en estados_gestion.
-- ----------------------------------------------------------------------------
INSERT INTO estados_gestion
  (id, tipo_estado, area, etapa, resultado, marca_cotizacion, marca_ingreso_compania, es_cierre, activo, nombre, creado_en, actualizado_en)
VALUES
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Pendiente Cotizar',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Solicitada',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Esperando Respuesta Compañía',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Recibida',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Presentada',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Seguimiento de Cotización',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Ajuste de Cotización',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Pendiente Cliente',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA DOCUMENTACIÓN','pendiente',1,0,0,1,'Pendiente Documentos',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA DOCUMENTACIÓN','pendiente',1,0,0,1,'Pendiente Solicitud en Llenado',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA DOCUMENTACIÓN','pendiente',1,0,0,1,'Pendiente Exámenes',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA DOCUMENTACIÓN','pendiente',1,0,0,1,'Requerimiento Adicional',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COMPAÑÍA','pendiente',1,1,0,1,'Ingresado a Compañía',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COMPAÑÍA','pendiente',1,1,0,1,'En Evaluación',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COMPAÑÍA','pendiente',1,1,0,1,'Aprobado',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA COMPAÑÍA','pendiente',1,1,0,1,'Rechazado',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA EMISIÓN','pendiente',1,1,0,1,'Pendiente Emisión',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA EMISIÓN','pendiente',1,1,0,1,'Póliza Emitida',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA EMISIÓN','pendiente',1,1,0,1,'Póliza Entregada',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA FINAL','ganada',1,1,1,1,'Cerrado',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA FINAL','perdida',1,0,1,1,'No Tomado por el Cliente',NOW(),NOW()),
  (UUID(),'gestion','fia','ETAPA FINAL','cancelada',1,1,1,1,'Trámite Cancelado por la Compañía',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Pendiente Cotizar',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Solicitada',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Recibida',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Cotización Presentada',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Seguimiento de Cotización',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA COTIZACIÓN','pendiente',1,0,0,1,'Pendiente Cliente',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA EMISIÓN','pendiente',1,1,0,1,'Pendiente Emisión',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA EMISIÓN','pendiente',1,1,0,1,'Póliza Emitida',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA EMISIÓN','pendiente',1,1,0,1,'Póliza Entregada',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA FINAL','ganada',1,1,1,1,'Cerrado',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA FINAL','perdida',1,0,1,1,'No Tomado por el Cliente',NOW(),NOW()),
  (UUID(),'gestion','fia_viaje','ETAPA FINAL','cancelada',1,1,1,1,'Trámite Cancelado por la Compañía',NOW(),NOW())
ON DUPLICATE KEY UPDATE
  etapa = VALUES(etapa), resultado = VALUES(resultado),
  marca_cotizacion = VALUES(marca_cotizacion),
  marca_ingreso_compania = VALUES(marca_ingreso_compania),
  es_cierre = VALUES(es_cierre), activo = 1;

-- ============================================================================
--  FIN. Verificación rápida:
--    SHOW COLUMNS FROM usuarios LIKE 'portal';
--    SHOW COLUMNS FROM catalogo_canales LIKE 'portal';
--    SELECT area, COUNT(*) FROM estados_gestion WHERE area LIKE 'fia%' GROUP BY area;
--    SHOW TABLES LIKE 'ventas_fia_%';
-- ============================================================================
