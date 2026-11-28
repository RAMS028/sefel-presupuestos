# Estado de fases SEFEL

Actualizado: 28-11-2026. Este registro describe lo presente en el repositorio y separa implementación de evidencia. No reemplaza el Informe 2, el acta del equipo ni la aprobación del docente.

| Hito | Estado actual | Evidencia disponible | Pendiente / responsable |
|---|---|---|---|
| H1–H3: login/roles, recursos, precios e historial | Implementado en el MVP de escritorio, según el avance compartido. | Código Qt/C++, esquema PostgreSQL y trigger que protege el historial. | Ejecutar y registrar las pruebas funcionales y de seguridad de cada rol; adjuntar capturas o resultados reales. |
| S2: scraper, auditoría y actualización automática | Recortado del MVP según ACT-35; no está implementado. | No hay módulos ni tablas para estas funciones. | Dejar fuera del entregable ejecutable o planificarlo como fase futura mediante acuerdo del equipo. |
| H4: validar cálculos con un APU real de SEFEL | No confirmado. | El MVP calcula costo unitario, cantidad y utilidad; hay casos manuales definidos. | El equipo debe proporcionar un APU real y comparar sus resultados con SEFEL; adjuntar fuente, operación y evidencia. |
| H5: APU, presupuestos y exportación | Implementado en el MVP: guardado, listado, eliminación múltiple y exportación `.xlsx`/CSV UTF-8. | Código de escritorio y casos de prueba actualizados. | Abrir archivos de ambos formatos en Excel/LibreOffice y registrar resultado; comprobar contra ACT-32. |
| H6: recortes acordados (ACT-35) | Recorte técnico aplicado a scraper/automatización y HU-07 a HU-10 persistentes. | README y alcance del ejecutable actualizados; el prototipo HTML permanece separado. | El informe compartido indica que falta el acta. El equipo/docente debe aprobar y firmar el recorte; el código no puede generar esa aprobación. |
| HU-07 a HU-10 | Cubiertas solo como prototipo HTML, sin persistencia en el ejecutable. | `docs/prototipo_sefel.html`. | Integrarlas requiere una fase posterior y requisitos/datos que no forman parte del MVP. |
| H7: validación final y seguridad | Parcial; compilación y casos definidos, sin resultados de pruebas adjuntos. | `desktop/sefel/docs/pruebas_funcionales_mvp.md`; el build C++/Qt se compiló durante esta actualización. | Ejecutar las pruebas con PostgreSQL y los tres roles, registrar resultado y evidencia. Revisar permisos del servidor PostgreSQL: el MVP controla pestañas en la interfaz y no implementa aislamiento por proyecto. |
| H8: despliegue y respaldo | Parcial a implementado: paquete Windows con runtime y guía; script `pg_dump` añadido. | ZIP de Windows en Releases; `desktop/sefel/database/backup_postgres.ps1`. | Ejecutar el respaldo en el equipo de entrega y hacer una restauración de prueba en una base temporal; guardar logs/captura sin publicar datos reales. |
| H9: entrega, acta y matriz de trazabilidad | Parcial. Este archivo registra el estado; el README ya declara C++/Qt/PostgreSQL. | Código, ZIP de Windows, casos de prueba y este registro. | El archivo del Informe 2 no está en el repositorio. Actualizar allí la tabla de avance y el stack; completar matriz final, acta, firmas y evidencia de pruebas con el equipo. |

## Decisión de permisos que falta resolver

La matriz de permisos compartida propone lectura de APU para Jefe (solo sus proyectos) y Gerencia, y agrega un rol Administrador. Los casos de seguridad del MVP y el ejecutable actual restringen APU/presupuestos al Encargado de Presupuestos; el ejecutable tampoco maneja proyectos ni cuentas Administrador. No se amplió acceso en esta actualización para no inventar un permiso ni presentar aislamiento por proyecto inexistente. El equipo debe escoger una matriz aprobada antes de cambiar estos controles.

## Pruebas sin evidencia

Los resultados y capturas de las pruebas continúan sin completar hasta que se ejecuten en el equipo de validación. La compilación comprueba que el código construye, pero no prueba el flujo contra una base de datos ni reemplaza la revisión de seguridad.
