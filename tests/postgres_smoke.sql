-- Smoke checks for PostgreSQL constraints and persistence in the desktop MVP.
-- Run only against a disposable database after schema.sql and seed.sql.
BEGIN;

DO $$
DECLARE
  rejected BOOLEAN := FALSE;
  user_id INTEGER;
  resource_id INTEGER;
  apu_id INTEGER;
  budget_id INTEGER;
  actual NUMERIC(16,2);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM rol WHERE nombre='ENCARGADO_PRESUPUESTOS')
     OR NOT EXISTS (SELECT 1 FROM rol WHERE nombre='JEFE_PROYECTO')
     OR NOT EXISTS (SELECT 1 FROM rol WHERE nombre='GERENCIA') THEN
    RAISE EXCEPTION 'Faltan roles seed del MVP';
  END IF;

  SELECT id_usuario INTO user_id FROM usuario WHERE email='presupuestos@sefel.local';
  IF user_id IS NULL THEN RAISE EXCEPTION 'Falta el usuario demo de presupuestos'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name='usuario'
      AND column_name='intentos_fallidos'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name='usuario'
      AND column_name='bloqueado_hasta'
  ) THEN
    RAISE EXCEPTION 'Faltan columnas para el control de intentos fallidos';
  END IF;

  UPDATE usuario SET intentos_fallidos=4,bloqueado_hasta=NULL WHERE id_usuario=user_id;
  UPDATE usuario
  SET intentos_fallidos=intentos_fallidos+1,
      bloqueado_hasta=CASE WHEN intentos_fallidos+1 >= 5
                           THEN now()+(15 * interval '1 minute') ELSE NULL END
  WHERE id_usuario=user_id;
  IF NOT EXISTS (
    SELECT 1 FROM usuario
    WHERE id_usuario=user_id AND intentos_fallidos=5 AND bloqueado_hasta > now()
  ) THEN
    RAISE EXCEPTION 'No se activó el bloqueo temporal al quinto intento';
  END IF;
  UPDATE usuario SET intentos_fallidos=0,bloqueado_hasta=NULL WHERE id_usuario=user_id;

  BEGIN
    INSERT INTO recurso(codigo,descripcion,unidad,tipo,precio_vigente)
    VALUES ('MAT-9999','test precio cero','u','MATERIAL',0);
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'El esquema aceptó un precio de recurso igual a cero'; END IF;

  INSERT INTO recurso(codigo,descripcion,unidad,tipo,precio_vigente)
  VALUES ('MAT-9999','Recurso smoke test','u','MATERIAL',100.00)
  RETURNING id_recurso INTO resource_id;

  INSERT INTO historial_precio(id_recurso,id_usuario,precio_anterior,precio_nuevo)
  VALUES (resource_id,user_id,NULL,100.00);
  rejected := FALSE;
  BEGIN
    UPDATE historial_precio SET precio_nuevo=110.00 WHERE id_recurso=resource_id;
  EXCEPTION WHEN raise_exception THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'El historial de precios permitió una modificación'; END IF;

  INSERT INTO apu(nombre,unidad) VALUES ('APU smoke test','u') RETURNING id_apu INTO apu_id;
  INSERT INTO apu_detalle(id_apu,id_recurso,cantidad) VALUES (apu_id,resource_id,2.0000);
  INSERT INTO presupuesto(nombre,utilidad_pct,total,id_usuario)
  VALUES ('Presupuesto smoke test',20.00,240.00,user_id)
  RETURNING id_presupuesto INTO budget_id;
  INSERT INTO partida(id_presupuesto,id_apu,descripcion,unidad,cantidad,costo_unitario_neto,costo_presupuestado)
  VALUES (budget_id,apu_id,'Partida smoke test','u',1.0000,200.00,240.00);

  SELECT costo_presupuestado INTO actual FROM partida WHERE id_presupuesto=budget_id;
  IF actual <> round(100.00 * 2.0000 * (1 + 20.00 / 100), 2) THEN
    RAISE EXCEPTION 'El costo presupuestado no coincide con el cálculo esperado';
  END IF;
END $$;

ROLLBACK;
