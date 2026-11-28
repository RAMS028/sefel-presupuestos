# Pruebas funcionales y de seguridad — SEFEL Desktop MVP

**Versión de referencia:** 1.0.12 (los cambios de sesión de esta rama requieren un nuevo build)  
**Alcance:** login por roles, recursos HU-01/02, precios e historial HU-03/04 y APU/presupuesto HU-05/06.  
**Nota:** completar los campos de resultado y evidencia durante la ejecución. Este documento no declara pruebas como aprobadas antes de ejecutarlas.

## Códigos de recursos

El código se genera automáticamente y no se edita manualmente. El formato es `PREFIJO-NNNN`, con secuencia independiente por tipo:

| Tipo | Prefijo | Ejemplo |
|---|---|---|
| MATERIAL | MAT | MAT-0001 |
| MANO_OBRA | MO | MO-0001 |
| EQUIPO | EQP | EQP-0001 |
| HERRAMIENTA | HER | HER-0001 |

La aplicación asigna el siguiente correlativo disponible para ese tipo. El precio mínimo permitido es **$0,10**; cero y cualquier valor menor al mínimo deben rechazarse.

## Prueba-Funcional-001 — Registrar recurso

- **Objetivo:** Comprobar que el Encargado de Presupuestos puede registrar un recurso.
- **Precondiciones:** Base de datos cargada; sesión iniciada como `ENCARGADO_PRESUPUESTOS`.
- **Procedimiento:**
  1. Abrir **Recursos**.
  2. Confirmar que el código se muestra automáticamente con formato, por ejemplo `MAT-0001`.
  3. Ingresar descripción y unidad.
  4. Seleccionar tipo (Material, Mano de obra, Equipo o Herramienta).
  5. Ingresar precio vigente `$0,10` y comprobar que se acepta; verificar que el control no permita `0,00`.
  6. Pulsar **Registrar recurso**.
- **Resultado esperado:** Se guarda el recurso con código único/prefijo correspondiente, precio de al menos `$0,10` y registro inicial en historial. `0,00` no es aceptado. La aplicación informa el código asignado.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-002 — Buscar por código o descripción

- **Objetivo:** Comprobar el filtro del catálogo por código o descripción.
- **Precondiciones:** Sesión iniciada como Encargado, Jefe de Proyecto o Gerencia; existe al menos un recurso.
- **Procedimiento:**
  1. Abrir **Recursos**.
  2. Escribir parte de un código estandarizado o de una descripción en la búsqueda.
  3. Pulsar **Buscar** (o Enter).
  4. Repetir con el otro criterio.
- **Resultado esperado:** Se muestran los recursos coincidentes; la búsqueda no distingue mayúsculas/minúsculas. Al dejar el campo vacío se muestra el catálogo completo.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-003 — Actualizar precio y consultar historial

- **Objetivo:** Verificar que se actualiza el precio vigente y que el cambio queda trazado.
- **Precondiciones:** Sesión iniciada como Encargado; existe un recurso con un registro de historial.
- **Procedimiento:**
  1. Abrir **Precios e historial**.
  2. Seleccionar un recurso.
  3. Ingresar `0,00` y pulsar **Guardar precio**.
  4. Confirmar el mensaje de validación; comprobar que el precio vigente y el historial no cambiaron.
  5. Ingresar un precio válido, por ejemplo `$0,10`, y volver a pulsar **Guardar precio**.
  6. Pulsar **Ver historial**.
- **Resultado esperado:** `0,00` se rechaza sin cambiar el recurso ni insertar historial. Con un valor válido, el precio vigente se actualiza y el historial muestra anterior/nuevo, fecha, usuario y origen MANUAL.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-004 — Crear APU y presupuesto

- **Objetivo:** Comprobar el cálculo, guardado y exportación del presupuesto.
- **Precondiciones:** Sesión iniciada como Encargado; existe al menos un recurso.
- **Procedimiento:**
  1. Abrir **APU y presupuesto**.
  2. Ingresar nombre del presupuesto y actividad APU; revisar la unidad.
  3. Seleccionar recurso, ingresar cantidad por unidad y pulsar **Agregar recurso al APU**.
  4. Ingresar cantidad presupuestada y porcentaje de utilidad.
  5. Pulsar **Calcular** y comprobar el total: costo unitario neto × cantidad × (1 + utilidad/100).
  6. Pulsar **Guardar presupuesto**.
  7. Opcionalmente pulsar **Exportar Excel/CSV**, elegir formato y abrir el archivo.
