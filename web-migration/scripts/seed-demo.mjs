import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Carga únicamente el conjunto ficticio de demostración definido en el SQL de seed.
if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL antes de insertar datos de demostración.");
const { Pool } = pg;
const root = fileURLToPath(new URL("..", import.meta.url));
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  const sql = await readFile(resolve(root, "database", "003_seed_demo.sql"), "utf8");
  await pool.query(sql);
  console.log("Datos ficticios de demostración agregados.");
} finally { await pool.end(); }
