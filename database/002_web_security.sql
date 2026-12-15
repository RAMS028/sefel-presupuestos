-- Roles de aplicación y sesiones web. Ejecutar luego de 001_schema.postgres.sql.
-- Roles exclusivos de la aplicación web y ajustes compatibles con el esquema existente.
INSERT INTO rol (id_rol, nombre) VALUES
  (1, 'ENCARGADO_PRESUPUESTOS'),
  (2, 'JEFE_PROYECTO'),
  (3, 'GERENCIA'),
  (4, 'ADMINISTRADOR'),
  (5, 'SISTEMA')
ON CONFLICT (id_rol) DO NOTHING;

ALTER TABLE proyecto ADD COLUMN IF NOT EXISTS avance_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (avance_pct BETWEEN 0 AND 100);
ALTER TABLE proyecto ADD COLUMN IF NOT EXISTS ubicacion VARCHAR(150) NOT NULL DEFAULT '';
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS intentos_fallidos SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS bloqueado_hasta TIMESTAMPTZ;
ALTER TABLE presupuesto ADD COLUMN IF NOT EXISTS id_proyecto INTEGER REFERENCES proyecto(id_proyecto);
ALTER TABLE presupuesto ADD COLUMN IF NOT EXISTS nombre VARCHAR(150);
ALTER TABLE presupuesto ADD COLUMN IF NOT EXISTS id_usuario INTEGER REFERENCES usuario(id_usuario);
UPDATE presupuesto SET nombre='Presupuesto ' || id_presupuesto::text WHERE nombre IS NULL OR btrim(nombre)='';
UPDATE presupuesto SET id_usuario=(SELECT id_usuario FROM usuario ORDER BY id_usuario LIMIT 1)
WHERE id_usuario IS NULL AND EXISTS (SELECT 1 FROM usuario);

CREATE TABLE IF NOT EXISTS costo_real (
  id_costo SERIAL PRIMARY KEY,
  id_proyecto INTEGER NOT NULL REFERENCES proyecto(id_proyecto),
  id_partida INTEGER REFERENCES partida(id_partida),
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario),
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('EJECUCION','COMPRA')),
  categoria VARCHAR(10) NOT NULL CHECK (categoria IN ('DIRECTO','INDIRECTO')),
  estado VARCHAR(12) NOT NULL CHECK (estado IN ('COMPROMETIDO','EJECUTADO')),
  monto NUMERIC(16,2) NOT NULL CHECK (monto>0),
  descripcion VARCHAR(200),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  CHECK (categoria='INDIRECTO' OR id_partida IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS auditoria (
  id_auditoria SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario),
  accion VARCHAR(30) NOT NULL,
  entidad VARCHAR(30),
  id_entidad INTEGER,
  detalle VARCHAR(300),
  fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION proteger_auditoria_web() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'La auditoría es inmutable'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_web_auditoria_inmutable ON auditoria;
CREATE TRIGGER trg_web_auditoria_inmutable BEFORE UPDATE OR DELETE ON auditoria
FOR EACH ROW EXECUTE FUNCTION proteger_auditoria_web();

-- Se persiste solo el hash del token; expiración total y actividad se verifican en cada petición.
CREATE TABLE IF NOT EXISTS web_sesion (
  id_sesion BIGSERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  creada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actividad_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira_en TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_web_sesion_usuario ON web_sesion (id_usuario);
CREATE INDEX IF NOT EXISTS idx_web_sesion_expira ON web_sesion (expira_en);
CREATE INDEX IF NOT EXISTS idx_costo_proyecto_web ON costo_real(id_proyecto,estado);
CREATE INDEX IF NOT EXISTS idx_auditoria_fecha_web ON auditoria(fecha);
ALTER TABLE usuario ALTER COLUMN hash_clave TYPE VARCHAR(120);
ALTER TABLE recurso ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE apu ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE proyecto ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE presupuesto ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

-- Si no hay presupuestos, el próximo registro debe comenzar en 1. Nunca se
-- rebobina la secuencia cuando ya existen filas para evitar reutilizar IDs.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM presupuesto) THEN
    PERFORM setval(pg_get_serial_sequence('public.presupuesto','id_presupuesto')::regclass, 1, false);
  END IF;
END $$;

-- Restricciones idempotentes para validar códigos y precios del catálogo incluso fuera de la UI.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_web_recurso_codigo_tipo' AND conrelid='recurso'::regclass) THEN
    ALTER TABLE recurso ADD CONSTRAINT ck_web_recurso_codigo_tipo CHECK (
      codigo ~ '^(MAT|MO|EQP|HER)-[0-9]{4}$' AND
      ((tipo='MATERIAL' AND codigo LIKE 'MAT-%') OR
       (tipo='MANO_OBRA' AND codigo LIKE 'MO-%') OR
       (tipo='EQUIPO' AND codigo LIKE 'EQP-%') OR
       (tipo='HERRAMIENTA' AND codigo LIKE 'HER-%'))
    ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_web_recurso_precio_positivo' AND conrelid='recurso'::regclass) THEN
    ALTER TABLE recurso ADD CONSTRAINT ck_web_recurso_precio_positivo CHECK (precio_vigente > 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ck_web_historial_precio_positivo' AND conrelid='historial_precio'::regclass) THEN
    ALTER TABLE historial_precio ADD CONSTRAINT ck_web_historial_precio_positivo CHECK (precio_nuevo > 0) NOT VALID;
  END IF;
END $$;
