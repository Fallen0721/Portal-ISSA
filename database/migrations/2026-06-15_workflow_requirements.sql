-- Portal ISSA - Requisitos de flujo comercial/personas/danos
-- Fecha: 2026-06-15
-- Compatible con MySQL 8.0. Ejecutar una sola vez, antes de desplegar la API.
-- No volver a ejecutar los ALTER TABLE después de creadas las columnas.

ALTER TABLE estados_gestion
  ADD COLUMN resultado VARCHAR(20) NOT NULL DEFAULT 'pendiente' AFTER etapa,
  ADD COLUMN marca_cotizacion TINYINT(1) NOT NULL DEFAULT 0 AFTER resultado,
  ADD COLUMN marca_ingreso_compania TINYINT(1) NOT NULL DEFAULT 0 AFTER marca_cotizacion;

ALTER TABLE ventas
  ADD COLUMN fecha_cotizacion DATETIME NULL AFTER fecha_vigencia,
  ADD COLUMN fecha_ingreso_compania DATETIME NULL AFTER fecha_cotizacion,
  ADD COLUMN resultado_comercial VARCHAR(20) NOT NULL DEFAULT 'pendiente' AFTER fecha_cierre,
  ADD COLUMN motivo_perdida VARCHAR(190) NULL AFTER resultado_comercial,
  ADD COLUMN motivo_cancelacion VARCHAR(190) NULL AFTER motivo_perdida;

ALTER TABLE ventas_vida
  ADD COLUMN fecha_cotizacion DATETIME NULL AFTER fecha_vigencia,
  ADD COLUMN fecha_ingreso_compania DATETIME NULL AFTER fecha_cotizacion,
  ADD COLUMN resultado_comercial VARCHAR(20) NOT NULL DEFAULT 'pendiente' AFTER fecha_cierre,
  ADD COLUMN motivo_perdida VARCHAR(190) NULL AFTER resultado_comercial,
  ADD COLUMN motivo_cancelacion VARCHAR(190) NULL AFTER motivo_perdida;

ALTER TABLE ventas_salud
  ADD COLUMN fecha_cotizacion DATETIME NULL AFTER fecha_vigencia,
  ADD COLUMN fecha_ingreso_compania DATETIME NULL AFTER fecha_cotizacion,
  ADD COLUMN resultado_comercial VARCHAR(20) NOT NULL DEFAULT 'pendiente' AFTER fecha_cierre,
  ADD COLUMN motivo_perdida VARCHAR(190) NULL AFTER resultado_comercial,
  ADD COLUMN motivo_cancelacion VARCHAR(190) NULL AFTER motivo_perdida;

ALTER TABLE ventas_generales
  ADD COLUMN fecha_cotizacion DATETIME NULL AFTER fecha_vigencia,
  ADD COLUMN fecha_ingreso_compania DATETIME NULL AFTER fecha_cotizacion,
  ADD COLUMN resultado_comercial VARCHAR(20) NOT NULL DEFAULT 'pendiente' AFTER fecha_cierre,
  ADD COLUMN motivo_perdida VARCHAR(190) NULL AFTER resultado_comercial,
  ADD COLUMN motivo_cancelacion VARCHAR(190) NULL AFTER motivo_perdida;

INSERT INTO estados_gestion
  (id, tipo_estado, area, etapa, resultado, marca_cotizacion,
   marca_ingreso_compania, es_cierre, nombre, creado_en, actualizado_en)
VALUES
  (UUID(), 'gestion', 'comercial', 'ETAPA COMERCIAL', 'pendiente', 0, 0, 0, 'Primer contacto realizado', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COMERCIAL', 'pendiente', 0, 0, 0, 'Cita programada', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COMERCIAL', 'pendiente', 0, 0, 0, 'Presentación realizada', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Pendiente información para cotizar', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Cotización en proceso', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Ajuste de cotización', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Cotización presentada', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Seguimiento de cotización', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COTIZACIÓN', 'pendiente', 1, 0, 0, 'Pendiente decisión del cliente', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA TRÁMITE', 'pendiente', 1, 0, 0, 'Solicitud en llenado', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA TRÁMITE', 'pendiente', 1, 0, 0, 'Requerimientos adicionales', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA TRÁMITE', 'pendiente', 1, 0, 0, 'En revisión interna', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA TRÁMITE', 'pendiente', 1, 1, 0, 'Ingresado a compañía', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COMPAÑÍA', 'pendiente', 1, 1, 0, 'En evaluación por compañía', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA COMPAÑÍA', 'pendiente', 1, 1, 0, 'Aprobado por compañía', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA PAGO', 'pendiente', 1, 1, 0, 'Pago pendiente', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA PAGO', 'ganada', 1, 1, 1, 'Pago recibido', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA POSTVENTA', 'ganada', 1, 1, 1, 'Póliza emitida', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA POSTVENTA', 'ganada', 1, 1, 1, 'Póliza entregada', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA FINAL', 'ganada', 1, 1, 1, 'Cerrado', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA FINAL', 'perdida', 1, 0, 1, 'No tomado por el cliente', NOW(), NOW()),
  (UUID(), 'gestion', 'comercial', 'ETAPA FINAL', 'cancelada', 1, 1, 1, 'Cancelado por compañía', NOW(), NOW())
