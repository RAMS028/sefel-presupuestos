# SEFEL · Migración a web

Este paquete convierte el prototipo React en una aplicación web con API Node.js y PostgreSQL. Conserva el estilo del prototipo y reúne recursos, historial de precios, APU, presupuestos, clientes, proyectos, costos reales, indicadores, usuarios y auditoría.

La interfaz ya no usa cuentas ni datos de demostración guardados en `localStorage`. El navegador se comunica con una API del mismo origen; la API aplica roles, controla la sesión y accede a PostgreSQL. El escritorio Qt no está incluido en este ZIP.

## Seguridad de entradas y cuentas

- El apartado **Crear usuario** está disponible para administradores. El servidor vuelve a validar nombre, correo, rol y contraseña; no confía en las validaciones del navegador. Las contraseñas se guardan con bcrypt y se aceptan entre 12 caracteres y 72 bytes.
- La API limita el tamaño del JSON, valida longitud, formato y rango de cada campo, restringe opciones a listas permitidas y usa consultas SQL parametrizadas. Los jefes de proyecto solo consultan o registran avance/costos en proyectos asignados.
- El inicio de sesión bloquea una cuenta tras cinco claves incorrectas durante 15 minutos y aplica un límite adicional por IP. Las sesiones usan tokens aleatorios almacenados como hash, cookie `HttpOnly`/`SameSite=Lax`, vencimiento por inactividad y vencimiento total.
- Los cambios requieren el origen exacto de la aplicación y contenido JSON. La API añade encabezados contra contenido ejecutable/incrustado, y la exportación CSV neutraliza texto que podría interpretarse como fórmula.
- Para producción, usa HTTPS, establece `NODE_ENV=production` y configura el proxy para reemplazar `X-Forwarded-Proto` con el protocolo real. La cookie queda marcada `Secure` en producción. Restringe también el acceso al servidor y a PostgreSQL.
- `PUBLIC_ORIGIN` debe ser el origen exacto que ve el navegador (incluye protocolo, host y puerto). El modo desarrollo fija `http://127.0.0.1:5173`; producción local usa `http://127.0.0.1:4173`. En un despliegue, cambia el valor al dominio HTTPS público.

Estas medidas son una revisión estática del código, no una certificación de seguridad. Antes de publicar en Internet, realiza análisis de dependencias, pruebas de autorización y una revisión de seguridad independiente. El límite de intentos por IP vive en memoria y se reinicia al reiniciar el proceso; si ejecutas varias instancias, aplica límites compartidos en el proxy.

## Requisitos

- Node.js 20.19 o posterior y pnpm (también sirve npm).
- PostgreSQL 14 o posterior.
- Una cuenta de PostgreSQL dedicada para SEFEL. No uses `postgres` como cuenta de ejecución de la aplicación.

## Instalación en Windows

1. Descomprime el ZIP en una carpeta de trabajo.
2. Copia `.env.example` como `.env` y ajusta `DATABASE_URL` con la conexión a PostgreSQL.
3. Instala las dependencias: `pnpm install`.
4. Prepara el esquema y las columnas web: `pnpm run db:setup`.
5. Crea el primer administrador: `pnpm run admin:create`. La contraseña se solicita oculta y debe tener al menos 12 caracteres.
6. Opcional, para una demostración con datos ficticios: `pnpm run seed:demo`.
7. Desarrollo: `pnpm run dev` y abre la URL que muestra Vite.
8. Producción local: `pnpm run build` y luego `pnpm start`; abre `http://127.0.0.1:4173`.

Los comandos `npm run ...` equivalentes también están disponibles. El archivo `.env` contiene una contraseña de conexión: mantenlo privado y no lo subas a Git.

## Conectar una base de escritorio existente

`db:setup` detecta si ya existe la tabla `rol`. En una base existente aplica solo la migración web; no vuelve a crear ni borrar las tablas del escritorio. Puedes volver a ejecutarlo después de actualizar el proyecto: agrega de forma idempotente columnas faltantes como `activo` y verifica que `proyecto` y `apu` estén listas. Ejecuta este paso con el dueño del esquema o una cuenta de migración con permisos `ALTER` y `CREATE`. Haz antes un respaldo de la base.

