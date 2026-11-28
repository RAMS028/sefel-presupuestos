# SEFEL Desktop

SEFEL es una aplicación de escritorio para administrar recursos, precios, APU y presupuestos.

## Stack y alcance

- Aplicación principal: C++17 y Qt 6 Widgets/Qt SQL.
- Base de datos: PostgreSQL.
- MVP ejecutable: login con roles, catálogo y búsqueda de recursos (HU-01/02), precios e historial (HU-03/04), APU y presupuestos (HU-05/06).
- `docs/prototipo_sefel.html` contiene el prototipo navegable de HU-07 a HU-10; esas historias no tienen persistencia en el MVP.
- El scraper, auditoría de cambios y actualización automática de precios están recortados del MVP.

El registro de avance y sus pendientes está en [docs/estado_fases.md](docs/estado_fases.md). Casos de validación manual: [desktop/sefel/docs/pruebas_funcionales_mvp.md](desktop/sefel/docs/pruebas_funcionales_mvp.md).

## Roles del MVP

- **Encargado de Presupuestos:** registra y retira recursos, modifica precios y consulta historial; crea APU y presupuestos.
- **Jefe de Proyecto y Gerencia General:** consultan recursos. No acceden a precios/historial ni a edición de APU/presupuestos en este recorte.

La matriz propuesta para HU-07 a HU-10 incluye permisos por proyecto y un rol Administrador que todavía no existen en el MVP. No se deben confundir con los permisos del ejecutable.

## Ejecutar el paquete de Windows

Descarga el ZIP desde [Releases de GitHub](https://github.com/RAMS028/sefel-presupuestos/releases), extrae todos los archivos y sigue `LEEME-PRIMERO.txt`. Mantén juntos el ejecutable, las DLL y las carpetas de plugins. PostgreSQL debe estar instalado y la base preparada antes de iniciar la app.

`desktop/sefel/configbd.txt` define `host`, `port`, `database` y `user`; la contraseña se solicita al iniciar y no se guarda en ese archivo.

## Crear la base

En pgAdmin crea la base configurada (por defecto `sefel`) y ejecuta, en ese orden:

1. `desktop/sefel/database/schema.sql`
2. `desktop/sefel/database/seed.sql` para datos y cuentas de demostración.

La contraseña de PostgreSQL se usa para conectar a la base. Después, el login de demostración usa `Demo123!` para:

- `presupuestos@sefel.local`
- `jefe@sefel.local`
- `gerencia@sefel.local`

## Compilar desde el código

Requisitos: CMake 3.21+, Qt 6 con Widgets y Sql, compilador C++17 y PostgreSQL. Desde `desktop/sefel`:

```powershell
cmake -S . -B build -DCMAKE_PREFIX_PATH="C:/Qt/6.12.0/mingw_64"
cmake --build build
```

Para ejecutar en Windows sin instalar Qt, despliega las DLL con `windeployqt` y conserva el plugin `sqldrivers/qsqlpsql.dll` junto con las dependencias de `libpq`.

## Respaldo PostgreSQL

El script `desktop/sefel/database/backup_postgres.ps1` usa `pg_dump` en formato custom, lee los datos no secretos de `configbd.txt` y solicita la contraseña sin guardarla. Crea el respaldo en `database/backups/`, ignorado por Git.

## Estado de fases

La tabla H1–H9 distingue funcionalidades disponibles de pruebas, aprobaciones y evidencia que aún dependen del equipo. No se marcan como aprobadas pruebas que no se hayan ejecutado y documentado.
