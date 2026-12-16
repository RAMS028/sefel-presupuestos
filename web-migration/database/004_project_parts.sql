-- Habilita partidas de control por proyecto, incluso antes de crear un presupuesto.
CREATE TABLE IF NOT EXISTS partida_proyecto (
  id_partida_proyecto SERIAL PRIMARY KEY,
  id_proyecto INTEGER NOT NULL REFERENCES proyecto(id_proyecto),
  descripcion VARCHAR(200) NOT NULL,
  unidad VARCHAR(30) NOT NULL DEFAULT 'un',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario),
  creada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partida_proyecto_activa
  ON partida_proyecto (id_proyecto, activo);

CREATE UNIQUE INDEX IF NOT EXISTS uq_partida_proyecto_nombre_activo
  ON partida_proyecto (id_proyecto, lower(descripcion))
  WHERE activo;

ALTER TABLE costo_real
  ADD COLUMN IF NOT EXISTS id_partida_proyecto INTEGER
  REFERENCES partida_proyecto(id_partida_proyecto);

-- Reemplaza la regla anterior para aceptar una partida de presupuesto o una
-- partida de control propia del proyecto en los costos directos.
DO $$
DECLARE constraint_row RECORD;
BEGIN
  FOR constraint_row IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.costo_real'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%categoria%'
      AND pg_get_constraintdef(oid) ILIKE '%id_partida%'
  LOOP
    EXECUTE format('ALTER TABLE public.costo_real DROP CONSTRAINT %I', constraint_row.conname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.costo_real'::regclass
      AND conname = 'ck_costo_real_partida_directa'
  ) THEN
    ALTER TABLE public.costo_real
      ADD CONSTRAINT ck_costo_real_partida_directa
      CHECK (categoria = 'INDIRECTO' OR id_partida IS NOT NULL OR id_partida_proyecto IS NOT NULL);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.costo_real'::regclass
      AND conname = 'ck_costo_real_una_partida'
  ) THEN
    ALTER TABLE public.costo_real
      ADD CONSTRAINT ck_costo_real_una_partida
      CHECK (id_partida IS NULL OR id_partida_proyecto IS NULL);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_costo_partida_proyecto
  ON costo_real (id_partida_proyecto);
