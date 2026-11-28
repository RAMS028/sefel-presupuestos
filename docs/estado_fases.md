# Estado de fases SEFEL

Actualizado: 28-11-2026. Este registro describe lo presente en el repositorio y separa implementación de evidencia. No reemplaza el Informe 2, el acta del equipo ni la aprobación del docente.

| Hito | Estado actual | Evidencia disponible | Pendiente / responsable |
|---|---|---|---|
| H1–H3: login/roles, recursos, precios e historial | Implementado en el MVP de escritorio, según el avance compartido. | Código Qt/C++, esquema PostgreSQL y trigger que protege el historial. | Ejecutar y registrar las pruebas funcionales y de seguridad de cada rol; adjuntar capturas o resultados reales. |
| S2: scraper, auditoría y actualización automática | Recortado del MVP; scraper y actualización automática no están implementados. | El esquema del escritorio no tiene tabla `auditoria`; el esquema de referencia de `database/schema.postgres.sql` sí la define, pero no está conectada al ejecutable. | Confirmar y firmar el recorte en ACT-35; decidir si auditoría queda como fase futura. |
| H4: validar cálculos con un APU real de SEFEL | No confirmado. | El MVP calcula costo unitario, cantidad y utilidad; hay casos manuales definidos. | El equipo debe proporcionar un APU real y comparar sus resultados con SEFEL; adjuntar fuente, operación y evidencia. |
| H5: APU, presupuestos y exportación | Implementado en el MVP: guardado, listado, eliminación múltiple y exportación `.xlsx`/CSV UTF-8. | Código de escritorio y casos de prueba actualizados. | Abrir archivos de ambos formatos en Excel/LibreOffice y registrar resultado; comprobar contra ACT-32. |
| H6: recortes acordados (ACT-35) | Recorte técnico aplicado a scraper/automatización y HU-07 a HU-10 persistentes. | README y alcance del ejecutable actualizados; el prototipo HTML permanece separado. | El informe compartido indica que falta el acta. El equipo/docente debe aprobar y firmar el recorte; el código no puede generar esa aprobación. |
| HU-07 a HU-10 | Cubiertas solo como prototipo HTML, sin persistencia en el ejecutable. | `docs/prototipo_sefel.html`. | Integrarlas requiere una fase posterior y requisitos/datos que no forman parte del MVP. |
| H7: validación final y seguridad | Pendiente de ejecución manual. El plan contiene 13 pruebas funcionales y 3 de seguridad; se añadió un smoke test SQL automatizado para reglas de base de datos, sin automatizar recorridos de interfaz. | `desktop/sefel/docs/pruebas_funcionales_mvp.md`, `tests/postgres_smoke.sql` y `.github/workflows/postgres-smoke.yml`; resultados manuales aún vacíos. | Ejecutar y registrar como mínimo los 6 casos funcionales y 2 de seguridad comprometidos originalmente. Probar también los casos ampliados. Revisar acceso a PostgreSQL: el MVP usa un usuario compartido y restringe pestañas en la interfaz. |
| H8: despliegue y respaldo | Paquete 1.0.12 publicado; ejecución de respaldo/restauración aún no evidenciada. | Release `v1.0.12` con asset `SEFEL-1.0.12-Windows.zip`; `desktop/sefel/database/backup_postgres.ps1`. | Ejecutar el script en el entorno de entrega, restaurar en una base temporal y conservar logs/captura sanitizados. |
| H9: entrega, acta y matriz de trazabilidad | Borrador de Informe 2 agregado; requiere datos institucionales, revisión y cierre de evidencias. | `docs/Informe_2.md`, código C++/Qt/PostgreSQL, release 1.0.12 y plan de pruebas. | Completar integrantes, asignatura, docente, fecha, matriz de trazabilidad, resultados ejecutados, acta ACT-35 y firmas. |

## Decisión de permisos que falta resolver

La matriz de permisos compartida propone lectura de APU para Jefe (solo sus proyectos) y Gerencia, y agrega un rol Administrador. Los casos de seguridad del MVP y el ejecutable actual restringen APU/presupuestos al Encargado de Presupuestos; el ejecutable tampoco maneja proyectos ni cuentas Administrador. No se amplió acceso en esta actualización para no inventar un permiso ni presentar aislamiento por proyecto inexistente. El equipo debe escoger una matriz aprobada antes de cambiar estos controles.

## Pruebas sin evidencia

Los resultados y capturas continúan pendientes hasta ejecutar las pruebas. La revisión del repositorio no constituye una prueba funcional. El informe consolidado y sus pendientes están en `docs/Informe_2.md`.
