# Informe 2 — avance y estado de entrega SEFEL

> **Borrador de trabajo.** Completar integrantes, asignatura, docente y fecha institucional antes de entregar. Este archivo no reemplaza el acta ACT-35 ni contiene aprobaciones o resultados que el equipo todavía no haya producido.

| Dato | Valor |
|---|---|
| Proyecto | Sistema de Estimación de Faenas y Elaboración de Listados (SEFEL) |
| Equipo | **Pendiente de completar por el equipo** |
| Asignatura / sección | **Pendiente de completar** |
| Docente | **Pendiente de completar** |
| Fecha de entrega | **Pendiente de confirmar** |
| Versión revisada | SEFEL Desktop 1.0.12 para Windows x64 |
| Estado del documento | Borrador; requiere revisión del equipo y del docente |

## 1. Resumen

SEFEL mantiene un MVP de escritorio para administrar recursos, precios, análisis de precios unitarios (APU), presupuestos y exportación. El alcance ejecutable cubre HU-01 a HU-06. Las HU-07 a HU-10 siguen como prototipo HTML y no guardan datos en el ejecutable.

El repositorio publica el paquete Windows **1.0.12**. La publicación contiene el archivo `SEFEL-1.0.12-Windows.zip`; la versión anterior 1.0.11 también está disponible en Releases. La publicación 1.0.12 es la referencia para la entrega actual.

## 2. Stack tecnológico vigente

| Capa | Tecnología |
|---|---|
| Aplicación de escritorio | C++17, Qt 6 Widgets y Qt SQL |
| Persistencia | PostgreSQL |
| Conexión PostgreSQL | Controlador Qt QPSQL |
| Exportación | XLSX y CSV UTF-8 |
| Distribución | Paquete Windows x64 con runtime Qt |
| Prototipo de HU-07 a HU-10 | HTML; sin persistencia en el MVP |

**React y Node.js no son el stack de la aplicación de escritorio actual.** No se deben mantener como tecnologías implementadas en la tabla de avance salvo que se refieran a otro prototipo o servicio, que debe identificarse por separado.

## 3. Avance por hitos

| Hito | Avance verificable en el repositorio | Estado y siguiente acción |
|---|---|---|
| H1–H3: acceso, roles, recursos, precios e historial | Aplicación Qt/C++, esquema PostgreSQL, cuentas de demostración y protección de inmutabilidad del historial. | Implementación MVP presente. Aún faltan pruebas ejecutadas y controles de acceso de base de datos por rol. |
| H4: contraste con APU real de SEFEL | Hay cálculo de APU y casos manuales; no hay una fuente real de SEFEL adjunta. | **Pendiente.** Obtener el APU autorizado, registrar datos y operación, comparar resultados y adjuntar evidencia. |
| H5: APU y presupuestos | El escritorio permite componer APU, calcular y guardar presupuestos y exportar XLSX/CSV. | Funciones presentes. Abrir y revisar ambos formatos y registrar el resultado de la validación. |
| H6: recorte ACT-35 | El scraper y HU-07 a HU-10 con persistencia no forman parte del MVP ejecutable; el prototipo HTML se conserva aparte. | Recorte técnico presente; **acta y aprobaciones pendientes** del equipo y docente. |
| H7: validación y seguridad | Hay 13 casos funcionales y 3 de seguridad documentados; sus campos de resultado y evidencia están vacíos. Se añadió una suite de smoke tests PostgreSQL en CI, que no automatiza los recorridos de la interfaz ni la autorización completa. Se agregó una suite automatizada de smoke tests para reglas de PostgreSQL; todavía no hay automatización de los recorridos del escritorio. | **Pendiente.** Ejecutar y evidenciar los 6 casos funcionales y 2 de seguridad comprometidos originalmente; revisar además los casos añadidos. Automatizar la regresión tras cerrar el diseño de permisos. |
| H8: despliegue y respaldo | Script PowerShell con `pg_dump`; publicación de Windows 1.0.12 disponible. | La versión de entrega está identificada. **Pendiente:** ejecutar respaldo en el entorno de entrega, restaurarlo en una base temporal y conservar log sin datos sensibles. |
| H9: informe y trazabilidad | Se añade este borrador para consolidar stack y avance observado. | Completar datos institucionales, matriz de trazabilidad, resultados, acta y firmas antes de presentarlo como final. |

## 4. Roles, permisos y datos

El MVP contiene tres roles: Encargado de Presupuestos, Jefe de Proyecto y Gerencia. Los controles de pestañas de la interfaz no equivalen a permisos aplicados en PostgreSQL. El archivo de configuración de escritorio usa `postgres` por defecto y el esquema del escritorio no implementa la matriz completa de Tabla 23, el rol Administrador ni aislamiento por proyecto.

El esquema incluye `cliente` y `proyecto`, pero el flujo actual del escritorio no asocia cada presupuesto a un proyecto. Antes de afirmar que existe autorización por proyecto, el diseño debe definir y aprobar la matriz, y la implementación debe aplicar controles fuera de la interfaz.

La matriz final debe cotejarse con la **Tabla 23 original**. Esa tabla y una decisión aprobada no están adjuntas en el repositorio actual; no se infieren aquí permisos nuevos.

## 5. Seguridad de sesión y auditoría

En esta rama se añadieron bloqueo temporal al quinto intento fallido (15 minutos) y cierre de sesión tras 15 minutos sin interacción. Falta validar el build y esas conductas antes de distribuirlas; todavía no están en el paquete publicado 1.0.12. El esquema del escritorio sigue sin tabla `auditoria`; el esquema de referencia de la raíz la define, pero no demuestra que esté conectada al ejecutable.

## 6. Pruebas y evidencia

El plan de pruebas vigente está en [desktop/sefel/docs/pruebas_funcionales_mvp.md](../desktop/sefel/docs/pruebas_funcionales_mvp.md). Define 13 pruebas funcionales y 5 de seguridad, con resultados y evidencias manuales todavía pendientes. Se añadió smoke test PostgreSQL y un build Qt en CI; no equivalen a aprobar recorridos manuales. No registrar pruebas manuales como aprobadas sin ejecución observable. Ejecutar los smoke tests en CI y conservar el resultado del workflow.

Para cada ejecución, anotar: identificador, fecha, versión/build, entorno, rol, resultado esperado, resultado observado, estado y ruta a captura/log sanitizado. Las pruebas que requieren una decisión de permisos deben esperar a una matriz aprobada. Las pruebas de base de datos deben usar datos de demostración o una base temporal, no datos reales de clientes.

## 7. Dependencias externas para cerrar la entrega

1. Equipo y docente: revisar y aprobar el recorte ACT-35 y completar el acta.
2. Equipo: proporcionar un APU real autorizado de SEFEL para H4.
3. Equipo/docente: entregar la Tabla 23 de permisos y aprobar la matriz final, incluido el rol Administrador y el alcance de lectura de APU.
4. Responsable del entorno: ejecutar las pruebas manuales, validar el bloqueo tras cinco intentos y 15 minutos de inactividad, y ejecutar respaldo/restauración de ensayo; adjuntar evidencia sanitizada.
5. Equipo: completar los datos institucionales y la matriz de trazabilidad de este informe.

## 8. Referencias del repositorio

- [README y alcance del MVP](../README.md)
- [Estado de fases y pendientes](estado_fases.md)
- [Casos funcionales y de seguridad](../desktop/sefel/docs/pruebas_funcionales_mvp.md)
- [Script de respaldo PostgreSQL](../desktop/sefel/database/backup_postgres.ps1)
- [Releases de SEFEL](https://github.com/RAMS028/sefel-presupuestos/releases)
