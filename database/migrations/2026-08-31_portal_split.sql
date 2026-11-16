-- Portal ISSA / Portal FIA - separación de portales desde el login
-- Añade la columna `portal` a `usuarios` y migra el rol legacy `fia`.
--
-- Reglas:
--   * Todos los usuarios existentes quedan en el portal 'issa' por defecto.
--   * El rol legacy `fia` se convierte en portal 'fia' + rol `fia_comercial`.
--   * El rol `admin` es global (ve ambos portales); se deja en portal 'issa'.

USE `PortalIssa`;

SET @PORTAL_ISSA_ADD_PORTAL = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN portal VARCHAR(10) NOT NULL DEFAULT ''issa'' AFTER rol',
    'SELECT ''columna portal ya existe'''
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'portal'
);
PREPARE portal_issa_add_portal_stmt FROM @PORTAL_ISSA_ADD_PORTAL;
EXECUTE portal_issa_add_portal_stmt;
DEALLOCATE PREPARE portal_issa_add_portal_stmt;

SET @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

UPDATE usuarios
SET portal = 'fia', rol = 'fia_comercial'
WHERE rol = 'fia';

SET SQL_SAFE_UPDATES = @PORTAL_ISSA_OLD_SQL_SAFE_UPDATES;
