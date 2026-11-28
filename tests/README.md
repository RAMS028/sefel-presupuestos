# Validación SEFEL

El ejecutable MVP de escritorio tiene casos funcionales/manuales en `desktop/sefel/docs/pruebas_funcionales_mvp.md`. Los resultados no se consideran aprobados hasta ejecutar cada caso y adjuntar la evidencia.

La compilación de escritorio para Windows se realiza desde `desktop/sefel`:

```powershell
cmake -S . -B build -DCMAKE_PREFIX_PATH="C:/Qt/6.12.0/mingw_64"
cmake --build build
```

La lista H1–H9 y las dependencias externas de validación están en `docs/estado_fases.md`. No hay aún suite automatizada de integración que cree una base temporal y pruebe todos los flujos/roles.
