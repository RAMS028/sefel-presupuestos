-- Datos ficticios opcionales para una primera demostración. No son precios reales.
INSERT INTO recurso (codigo, descripcion, unidad, tipo, precio_vigente) VALUES
  ('MAT-0001','Cemento Portland saco 25 kg','saco','MATERIAL',5490),
  ('MAT-0002','Arena gruesa','m3','MATERIAL',18900),
  ('MAT-0003','Grava 3/4','m3','MATERIAL',21500),
  ('MO-0001','Maestro albañil','hora','MANO_OBRA',9500),
  ('MO-0002','Ayudante','hora','MANO_OBRA',6200),
  ('EQP-0001','Betonera 150 L','dia','EQUIPO',25000)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO historial_precio (id_recurso, id_usuario, precio_anterior, precio_nuevo, origen)
SELECT r.id_recurso, u.id_usuario, NULL, r.precio_vigente, 'MANUAL'
FROM recurso r CROSS JOIN LATERAL (
  SELECT id_usuario FROM usuario ORDER BY id_usuario LIMIT 1
) u
WHERE r.codigo IN ('MAT-0001','MAT-0002','MAT-0003','MO-0001','MO-0002','EQP-0001')
  AND NOT EXISTS (SELECT 1 FROM historial_precio h WHERE h.id_recurso=r.id_recurso);

INSERT INTO apu (nombre, unidad)
SELECT 'Hormigón H25 elaborado en obra', 'm3'
WHERE NOT EXISTS (SELECT 1 FROM apu WHERE nombre='Hormigón H25 elaborado en obra');
INSERT INTO apu (nombre, unidad)
SELECT 'Albañilería ladrillo fiscal', 'm2'
WHERE NOT EXISTS (SELECT 1 FROM apu WHERE nombre='Albañilería ladrillo fiscal');

INSERT INTO apu_detalle (id_apu,id_recurso,cantidad)
SELECT a.id_apu,r.id_recurso,v.cantidad
FROM (VALUES ('Hormigón H25 elaborado en obra','MAT-0001',14.0),('Hormigón H25 elaborado en obra','MAT-0002',0.5),('Hormigón H25 elaborado en obra','MAT-0003',0.8),('Hormigón H25 elaborado en obra','MO-0001',4.0),('Hormigón H25 elaborado en obra','MO-0002',8.0),('Hormigón H25 elaborado en obra','EQP-0001',0.5),('Albañilería ladrillo fiscal','MAT-0001',0.6),('Albañilería ladrillo fiscal','MO-0001',1.2),('Albañilería ladrillo fiscal','MO-0002',1.2)) AS v(apu_nombre,codigo,cantidad)
JOIN apu a ON a.nombre=v.apu_nombre JOIN recurso r ON r.codigo=v.codigo
WHERE NOT EXISTS (SELECT 1 FROM apu_detalle d WHERE d.id_apu=a.id_apu AND d.id_recurso=r.id_recurso);

INSERT INTO cliente (nombre,rut) VALUES ('Inmobiliaria Andes (DEMO)','12.345.678-5')
ON CONFLICT (rut) DO NOTHING;
INSERT INTO proyecto (id_cliente,nombre,estado)
SELECT c.id_cliente,'Edificio Los Aromos (DEMO)','EN_EJECUCION' FROM cliente c
WHERE c.rut='12.345.678-5'
AND NOT EXISTS (SELECT 1 FROM proyecto p WHERE p.nombre='Edificio Los Aromos (DEMO)');
UPDATE proyecto SET avance_pct=55, ubicacion='Ñuñoa, Santiago' WHERE nombre='Edificio Los Aromos (DEMO)';

INSERT INTO presupuesto (id_proyecto,nombre,id_usuario,utilidad_pct,total)
SELECT p.id_proyecto,'Presupuesto de demostración',u.id_usuario,20,0 FROM proyecto p
CROSS JOIN LATERAL (SELECT id_usuario FROM usuario WHERE id_rol<>5 ORDER BY id_usuario LIMIT 1) u
WHERE p.nombre='Edificio Los Aromos (DEMO)'
AND NOT EXISTS (SELECT 1 FROM presupuesto b WHERE b.id_proyecto=p.id_proyecto);
INSERT INTO partida (id_presupuesto,id_apu,descripcion,unidad,cantidad,costo_unitario_neto,costo_presupuestado)
SELECT b.id_presupuesto,a.id_apu,a.nombre,a.unidad,100,
       COALESCE((SELECT SUM(r.precio_vigente*d.cantidad) FROM apu_detalle d JOIN recurso r USING(id_recurso) WHERE d.id_apu=a.id_apu),0),
       COALESCE((SELECT SUM(r.precio_vigente*d.cantidad) FROM apu_detalle d JOIN recurso r USING(id_recurso) WHERE d.id_apu=a.id_apu),0)*100
FROM presupuesto b JOIN proyecto p USING(id_proyecto) JOIN apu a ON a.nombre IN ('Hormigón H25 elaborado en obra','Albañilería ladrillo fiscal')
WHERE p.nombre='Edificio Los Aromos (DEMO)'
AND NOT EXISTS (SELECT 1 FROM partida x WHERE x.id_presupuesto=b.id_presupuesto AND x.id_apu=a.id_apu);
