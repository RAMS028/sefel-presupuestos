// API de SEFEL y servidor de archivos estáticos. La base de datos y credenciales vienen de variables de entorno.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import pg from "pg";

const { Pool } = pg;
// Rutas y límites de sesión centralizados para que desarrollo y producción compartan el mismo servidor.
const root = fileURLToPath(new URL(".", import.meta.url));
const publicDir = resolve(root, "frontend/dist");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_SIZE || 10) });
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 4173);
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : null;
const SESSION_IDLE_MINUTES = 30;
const SESSION_HOURS = 8;
const secureCookie = process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production";
const loginAttemptsByIp = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 30;

// Los permisos de esta lista son la autoridad del servidor; ocultar pestañas no reemplaza esta validación.
const roleNames = {
  1: "ENCARGADO_PRESUPUESTOS", 2: "JEFE_PROYECTO", 3: "GERENCIA", 4: "ADMINISTRADOR", 5: "SISTEMA",
};
const roleId = Object.fromEntries(Object.entries(roleNames).map(([id, name]) => [name, Number(id)]));
const resourcePrefixes = { MATERIAL: "MAT", MANO_OBRA: "MO", EQUIPO: "EQP", HERRAMIENTA: "HER" };
const permissions = {
  ADMINISTRADOR: ["dashboard", "resources", "apus", "budgets", "projects", "indicators", "audit", "users"],
  ENCARGADO_PRESUPUESTOS: ["dashboard", "resources", "apus", "budgets", "indicators"],
  JEFE_PROYECTO: ["dashboard", "projects", "indicators"],
  GERENCIA: ["dashboard", "indicators"],
  SISTEMA: [],
};

/*
 * Mapa de rutas de api():
 * - /auth: inicio, sesión actual y cierre.
 * - /resources: catálogo, códigos, precios e historial.
 * - /apus: análisis y sus componentes.
 * - /projects: obras, avance y costos reales.
 * - /budgets: cálculo, consulta y archivo de presupuestos.
 * - /audit y /users: trazabilidad y administración de cuentas.
 * Para entender una ruta, sigue este orden: método y URL -> permiso ->
 * validación -> consulta SQL -> respuesta HTTP. Las pantallas que la llaman
 * están en frontend/src/main.jsx.
 */

// Respuesta JSON uniforme con encabezados de seguridad y estado HTTP explícito.
function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { ...securityHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(body);
}
// Reduce contenido incrustado, MIME sniffing y uso del sitio desde marcos externos.
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
// Lectura acotada de cookies; las sesiones se guardan en PostgreSQL, no en memoria del proceso.
function cookie(req, key) {
  const raw = req.headers.cookie || "";
  const part = raw.split(";").map((x) => x.trim()).find((x) => x.startsWith(`${key}=`));
  try { return part ? decodeURIComponent(part.slice(key.length + 1)) : ""; } catch { return ""; }
}
function setSessionCookie(res, token, maxAge) {
  res.setHeader("Set-Cookie", `sefel_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureCookie ? "; Secure" : ""}`);
}
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

// Acepta solo cuerpos JSON de tamaño limitado para proteger rutas de escritura.
async function jsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw Object.assign(new Error("El cuerpo supera el límite permitido."), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  }
  catch { throw Object.assign(new Error("El JSON enviado no es válido."), { status: 400 }); }
}

