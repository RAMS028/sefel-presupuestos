# SEFEL Desktop — MVP

Aplicación de escritorio C++17/Qt Widgets con PostgreSQL. Incluye login por roles, catálogo y búsqueda de recursos (HU-01/02), precios e historial (HU-03/04), APU, presupuestos y exportación Excel/CSV (HU-05/06). HU-07 a HU-10 continúan como prototipo HTML sin persistencia.

## Requisitos para desarrollo

- Qt 6.4 o posterior con Widgets y Sql; compilador C++17 y CMake 3.21+.
- PostgreSQL 14 o posterior con el controlador Qt QPSQL.

## Configurar la conexión

Edita `configbd.txt` con `host`, `port`, `database` y `user`. Al iniciar, la aplicación solicita la contraseña de PostgreSQL en un campo oculto y no la guarda en el archivo.

## Crear y preparar la base

En pgAdmin, crea la base indicada en `configbd.txt`. Selecciona esa base y ejecuta `database/schema.sql`; después ejecuta `database/seed.sql` si necesitas datos de demostración.

Los logins de demostración usan `Demo123!`:

| Correo | Rol |
|---|---|
| presupuestos@sefel.local | Encargado de Presupuestos |
| jefe@sefel.local | Jefe de Proyecto |
| gerencia@sefel.local | Gerencia General |

## Compilar

```powershell
cmake -S . -B build -DCMAKE_PREFIX_PATH="C:/Qt/6.12.0/mingw_64"
cmake --build build
```

## Funciones del MVP

- El Encargado de Presupuestos administra recursos, precios e historial, crea APU y presupuestos.
- Jefe y Gerencia consultan el catálogo; precios e historial y edición de APU quedan restringidos en este recorte.
- El precio mínimo es $0,10; al cambiarlo, cero se rechaza antes de iniciar la transacción.
- Los recursos se retiran del catálogo activo sin borrar historia ni presupuestos. Se pueden seleccionar varios recursos, líneas de APU o presupuestos para retirar/eliminar.
- CSV se exporta en UTF-8 con BOM. También se ofrece un XLSX con presupuesto, líneas y totales.
- Cinco fallos seguidos bloquean temporalmente el login durante 15 minutos; 15 minutos de inactividad cierran la sesión. Requieren probarse en un build nuevo y aplicar `database/schema.sql` para las columnas del contador.
- El script `database/backup_postgres.ps1` crea respaldos custom con `pg_dump` y solicita la contraseña sin guardarla.

Casos funcionales/manuales: `docs/pruebas_funcionales_mvp.md`. Estado H1–H9: `../../docs/estado_fases.md`.
