-- Aislamiento de catálogos por portal (ISSA / FIA).
-- Añade la columna `portal` a los catálogos sin `area` y cambia la unicidad de
-- `nombre` a `(nombre, portal)`. Todas las filas existentes quedan en 'issa'.
-- (El servidor también aplica esto solo al arrancar, en runMigrations().)

USE `PortalIssa`;

DROP PROCEDURE IF EXISTS portal_issa_catalog_portal;
DELIMITER //
CREATE PROCEDURE portal_issa_catalog_portal()
BEGIN
  DECLARE i INT DEFAULT 0;
  DECLARE tabla VARCHAR(64);
  DECLARE idx_name VARCHAR(128);

  WHILE i < 4 DO
    SET tabla = ELT(i + 1,
      'catalogo_canales', 'catalogo_tipos_gestion',
      'catalogo_vendedores', 'catalogo_ramos');

    -- 1. columna portal
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tabla AND COLUMN_NAME = 'portal'
    ) THEN
      SET @ddl = CONCAT('ALTER TABLE `', tabla,
        '` ADD COLUMN portal VARCHAR(10) NOT NULL DEFAULT ''issa''');
      PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
    END IF;

    -- 2. índice UNIQUE(nombre) -> UNIQUE(nombre, portal)
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tabla
        AND INDEX_NAME = CONCAT('uq_', tabla, '_nombre_portal')
    ) THEN
      SELECT s.INDEX_NAME INTO idx_name
      FROM information_schema.STATISTICS s
      WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = tabla
        AND s.NON_UNIQUE = 0 AND s.INDEX_NAME <> 'PRIMARY'
      GROUP BY s.INDEX_NAME
      HAVING COUNT(*) = 1
         AND MAX(s.COLUMN_NAME) = 'nombre'
      LIMIT 1;

      IF idx_name IS NOT NULL THEN
        SET @ddl = CONCAT('ALTER TABLE `', tabla, '` DROP INDEX `', idx_name, '`');
        PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
        SET idx_name = NULL;
      END IF;

      SET @ddl = CONCAT('ALTER TABLE `', tabla, '` ADD UNIQUE KEY uq_',
        tabla, '_nombre_portal (nombre, portal)');
      PREPARE s FROM @ddl; EXECUTE s; DEALLOCATE PREPARE s;
    END IF;

    SET i = i + 1;
  END WHILE;
END //
DELIMITER ;

CALL portal_issa_catalog_portal();
DROP PROCEDURE portal_issa_catalog_portal;