ON DUPLICATE KEY UPDATE
  etapa = VALUES(etapa),
  resultado = VALUES(resultado),
  marca_cotizacion = VALUES(marca_cotizacion),
  marca_ingreso_compania = VALUES(marca_ingreso_compania),
  es_cierre = VALUES(es_cierre),
  actualizado_en = NOW();

-- Clasifica status históricos de todas las áreas sin eliminar ni renombrar datos.
-- Se desactiva temporalmente el modo seguro para permitir actualizaciones masivas.
SET @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

UPDATE estados_gestion
SET
  marca_cotizacion = CASE
    WHEN LOWER(COALESCE(etapa, '')) LIKE '%cotiz%'
      OR LOWER(nombre) LIKE '%cotiz%' THEN 1
    ELSE marca_cotizacion
  END,
  marca_ingreso_compania = CASE
    WHEN LOWER(COALESCE(etapa, '')) LIKE '%compa%'
      OR LOWER(COALESCE(etapa, '')) LIKE '%emisi%'
      OR LOWER(COALESCE(etapa, '')) LIKE '%final%'
      OR LOWER(nombre) LIKE 'ingresado a compa%' THEN 1
    ELSE marca_ingreso_compania
  END,
  resultado = CASE
    WHEN LOWER(nombre) IN (
      'cerrado', 'pago recibido', 'póliza emitida', 'poliza emitida',
      'póliza entregada', 'poliza entregada', 'nuevo', 'nueva'
    ) THEN 'ganada'
    WHEN LOWER(nombre) LIKE 'no tomado%' THEN 'perdida'
    WHEN LOWER(nombre) LIKE 'cancelado por compa%'
      OR LOWER(nombre) LIKE 'trámite cancelado por compa%'
      OR LOWER(nombre) LIKE 'tramite cancelado por compa%' THEN 'cancelada'
    ELSE resultado
  END;

UPDATE ventas v
LEFT JOIN estados_gestion e
  ON e.area = 'comercial' AND e.nombre = v.estado_venta
SET v.resultado_comercial = COALESCE(e.resultado, 'pendiente');

UPDATE ventas_vida v
LEFT JOIN estados_gestion e
  ON e.area = 'personas' AND e.nombre = v.estado
SET v.resultado_comercial = COALESCE(e.resultado, 'pendiente');

UPDATE ventas_salud v
LEFT JOIN estados_gestion e
  ON e.area = 'personas' AND e.nombre = v.estado
SET v.resultado_comercial = COALESCE(e.resultado, 'pendiente');

UPDATE ventas_generales v
LEFT JOIN estados_gestion e
  ON e.area = 'danos' AND e.nombre = v.estado
SET v.resultado_comercial = COALESCE(e.resultado, 'pendiente');

-- Verificación final: todos estos valores deben ser 0.
SELECT 'ventas' tabla, COUNT(*) resultados_invalidos
FROM ventas
WHERE resultado_comercial NOT IN ('pendiente', 'ganada', 'perdida', 'cancelada')
UNION ALL
SELECT 'ventas_vida', COUNT(*) FROM ventas_vida
WHERE resultado_comercial NOT IN ('pendiente', 'ganada', 'perdida', 'cancelada')
UNION ALL
SELECT 'ventas_salud', COUNT(*) FROM ventas_salud
WHERE resultado_comercial NOT IN ('pendiente', 'ganada', 'perdida', 'cancelada')
UNION ALL
SELECT 'ventas_generales', COUNT(*) FROM ventas_generales
WHERE resultado_comercial NOT IN ('pendiente', 'ganada', 'perdida', 'cancelada');

SET SQL_SAFE_UPDATES = @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES;
