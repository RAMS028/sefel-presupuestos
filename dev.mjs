import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Inicia API y Vite en puertos locales; el proxy de Vite envía /api al proceso Node.
const root = fileURLToPath(new URL(".", import.meta.url));
// La API usa el origen de Vite durante desarrollo para validar solicitudes de escritura.
const api = spawn(process.execPath, [resolve(root, "server.mjs")], { stdio: "inherit", env: { ...process.env, HOST: "127.0.0.1", PORT: "4173", PUBLIC_ORIGIN: "http://127.0.0.1:5173" } });
const vite = spawn(process.execPath, [resolve(root, "node_modules/vite/bin/vite.js"), "--config", resolve(root, "vite.config.js"), "--host", "127.0.0.1"], { stdio: "inherit", env: process.env });
// Detiene ambos procesos juntos cuando el usuario presiona Ctrl+C o el sistema envía SIGTERM.
const stop = () => { api.kill(); vite.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
api.on("exit", (code) => { if (code && code !== 0) process.exitCode = code; vite.kill(); });
vite.on("exit", (code) => { if (code && code !== 0) process.exitCode = code; api.kill(); });