// Valida texto del lado servidor; toda entrada del navegador se considera no confiable.
function textField(value, label, max, { required = true } = {}) {
  if (value == null && !required) return "";
  if (typeof value !== "string") throw Object.assign(new Error(`${label} no es válido.`), { status: 400 });
  const text = value.trim();
  if ((required && !text) || text.length > max || /[\u0000-\u001f\u007f]/.test(text)) {
    throw Object.assign(new Error(`${label} es obligatorio y admite hasta ${max} caracteres.`), { status: 400 });
  }
  return text;
}
// Convierte y limita números antes de enviarlos a consultas y cálculos monetarios.
function numericField(value, label, { min = 0, max = 99999999999999.99, scale = 4, allowZero = true } = {}) {
  const raw = typeof value === "number" ? String(value) : value;
  const normalized = typeof raw === "string" ? raw.trim() : "";
  if (typeof raw !== "string" || !/^(?:\d+)(?:\.\d+)?$/.test(normalized) || (normalized.includes(".") && normalized.split(".")[1].length > scale)) {
    throw Object.assign(new Error(`${label} no es válido.`), { status: 400 });
  }
  const number = Number(normalized);
  if (!Number.isFinite(number) || number < min || number > max || (!allowZero && number === 0)) {
    throw Object.assign(new Error(`${label} está fuera del rango permitido.`), { status: 400 });
  }
  return number;
}
// Rechaza identificadores que no sean enteros positivos.
function positiveId(value, label = "Identificador") {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw Object.assign(new Error(`${label} no es válido.`), { status: 400 });
  }
  return Number(raw);
}
function idList(value, label) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) {
    throw Object.assign(new Error(`Selecciona entre 1 y 100 ${label.toLowerCase()}.`), { status: 400 });
  }
  return [...new Set(value.map((item) => positiveId(item, label)))];
}
// Asigna el siguiente código bajo bloqueo transaccional para evitar códigos repetidos.
async function nextResourceCode(db, type) {
  const prefix = resourcePrefixes[type];
  if (!prefix) throw Object.assign(new Error("Tipo de recurso no válido."), { status: 400 });
  const q = await db.query(
    "SELECT COALESCE(MAX(substring(codigo from '[0-9]+$')::int),0)+1 AS siguiente FROM recurso WHERE codigo ~ $1",
    [`^${prefix}-[0-9]{4}$`],
  );
  let next = Number(q.rows[0].siguiente);
  let code = `${prefix}-${String(next).padStart(4, "0")}`;
  while ((await db.query("SELECT 1 FROM recurso WHERE codigo=$1", [code])).rowCount) {
    next += 1;
    code = `${prefix}-${String(next).padStart(4, "0")}`;
  }
  if (next > 9999) throw Object.assign(new Error(`Se agotaron los códigos disponibles para ${prefix}.`), { status: 409 });
  return code;
}
// Calcula el dígito verificador chileno con módulo 11.
function isValidRut(value) {
  if (!/^\d{1,2}(?:\.\d{3}){2}-[\dK]$/.test(value)) return false;
  const [body, digit] = value.replaceAll(".", "").split("-");
  let factor = 2;
  let sum = 0;
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const remainder = 11 - (sum % 11);
  const expected = remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);
  return digit === expected;
}
// Comprueba fechas de calendario en formato ISO antes de persistirlas.
function validDate(value, label = "Fecha") {
  const text = textField(value, label, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00.000Z`) : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw Object.assign(new Error(`${label} no es válida.`), { status: 400 });
  }
  return text;
}
// Limita intentos de acceso por IP en una ventana temporal; la cuenta también tiene bloqueo en BD.
function checkLoginRate(req) {
  const ip = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  let bucket = loginAttemptsByIp.get(ip);
  if (!bucket || now - bucket.startedAt >= LOGIN_WINDOW_MS) bucket = { startedAt: now, count: 0 };
  if (!loginAttemptsByIp.has(ip) && loginAttemptsByIp.size >= 5000) {
    for (const [key, value] of loginAttemptsByIp) if (now - value.startedAt >= LOGIN_WINDOW_MS) loginAttemptsByIp.delete(key);
    if (loginAttemptsByIp.size >= 5000) return false;
  }
  bucket.count += 1;
  loginAttemptsByIp.set(ip, bucket);
  if (loginAttemptsByIp.size > 5000) {
    for (const [key, value] of loginAttemptsByIp) if (now - value.startedAt >= LOGIN_WINDOW_MS) loginAttemptsByIp.delete(key);
  }
  return bucket.count <= LOGIN_MAX_ATTEMPTS;
}

// Registra quién realizó una acción; las tablas SQL protegen estos eventos contra edición/borrado.
async function audit(userId, action, entity = null, entityId = null, detail = "") {
  if (!userId) return;
  await pool.query(
    "INSERT INTO auditoria (id_usuario, accion, entidad, id_entidad, detalle) VALUES ($1,$2,$3,$4,$5)",
    [userId, action.slice(0, 30), entity?.slice(0, 30) ?? null, entityId, detail.slice(0, 300)],
  );
}

// Valida hash, vencimiento e inactividad de sesión y refresca su última actividad.
async function currentUser(req) {
  const token = cookie(req, "sefel_session");
  if (!token) return null;
  const tokenHash = sha256(token);
  // El navegador conserva el token en cookie; la base guarda y busca solo su hash.
  const found = await pool.query(
    `SELECT s.id_sesion, u.id_usuario, u.nombre, u.email, r.nombre AS rol
     FROM web_sesion s JOIN usuario u USING (id_usuario) JOIN rol r USING (id_rol)
     WHERE s.token_hash=$1 AND s.expira_en>now() AND s.actividad_en>now()-($2::int * interval '1 minute') AND u.activo`,
    [tokenHash, SESSION_IDLE_MINUTES],
  );
  if (!found.rowCount) {
    await pool.query("DELETE FROM web_sesion WHERE token_hash=$1", [tokenHash]);
    return null;
  }
  await pool.query("UPDATE web_sesion SET actividad_en=now() WHERE id_sesion=$1", [found.rows[0].id_sesion]);
  const { id_usuario, nombre, email, rol } = found.rows[0];
  return { id: id_usuario, nombre, email, rol, permissions: permissions[rol] ?? [] };
}

function requireRole(user, ...allowed) {
  if (!user || !allowed.includes(user.rol)) throw Object.assign(new Error("No tienes permiso para esta acción."), { status: 403 });
}
// Enrutador API: cada ruta valida sesión, rol, formato de entrada y relaciones de base de datos.
async function api(req, res, url) {
  const path = url.pathname;
  // Las escrituras exigen origen conocido y JSON para reducir CSRF y entradas ambiguas.
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    // Esta comprobación común ocurre antes de cualquier escritura en la base.
    const origin = req.headers.origin;
    let originValue = "";
    try { originValue = origin ? new URL(origin).origin : ""; } catch {}
    const expectedOrigin = PUBLIC_ORIGIN || `http://${req.headers.host}`;
    if (!originValue || originValue !== expectedOrigin) return send(res, 403, { error: "Origen no permitido." });
    if (String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase() !== "application/json") return send(res, 415, { error: "Se requiere application/json." });
  }

  // Verifica que el proceso pueda consultar PostgreSQL.
  if (req.method === "GET" && path === "/api/health") {
    await pool.query("SELECT 1");
    return send(res, 200, { ok: true });
  }

  // Inicio de sesión: frena abuso, comprueba hash, registra intentos y crea token aleatorio.
  if (req.method === "POST" && path === "/api/auth/login") {
    if (!checkLoginRate(req)) return send(res, 429, { error: "Demasiados intentos desde este equipo. Espera unos minutos e inténtalo otra vez." }, { "Retry-After": "900" });
    const body = await jsonBody(req);
    const email = textField(body.email, "Correo", 150).toLowerCase();
    const password = body.password;
    if (typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > 72 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return send(res, 400, { error: "Correo o contraseña no válidos." });
    const q = await pool.query(
      `SELECT u.id_usuario,u.nombre,u.email,u.hash_clave,u.intentos_fallidos,u.bloqueado_hasta,u.activo,r.nombre AS rol
       FROM usuario u JOIN rol r USING(id_rol) WHERE lower(u.email)=lower($1)`, [email],
    );
    const account = q.rows[0];
    if (!account || !account.activo || account.rol === "SISTEMA") return send(res, 401, { error: "Correo o contraseña incorrectos." });
    if (account.bloqueado_hasta && new Date(account.bloqueado_hasta) > new Date()) {
      return send(res, 423, { error: "La cuenta está bloqueada temporalmente. Intenta más tarde." });
    }
    let valid = false;
    try { valid = await bcrypt.compare(password, account.hash_clave); } catch { valid = false; }
    if (!valid) {
      await pool.query(
        `UPDATE usuario SET intentos_fallidos=intentos_fallidos+1,
         bloqueado_hasta=CASE WHEN intentos_fallidos+1>=5 THEN now()+interval '15 minutes' ELSE bloqueado_hasta END
         WHERE id_usuario=$1`, [account.id_usuario],
      );
      await audit(account.id_usuario, "LOGIN_FALLIDO", "usuario", account.id_usuario, "Credenciales rechazadas");
      return send(res, 401, { error: "Correo o contraseña incorrectos." });
    }
    await pool.query("UPDATE usuario SET intentos_fallidos=0,bloqueado_hasta=NULL WHERE id_usuario=$1", [account.id_usuario]);
    const token = randomBytes(32).toString("hex");
    await pool.query("INSERT INTO web_sesion (id_usuario,token_hash,expira_en) VALUES ($1,$2,now()+interval '8 hours')", [account.id_usuario, sha256(token)]);
    await audit(account.id_usuario, "LOGIN", "usuario", account.id_usuario, "Inicio de sesión web");
    setSessionCookie(res, token, SESSION_HOURS * 60 * 60);
    return send(res, 200, { user: { id: account.id_usuario, nombre: account.nombre, email: account.email, rol: account.rol, permissions: permissions[account.rol] ?? [] } });
  }

  // Revoca el token persistido y elimina la cookie del navegador.
  if (req.method === "POST" && path === "/api/auth/logout") {
    const token = cookie(req, "sefel_session");
    if (token) {
      const session = await pool.query("DELETE FROM web_sesion WHERE token_hash=$1 RETURNING id_usuario", [sha256(token)]);
      if (session.rowCount) await audit(session.rows[0].id_usuario, "LOGOUT", "usuario", session.rows[0].id_usuario, "Cierre de sesión web");
    }
    setSessionCookie(res, "", 0);
    return send(res, 200, { ok: true });
  }

  const user = await currentUser(req);
  if (!user) return send(res, 401, { error: "Tu sesión venció. Inicia sesión nuevamente." });
  if (req.method === "GET" && path === "/api/auth/me") return send(res, 200, { user });

  // Catálogo de recursos y su precio vigente; historial se consulta en una ruta separada.
  if (req.method === "GET" && path === "/api/resources") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const q = await pool.query(
      `SELECT r.id_recurso,r.codigo,r.descripcion,r.unidad,r.tipo,r.precio_vigente,
       (SELECT h.fecha FROM historial_precio h WHERE h.id_recurso=r.id_recurso ORDER BY h.fecha DESC LIMIT 1) AS actualizado
       FROM recurso r WHERE r.activo ORDER BY r.tipo,r.codigo`,
    );
    return send(res, 200, { resources: q.rows });
  }
  // Vista previa del próximo código; el alta vuelve a reservarlo bajo un bloqueo.
  if (req.method === "GET" && path === "/api/resources/next-code") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const type = textField(url.searchParams.get("tipo"), "Tipo", 15).toUpperCase();
    return send(res, 200, { codigo: await nextResourceCode(pool, type) });
  }
  // Historial de solo lectura: cada cambio conserva precio anterior, nuevo, fecha y usuario.
  const historyMatch = path.match(/^\/api\/resources\/(\d+)\/history$/);
  if (req.method === "GET" && historyMatch) {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const resourceId = positiveId(historyMatch[1], "Recurso");
    const q = await pool.query(
      "SELECT h.fecha,h.precio_anterior,h.precio_nuevo,h.origen,u.nombre FROM historial_precio h JOIN usuario u USING(id_usuario) WHERE h.id_recurso=$1 ORDER BY h.fecha DESC LIMIT 100",
      [resourceId],
    );
    return send(res, 200, { history: q.rows });
  }
  // Crea el recurso y su primer registro de precio dentro de la misma transacción.
  if (req.method === "POST" && path === "/api/resources") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const b = await jsonBody(req);
    const description = textField(b.descripcion, "Descripción", 200);
    const unit = textField(b.unidad, "Unidad", 15);
    const type = textField(b.tipo, "Tipo", 15).toUpperCase();
    if (!resourcePrefixes[type]) return send(res, 400, { error: "Tipo de recurso no válido." });
    const price = numericField(b.precio, "Precio", { min: 0.01, max: 999999999, scale: 2, allowZero: false });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(73529042)");
      const code = await nextResourceCode(db, type);
      const created = await db.query("INSERT INTO recurso(codigo,descripcion,unidad,tipo,precio_vigente) VALUES($1,$2,$3,$4,$5) RETURNING *", [code, description, unit, type, price]);
      await db.query("INSERT INTO historial_precio(id_recurso,id_usuario,precio_anterior,precio_nuevo) VALUES($1,$2,NULL,$3)", [created.rows[0].id_recurso, user.id, price]);
      await db.query("COMMIT");
      await audit(user.id, "ALTA", "recurso", created.rows[0].id_recurso, code);
      return send(res, 201, { resource: created.rows[0], codigo: code });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }
  // Baja lógica para no romper referencias históricas de APU y precios.
  if (req.method === "DELETE" && path === "/api/resources") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const ids = idList((await jsonBody(req)).ids, "recursos");
    const q = await pool.query("UPDATE recurso SET activo=FALSE WHERE id_recurso=ANY($1::int[]) AND activo RETURNING id_recurso", [ids]);
    await audit(user.id, "BAJA", "recurso", null, `${q.rowCount} recurso(s) archivado(s)`);
    return send(res, 200, { eliminados: q.rowCount });
  }
  // Actualiza precio vigente y agrega una fila inmutable al historial.
  const priceMatch = path.match(/^\/api\/resources\/(\d+)\/price$/);
  if (req.method === "PATCH" && priceMatch) {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const id = positiveId(priceMatch[1], "Recurso");
    const b = await jsonBody(req);
    const price = numericField(b.precio, "Precio", { min: 0.01, max: 999999999, scale: 2, allowZero: false });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const current = await db.query("SELECT precio_vigente FROM recurso WHERE id_recurso=$1 AND activo FOR UPDATE", [id]);
      if (!current.rowCount) { await db.query("ROLLBACK"); return send(res, 404, { error: "No se encontró el recurso." }); }
      await db.query("UPDATE recurso SET precio_vigente=$1 WHERE id_recurso=$2", [price, id]);
      await db.query("INSERT INTO historial_precio(id_recurso,id_usuario,precio_anterior,precio_nuevo) VALUES($1,$2,$3,$4)", [id, user.id, current.rows[0].precio_vigente, price]);
      await db.query("COMMIT");
      await audit(user.id, "MODIFICACION", "recurso", id, `Precio actualizado a ${price}`);
      return send(res, 200, { ok: true });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }

  // Devuelve cada APU con sus recursos agrupables, unidades, cantidades y precios actuales.
  if (req.method === "GET" && path === "/api/apus") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const q = await pool.query(
      `SELECT a.id_apu,a.nombre,a.unidad,
       COALESCE(json_agg(json_build_object('id_recurso',r.id_recurso,'codigo',r.codigo,'descripcion',r.descripcion,'unidad',r.unidad,'tipo',r.tipo,'cantidad',d.cantidad,'precio',r.precio_vigente) ORDER BY r.tipo,r.codigo) FILTER (WHERE r.id_recurso IS NOT NULL),'[]') AS items,
       COALESCE(SUM(d.cantidad*r.precio_vigente),0) AS costo_unitario
       FROM apu a LEFT JOIN apu_detalle d USING(id_apu) LEFT JOIN recurso r USING(id_recurso)
       WHERE a.activo GROUP BY a.id_apu ORDER BY a.id_apu`,
    );
    return send(res, 200, { apus: q.rows });
  }
  // Alta transaccional: una APU se guarda solo si todos sus recursos están activos y son válidos.
  if (req.method === "POST" && path === "/api/apus") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const b = await jsonBody(req);
    const name = textField(b.nombre, "Nombre de APU", 150);
    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length < 1 || items.length > 100) return send(res, 400, { error: "Una APU debe tener entre 1 y 100 recursos." });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const a = await db.query("INSERT INTO apu(nombre,unidad) VALUES($1,'un') RETURNING id_apu", [name]);
      const ids = new Set();
      for (const item of items) {
        if (!item || typeof item !== "object" || Array.isArray(item)) throw Object.assign(new Error("Componente APU no válido."), { status: 400 });
        const resourceId = positiveId(item.id_recurso, "Recurso");
        if (ids.has(resourceId)) throw Object.assign(new Error("No repitas recursos en una misma APU."), { status: 400 });
        ids.add(resourceId);
        const quantity = numericField(item.cantidad, "Cantidad", { min: 0.0001, max: 9999999999.9999, scale: 4, allowZero: false });
        const added = await db.query(
          "INSERT INTO apu_detalle(id_apu,id_recurso,cantidad) SELECT $1,$2,$3 WHERE EXISTS(SELECT 1 FROM recurso WHERE id_recurso=$2 AND activo) RETURNING id_apu_detalle",
          [a.rows[0].id_apu, resourceId, quantity],
        );
        if (!added.rowCount) throw Object.assign(new Error("Solo se pueden agregar recursos activos a una APU."), { status: 400 });
      }
      await db.query("COMMIT");
      await audit(user.id, "ALTA", "apu", a.rows[0].id_apu, name);
      return send(res, 201, { id: a.rows[0].id_apu });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }

  // Edición transaccional: reemplaza nombre y componentes juntos o revierte la operación completa.
  const apuMatch = path.match(/^\/api\/apus\/(\d+)$/);
  if (req.method === "PUT" && apuMatch) {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const id = positiveId(apuMatch[1], "APU");
    const b = await jsonBody(req);
    const name = textField(b.nombre, "Nombre de APU", 150);
    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length < 1 || items.length > 100) return send(res, 400, { error: "Una APU debe tener entre 1 y 100 recursos." });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const current = await db.query("SELECT id_apu FROM apu WHERE id_apu=$1 AND activo FOR UPDATE", [id]);
      if (!current.rowCount) throw Object.assign(new Error("No se encontró la APU activa."), { status: 404 });
      await db.query("UPDATE apu SET nombre=$1 WHERE id_apu=$2", [name, id]);
      await db.query("DELETE FROM apu_detalle WHERE id_apu=$1", [id]);
      const ids = new Set();
      for (const item of items) {
        if (!item || typeof item !== "object" || Array.isArray(item)) throw Object.assign(new Error("Componente APU no válido."), { status: 400 });
        const resourceId = positiveId(item.id_recurso, "Recurso");
        if (ids.has(resourceId)) throw Object.assign(new Error("No repitas recursos en una misma APU."), { status: 400 });
        ids.add(resourceId);
        const quantity = numericField(item.cantidad, "Cantidad", { min: 0.0001, max: 9999999999.9999, scale: 4, allowZero: false });
        const added = await db.query(
          "INSERT INTO apu_detalle(id_apu,id_recurso,cantidad) SELECT $1,$2,$3 WHERE EXISTS(SELECT 1 FROM recurso WHERE id_recurso=$2 AND activo) RETURNING id_apu_detalle",
          [id, resourceId, quantity],
        );
        if (!added.rowCount) throw Object.assign(new Error("Solo se pueden agregar recursos activos a una APU."), { status: 400 });
      }
      await db.query("COMMIT");
      await audit(user.id, "MODIFICACION", "apu", id, name);
      return send(res, 200, { id });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }

  // Baja lógica de APU; las partidas ya emitidas mantienen su descripción y valores.
  if (req.method === "DELETE" && path === "/api/apus") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const ids = idList((await jsonBody(req)).ids, "APU");
    const q = await pool.query("UPDATE apu SET activo=FALSE WHERE id_apu=ANY($1::int[]) AND activo RETURNING id_apu", [ids]);
    await audit(user.id, "BAJA", "apu", null, `${q.rowCount} APU archivada(s)`);
    return send(res, 200, { eliminados: q.rowCount });
  }

  // Resumen de proyectos con presupuestos, costos, avance e historial de partidas.
  if (req.method === "GET" && path === "/api/projects") {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO", "GERENCIA", "ENCARGADO_PRESUPUESTOS");
    const q = await pool.query(
      `SELECT p.id_proyecto,p.nombre,p.estado,c.nombre AS cliente,
       COALESCE((SELECT SUM(pa.costo_presupuestado) FROM presupuesto b JOIN partida pa USING(id_presupuesto) WHERE b.id_proyecto=p.id_proyecto AND b.activo),0) AS presupuestado,
       COALESCE((SELECT SUM(cr.monto) FROM costo_real cr WHERE cr.id_proyecto=p.id_proyecto AND cr.estado='EJECUTADO'),0) AS real,
       p.avance_pct AS avance,p.ubicacion,
       COALESCE((SELECT json_agg(json_build_object('id_partida',pa.id_partida,'descripcion',pa.descripcion,'unidad',pa.unidad,'cantidad',pa.cantidad,'costo_presupuestado',pa.costo_presupuestado,'id_presupuesto',pa.id_presupuesto) ORDER BY pa.id_partida)
         FROM presupuesto b JOIN partida pa USING(id_presupuesto) WHERE b.id_proyecto=p.id_proyecto AND b.activo),'[]') AS partidas,
       COALESCE((SELECT json_agg(json_build_object('id_costo',cr.id_costo,'descripcion',cr.descripcion,'tipo',cr.tipo,'categoria',cr.categoria,'estado',cr.estado,'monto',cr.monto,'fecha',cr.fecha,'id_partida',cr.id_partida,'partida',pa.descripcion,'presupuesto',b.id_presupuesto,'responsable',u.nombre) ORDER BY cr.fecha DESC,cr.id_costo DESC)
         FROM costo_real cr JOIN usuario u USING(id_usuario) LEFT JOIN partida pa USING(id_partida) LEFT JOIN presupuesto b USING(id_presupuesto)
         WHERE cr.id_proyecto=p.id_proyecto),'[]') AS costos
       FROM proyecto p JOIN cliente c USING(id_cliente)
       WHERE p.activo AND ($1::boolean OR p.id_jefe=$2) ORDER BY p.id_proyecto DESC`,
      [user.rol !== "JEFE_PROYECTO", user.id],
    );
    const projects = q.rows.map((p) => ({ ...p, desviacion: Number(p.real) - Number(p.presupuestado) * Number(p.avance) / 100 }));
    return send(res, 200, { projects });
  }
  // Crea o reutiliza el cliente por RUT y luego vincula el proyecto a su jefe.
  if (req.method === "POST" && path === "/api/projects") {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO");
    const b = await jsonBody(req);
    const name = textField(b.nombre, "Proyecto", 150);
    const client = textField(b.cliente, "Cliente", 150);
    const rut = textField(b.rut, "RUT", 12).toUpperCase();
    const location = textField(b.ubicacion ?? "", "Ubicación", 150, { required: false });
    if (!isValidRut(rut)) return send(res, 400, { error: "El RUT debe tener formato y dígito verificador chilenos válidos." });
    const advance = numericField(b.avance ?? 0, "Avance", { max: 100, scale: 2 });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const c = await db.query("INSERT INTO cliente(nombre,rut) VALUES($1,$2) ON CONFLICT(rut) DO UPDATE SET nombre=EXCLUDED.nombre RETURNING id_cliente", [client, rut]);
      const p = await db.query("INSERT INTO proyecto(id_cliente,id_jefe,nombre,estado,ubicacion,avance_pct) VALUES($1,$2,$3,'PRESUPUESTO',$4,$5) RETURNING id_proyecto", [c.rows[0].id_cliente, user.id, name, location, advance]);
      await db.query("COMMIT");
      await audit(user.id, "ALTA", "proyecto", p.rows[0].id_proyecto, name);
      return send(res, 201, { id: p.rows[0].id_proyecto });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }
  // Archiva proyectos sin borrar presupuestos ni costos históricos.
  if (req.method === "DELETE" && path === "/api/projects") {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO");
    const ids = idList((await jsonBody(req)).ids, "proyectos");
    const q = await pool.query(
      "UPDATE proyecto SET activo=FALSE WHERE id_proyecto=ANY($1::int[]) AND activo AND ($2::boolean OR id_jefe=$3) RETURNING id_proyecto",
      [ids, user.rol === "ADMINISTRADOR", user.id],
    );
    if (!q.rowCount) return send(res, 404, { error: "No hay proyectos activos seleccionados que puedas archivar." });
    await audit(user.id, "BAJA", "proyecto", null, `${q.rowCount} proyecto(s) archivado(s)`);
    return send(res, 200, { eliminados: q.rowCount });
  }
  // Solo actualiza el avance físico dentro del rango permitido de 0 a 100 por ciento.
  const progressMatch = path.match(/^\/api\/projects\/(\d+)\/progress$/);
  if (req.method === "PATCH" && progressMatch) {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO");
    const b = await jsonBody(req);
    const advance = numericField(b.avance, "Avance", { max: 100, scale: 2 });
    const id = positiveId(progressMatch[1], "Proyecto");
    const q = await pool.query(
      "UPDATE proyecto SET avance_pct=$1 WHERE id_proyecto=$2 AND activo AND ($3::boolean OR id_jefe=$4) RETURNING id_proyecto",
      [advance, id, user.rol === "ADMINISTRADOR", user.id],
    );
    if (!q.rowCount) return send(res, 404, { error: "No se encontró el proyecto." });
    await audit(user.id, "MODIFICACION", "proyecto", id, `Avance físico actualizado a ${advance}%`);
    return send(res, 200, { ok: true });
  }
  // Transición de costo comprometido a ejecutado; el estado se valida en backend.
  const costStateMatch = path.match(/^\/api\/projects\/(\d+)\/costs\/(\d+)\/state$/);
  if (req.method === "PATCH" && costStateMatch) {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO");
    const projectId = positiveId(costStateMatch[1], "Proyecto");
    const costId = positiveId(costStateMatch[2], "Costo");
    const body = await jsonBody(req);
    if (body.estado !== "EJECUTADO") return send(res, 400, { error: "Un costo comprometido solo puede pasar a ejecutado." });
    const changed = await pool.query(
      `UPDATE costo_real cr SET estado='EJECUTADO'
       FROM proyecto p
       WHERE cr.id_costo=$1 AND cr.id_proyecto=$2 AND cr.estado='COMPROMETIDO'
         AND p.id_proyecto=cr.id_proyecto AND p.activo AND ($3::boolean OR p.id_jefe=$4)
       RETURNING cr.id_costo,cr.monto`,
      [costId, projectId, user.rol === "ADMINISTRADOR", user.id],
    );
    if (!changed.rowCount) {
      const existing = await pool.query(
        `SELECT cr.estado FROM costo_real cr JOIN proyecto p USING(id_proyecto)
         WHERE cr.id_costo=$1 AND cr.id_proyecto=$2 AND p.activo AND ($3::boolean OR p.id_jefe=$4)`,
        [costId, projectId, user.rol === "ADMINISTRADOR", user.id],
      );
      if (!existing.rowCount) return send(res, 404, { error: "No se encontró el costo en un proyecto que puedas administrar." });
      return send(res, 409, { error: "Solo los costos comprometidos pueden pasar a ejecutados." });
    }
    await audit(user.id, "MODIFICACION", "costo_real", costId, `Costo comprometido marcado como ejecutado (${changed.rows[0].monto})`);
    return send(res, 200, { ok: true, id_costo: costId });
  }
  // Registra costos con proyecto, usuario y partida; los directos requieren partida.
  const costsMatch = path.match(/^\/api\/projects\/(\d+)\/costs$/);
  if (req.method === "POST" && costsMatch) {
    requireRole(user, "ADMINISTRADOR", "JEFE_PROYECTO");
    const id = positiveId(costsMatch[1], "Proyecto");
    const b = await jsonBody(req);
    const amount = numericField(b.monto, "Monto", { min: 0.01, scale: 2, allowZero: false });
    const kind = textField(b.tipo || "COMPRA", "Tipo", 10).toUpperCase();
    const category = textField(b.categoria || "DIRECTO", "Categoría", 10).toUpperCase();
    const state = textField(b.estado || "EJECUTADO", "Estado", 12).toUpperCase();
    const description = textField(b.descripcion ?? "", "Descripción", 200, { required: false });
    if (!["COMPRA","EJECUCION"].includes(kind) || !["DIRECTO","INDIRECTO"].includes(category) || !["COMPROMETIDO","EJECUTADO"].includes(state)) return send(res, 400, { error: "Tipo, categoría o estado de costo no válido." });
    const partidaId = b.id_partida ? positiveId(b.id_partida, "Partida") : null;
    if (category === "DIRECTO" && !partidaId) return send(res, 400, { error: "Un costo directo debe asociarse a una partida." });
    const q = await pool.query(
      `INSERT INTO costo_real(id_proyecto,id_partida,id_usuario,tipo,categoria,estado,monto,descripcion,fecha)
       SELECT $1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::date,CURRENT_DATE)
       WHERE EXISTS(SELECT 1 FROM proyecto p WHERE p.id_proyecto=$1 AND p.activo AND ($10::boolean OR p.id_jefe=$3))
         AND ($2::int IS NULL OR EXISTS(SELECT 1 FROM partida pa JOIN presupuesto b USING(id_presupuesto) WHERE pa.id_partida=$2 AND b.id_proyecto=$1 AND b.activo))
       RETURNING id_costo`,
      [id, partidaId, user.id, kind, category, state, amount, description || null, b.fecha ? validDate(b.fecha) : null, user.rol === "ADMINISTRADOR"],
    );
    if (!q.rowCount) return send(res, 400, { error: "Proyecto o partida no válidos." });
    await audit(user.id, "ALTA", "costo_real", q.rows[0].id_costo, `${kind} ${amount}`);
    return send(res, 201, { id: q.rows[0].id_costo });
  }

  // Calcula cada partida desde precios vigentes y guarda el presupuesto con sus valores congelados.
  if (req.method === "POST" && path === "/api/budgets") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const b = await jsonBody(req);
    const projectId = positiveId(b.id_proyecto, "Proyecto");
    const margin = numericField(b.utilidad_pct ?? 20, "Utilidad", { max: 999.99, scale: 2 });
    const lines = Array.isArray(b.partidas) ? b.partidas : [];
    if (lines.length < 1 || lines.length > 500) return send(res, 400, { error: "El presupuesto debe tener entre 1 y 500 partidas." });
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      // Si el usuario vació el catálogo de presupuestos, reinicia el folio
      // visible basado en la secuencia sin tocar IDs que aún tengan filas.
      await db.query("LOCK TABLE presupuesto IN EXCLUSIVE MODE");
      const existingBudgets = await db.query("SELECT 1 FROM presupuesto LIMIT 1");
      if (!existingBudgets.rowCount) {
        await db.query("SELECT setval(pg_get_serial_sequence('public.presupuesto','id_presupuesto')::regclass, 1, false)");
      }
      const budgetName = b.nombre ? textField(b.nombre, "Nombre del presupuesto", 150) : `Presupuesto ${new Date().toLocaleDateString("es-CL")}`;
      const budget = await db.query(
        "INSERT INTO presupuesto(id_proyecto,nombre,id_usuario,utilidad_pct,total) SELECT $1,$2,$3,$4,0 WHERE EXISTS(SELECT 1 FROM proyecto WHERE id_proyecto=$1 AND activo) RETURNING id_presupuesto",
        [projectId, budgetName, user.id, margin],
      );
      if (!budget.rowCount) throw Object.assign(new Error("El proyecto no existe o está archivado."), { status: 404 });
      let total = 0;
      for (const line of lines) {
        if (!line || typeof line !== "object" || Array.isArray(line)) throw Object.assign(new Error("Partida no válida."), { status: 400 });
        const apuId = positiveId(line.id_apu, "APU");
        const quantity = numericField(line.cantidad, "Cantidad", { min: 0.0001, max: 9999999999.9999, scale: 4, allowZero: false });
        const calc = await db.query("SELECT COALESCE(SUM(d.cantidad*r.precio_vigente),0) AS unit_cost,a.nombre,a.unidad FROM apu a JOIN apu_detalle d USING(id_apu) JOIN recurso r USING(id_recurso) WHERE a.id_apu=$1 AND a.activo GROUP BY a.id_apu", [apuId]);
        if (!calc.rowCount) throw Object.assign(new Error("La APU elegida no tiene recursos válidos."), { status: 400 });
        // Agrega la utilidad al costo directo unitario calculado desde la APU.
        const unitCost = Number(calc.rows[0].unit_cost) * (1 + margin / 100);
        // Multiplica por la cantidad pedida y suma la partida al total del presupuesto.
        const lineTotal = unitCost * quantity;
        total += lineTotal;
        if (!Number.isFinite(total) || total > 99999999999999) throw Object.assign(new Error("El total supera el rango permitido."), { status: 400 });
        await db.query("INSERT INTO partida(id_presupuesto,id_apu,descripcion,unidad,cantidad,costo_unitario_neto,costo_presupuestado) VALUES($1,$2,$3,$4,$5,$6,$7)", [budget.rows[0].id_presupuesto, apuId, calc.rows[0].nombre, calc.rows[0].unidad, quantity, unitCost, lineTotal]);
      }
      await db.query("UPDATE presupuesto SET total=$1 WHERE id_presupuesto=$2", [total, budget.rows[0].id_presupuesto]);
      await db.query("COMMIT");
      await audit(user.id, "ALTA", "presupuesto", budget.rows[0].id_presupuesto, `Total ${total}`);
      return send(res, 201, { id: budget.rows[0].id_presupuesto, total });
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  }

  // Lista presupuestos activos con cliente y partidas para la pantalla y sus exportaciones.
  if (req.method === "GET" && path === "/api/budgets") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS", "GERENCIA", "JEFE_PROYECTO");
    const q = await pool.query(
      `SELECT b.id_presupuesto,b.id_proyecto,p.nombre AS proyecto,c.nombre AS cliente,c.rut AS rut_cliente,p.ubicacion,b.fecha,b.utilidad_pct,b.total,
       COALESCE(json_agg(json_build_object('id_partida',pa.id_partida,'descripcion',pa.descripcion,'unidad',pa.unidad,'cantidad',pa.cantidad,'costo_unitario_neto',pa.costo_unitario_neto,'costo_presupuestado',pa.costo_presupuestado,'id_apu',pa.id_apu)) FILTER (WHERE pa.id_partida IS NOT NULL),'[]') AS partidas
       FROM presupuesto b JOIN proyecto p USING(id_proyecto) JOIN cliente c USING(id_cliente) LEFT JOIN partida pa USING(id_presupuesto)
       WHERE b.activo AND p.activo AND ($1::boolean OR p.id_jefe=$2)
       GROUP BY b.id_presupuesto,p.nombre,c.nombre,c.rut,p.ubicacion ORDER BY b.fecha DESC,b.id_presupuesto DESC`,
      [user.rol !== "JEFE_PROYECTO", user.id],
    );
    return send(res, 200, { budgets: q.rows });
  }
  // Archiva presupuestos en vez de eliminarlos físicamente.
  if (req.method === "DELETE" && path === "/api/budgets") {
    requireRole(user, "ADMINISTRADOR", "ENCARGADO_PRESUPUESTOS");
    const ids = idList((await jsonBody(req)).ids, "presupuestos");
    const q = await pool.query("UPDATE presupuesto SET activo=FALSE WHERE id_presupuesto=ANY($1::int[]) AND activo RETURNING id_presupuesto", [ids]);
    if (!q.rowCount) return send(res, 404, { error: "No hay presupuestos activos seleccionados." });
    await audit(user.id, "BAJA", "presupuesto", null, `${q.rowCount} presupuesto(s) archivado(s)`);
    return send(res, 200, { eliminados: q.rowCount });
  }

  // La auditoría solo se expone a administradores y se entrega en orden cronológico inverso.
  if (req.method === "GET" && path === "/api/audit") {
    requireRole(user, "ADMINISTRADOR");
    const q = await pool.query("SELECT a.id_auditoria,a.accion,a.entidad,a.id_entidad,a.detalle,a.fecha,u.nombre,u.email FROM auditoria a JOIN usuario u USING(id_usuario) ORDER BY a.fecha DESC LIMIT 200");
    return send(res, 200, { events: q.rows });
  }
  // Devuelve datos de gestión sin exponer hashes de contraseña ni cuentas internas.
  if (req.method === "GET" && path === "/api/users") {
    requireRole(user, "ADMINISTRADOR");
    const q = await pool.query(
      "SELECT u.id_usuario,u.nombre,u.email,u.activo,u.intentos_fallidos,u.bloqueado_hasta,r.nombre AS rol FROM usuario u JOIN rol r USING(id_rol) WHERE r.nombre<>'SISTEMA' ORDER BY u.id_usuario",
    );
    return send(res, 200, { users: q.rows });
  }
  // Crea cuentas solo para administradores; valida contraseña y persiste su hash bcrypt.
  if (req.method === "POST" && path === "/api/users") {
    requireRole(user, "ADMINISTRADOR");
    const b = await jsonBody(req);
    const name = textField(b.nombre, "Nombre", 100);
    const email = textField(b.email, "Correo", 150).toLowerCase();
    const password = b.password;
    const requestedRole = textField(b.rol, "Rol", 40);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72 || !roleId[requestedRole] || requestedRole === "SISTEMA") {
      return send(res, 400, { error: "Completa nombre, correo, rol y una contraseña de al menos 12 caracteres." });
    }
    const hash = await bcrypt.hash(password, 12);
    const q = await pool.query(
      "INSERT INTO usuario(id_rol,nombre,email,hash_clave) VALUES($1,$2,$3,$4) RETURNING id_usuario,nombre,email",
      [roleId[requestedRole], name, email, hash],
    );
    await audit(user.id, "ALTA", "usuario", q.rows[0].id_usuario, `Cuenta creada para ${email}`);
    return send(res, 201, { user: q.rows[0] });
  }
  // Activa o desactiva cuentas sin permitir que el último administrador quede bloqueado.
  const userStatusMatch = path.match(/^\/api\/users\/(\d+)\/active$/);
  if (req.method === "PATCH" && userStatusMatch) {
    requireRole(user, "ADMINISTRADOR");
    const id = positiveId(userStatusMatch[1], "Usuario");
    if (id === user.id) return send(res, 400, { error: "No puedes desactivar tu propia cuenta." });
    const b = await jsonBody(req);
    if (typeof b.activo !== "boolean") return send(res, 400, { error: "El estado debe ser verdadero o falso." });
    const db = await pool.connect();
    let q;
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(73529041)");
      q = await db.query(
        `UPDATE usuario u SET activo=$1 WHERE id_usuario=$2 AND id_rol<>5
         AND ($1 IS TRUE OR u.id_rol<>4 OR EXISTS(SELECT 1 FROM usuario otro WHERE otro.id_rol=4 AND otro.activo AND otro.id_usuario<>u.id_usuario))
         RETURNING id_usuario,activo`, [b.activo, id],
      );
      await db.query("COMMIT");
    } catch (error) { await db.query("ROLLBACK"); throw error; } finally { db.release(); }
    if (!q.rowCount) {
      const target = await pool.query("SELECT id_usuario,id_rol,activo FROM usuario WHERE id_usuario=$1 AND id_rol<>5", [id]);
      if (!target.rowCount) return send(res, 404, { error: "No se encontró esa cuenta." });
      if (!b.activo && target.rows[0].id_rol === 4 && target.rows[0].activo) return send(res, 409, { error: "Debe quedar al menos un administrador activo." });
      return send(res, 409, { error: "No se pudo cambiar el estado de la cuenta." });
    }
    await audit(user.id, "MODIFICACION", "usuario", id, q.rows[0].activo ? "Cuenta activada" : "Cuenta desactivada");
    return send(res, 200, { user: q.rows[0] });
  }
  // Baja lógica en lote; conserva auditoría y garantiza que quede un administrador activo.
  if (req.method === "DELETE" && path === "/api/users") {
    requireRole(user, "ADMINISTRADOR");
    const ids = idList((await jsonBody(req)).ids, "usuarios");
    if (ids.includes(user.id)) return send(res, 400, { error: "No puedes eliminar tu propia cuenta." });
    const db = await pool.connect();
    let removed;
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(73529041)");
      const targets = await db.query("SELECT id_usuario,id_rol FROM usuario WHERE id_usuario=ANY($1::int[]) AND id_rol<>5 FOR UPDATE", [ids]);
      if (targets.rowCount !== ids.length) throw Object.assign(new Error("Una o más cuentas no existen o no se pueden eliminar."), { status: 404 });
      const lastAdmin = await db.query(
        "SELECT count(*) AS total FROM usuario WHERE id_rol=4 AND activo AND NOT(id_usuario=ANY($1::int[]))",
        [ids],
      );
      if (Number(lastAdmin.rows[0].total) < 1) throw Object.assign(new Error("Debe quedar al menos un administrador activo."), { status: 409 });
      removed = await db.query("UPDATE usuario SET activo=FALSE WHERE id_usuario=ANY($1::int[]) AND activo RETURNING id_usuario,email", [ids]);
      await db.query("COMMIT");
    } catch (error) { await db.query("ROLLBACK"); throw error; } finally { db.release(); }
    for (const account of removed.rows) await audit(user.id, "BAJA", "usuario", account.id_usuario, `Cuenta desactivada: ${account.email}`);
    return send(res, 200, { eliminados: removed.rowCount });
  }
  return send(res, 404, { error: "Ruta API no encontrada." });
}

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
// Resuelve recursos dentro de frontend/dist y bloquea rutas que intenten salir de esa carpeta.
async function staticFile(req, res, url) {
  let requested;
  try { requested = decodeURIComponent(url.pathname); }
  catch { return send(res, 400, { error: "Ruta no válida." }); }
  if (requested === "/") requested = "/index.html";
  const file = resolve(publicDir, `.${requested}`);
  const relativePath = relative(publicDir, file);
  if (relativePath === ".." || relativePath.startsWith(`..${sep}`) || relativePath.startsWith(`..${sep === "\\" ? "/" : "\\"}`) || relativePath.startsWith(sep)) return send(res, 403, { error: "Ruta no permitida." });
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not file");
    const body = await readFile(file);
    res.writeHead(200, { ...securityHeaders, "Content-Type": mime[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    return res.end(body);
  } catch {
    if (!extname(requested) || requested.endsWith(".html")) {
      try { res.writeHead(200, { ...securityHeaders, "Content-Type": mime[".html"], "Cache-Control": "no-cache" }); return res.end(await readFile(resolve(publicDir, "index.html"))); }
      catch { return send(res, 503, { error: "No existe frontend compilado. Ejecuta npm run build." }); }
    }
    return send(res, 404, { error: "Archivo no encontrado." });
  }
}

// Despacha API o frontend y traduce errores internos a mensajes seguros para el cliente.
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "Método no permitido." });
    return await staticFile(req, res, url);
  } catch (error) {
    // Registra errores técnicos en consola, pero envía mensajes genéricos para fallos internos.
    const status = Number(error.status) || (error.code === "23505" ? 409 : error.code === "23503" || error.code === "23514" ? 400 : 500);
    if (status >= 500) console.error("SEFEL request failed:", error.message);
    const safeMessage = error.status ? error.message : error.code === "23505" ? "Ya existe un registro con esos datos." : error.code === "23503" || error.code === "23514" ? "Los datos no cumplen las relaciones o reglas del sistema." : "No se pudo completar la operación. Revisa la conexión y el esquema de PostgreSQL.";
    return send(res, status, { error: safeMessage });
  }
});

// Cierra servidor y conexiones PostgreSQL de forma ordenada al detener el proceso.
server.listen(PORT, HOST, () => console.log(`SEFEL web disponible en http://${HOST}:${PORT}`));
process.on("SIGINT", async () => { server.close(); await pool.end(); process.exit(0); });
process.on("SIGTERM", async () => { server.close(); await pool.end(); process.exit(0); });