- **Resultado esperado:** El total mostrado coincide con el cálculo; el presupuesto, APU, detalle y partida se guardan; la exportación incluye las líneas y totales.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-005 — Consultar recursos como Gerencia

- **Objetivo:** Confirmar que Gerencia puede buscar y revisar el catálogo.
- **Precondiciones:** Sesión iniciada con rol `GERENCIA`; existen recursos.
- **Procedimiento:** Abrir **Recursos**, buscar por código y luego por descripción.
- **Resultado esperado:** La tabla filtra los recursos correctamente. El registro de recursos está deshabilitado y las pestañas de precios e APU/presupuesto no son accesibles.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-006 — Consultar recursos como Jefe de Proyecto

- **Objetivo:** Confirmar que Jefe de Proyecto puede buscar y revisar el catálogo.
- **Precondiciones:** Sesión iniciada con rol `JEFE_PROYECTO`; existen recursos.
- **Procedimiento:** Abrir **Recursos**, buscar por código y luego por descripción.
- **Resultado esperado:** La tabla filtra los recursos correctamente. El registro de recursos está deshabilitado y las pestañas de precios e APU/presupuesto no son accesibles.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Seguridad-001 — Acceso a precios e historial por rol

- **Objetivo:** Confirmar que Jefe de Proyecto y Gerencia no pueden modificar precios ni consultar el historial desde el MVP.
- **Precondiciones:** Sesiones válidas para cada uno de esos roles.
- **Procedimiento:** En cada sesión, intentar seleccionar la pestaña **Precios e historial** desde Recursos.
- **Resultado esperado:** La pestaña permanece deshabilitada y no permite acceder a sus controles.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Seguridad-002 — Acceso a APU y presupuesto por rol

- **Objetivo:** Confirmar que Jefe de Proyecto y Gerencia no pueden crear APU ni presupuestos en este MVP.
- **Precondiciones:** Sesiones válidas para cada uno de esos roles.
- **Procedimiento:** En cada sesión, intentar seleccionar la pestaña **APU y presupuesto** desde Recursos.
- **Resultado esperado:** La pestaña permanece deshabilitada y no permite acceder a sus controles.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Seguridad-003 — Cerrar sesión

- **Objetivo:** Confirmar que la sesión actual termina y vuelve al login.
- **Precondiciones:** Sesión iniciada con cualquier rol.
- **Procedimiento:** Pulsar **Cerrar sesión**.
- **Resultado esperado:** Se cierra la ventana de negocio y vuelve la ventana de inicio de sesión. Una sesión nueva requiere autenticación.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-007 — Retirar recurso del catálogo

- **Objetivo:** Retirar un recurso sin romper el historial de precios ni presupuestos existentes.
- **Precondiciones:** Sesión iniciada como Encargado de Presupuestos; existe un recurso seleccionado.
- **Procedimiento:** En **Recursos**, seleccionar una o más filas, pulsar **Retirar recursos seleccionados** y confirmar.
- **Resultado esperado:** El recurso deja de aparecer en el catálogo activo y en las listas para nuevos APU. Sus registros de historial y presupuestos guardados se conservan.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-008 — Quitar una línea del APU en edición

- **Objetivo:** Corregir la composición del APU antes de guardar el presupuesto.
- **Precondiciones:** Sesión iniciada como Encargado; se agregó al menos un recurso al APU en edición.
- **Procedimiento:** Seleccionar una o más líneas y pulsar **Quitar recursos seleccionados del APU**.
- **Resultado esperado:** La línea se quita del APU en edición y se recalculan el costo unitario y el total. El recurso sigue existiendo en el catálogo.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-009 — Eliminar presupuesto y APU guardados

- **Objetivo:** Eliminar un presupuesto guardado y limpiar su APU cuando ya no tenga referencias.
- **Precondiciones:** Sesión iniciada como Encargado; existe al menos un presupuesto guardado.
- **Procedimiento:** En **Presupuestos guardados**, seleccionar una o más filas, pulsar **Eliminar presupuestos seleccionados y sus APU** y confirmar.
- **Resultado esperado:** Se elimina el presupuesto y sus partidas. Su APU se elimina solo si no está referenciado por otra partida. Los recursos e historiales no se borran.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-010 — Retirar varios recursos

