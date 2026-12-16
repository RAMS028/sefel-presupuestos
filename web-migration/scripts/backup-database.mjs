import { createDatabaseBackup } from "../server/database-backups.mjs";

try { await createDatabaseBackup(); }
catch (error) {
  console.error("No se pudo crear el respaldo PostgreSQL:", error.message);
  process.exitCode = 1;
}
