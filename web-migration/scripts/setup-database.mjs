import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Aplica el esquema inicial solo cuando falta y luego aplica la migración web de forma transaccional.
if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL antes de crear el esquema.");
const { Pool } = pg;
const root = fileURLToPath(new URL("..", import.meta.url));
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  const client = await pool.connect();
  try {
    // Detecta si es una instalación nueva para no volver a crear tablas existentes.
    const existing = await client.query("SELECT to_regclass('public.rol') AS role_table");
    const files = [...(!existing.rows[0].role_table ? ["001_schema.postgres.sql"] : []), "002_web_security.sql", "004_project_parts.sql"];
    for (const file of files) {
      const sql = await readFile(resolve(root, "database", file), "utf8");
      await client.query("BEGIN");
      try { await client.query(sql); await client.query("COMMIT"); console.log(`Aplicado: ${file}`); }
      catch (error) { await client.query("ROLLBACK"); throw new Error(`${file}: ${error.message}`); }
    }
    // Confirma las columnas que necesita la API antes de informar éxito.
    const verification = await client.query(
      `SELECT current_database() AS database_name,
        (SELECT count(*) FROM information_schema.columns
         WHERE table_schema='public' AND table_name IN ('proyecto','apu','presupuesto') AND column_name='activo') AS active_columns,
        (SELECT to_regclass('public.partida_proyecto') IS NOT NULL) AS project_parts_table,
        (SELECT count(*) FROM information_schema.columns
         WHERE table_schema='public' AND table_name='costo_real' AND column_name='id_partida_proyecto') AS project_part_cost_column`,
    );
    if (Number(verification.rows[0].active_columns) !== 3) {
      throw new Error(`La migración terminó, pero faltan columnas requeridas en la base ${verification.rows[0].database_name}. Revisa que DATABASE_URL apunte a la base SEFEL y ejecuta con el dueño del esquema.`);
    }
    if (!verification.rows[0].project_parts_table || Number(verification.rows[0].project_part_cost_column) !== 1) {
      throw new Error(`La migración terminó, pero faltan las tablas de partidas de proyecto en ${verification.rows[0].database_name}. Revisa los permisos del esquema y vuelve a ejecutar.`);
    }
    console.log(`Verificado: columnas activo en proyecto, apu y presupuesto (${verification.rows[0].database_name}).`);
  } finally { client.release(); }
} finally { await pool.end(); }
