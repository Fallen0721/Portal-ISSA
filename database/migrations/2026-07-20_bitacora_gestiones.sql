-- Portal ISSA - Bitácora (historial) para Riesgos Generales, Vida y Salud
-- Fecha: 2026-07-20
-- Replica bitacora_ventas (usada por Gestión Comercial) para las áreas de
-- Riesgos Generales (daños) y Personas (Vida, Salud), una tabla por área
-- porque cada una referencia una tabla de gestión distinta.
-- Compatible con MySQL 8.0. Ejecutar una sola vez.

CREATE TABLE IF NOT EXISTS bitacora_generales (
  id              CHAR(36) PRIMARY KEY,
  registro_id     CHAR(36) NOT NULL,
  usuario_id      CHAR(36) NULL,
  tipo            VARCHAR(20) NOT NULL,   -- 'estado' | 'actividad'
  contenido       TEXT NOT NULL,
  datos_extra     JSON NULL,              -- { de, a }
  fecha_inicio    DATETIME NULL,
  fecha_fin_aprox DATETIME NULL,
  finalizada      TINYINT(1) NOT NULL DEFAULT 0,
  finalizada_en   DATETIME NULL,
  creado_en       DATETIME NOT NULL,
  INDEX idx_bitacora_generales_registro_id (registro_id),
  INDEX idx_bitacora_generales_creado_en   (creado_en),
  CONSTRAINT fk_bitacora_generales_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_generales(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_generales_usuario
    FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)         ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bitacora_salud (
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
  INDEX idx_bitacora_salud_registro_id (registro_id),
  INDEX idx_bitacora_salud_creado_en   (creado_en),
  CONSTRAINT fk_bitacora_salud_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_salud(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_salud_usuario
    FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bitacora_vida (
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
  INDEX idx_bitacora_vida_registro_id (registro_id),
  INDEX idx_bitacora_vida_creado_en   (creado_en),
  CONSTRAINT fk_bitacora_vida_registro
    FOREIGN KEY (registro_id) REFERENCES ventas_vida(id) ON DELETE CASCADE,
  CONSTRAINT fk_bitacora_vida_usuario
    FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
