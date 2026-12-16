# SEFEL Web

SEFEL Web permite administrar recursos y precios, APU, presupuestos, proyectos, costos y usuarios desde un navegador. Usa PostgreSQL para guardar la información.

## Antes de empezar

Instala:

- Node.js 20.19 o posterior. Esto también instala `npm`.
- PostgreSQL 14 o posterior.

## Primera instalación

1. Abre esta carpeta en PowerShell.
2. Copia `.env.example` y llama a la copia `.env`.
3. Abre `.env` y reemplaza `DATABASE_URL` con los datos de tu PostgreSQL. No compartas ese archivo: contiene la contraseña de la base.
4. Instala los paquetes:

   ```powershell
   npm install
   ```

5. Prepara las tablas y columnas web:

   ```powershell
   npm run db:setup
   ```

6. Crea el primer administrador:

   ```powershell
   npm run admin:create
   ```

   La consola te pedirá nombre, correo y contraseña. Usa una contraseña de al menos 12 caracteres.

## Abrir SEFEL

Inicia la aplicación:

```powershell
npm run dev
```

Espera a que la consola muestre una línea como `Local: http://127.0.0.1:5173/`. **Abre en el navegador exactamente el enlace que aparece junto a `Local` en tu consola.** Déjala abierta mientras uses SEFEL. Para detener el servidor, vuelve a esa consola y presiona `Ctrl+C`.

## Opcional: datos de ejemplo

Para cargar recursos y proyectos ficticios:

```powershell
npm run seed:demo
```

No uses esos datos como precios reales.

## Si aparece un error de base de datos

- Comprueba que PostgreSQL esté iniciado y que `DATABASE_URL` tenga el usuario, contraseña, puerto y nombre de base correctos.
- Si el error menciona una columna que no existe, detén la aplicación con `Ctrl+C` y ejecuta de nuevo `npm run db:setup`. Debe conectarse a la misma base que indica `DATABASE_URL`.
- Si no tienes permiso para modificar tablas, ejecuta `npm run db:setup` con la cuenta dueña del esquema o pide al administrador de la base que lo haga.

## Datos y permisos

Los usuarios tienen permisos según su rol. El administrador puede crear cuentas. Al eliminar un usuario, se desactiva su acceso y se conserva su historial de auditoría. Al eliminar un presupuesto, deja de aparecer en la lista, pero sus partidas y costos vinculados se conservan. Los presupuestos se pueden exportar a Excel (`.xlsx`) o CSV.

En el detalle de cada proyecto puedes desplegar el costo para ver su tipo, categoría, partida, responsable, fecha, monto y estado. Los costos comprometidos se pueden marcar como ejecutados; ese cambio queda registrado en auditoría.

Los recursos, APU y proyectos también se archivan en vez de borrarse físicamente. Así se mantienen las referencias que usan los presupuestos y costos anteriores. Los precios deben ser mayores que cero. Las unidades incluyen sugerencias y aceptan valores personalizados.

## Partidas para costos directos

El menú **Partidas** permite crear partidas de control asociadas a un proyecto, aunque todavía no tenga un presupuesto. Después, al registrar un costo directo, se puede seleccionar una partida del menú o una partida incluida en un presupuesto. Las partidas archivadas no se ofrecen para costos nuevos y las referencias de costos existentes se conservan.

## Respaldos semanales de PostgreSQL

El servidor crea un respaldo local en formato PostgreSQL custom al iniciar si todavía no hay uno, y programa el siguiente cada siete días. Si el servidor estuvo detenido y venció el intervalo, crea el respaldo pendiente al volver a iniciar. Requiere que `pg_dump` esté instalado y disponible en `PATH`; si está en otra ubicación, configura `PG_DUMP_PATH` en `.env`. Se conservan los últimos 12 respaldos por defecto. Ajusta `BACKUP_INTERVAL_DAYS`, `BACKUP_RETENTION` y `BACKUP_DIR` según la política de SEFEL.

También se puede crear un respaldo manual con `npm run db:backup`. Para comprobar una restauración, crea una base descartable y ejecuta `pg_restore --no-owner -d NOMBRE_BASE archivo.dump`; no restaures sobre la base de producción para una verificación. Los respaldos contienen datos de la empresa: restringe el acceso a la carpeta y cópialos a un almacenamiento seguro definido por SEFEL.

La aplicación guarda las contraseñas de usuario con hash y limita los intentos de inicio de sesión. Para usarla desde otros equipos o publicarla en Internet, configura un servidor seguro con HTTPS; no expongas PostgreSQL directamente a Internet.