- **Objetivo:** Retirar varios recursos del catálogo activo en una sola operación.
- **Precondiciones:** Sesión iniciada como Encargado; existen al menos dos recursos activos.
- **Procedimiento:** Seleccionar varias filas con Ctrl/Shift, pulsar **Retirar recursos seleccionados** y confirmar.
- **Resultado esperado:** Todos los seleccionados dejan el catálogo activo; los no seleccionados siguen visibles. Se conserva historial y uso en presupuestos anteriores. Si la operación falla, no se retira ninguno.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-011 — Quitar varias líneas de un APU en edición

- **Objetivo:** Quitar más de una línea de un APU sin eliminar recursos del catálogo.
- **Precondiciones:** Sesión iniciada como Encargado; el APU en edición tiene al menos dos líneas.
- **Procedimiento:** Seleccionar varias filas con Ctrl/Shift y pulsar **Quitar recursos seleccionados del APU**.
- **Resultado esperado:** Se quitan solo esas filas y se recalculan subtotales; los recursos permanecen activos.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-012 — Eliminar varios presupuestos guardados

- **Objetivo:** Eliminar varios presupuestos y limpiar solo los APU sin referencias restantes.
- **Precondiciones:** Sesión iniciada como Encargado; existen varios presupuestos guardados.
- **Procedimiento:** Seleccionar varias filas con Ctrl/Shift, pulsar **Eliminar presupuestos seleccionados y sus APU** y confirmar.
- **Resultado esperado:** Se eliminan los presupuestos y partidas seleccionados en una transacción. Un APU compartido con otro presupuesto se conserva. Si falla la transacción no queda una eliminación parcial.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Funcional-013 — Exportar CSV UTF-8 y Excel XLSX

- **Objetivo:** Comprobar que ambos formatos conservan tildes y contienen cantidades y totales.
- **Precondiciones:** Existe un APU con descripción que incluya tildes y un presupuesto calculado.
- **Procedimiento:** Exportar una vez a CSV UTF-8 y otra a XLSX; abrir ambos archivos en Excel o LibreOffice.
- **Resultado esperado:** CSV tiene marca BOM y muestra texto legible; XLSX abre sin advertencias y contiene cabeceras, líneas, cantidad, utilidad y total.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Seguridad-004 — Bloqueo temporal por intentos fallidos

- **Objetivo:** Comprobar que cinco contraseñas incorrectas bloquean temporalmente la cuenta.
- **Precondiciones:** Base de datos de prueba desechable con cuenta demo; confirmar que se puede restablecer la cuenta después de la prueba.
- **Procedimiento:**
  1. Ingresar el correo de la cuenta de prueba y una contraseña incorrecta cinco veces.
  2. Comprobar que cada intento muestra un rechazo genérico.
  3. Inmediatamente después del quinto intento, ingresar la contraseña correcta.
  4. Confirmar que el acceso sigue bloqueado durante 15 minutos.
  5. Restablecer la cuenta de prueba desde la base temporal si se necesita repetir el caso.
- **Resultado esperado:** El quinto fallo registra el contador y establece un bloqueo temporal de 15 minutos; una contraseña correcta durante ese período no inicia sesión. Un acceso válido después del vencimiento restablece contador y bloqueo.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada

## Prueba-Seguridad-005 — Cierre por inactividad

- **Objetivo:** Comprobar que una sesión sin interacción se cierra después de 15 minutos.
- **Precondiciones:** Build que incluya el control de inactividad; sesión iniciada con una cuenta de prueba.
- **Procedimiento:**
  1. Iniciar sesión y dejar la aplicación sin teclado, mouse ni interacción táctil durante 15 minutos.
  2. Intentar usar la aplicación al volver.
  3. Iniciar sesión de nuevo.
  4. Repetir la prueba haciendo una interacción antes de cumplir 15 minutos y comprobar que el plazo se reinicia.
- **Resultado esperado:** La sesión vuelve al login tras 15 minutos sin interacción; la actividad del usuario reinicia el temporizador.
- **Resultado obtenido:** ____________________
- **Evidencia:** ____________________
- **Estado:** Pendiente / Aprobada / Rechazada
