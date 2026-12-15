# Changelog

## [1.1.0] - 2026-12-15

### Agregado
- Exportación de presupuestos a Excel (`.xlsx`), CSV y PDF de cambios.
- Exportación de APU a Excel (`.xlsx`) y PDF.
- Opciones de unidades por tipo de recurso (material, mano de obra, equipo, herramienta) y para APU, con valores personalizados.
- Formato automático de RUT en formularios.

### Mejorado
- Validación de datos en el servidor (texto, números y tamaño del JSON) para toda entrada del navegador.
- Interfaz principal y estilos del frontend.

### Corregido
- Carácter dañado en un comentario de `server/validation.mjs`.
- Se renombró `.env.example.example` a `.env.example`, como indica el README.

## [1.0.0] - 2026-11-30
- Versión inicial: recursos, APU, presupuestos, proyectos, costos y usuarios con PostgreSQL.