La migración agrega roles de administrador/sistema si faltan, bloqueo por intentos, sesiones web, avance y ubicación del proyecto, relación de presupuestos con proyectos, costos reales y auditoría. Los datos existentes se conservan. Los presupuestos antiguos sin proyecto siguen sin proyecto hasta que se asocien manualmente.

Para instalaciones nuevas, crea la base vacía y usa una cuenta dedicada como dueña del esquema; luego aplica `db:setup`. Para producción se recomienda separar dueño de esquema y cuenta de ejecución, dando a la última solo `CONNECT`, `USAGE` y permisos `SELECT/INSERT/UPDATE` sobre tablas y secuencias. Después de preparar los permisos, configura su URL en `DATABASE_URL`.

## Acceso desde otros equipos

Por defecto el servidor escucha solo en el equipo local (`HOST=127.0.0.1`). Para uso dentro de una red privada, configura el host de la máquina de servidor, restringe el firewall a la red necesaria y publica la aplicación detrás de HTTPS. Solo entonces configura `HOST=0.0.0.0` y `COOKIE_SECURE=true`. No expongas PostgreSQL directamente a Internet.

Los usuarios pueden acceder desde distintos sistemas y dispositivos con un navegador moderno mientras tengan conexión al servidor. Esta entrega no incluye modo sin conexión ni sincronización offline.

## Roles y sesiones

- **ADMINISTRADOR:** usuarios, auditoría y administración completa.
- **ENCARGADO_PRESUPUESTOS:** recursos, precios, APU y presupuestos.
- **JEFE_PROYECTO:** proyectos, avance y costos reales.
- **GERENCIA:** indicadores de consulta.

El servidor valida permisos en cada operación. Las contraseñas se almacenan con bcrypt; cinco intentos fallidos bloquean la cuenta durante 15 minutos. La cookie de sesión es `HttpOnly` y `SameSite=Lax`; la sesión vence después de 30 minutos sin actividad o 8 horas en total.

## Estructura

- `frontend/`: interfaz React y estilos adaptables.
- `server.mjs`: API REST, sesiones, permisos y entrega de archivos web.
- `database/001_schema.postgres.sql`: esquema PostgreSQL de referencia incluido en el repositorio.
- `database/002_web_security.sql`: migración idempotente para bases nuevas o existentes.
- `database/003_seed_demo.sql`: datos ficticios opcionales, claramente marcados.
- `scripts/`: preparación de esquema, datos de muestra y creación del primer administrador.

## Alcance de esta entrega

Incluye una base funcional de autenticación, gestión de usuarios por rol, recursos, historial de precios, APU, presupuestos asociados a proyectos, clientes, costos directos/indirectos y ejecutados/comprometidos, indicadores, auditoría y exportación de presupuestos a CSV. La instalación no importa automáticamente datos ni adjuntos externos; usa la base PostgreSQL existente cuando su esquema es compatible.

Los códigos de recursos se asignan en el servidor según su tipo (`MAT`, `MO`, `EQP` o `HER`) y usan cuatro dígitos correlativos. Los precios deben ser mayores que cero. Las unidades ofrecen opciones recomendadas y permiten escribir otra. Los RUT de proyectos se validan con formato chileno y dígito verificador. En APU, las cantidades del formulario avanzan en pasos de una unidad y se puede desplegar el detalle de componentes.

La eliminación de recursos, APU y proyectos desde la interfaz archiva el registro para que no aparezca en los catálogos activos; conserva las referencias de presupuestos, costos e historial. La secuencia de presupuestos comienza en 1 si la tabla está vacía. Si ya hay registros, conserva la secuencia para evitar reutilizar identificadores.

El ZIP incluye el código fuente y las migraciones, no `node_modules`, contraseñas ni un servidor PostgreSQL. La aplicación debe instalarse y configurarse en un servidor para que otros equipos puedan entrar por navegador.
