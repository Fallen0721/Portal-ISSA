
SET @PORTAL_ISSA_ADD_ACTIVO = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE estados_gestion ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1 AFTER es_cierre',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'estados_gestion'
    AND COLUMN_NAME = 'activo'
);
PREPARE portal_issa_add_activo_stmt FROM @PORTAL_ISSA_ADD_ACTIVO;
EXECUTE portal_issa_add_activo_stmt;
DEALLOCATE PREPARE portal_issa_add_activo_stmt;

SET @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

DROP TEMPORARY TABLE IF EXISTS status_portal_issa;
CREATE TEMPORARY TABLE status_portal_issa (
  area VARCHAR(60) NOT NULL,
  etapa VARCHAR(120) NOT NULL,
  nombre VARCHAR(190) NOT NULL,
  resultado VARCHAR(20) NOT NULL,
  marca_cotizacion TINYINT(1) NOT NULL,
  marca_ingreso_compania TINYINT(1) NOT NULL,
  es_cierre TINYINT(1) NOT NULL,
  PRIMARY KEY (area, nombre)
);

INSERT INTO status_portal_issa VALUES
  ('comercial', 'ETAPA COMERCIAL', 'Primer contacto realizado', 'pendiente', 0, 0, 0),
  ('comercial', 'ETAPA COMERCIAL', 'Cita programada', 'pendiente', 0, 0, 0),
  ('comercial', 'ETAPA COMERCIAL', 'Presentación realizada', 'pendiente', 0, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Pendiente información para cotizar', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Cotización en proceso', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Ajuste de cotización', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Cotización presentada', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Seguimiento de cotización', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA COTIZACIÓN', 'Pendiente decisión del cliente', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA TRÁMITE', 'Solicitud en llenado', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA TRÁMITE', 'Requerimientos adicionales', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA TRÁMITE', 'En revisión interna', 'pendiente', 1, 0, 0),
  ('comercial', 'ETAPA TRÁMITE', 'Ingresado a compañía', 'pendiente', 1, 1, 0),
  ('comercial', 'ETAPA COMPAÑÍA', 'En evaluación por compañía', 'pendiente', 1, 1, 0),
  ('comercial', 'ETAPA COMPAÑÍA', 'Aprobado por compañía', 'pendiente', 1, 1, 0),
  ('comercial', 'ETAPA PAGO', 'Pago pendiente', 'pendiente', 1, 1, 0),
  ('comercial', 'ETAPA PAGO', 'Pago recibido', 'ganada', 1, 1, 1),
  ('comercial', 'ETAPA POSTVENTA', 'Póliza emitida', 'ganada', 1, 1, 1),
  ('comercial', 'ETAPA POSTVENTA', 'Póliza entregada', 'ganada', 1, 1, 1),
  ('comercial', 'ETAPA FINAL', 'Cerrado', 'ganada', 1, 1, 1),
  ('comercial', 'ETAPA FINAL', 'No tomado por el cliente', 'perdida', 1, 0, 1),
  ('comercial', 'ETAPA FINAL', 'Cancelado por compañía', 'cancelada', 1, 1, 1),

  ('personas', 'ETAPA COTIZACIÓN', 'Pendiente información para cotizar', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA COTIZACIÓN', 'Cotización en proceso', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA COTIZACIÓN', 'Ajuste de cotización', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA COTIZACIÓN', 'Cotización presentada', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA COTIZACIÓN', 'Seguimiento de cotización', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA COTIZACIÓN', 'Pendiente decisión del cliente', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA DOCUMENTACIÓN', 'Solicitud en llenado', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA DOCUMENTACIÓN', 'Requerimientos adicionales', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA DOCUMENTACIÓN', 'En revisión interna', 'pendiente', 1, 0, 0),
  ('personas', 'ETAPA DOCUMENTACIÓN', 'Ingresado a compañía', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA COMPAÑÍA', 'En evaluación por compañía', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA COMPAÑÍA', 'Aprobado por compañía', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA EMISIÓN', 'Pago pendiente', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA EMISIÓN', 'Pago recibido', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA EMISIÓN', 'Póliza emitida', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA EMISIÓN', 'Póliza entregada', 'pendiente', 1, 1, 0),
  ('personas', 'ETAPA FINAL', 'Cerrado', 'ganada', 1, 1, 1),
  ('personas', 'ETAPA FINAL', 'No tomado por el cliente', 'perdida', 1, 0, 1),
  ('personas', 'ETAPA FINAL', 'Cancelado por compañía', 'cancelada', 1, 1, 1),

  ('danos', 'ETAPA COTIZACIÓN', 'Pendiente información para cotizar', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA COTIZACIÓN', 'Cotización en proceso', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA COTIZACIÓN', 'Ajuste de cotización', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA COTIZACIÓN', 'Cotización presentada', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA COTIZACIÓN', 'Seguimiento de cotización', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA COTIZACIÓN', 'Pendiente decisión del cliente', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA DOCUMENTACIÓN / INSPECCIÓN', 'Pendiente documentación', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA DOCUMENTACIÓN / INSPECCIÓN', 'Documentación completa', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA DOCUMENTACIÓN / INSPECCIÓN', 'Inspección pendiente', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA DOCUMENTACIÓN / INSPECCIÓN', 'Inspección realizada', 'pendiente', 1, 0, 0),
  ('danos', 'ETAPA DOCUMENTACIÓN / INSPECCIÓN', 'Ingresado a compañía', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA COMPAÑÍA', 'En evaluación por compañía', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA COMPAÑÍA', 'Aprobado por compañía', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA EMISIÓN', 'Pago pendiente', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA EMISIÓN', 'Pago recibido', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA EMISIÓN', 'Póliza emitida', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA EMISIÓN', 'Póliza entregada', 'pendiente', 1, 1, 0),
  ('danos', 'ETAPA FINAL', 'Cerrado', 'ganada', 1, 1, 1),
  ('danos', 'ETAPA FINAL', 'No tomado por el cliente', 'perdida', 1, 0, 1),
  ('danos', 'ETAPA FINAL', 'Cancelado por compañía', 'cancelada', 1, 1, 1);

-- Los status anteriores quedan históricos, no se eliminan.
UPDATE estados_gestion SET activo = 0;

UPDATE estados_gestion e
INNER JOIN status_portal_issa s ON s.area = e.area AND s.nombre = e.nombre
SET e.tipo_estado = 'gestion',
    e.etapa = s.etapa,
    e.resultado = s.resultado,
    e.marca_cotizacion = s.marca_cotizacion,
    e.marca_ingreso_compania = s.marca_ingreso_compania,
    e.es_cierre = s.es_cierre,
    e.activo = 1,
    e.actualizado_en = NOW();

INSERT INTO estados_gestion (
  id, tipo_estado, area, etapa, resultado, marca_cotizacion,
  marca_ingreso_compania, es_cierre, activo, nombre, creado_en, actualizado_en
)
SELECT
  UUID(), 'gestion', s.area, s.etapa, s.resultado, s.marca_cotizacion,
  s.marca_ingreso_compania, s.es_cierre, 1, s.nombre, NOW(), NOW()
FROM status_portal_issa s
LEFT JOIN estados_gestion e ON e.area = s.area AND e.nombre = s.nombre
WHERE e.id IS NULL;

DROP TEMPORARY TABLE status_portal_issa;

SET SQL_SAFE_UPDATES = @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES;

-- Debe mostrar únicamente status activos y separados por área.
SELECT area, etapa, nombre, resultado
FROM estados_gestion
WHERE activo = 1
ORDER BY area, etapa, nombre;
