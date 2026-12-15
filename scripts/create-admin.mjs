import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import pg from "pg";

// Herramienta interactiva para crear la primera cuenta Administrador con una contraseña hasheada.
if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL antes de crear el administrador.");
const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const rl = createInterface({ input, output });
// Lee la contraseña en modo oculto y restaura la terminal al confirmar o cancelar.
async function hidden(prompt) {
  if (!input.isTTY) throw new Error("Para ocultar la contraseña, ejecuta esta herramienta desde una terminal interactiva.");
  output.write(prompt);
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") { cleanup(); output.write("\n"); reject(new Error("Cancelado.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); output.write("\n"); resolve(value); return; }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    const cleanup = () => { input.off("data", onData); input.setRawMode(false); };
    input.on("data", onData);
  });
}
try {
  // Valida los límites de entrada y nunca imprime la contraseña ni su hash.
  const name = (await rl.question("Nombre del administrador: ")).trim();
  const email = (await rl.question("Correo del administrador: ")).trim().toLowerCase();
  const password = await hidden("Contraseña (mínimo 12 caracteres): ");
  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name) || email.length > 150 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Ingresa nombre (máx. 100), correo válido y contraseña de 12 caracteres como mínimo (máx. 72 bytes).");
  }
  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO usuario(id_rol,nombre,email,hash_clave)
     SELECT 4,$1,$2,$3 WHERE EXISTS(SELECT 1 FROM rol WHERE id_rol=4 AND nombre='ADMINISTRADOR')
     RETURNING id_usuario`, [name, email, hash],
  );
  if (!result.rowCount) throw new Error("No existe el rol ADMINISTRADOR. Ejecuta primero npm run db:setup.");
  console.log(`Administrador creado (ID ${result.rows[0].id_usuario}).`);
} finally { rl.close(); await pool.end(); }
