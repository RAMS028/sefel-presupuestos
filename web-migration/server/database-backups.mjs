import { spawn } from "node:child_process";
import { mkdir, readdir, stat, unlink } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_PATTERN = /^sefel-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.dump$/;

function databaseEnvironment(connectionString) {
  let url;
  try { url = new URL(connectionString); }
  catch { throw new Error("DATABASE_URL no tiene un formato válido para pg_dump."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL debe usar postgres:// o postgresql://.");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database || !url.hostname || !url.username) {
    throw new Error("DATABASE_URL debe incluir host, base de datos y usuario.");
  }
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGDATABASE: database,
    PGUSER: decodeURIComponent(url.username),
  };
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  const sslmode = url.searchParams.get("sslmode");
  if (sslmode) env.PGSSLMODE = sslmode;
  return env;
}

function runPgDump(destination, env) {
  const executable = process.env.PG_DUMP_PATH || "pg_dump";
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, ["--format=custom", "--no-owner", "--no-acl", "--file", destination], {
      env,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => reject(new Error(`No se pudo iniciar pg_dump (${executable}): ${error.message}`)));
    child.on("close", (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`pg_dump terminó con código ${code}: ${stderr.trim() || "sin detalle"}`));
    });
  });
}

async function pruneBackups(directory, retention) {
  const files = (await readdir(directory)).filter((name) => BACKUP_PATTERN.test(name)).sort().reverse();
  for (const oldFile of files.slice(retention)) await unlink(resolve(directory, oldFile));
}

export async function createDatabaseBackup() {
  if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL antes de crear un respaldo.");
  const directory = resolve(root, process.env.BACKUP_DIR || "backups");
  const configuredRetention = Number(process.env.BACKUP_RETENTION || 12);
  const retention = Number.isInteger(configuredRetention) && configuredRetention > 0 ? configuredRetention : 12;
  const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "").replace(/:/g, "-");
  const destination = resolve(directory, `sefel-${timestamp}.dump`);
  await mkdir(directory, { recursive: true });
  try {
    await runPgDump(destination, databaseEnvironment(process.env.DATABASE_URL));
    const info = await stat(destination);
    if (info.size < 100) throw new Error("El archivo de respaldo quedó vacío o incompleto.");
    await pruneBackups(directory, retention);
    console.log(`Respaldo PostgreSQL creado: ${destination} (${info.size} bytes).`);
    return destination;
  } catch (error) {
    await unlink(destination).catch(() => {});
    throw error;
  }
}

export function startWeeklyBackupScheduler() {
  const configuredInterval = Number(process.env.BACKUP_INTERVAL_DAYS || 7);
  const intervalDays = Number.isInteger(configuredInterval) && configuredInterval > 0 ? configuredInterval : 7;
  const intervalMs = intervalDays * DAY_MS;
  const directory = resolve(root, process.env.BACKUP_DIR || "backups");
  let timer;
  let stopped = false;
  let running = false;

  async function scheduleNext() {
    if (stopped) return;
    let delay = 0;
    try {
      const files = (await readdir(directory).catch(() => [])).filter((name) => BACKUP_PATTERN.test(name));
      const latest = await Promise.all(files.map(async (name) => ({ name, modified: (await stat(resolve(directory, name))).mtimeMs })))
        .then((entries) => entries.sort((a, b) => b.modified - a.modified)[0]);
      if (latest) delay = Math.max(0, intervalMs - (Date.now() - latest.modified));
    } catch (error) {
      console.error("No se pudo revisar el estado de los respaldos:", error.message);
      delay = 60 * 60 * 1000;
    }
    timer = setTimeout(runAndReschedule, Math.min(delay, 2_147_000_000));
  }

  async function runAndReschedule() {
    if (stopped || running) return;
    running = true;
    try { await createDatabaseBackup(); }
    catch (error) {
      console.error("Falló el respaldo semanal de PostgreSQL:", error.message);
      running = false;
      timer = setTimeout(runAndReschedule, 6 * 60 * 60 * 1000);
      return;
    }
    running = false;
    await scheduleNext();
  }

  console.log(`Respaldo automático activo: cada ${intervalDays} día(s), carpeta ${directory}.`);
  void scheduleNext();
  return () => { stopped = true; clearTimeout(timer); };
}
