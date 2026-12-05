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

## Cómo leer el código

Sigue una sola acción de principio a fin. Por ejemplo, para entender cómo se guarda un recurso:

1. Busca `function Resources` en `frontend/src/main.jsx`. Ahí están el formulario, el botón y la acción de guardar.
2. Sigue la llamada a `request`. Esta función envía los datos al servidor.
3. Busca la ruta `/api/resources` en `server.mjs`. Ahí se revisan permisos y campos antes de guardar.
4. Busca las tablas `recurso` e `historial_precio` en `database/001_schema.postgres.sql`.
5. Vuelve a `main.jsx` y mira cómo se actualiza la lista o se muestra un error.

El recorrido general siempre se parece a esto:

```text
Pantalla -> solicitud al servidor -> revisión -> PostgreSQL -> respuesta -> pantalla actualizada
```

Orden sugerido para aprender las áreas: `Resources` (recursos), `Apus`, `Projects` y `Budgets`. En cada área sigue el componente en `main.jsx`, la ruta correspondiente en `server.mjs` y las tablas relacionadas en `database`.

La exportación XLSX está en `frontend/src/xlsx.js`, separada de las pantallas. La parte que arma el ZIP y calcula CRC32 solo construye el archivo Excel; no forma parte del cálculo de presupuestos ni de la base de datos.

Resumen de responsabilidades:

- `frontend/src/main.jsx`: pantallas y acciones del usuario.
- `frontend/src/xlsx.js`: creación técnica de archivos Excel.
- `server.mjs`: permisos, validación y operaciones de la API.
- `database/*.sql`: estructura y reglas de PostgreSQL.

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

La aplicación guarda las contraseñas de usuario con hash y limita los intentos de inicio de sesión. Para usarla desde otros equipos o publicarla en Internet, configura un servidor seguro con HTTPS; no expongas PostgreSQL directamente a Internet.
