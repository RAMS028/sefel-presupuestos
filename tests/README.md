# Validación SEFEL

## Pruebas manuales de escritorio

El ejecutable MVP tiene 13 casos funcionales y 5 casos de seguridad en [desktop/sefel/docs/pruebas_funcionales_mvp.md](../desktop/sefel/docs/pruebas_funcionales_mvp.md). Los casos nuevos cubren bloqueo tras cinco fallos e inactividad de 15 minutos. Los primeros seis casos funcionales y los dos primeros de seguridad corresponden al grupo original H7. Los resultados y evidencias deben completarse al ejecutar cada caso; no se consideran aprobados de antemano.

## Smoke tests automatizados de PostgreSQL

`postgres_smoke.sql` comprueba en una base desechable la presencia de roles demo, el rechazo del precio cero, la inmutabilidad del historial y la persistencia relacionada de APU/presupuesto. El workflow [PostgreSQL smoke tests](../.github/workflows/postgres-smoke.yml) ejecuta estos controles al hacer push o abrir un pull request.

Para ejecutarlo localmente, usa una base de pruebas vacía con PostgreSQL, QPSQL no es requerido:

```powershell
$env:PGPASSWORD = "contraseña-de-la-base-de-prueba"
psql -v ON_ERROR_STOP=1 -d sefel_test -f desktop/sefel/database/schema.sql
psql -v ON_ERROR_STOP=1 -d sefel_test -f desktop/sefel/database/seed.sql
psql -v ON_ERROR_STOP=1 -d sefel_test -f tests/postgres_smoke.sql
```

El smoke test revierte sus datos al terminar. **No lo ejecutes contra una base de producción.** Esta automatización cubre reglas de base de datos y columnas de bloqueo, pero no sustituye los recorridos de la interfaz, las pruebas completas de autorización ni la medición del cierre por inactividad.

## Compilación de escritorio

El workflow `Desktop build` compila el código Qt en Linux. La compilación para Windows se realiza desde `desktop/sefel`:

```powershell
cmake -S . -B build -DCMAKE_PREFIX_PATH="C:/Qt/6.12.0/mingw_64"
cmake --build build
```

El estado H1–H9 y las dependencias externas de validación están en [docs/estado_fases.md](../docs/estado_fases.md).
