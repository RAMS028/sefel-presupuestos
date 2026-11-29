import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const nav = [
  ["dashboard", "Resumen", "01"], ["resources", "Recursos y precios", "02"],
  ["apus", "Análisis APU", "03"], ["budgets", "Presupuestos", "04"],
  ["projects", "Costos de proyecto", "05"], ["indicators", "Indicadores", "06"], ["audit", "Auditoría", "07"], ["users", "Crear usuario", "08"],
];
const roleTitle = {
  ADMINISTRADOR: "Administrador", ENCARGADO_PRESUPUESTOS: "Encargado de presupuestos",
  JEFE_PROYECTO: "Jefe de proyecto", GERENCIA: "Gerencia", SISTEMA: "Sistema",
};
const clp = (v) => new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(Number(v || 0));
const today = () => new Date().toISOString().slice(0, 10);
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => { let crc = value; for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1; return crc >>> 0; });
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const encoder = new TextEncoder(); const localParts = []; const centralParts = []; let offset = 0;
  const u16 = (view, index, value) => view.setUint16(index, value, true);
  const u32 = (view, index, value) => view.setUint32(index, value >>> 0, true);
  for (const file of files) {
    const name = encoder.encode(file.name); const data = encoder.encode(file.content); const checksum = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length); const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0); u16(lv, 10, 0); u16(lv, 12, 0x0021);
    u32(lv, 14, checksum); u32(lv, 18, data.length); u32(lv, 22, data.length); u16(lv, 26, name.length); u16(lv, 28, 0);
    local.set(name, 30); local.set(data, 30 + name.length); localParts.push(local);
    const central = new Uint8Array(46 + name.length); const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800); u16(cv, 10, 0); u16(cv, 12, 0); u16(cv, 14, 0x0021);
    u32(cv, 16, checksum); u32(cv, 20, data.length); u32(cv, 24, data.length); u16(cv, 28, name.length); u16(cv, 30, 0); u16(cv, 32, 0); u16(cv, 34, 0); u16(cv, 36, 0); u32(cv, 38, 0); u32(cv, 42, offset);
    central.set(name, 46); centralParts.push(central); offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0); const end = new Uint8Array(22); const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0); u16(ev, 8, files.length); u16(ev, 10, files.length); u32(ev, 12, centralSize); u32(ev, 16, offset); u16(ev, 20, 0);
  return new Blob([...localParts, ...centralParts, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function exportBudgetXlsx(budget) {
  const rows = [["Presupuesto SEFEL"], ["Número", budget.id_presupuesto], ["Proyecto", budget.proyecto], ["Fecha", budget.fecha], ["Utilidad (%)", Number(budget.utilidad_pct)], [], ["Partida", "Unidad", "Cantidad", "Costo unitario", "Costo total"], ...budget.partidas.map((item) => [item.descripcion, item.unidad, Number(item.cantidad), Number(item.costo_unitario_neto), Number(item.costo_presupuestado)]), ["Total", "", "", "", Number(budget.total)]];
  const escapeXml = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  const columnName = (number) => { let name = ""; for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => { const ref = `${columnName(columnIndex + 1)}${rowIndex + 1}`; return typeof value === "number" && Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`; }).join("")}</row>`).join("");
  const xmlFiles = [
    { name: "[Content_Types].xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: "_rels/.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Presupuesto" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: "xl/worksheets/sheet1.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>` },
  ];
  const url = URL.createObjectURL(zipStore(xmlFiles)); const link = document.createElement("a"); link.href = url; link.download = `SEFEL-presupuesto-${budget.id_presupuesto}.xlsx`; link.click(); URL.revokeObjectURL(url);
}
const unitOptions = {
  MATERIAL: ["m3", "m2", "kg", "g", "l", "saco", "bolsa", "un"],
  MANO_OBRA: ["hora", "jornada", "día", "mes", "un"],
  EQUIPO: ["hora", "día", "mes", "un"],
  HERRAMIENTA: ["un", "día", "mes", "set"],
};
const apuUnitOptions = ["un", "m", "m2", "m3", "cm", "mm", "kg", "g", "t", "l", "ml", "hora", "jornada", "día", "mes", "saco", "bolsa", "set"];
const defaultUnit = (type) => unitOptions[type]?.[0] || "un";
function formatRutInput(value) {
  const raw = value.replace(/[^0-9kK]/g, "").toUpperCase().slice(0, 9);
  if (raw.length < 2) return raw;
  const body = raw.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${body}-${raw.slice(-1)}`;
}

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}

function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState("dashboard");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { request("/auth/me").then((d) => setUser(d.user)).catch(() => {}).finally(() => setChecking(false)); }, []);
  useEffect(() => { if (notice) { const t = setTimeout(() => setNotice(null), notice.kind === "error" ? 12000 : 6000); return () => clearTimeout(t); } }, [notice]);
  const allowed = (key) => user?.permissions?.includes(key);
  const visibleNav = nav.filter(([key]) => allowed(key));
  useEffect(() => { if (user && !user.permissions.includes(page)) setPage(user.permissions[0] || "dashboard"); }, [user, page]);

  async function login(email, password) {
    setBusy(true);
    try { const d = await request("/auth/login", { method: "POST", body: { email, password } }); setUser(d.user); setPage("dashboard"); setNotice({ kind: "success", text: `Bienvenido/a, ${d.user.nombre}` }); }
    catch (e) { setNotice({ kind: "error", text: e.message }); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await request("/auth/logout", { method: "POST", body: {} }); }
    finally { setUser(null); setPage("dashboard"); }
  }

  if (checking) return <div className="screen-loader"><span className="loader" /> Conectando con SEFEL</div>;
  if (!user) return <Login onLogin={login} busy={busy} notice={notice} />;
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">S</div><div><b>SEFEL</b><small>GESTIÓN DE OBRA</small></div></div>
      <div className="stripe" />
      <div className="side-caption">ESPACIO DE TRABAJO</div>
      <nav>{visibleNav.map(([key, label, number]) => <button key={key} className={`nav-link ${page === key ? "active" : ""}`} onClick={() => setPage(key)}><span>{number}</span>{label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">{user.nombre.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</div><div className="user-meta"><b>{user.nombre}</b><small>{roleTitle[user.rol] || user.rol}</small></div><button className="logout" title="Cerrar sesión" onClick={logout}>↗</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="eyebrow">SISTEMA DE PRESUPUESTOS Y COSTOS</span><h1>{nav.find((x) => x[0] === page)?.[1] || "SEFEL"}</h1></div><div className="top-status"><span className="online-dot" /> Sesión protegida <span className="top-divider" /> {new Date().toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" })}<button className="top-logout" onClick={logout}>Cerrar sesión</button></div></header>
      {notice && <div className={`toast ${notice.kind}`}>{notice.text}</div>}
      <section className="content">
        {page === "dashboard" && <Dashboard go={setPage} user={user} notify={setNotice} />}
        {page === "resources" && <Resources notify={setNotice} />}
        {page === "apus" && <Apus notify={setNotice} />}
        {page === "budgets" && <Budgets notify={setNotice} />}
        {page === "projects" && <Projects user={user} notify={setNotice} />}
        {page === "indicators" && <Indicators notify={setNotice} />}
        {page === "audit" && <Audit notify={setNotice} />}
        {page === "users" && <Users user={user} notify={setNotice} />}
      </section>
      <footer className="footer">SEFEL · Proyecto migrado a web <span>Los cambios se guardan en PostgreSQL</span></footer>
    </main>
  </div>;
}

function Login({ onLogin, busy, notice }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  return <div className="login-shell">
    <section className="login-art"><div className="brand brand-light"><div className="brand-mark">S</div><div><b>SEFEL</b><small>GESTIÓN DE OBRA</small></div></div><div className="login-copy"><span className="eyebrow">CONTROL DE COSTOS · CHILE</span><h1>Una obra.<br /><em>Todos los costos.</em></h1><p>Recursos, análisis de precios unitarios, presupuestos y seguimiento real en un solo espacio.</p></div><div className="login-bottom">PLATAFORMA WEB · ACCESO MULTIUSUARIO</div></section>
    <section className="login-panel"><form onSubmit={(e) => { e.preventDefault(); onLogin(email, password); }}><span className="eyebrow">BIENVENIDO/A</span><h2>Iniciar sesión</h2><p className="muted">Ingresa con tu cuenta de SEFEL.</p>{notice && <div className={`form-notice ${notice.kind}`}>{notice.text}</div>}<label>Correo electrónico<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label><label>Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label><button className="button primary full" disabled={busy}>{busy ? "Validando…" : "Ingresar a SEFEL"}</button><div className="login-foot">El acceso y los permisos se verifican en el servidor.</div></form></section>
  </div>;
}

function PageHeading({ eyebrow, title, description, action }) { return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>{action}</div>; }
function Metric({ label, value, note, dark = false, accent = false }) { return <article className={`metric ${dark ? "dark" : ""} ${accent ? "accent" : ""}`}><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</article>; }
function Empty({ text = "Todavía no hay registros." }) { return <div className="empty">{text}</div>; }
function Panel({ title, action, children, className = "" }) { return <article className={`panel ${className}`}><div className="panel-head"><h3>{title}</h3>{action}</div>{children}</article>; }
function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`modal-dialog ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="modal-header"><h2>{title}</h2><button className="modal-close" type="button" aria-label="Cerrar ventana" onClick={onClose}>×</button></header>
      <div className="modal-body">{children}</div>
    </section>
  </div>;
}
function Button({ children, onClick, type = "button", secondary = false, disabled = false }) { return <button type={type} className={`button ${secondary ? "secondary" : "primary"}`} onClick={onClick} disabled={disabled}>{children}</button>; }
function formatRole(role) { return roleTitle[role] || role; }
function moneyPct(n, total) { return total ? `${((n / total) * 100).toFixed(1)}%` : "0%"; }

function Dashboard({ go, user, notify }) {
  const [projects, setProjects] = useState([]); const [loading, setLoading] = useState(true);
  useEffect(() => { request("/projects").then((d) => setProjects(d.projects)).catch((e) => notify({ kind: "error", text: e.message })).finally(() => setLoading(false)); }, []);
  const budget = projects.reduce((s, p) => s + Number(p.presupuestado), 0); const actual = projects.reduce((s, p) => s + Number(p.real), 0);
  return <><PageHeading eyebrow="VISTA GENERAL" title="Resumen de obra" description="Un vistazo al presupuesto y los costos registrados." action={<span className="tag">{projects.length} PROYECTO{projects.length === 1 ? "" : "S"}</span>} />
    <div className="metrics"><Metric label="PROYECTOS ACTIVOS" value={loading ? "…" : projects.filter((p) => p.estado !== "CERRADO").length} note="En cartera, sin cerrar" /><Metric label="PRESUPUESTO" value={clp(budget)} note="Total presupuestado" /><Metric label="COSTO REAL" value={clp(actual)} note="Costos ejecutados" dark /><Metric label="DIFERENCIA" value={clp(actual - budget)} note={actual > budget ? "Sobre presupuesto" : "Frente al presupuesto"} accent={actual > budget} /></div>
    <div className="two-col"><Panel title="Proyectos recientes" action={<button className="text-button" onClick={() => go("projects")}>Ver proyectos →</button>}>{loading ? <Empty text="Cargando información…" /> : projects.length ? <div className="table-wrap"><table><thead><tr><th>Proyecto</th><th>Cliente</th><th>Estado</th><th className="numeric">Presupuesto</th><th className="numeric">Costo real</th></tr></thead><tbody>{projects.slice(0, 6).map((p) => <tr key={p.id_proyecto}><td><b>{p.nombre}</b><small>{p.ubicacion || "Sin ubicación"}</small></td><td>{p.cliente}</td><td><span className="badge">{p.estado.replaceAll("_", " ")}</span></td><td className="numeric">{clp(p.presupuestado)}</td><td className="numeric">{clp(p.real)}</td></tr>)}</tbody></table></div> : <Empty text="Crea un proyecto para comenzar." />}</Panel>
      <Panel title="Accesos rápidos"><div className="quick-actions">{[["resources","02","Administrar recursos","Catálogo y precios vigentes"],["apus","03","Análisis APU","Crear y revisar análisis"],["budgets","04","Crear presupuesto","Usa las APU registradas"],["projects","05","Proyectos","Avance y costos reales"],["indicators","06","Ver indicadores","Desviación por proyecto"],["audit","07","Auditoría","Revisar actividad del sistema"],["users","08","Crear usuario","Administrar cuentas y roles"]].filter(([key]) => user.permissions.includes(key)).map(([key,number,title,description]) => <button key={key} onClick={() => go(key)}><span>{number}</span><b>{title}</b><small>{description}</small></button>)}</div></Panel></div>
  </>;
}

function Resources({ notify }) {
  const [resources, setResources] = useState([]);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [form, setForm] = useState({ descripcion: "", unidad: defaultUnit("MATERIAL"), tipo: "MATERIAL", precio: "" });
  const [customUnit, setCustomUnit] = useState(false);
  const [code, setCode] = useState("");
  const [codeLoading, setCodeLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState(null);
  const load = () => request("/resources").then((d) => setResources(d.resources)).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    let current = true;
    setCodeLoading(true);
    request(`/resources/next-code?tipo=${encodeURIComponent(form.tipo)}`)
      .then((d) => { if (current) setCode(d.codigo); })
      .catch((e) => { if (current) notify({ kind: "error", text: e.message }); })
      .finally(() => { if (current) setCodeLoading(false); });
    return () => { current = false; };
  }, [form.tipo, resources]);
  const filtered = resources.filter((r) => `${r.codigo} ${r.descripcion} ${r.tipo}`.toLowerCase().includes(query.toLowerCase()));
  const allSelected = filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id_recurso));
  function selectOne(id) { setSelectedIds((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]); }
  async function archive(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} recurso(s) del catálogo activo? Se conservarán el historial de precios y las APU existentes.`)) return;
    try { await request("/resources", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); notify({ kind: "success", text: `Se eliminaron ${ids.length} recurso(s) del catálogo activo.` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  async function add(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await request("/resources", { method: "POST", body: form });
      setForm({ descripcion: "", unidad: defaultUnit(form.tipo), tipo: form.tipo, precio: "" });
      notify({ kind: "success", text: `Recurso ${result.codigo} registrado.` });
      await load();
    } catch (err) { notify({ kind: "error", text: err.message }); }
    finally { setSaving(false); }
  }
  async function changePrice(r) {
    const value = window.prompt(`Nuevo precio para ${r.descripcion} (CLP). Rango: $0,01 a $999.999.999:`, r.precio_vigente);
    if (value === null) return;
    try { await request(`/resources/${r.id_recurso}/price`, { method: "PATCH", body: { precio: value } }); notify({ kind: "success", text: "Precio actualizado y agregado al historial." }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  async function showHistory(r) {
    try { const d = await request(`/resources/${r.id_recurso}/history`); setHistory({ resource: r, rows: d.history }); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  return <><PageHeading eyebrow="CATÁLOGO DE OBRA" title="Recursos y precios" description="Los códigos se generan según el tipo y respetan la nomenclatura SEFEL." />
    <div className="split-layout">
      <Panel title="Nuevo recurso"><form className="form-grid" onSubmit={add}>
        <label>Código<input value={codeLoading ? "Calculando…" : code} readOnly aria-readonly="true" /></label>
        <label>Tipo<select value={form.tipo} onChange={(e) => { setForm({ ...form, tipo: e.target.value, unidad: defaultUnit(e.target.value) }); setCustomUnit(false); }}><option value="MATERIAL">Material</option><option value="MANO_OBRA">Mano de obra</option><option value="EQUIPO">Equipo</option><option value="HERRAMIENTA">Herramienta</option></select></label>
        <label className="span-two">Descripción<input maxLength="200" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} required /></label>
        <label className="span-two">Unidad<select value={customUnit ? "__custom__" : form.unidad} onChange={(e) => { if (e.target.value === "__custom__") { setCustomUnit(true); setForm({ ...form, unidad: "" }); } else { setCustomUnit(false); setForm({ ...form, unidad: e.target.value }); } }}>
          {unitOptions[form.tipo].map((unit) => <option key={unit} value={unit}>{unit}</option>)}<option value="__custom__">Otra unidad…</option>
        </select></label>
        {customUnit && <label className="span-two">Unidad personalizada<input maxLength="15" placeholder="Escribe una unidad (máx. 15 caracteres)" value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} required /></label>}
        <label className="span-two">Precio inicial (CLP)<input type="number" min="0.01" max="999999999" step="0.01" placeholder="0,01 – 999.999.999" value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} required /><small className="field-hint">Rango permitido: $0,01 – $999.999.999</small></label>
        <div className="span-two"><Button type="submit" disabled={saving || codeLoading || !form.unidad}>{saving ? "Guardando…" : "Registrar recurso"}</Button></div>
      </form></Panel>
      <Panel title={`Catálogo activo · ${filtered.length}`}><div className="toolbar"><input className="search" placeholder="Buscar código o descripción" value={query} onChange={(e) => setQuery(e.target.value)} /><button className="text-button" onClick={load}>Actualizar ↻</button></div>
        {selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionado(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionados</button></div>}
        {filtered.length ? <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Seleccionar todos los recursos" checked={allSelected} onChange={() => { const visibleIds = new Set(filtered.map((r) => r.id_recurso)); setSelectedIds((current) => allSelected ? current.filter((id) => !visibleIds.has(id)) : [...new Set([...current, ...visibleIds])]); }} /></th><th>Código</th><th>Descripción</th><th>Tipo</th><th>Unidad</th><th className="numeric">Precio</th><th>Acciones</th></tr></thead><tbody>{filtered.map((r) => <tr key={r.id_recurso}><td><input type="checkbox" aria-label={`Seleccionar ${r.codigo}`} checked={selectedIds.includes(r.id_recurso)} onChange={() => selectOne(r.id_recurso)} /></td><td className="mono">{r.codigo}</td><td>{r.descripcion}</td><td>{r.tipo.replaceAll("_", " ")}</td><td>{r.unidad}</td><td className="numeric">{clp(r.precio_vigente)}</td><td><button className="small-button" onClick={() => changePrice(r)}>Precio</button> <button className="small-button" onClick={() => showHistory(r)}>Historial</button> <button className="small-button danger-button" onClick={() => archive([r.id_recurso])}>Eliminar</button></td></tr>)}</tbody></table></div> : <Empty />}
      </Panel>
    </div>
    {history && <Modal title={`Historial de precio · ${history.resource.codigo}`} onClose={() => setHistory(null)}>{history.rows.length ? <div className="table-wrap"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Origen</th><th className="numeric">Anterior</th><th className="numeric">Nuevo</th></tr></thead><tbody>{history.rows.map((h, i) => <tr key={i}><td>{new Date(h.fecha).toLocaleString("es-CL")}</td><td>{h.nombre}</td><td>{h.origen}</td><td className="numeric">{h.precio_anterior == null ? "—" : clp(h.precio_anterior)}</td><td className="numeric">{clp(h.precio_nuevo)}</td></tr>)}</tbody></table></div> : <Empty text="Sin historial para este recurso." />}</Modal>}
  </>;
}

function Apus({ notify }) {
  const [apus, setApus] = useState([]);
  const [resources, setResources] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [form, setForm] = useState({ nombre: "", unidad: "", selected: {} });
  const [customUnit, setCustomUnit] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = () => Promise.all([request("/apus"), request("/resources")]).then(([a, r]) => { setApus(a.apus); setResources(r.resources); }).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  async function add(e) {
    e.preventDefault();
    const items = Object.entries(form.selected).filter(([, qty]) => Number(qty) > 0).map(([id_recurso, cantidad]) => ({ id_recurso, cantidad }));
    if (!items.length) { notify({ kind: "error", text: "Agrega al menos un recurso a la APU." }); return; }
    setSaving(true);
    try { await request("/apus", { method: "POST", body: { nombre: form.nombre, unidad: form.unidad, items } }); setForm({ nombre: "", unidad: "", selected: {} }); setCustomUnit(false); notify({ kind: "success", text: "APU registrada." }); await load(); }
    catch (err) { notify({ kind: "error", text: err.message }); }
    finally { setSaving(false); }
  }
  async function archive(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} APU del catálogo activo? Las partidas de presupuestos existentes se conservarán.`)) return;
    try { await request("/apus", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); notify({ kind: "success", text: `Se eliminaron ${ids.length} APU del catálogo activo.` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  const allSelected = apus.length > 0 && apus.every((a) => selectedIds.includes(a.id_apu));
  return <><PageHeading eyebrow="ANÁLISIS DE PRECIOS UNITARIOS" title="APU registradas" description="Calcula costos unitarios a partir de los recursos activos." />
    <div className="split-layout"><Panel title="Crear análisis"><form className="form-grid" onSubmit={add}>
      <label className="span-two">Nombre de la APU<input maxLength="150" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required /></label>
      <label>Unidad de medida<select value={customUnit ? "__custom__" : form.unidad} onChange={(e) => { if (e.target.value === "__custom__") { setCustomUnit(true); setForm({ ...form, unidad: "" }); } else { setCustomUnit(false); setForm({ ...form, unidad: e.target.value }); } }} required>
        <option value="" disabled>Seleccionar unidad</option>{apuUnitOptions.map((unit) => <option key={unit} value={unit}>{unit}</option>)}<option value="__custom__">Otra unidad…</option>
      </select></label>
      {customUnit && <label>Unidad personalizada<input maxLength="15" placeholder="Escribe una unidad (máx. 15 caracteres)" value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} required /></label>}
      <div className="span-two resource-picker"><b>Componentes · cantidad por unidad (paso 1)</b>{resources.map((r) => <label key={r.id_recurso} className="pick-row"><span>{r.codigo} · {r.descripcion}<small>{clp(r.precio_vigente)} / {r.unidad}</small></span><input aria-label={`Cantidad ${r.descripcion}`} type="number" min="1" step="1" placeholder="0" value={form.selected[r.id_recurso] || ""} onChange={(e) => setForm({ ...form, selected: { ...form.selected, [r.id_recurso]: e.target.value } })} /></label>)}</div>
      <div className="span-two"><Button type="submit" disabled={saving || resources.length === 0}>{saving ? "Guardando…" : "Guardar APU"}</Button></div>
    </form></Panel>
    <Panel title={`Análisis guardados · ${apus.length}`}>
      {selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionada(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionadas</button></div>}
      {apus.length ? <div className="apu-list">
        <label className="select-all-row"><input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : apus.map((a) => a.id_apu))} /> Seleccionar todas</label>
        {apus.map((a, i) => <article className="apu-card" key={a.id_apu}>
          <input type="checkbox" aria-label={`Seleccionar APU ${a.nombre}`} checked={selectedIds.includes(a.id_apu)} onChange={() => setSelectedIds((old) => old.includes(a.id_apu) ? old.filter((id) => id !== a.id_apu) : [...old, a.id_apu])} />
          <div className="apu-id">APU-{String(i + 1).padStart(2, "0")}</div>
          <div className="apu-info"><h4>{a.nombre}</h4><small>{a.items.length} componentes · unidad {a.unidad}</small>
            <details className="apu-details"><summary>Ver detalle de componentes</summary>
              {a.items.length ? <div className="table-wrap"><table><thead><tr><th>Recurso</th><th>Unidad</th><th className="numeric">Cantidad</th><th className="numeric">Precio unitario</th><th className="numeric">Subtotal</th></tr></thead><tbody>{a.items.map((it) => <tr key={it.id_recurso}><td><b>{it.codigo}</b><small>{it.descripcion}</small></td><td>{it.unidad}</td><td className="numeric">{Number(it.cantidad).toLocaleString("es-CL", { maximumFractionDigits: 4 })}</td><td className="numeric">{clp(it.precio)}</td><td className="numeric">{clp(Number(it.cantidad) * Number(it.precio))}</td></tr>)}</tbody></table></div> : <Empty text="Esta APU no tiene componentes." />}
            </details>
          </div>
          <div className="apu-cost"><small>COSTO UNITARIO</small><b>{clp(a.costo_unitario)}</b><small>/ {a.unidad}</small><button className="small-button danger-button" onClick={() => archive([a.id_apu])}>Eliminar</button></div>
        </article>)}
      </div> : <Empty />}
    </Panel></div>
  </>;
}

function Projects({ user, notify }) {
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [form, setForm] = useState({ nombre: "", cliente: "", rut: "", ubicacion: "", avance: "0" });
  const [cost, setCost] = useState({ tipo: "COMPRA", categoria: "DIRECTO", estado: "EJECUTADO", id_partida: "", monto: "", descripcion: "", fecha: today() });
  const canCreate = ["ADMINISTRADOR", "JEFE_PROYECTO"].includes(user.rol);
  const canDelete = canCreate;
  const load = () => request("/projects").then((d) => { setProjects(d.projects); setSelected((current) => current ? d.projects.find((x) => x.id_proyecto === current.id_proyecto) || null : null); }).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  async function addProject(e) { e.preventDefault(); try { await request("/projects", { method: "POST", body: form }); setForm({ nombre: "", cliente: "", rut: "", ubicacion: "", avance: "0" }); notify({ kind: "success", text: "Proyecto creado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  async function archiveProjects(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} proyecto(s) del listado activo? Se conservarán sus presupuestos y costos históricos.`)) return;
    try { await request("/projects", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); if (selected && ids.includes(selected.id_proyecto)) setSelected(null); notify({ kind: "success", text: `Se eliminaron ${ids.length} proyecto(s) del listado activo.` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  async function updateAdvance() { const value = window.prompt("Avance físico del proyecto (0 a 100):", selected.avance || 0); if (value === null) return; try { await request(`/projects/${selected.id_proyecto}/progress`, { method: "PATCH", body: { avance: Number(value) } }); notify({ kind: "success", text: "Avance actualizado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  async function addCost(e) { e.preventDefault(); if (cost.categoria === "DIRECTO" && !cost.id_partida) { notify({ kind: "error", text: "Selecciona una partida para el costo directo." }); return; } try { await request(`/projects/${selected.id_proyecto}/costs`, { method: "POST", body: { ...cost, id_partida: cost.id_partida || null, monto: Number(cost.monto) } }); setCost({ ...cost, monto: "", descripcion: "" }); notify({ kind: "success", text: "Costo registrado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  async function markCostExecuted(item) { if (!window.confirm(`¿Marcar como ejecutado el costo de ${clp(item.monto)}?`)) return; try { await request(`/projects/${selected.id_proyecto}/costs/${item.id_costo}/state`, { method: "PATCH", body: { estado: "EJECUTADO" } }); notify({ kind: "success", text: "Costo actualizado a ejecutado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  const allSelected = projects.length > 0 && projects.every((p) => selectedIds.includes(p.id_proyecto));
  const totalCost = selected?.costos?.filter((c) => c.estado === "EJECUTADO").reduce((s, c) => s + Number(c.monto), 0) || 0;
  return <><PageHeading eyebrow="SEGUIMIENTO DE OBRA" title="Costos de proyecto" description="Asocia clientes, presupuestos y costos reales a cada proyecto." />
    {canCreate && <Panel title="Registrar proyecto"><form className="form-grid four-fields" onSubmit={addProject}><label>Nombre del proyecto<input maxLength="150" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required /></label><label>Cliente<input maxLength="150" value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} required /></label><label>RUT chileno<input maxLength="12" placeholder="12.345.678-5" value={form.rut} onChange={(e) => setForm({ ...form, rut: formatRutInput(e.target.value) })} required /></label><label>Ubicación<input maxLength="150" value={form.ubicacion} onChange={(e) => setForm({ ...form, ubicacion: e.target.value })} /></label><label>Avance físico (%)<input type="number" min="0" max="100" step="0.01" value={form.avance} onChange={(e) => setForm({ ...form, avance: e.target.value })} /></label><Button type="submit">Crear proyecto</Button></form><small className="field-hint">Se valida el formato y el dígito verificador del RUT.</small></Panel>}
    {canDelete && projects.length > 0 && <div className="selection-bar"><label><input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : projects.map((p) => p.id_proyecto))} /> Seleccionar todos los proyectos activos</label>{selectedIds.length > 0 && <button className="small-button danger-button" onClick={() => archiveProjects(selectedIds)}>Eliminar seleccionados ({selectedIds.length})</button>}</div>}
    <div className="project-grid">{projects.map((p) => <article className={`project-card ${selected?.id_proyecto === p.id_proyecto ? "chosen" : ""}`} key={p.id_proyecto}>
      {canDelete && <label className="project-select"><input type="checkbox" aria-label={`Seleccionar proyecto ${p.nombre}`} checked={selectedIds.includes(p.id_proyecto)} onChange={() => setSelectedIds((old) => old.includes(p.id_proyecto) ? old.filter((id) => id !== p.id_proyecto) : [...old, p.id_proyecto])} /> Seleccionar</label>}
      <button className="project-card-main" onClick={() => setSelected(p)}><span className="project-state">{p.estado.replaceAll("_", " ")}</span><h3>{p.nombre}</h3><p>{p.cliente} · {p.ubicacion || "Sin ubicación"}</p><div className="project-totals"><span>Presupuesto <b>{clp(p.presupuestado)}</b></span><span>Costo real <b>{clp(p.real)}</b></span></div><div className="project-card-progress"><span>Avance actual <b>{Number(p.avance || 0)}%</b></span><div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, Number(p.avance || 0)))}%` }} /></div></div></button>
      {canDelete && <button className="small-button danger-button" onClick={() => archiveProjects([p.id_proyecto])}>Eliminar proyecto</button>}
    </article>)}</div>
    {projects.length === 0 && <Empty text="No hay proyectos activos en el listado." />}
    {selected && <Modal title={selected.nombre} onClose={() => setSelected(null)} wide><div className="two-col project-detail">
      <Panel title="Resumen del proyecto" action={canCreate && <button className="text-button" onClick={updateAdvance}>Actualizar avance ↗</button>}>
        <div className="metrics compact"><Metric label="CLIENTE" value={selected.cliente} note={selected.ubicacion || "Sin ubicación"} /><Metric label="AVANCE ACTUAL" value={`${Number(selected.avance || 0)}%`} note={selected.estado.replaceAll("_", " ")} dark /><Metric label="PRESUPUESTO" value={clp(selected.presupuestado)} /><Metric label="COSTO REAL" value={clp(totalCost)} dark /></div>
        <div className="project-progress-large"><div><b>Avance físico actual</b><strong>{Number(selected.avance || 0)}%</strong></div><div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, Number(selected.avance || 0)))}%` }} /></div></div>
        <Metric label="DESVIACIÓN" value={clp(totalCost - Number(selected.presupuestado) * Number(selected.avance || 0) / 100)} note="Costo real frente al avance planificado" />
        <h4 className="subheading">PARTIDAS DISPONIBLES</h4>{selected.partidas.length ? <div className="table-wrap"><table><thead><tr><th>Partida</th><th>Unidad</th><th className="numeric">Presupuesto</th></tr></thead><tbody>{selected.partidas.map((x) => <tr key={x.id_partida}><td>{x.descripcion}</td><td>{x.unidad}</td><td className="numeric">{clp(x.costo_presupuestado)}</td></tr>)}</tbody></table></div> : <Empty text="Crea un presupuesto para habilitar partidas y registrar costos directos." />}
        <h4 className="subheading">COSTOS REALES Y COMPROMETIDOS</h4>{selected.costos?.length ? <div className="cost-details-list">{selected.costos.map((c) => <details className="cost-detail" key={c.id_costo}><summary><span><b>{c.descripcion || (c.tipo === "COMPRA" ? "Compra" : "Ejecución")}</b><small>{c.fecha} · {c.estado === "COMPROMETIDO" ? "Comprometido" : "Ejecutado"}</small></span><strong>{clp(c.monto)}</strong></summary><div className="cost-detail-body"><div><small>Tipo</small><b>{c.tipo === "COMPRA" ? "Compra" : "Ejecución"}</b></div><div><small>Categoría</small><b>{c.categoria === "DIRECTO" ? "Directo" : "Indirecto"}</b></div><div><small>Partida</small><b>{c.partida || "Sin partida asociada"}</b></div><div><small>Presupuesto</small><b>{c.presupuesto ? `#${c.presupuesto}` : "Sin presupuesto vinculado"}</b></div><div><small>Responsable</small><b>{c.responsable || "No indicado"}</b></div><div><small>Estado</small><b><span className={`badge ${c.estado === "EJECUTADO" ? "cost-status-done" : "cost-status-pending"}`}>{c.estado === "COMPROMETIDO" ? "Comprometido" : "Ejecutado"}</span></b></div>{c.estado === "COMPROMETIDO" && canCreate && <button className="small-button cost-execute" onClick={() => markCostExecuted(c)}>Pasar a ejecutado</button>}</div></details>)}</div> : <Empty text="Aún no hay costos registrados." />}
      </Panel>
      {canCreate && <Panel title="Registrar costo real"><form className="form-grid" onSubmit={addCost}><label>Tipo<select value={cost.tipo} onChange={(e) => setCost({ ...cost, tipo: e.target.value })}><option value="COMPRA">Compra</option><option value="EJECUCION">Ejecución</option></select></label><label>Categoría<select value={cost.categoria} onChange={(e) => setCost({ ...cost, categoria: e.target.value, id_partida: e.target.value === "INDIRECTO" ? "" : cost.id_partida })}><option value="DIRECTO">Directo</option><option value="INDIRECTO">Indirecto</option></select></label><label>Estado<select value={cost.estado} onChange={(e) => setCost({ ...cost, estado: e.target.value })}><option value="EJECUTADO">Ejecutado</option><option value="COMPROMETIDO">Comprometido</option></select></label><label>Fecha<input type="date" value={cost.fecha} onChange={(e) => setCost({ ...cost, fecha: e.target.value })} /></label>{cost.categoria === "DIRECTO" && <label className="span-two">Partida<select value={cost.id_partida} onChange={(e) => setCost({ ...cost, id_partida: e.target.value })} required><option value="">Seleccionar partida</option>{selected.partidas.map((p) => <option key={p.id_partida} value={p.id_partida}>{p.descripcion}</option>)}</select></label>}<label className="span-two">Descripción<input maxLength="200" value={cost.descripcion} onChange={(e) => setCost({ ...cost, descripcion: e.target.value })} required /></label><label className="span-two">Monto CLP<input type="number" min="1" max="99999999999999.99" step="0.01" value={cost.monto} onChange={(e) => setCost({ ...cost, monto: e.target.value })} required /></label><div className="span-two"><Button type="submit">Guardar costo</Button></div></form></Panel>}
    </div></Modal>}
  </>;
}

function Budgets({ notify }) {
  const [projects, setProjects] = useState([]); const [apus, setApus] = useState([]); const [budgets, setBudgets] = useState([]); const [selectedIds, setSelectedIds] = useState([]); const [projectId, setProjectId] = useState(""); const [margin, setMargin] = useState("20"); const [lines, setLines] = useState([{ id_apu: "", cantidad: "1" }]);
  const load = () => Promise.all([request("/projects"), request("/apus"), request("/budgets")]).then(([p, a, b]) => { setProjects(p.projects); setApus(a.apus); setBudgets(b.budgets); }).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  async function create(e) { e.preventDefault(); if (!projectId || lines.some((l) => !l.id_apu || Number(l.cantidad) <= 0)) { notify({ kind: "error", text: "Selecciona proyecto, APU y cantidades válidas." }); return; } try { const result = await request("/budgets", { method: "POST", body: { id_proyecto: Number(projectId), utilidad_pct: Number(margin), partidas: lines.map((l) => ({ id_apu: Number(l.id_apu), cantidad: Number(l.cantidad) })) } }); notify({ kind: "success", text: `Presupuesto guardado por ${clp(result.total)}.` }); setLines([{ id_apu: "", cantidad: "1" }]); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  async function archive(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} presupuesto(s)? Dejarán de aparecer en la lista. Sus partidas y costos vinculados se conservarán.`)) return;
    try { await request("/budgets", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); notify({ kind: "success", text: `Se eliminaron ${ids.length} presupuesto(s) de la lista activa.` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  function exportCsv(b) { const esc = (v) => { let value = String(v ?? ""); if (typeof v === "string" && /^[\u0000-\u0020]*[=+\-@]/.test(value)) value = `'${value}`; return `"${value.replaceAll('"', '""')}"`; }; const rows = [["Presupuesto", b.id_presupuesto], ["Proyecto", b.proyecto], ["Fecha", b.fecha], ["Utilidad (%)", b.utilidad_pct], [], ["Partida", "Unidad", "Cantidad", "Costo unitario", "Costo total"], ...b.partidas.map((p) => [p.descripcion, p.unidad, p.cantidad, p.costo_unitario_neto, p.costo_presupuestado]), ["Total", "", "", "", b.total]]; const csv = "\ufeff" + rows.map((r) => r.map(esc).join(";")).join("\r\n"); const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `SEFEL-presupuesto-${b.id_presupuesto}.csv`; a.click(); URL.revokeObjectURL(url); }
  const allSelected = budgets.length > 0 && budgets.every((b) => selectedIds.includes(b.id_presupuesto));
  return <><PageHeading eyebrow="PLANIFICACIÓN" title="Presupuestos" description="Genera presupuestos asociados a proyectos y calcula sus partidas desde las APU." />
    <div className="split-layout"><Panel title="Nuevo presupuesto"><form className="form-grid" onSubmit={create}><label className="span-two">Proyecto<select value={projectId} onChange={(e) => setProjectId(e.target.value)} required><option value="">Seleccionar proyecto</option>{projects.map((p) => <option key={p.id_proyecto} value={p.id_proyecto}>{p.nombre} · {p.cliente}</option>)}</select></label><label className="span-two">Utilidad (%)<input type="number" min="0" step="0.01" value={margin} onChange={(e) => setMargin(e.target.value)} /></label>{lines.map((line, i) => <div className="line-editor span-two" key={i}><label>APU<select value={line.id_apu} onChange={(e) => setLines(lines.map((x, n) => n === i ? { ...x, id_apu: e.target.value } : x))}><option value="">Seleccionar APU</option>{apus.map((a) => <option key={a.id_apu} value={a.id_apu}>{a.nombre}</option>)}</select></label><label>Cantidad<input type="number" min="0.0001" step="0.0001" value={line.cantidad} onChange={(e) => setLines(lines.map((x, n) => n === i ? { ...x, cantidad: e.target.value } : x))} /></label>{lines.length > 1 && <button className="remove-line" type="button" onClick={() => setLines(lines.filter((_, n) => n !== i))}>Quitar</button>}</div>)}<div className="span-two form-actions"><button className="small-button" type="button" onClick={() => setLines([...lines, { id_apu: "", cantidad: "1" }])}>+ Agregar partida</button><Button type="submit">Guardar presupuesto</Button></div></form></Panel>
      <Panel title={`Presupuestos emitidos · ${budgets.length}`}>{selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionado(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionados</button></div>}{budgets.length ? <div className="budget-list"><label className="select-all-row"><input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : budgets.map((b) => b.id_presupuesto))} /> Seleccionar todos</label>{budgets.map((b) => <article className="budget-card" key={b.id_presupuesto}><input type="checkbox" aria-label={`Seleccionar presupuesto ${b.id_presupuesto}`} checked={selectedIds.includes(b.id_presupuesto)} onChange={() => setSelectedIds((old) => old.includes(b.id_presupuesto) ? old.filter((id) => id !== b.id_presupuesto) : [...old, b.id_presupuesto])} /><div className="budget-info"><span className="eyebrow">PRESUPUESTO #{b.id_presupuesto}</span><h3>{b.proyecto}</h3><small>{new Date(b.fecha).toLocaleDateString("es-CL")} · Utilidad {b.utilidad_pct}% · {b.partidas.length} partidas</small></div><div className="budget-total"><b>{clp(b.total)}</b><div><button className="small-button" onClick={() => exportCsv(b)}>Exportar CSV</button> <button className="small-button" onClick={() => exportBudgetXlsx(b)}>Excel .xlsx</button> <button className="small-button danger-button" onClick={() => archive([b.id_presupuesto])}>Eliminar</button></div></div></article>)}</div> : <Empty />}</Panel></div>
  </>;
}

function Indicators({ notify }) {
  const [projects, setProjects] = useState([]);
  useEffect(() => { request("/projects").then((d) => setProjects(d.projects)).catch((e) => notify({ kind: "error", text: e.message })); }, []);
  const totalBudget = projects.reduce((s, p) => s + Number(p.presupuestado), 0); const totalReal = projects.reduce((s, p) => s + Number(p.real), 0);
  return <><PageHeading eyebrow="CONTROL Y DESEMPEÑO" title="Indicadores" description="Compara lo ejecutado con el presupuesto disponible de cada proyecto." /><div className="metrics"><Metric label="PROYECTOS ACTIVOS" value={projects.filter((p) => p.estado !== "CERRADO").length} note="En cartera, sin cerrar" /><Metric label="PRESUPUESTO TOTAL" value={clp(totalBudget)} /><Metric label="COSTO REAL" value={clp(totalReal)} dark /><Metric label="CONSUMO" value={moneyPct(totalReal, totalBudget)} note="Costo real / presupuesto" accent={totalBudget > 0 && totalReal > totalBudget} /></div><Panel title="Desempeño por proyecto">{projects.length ? <div className="table-wrap"><table><thead><tr><th>Proyecto</th><th>Estado</th><th className="numeric">Presupuesto</th><th className="numeric">Real</th><th className="numeric">Desviación</th><th>Consumo</th></tr></thead><tbody>{projects.map((p) => { const variance = Number(p.real) - Number(p.presupuestado); return <tr key={p.id_proyecto}><td><b>{p.nombre}</b><small>{p.cliente}</small></td><td><span className="badge">{p.estado.replaceAll("_", " ")}</span></td><td className="numeric">{clp(p.presupuestado)}</td><td className="numeric">{clp(p.real)}</td><td className={`numeric ${variance > 0 ? "negative" : "positive"}`}>{variance > 0 ? "+" : ""}{clp(variance)}</td><td><div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, Number(p.presupuestado) ? Number(p.real) / Number(p.presupuestado) * 100 : 0))}%` }} /></div>{moneyPct(p.real, p.presupuestado)}</td></tr>; })}</tbody></table></div> : <Empty />}</Panel></>;
}

function Audit({ notify }) {
  const [events, setEvents] = useState([]);
  useEffect(() => { request("/audit").then((d) => setEvents(d.events)).catch((e) => notify({ kind: "error", text: e.message })); }, []);
  return <><PageHeading eyebrow="TRAZABILIDAD" title="Auditoría" description="Historial de accesos y operaciones registradas por el servidor." /><Panel title={`Eventos recientes · ${events.length}`}>{events.length ? <div className="table-wrap"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Detalle</th></tr></thead><tbody>{events.map((e) => <tr key={e.id_auditoria}><td>{new Date(e.fecha).toLocaleString("es-CL")}</td><td>{e.nombre}<small>{e.email}</small></td><td><span className="badge">{e.accion}</span></td><td>{e.entidad || "—"} {e.id_entidad || ""}</td><td>{e.detalle || "—"}</td></tr>)}</tbody></table></div> : <Empty text="No hay eventos registrados." />}</Panel></>;
}

function Users({ user, notify }) {
  const [users, setUsers] = useState([]); const [selectedIds, setSelectedIds] = useState([]); const [form, setForm] = useState({ nombre: "", email: "", password: "", rol: "ENCARGADO_PRESUPUESTOS" }); const [saving, setSaving] = useState(false);
  const load = () => request("/users").then((d) => setUsers(d.users)).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  async function add(e) { e.preventDefault(); setSaving(true); try { await request("/users", { method: "POST", body: form }); setForm({ nombre: "", email: "", password: "", rol: "ENCARGADO_PRESUPUESTOS" }); notify({ kind: "success", text: "Usuario creado. La contraseña se guardó con hash." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } finally { setSaving(false); } }
  async function toggle(u) { try { await request(`/users/${u.id_usuario}/active`, { method: "PATCH", body: { activo: !u.activo } }); notify({ kind: "success", text: u.activo ? "Cuenta desactivada." : "Cuenta activada." }); await load(); } catch (e) { notify({ kind: "error", text: e.message }); } }
  async function archive(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} usuario(s)? Se desactivará su acceso y se conservarán sus datos de auditoría.`)) return;
    try { await request("/users", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); notify({ kind: "success", text: `Se eliminó el acceso de ${ids.length} usuario(s).` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  const removableUsers = users.filter((u) => u.activo && u.id_usuario !== user.id);
  const allSelected = removableUsers.length > 0 && removableUsers.every((u) => selectedIds.includes(u.id_usuario));
  return <>
    <PageHeading
      eyebrow="ADMINISTRACIÓN"
      title="Crear usuario"
      description="Asigna el rol mínimo necesario. El servidor verifica los permisos y protege las contraseñas."
    />
    <div className="split-layout">
      <Panel title="Crear usuario">
        <form className="form-grid" onSubmit={add}>
          <label className="span-two">
            Nombre
            <input autoComplete="name" maxLength="100" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required />
          </label>
          <label className="span-two">
            Correo
            <input type="email" autoComplete="email" maxLength="150" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </label>
          <label className="span-two">
            Rol
            <select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}>
              <option value="ENCARGADO_PRESUPUESTOS">Encargado de presupuestos</option>
              <option value="JEFE_PROYECTO">Jefe de proyecto</option>
              <option value="GERENCIA">Gerencia</option>
              <option value="ADMINISTRADOR">Administrador</option>
            </select>
            <small>Asigna solo el acceso que necesita. Administrador puede crear cuentas y consultar auditoría.</small>
          </label>
          <label className="span-two">
            Contraseña inicial
            <input type="password" minLength="12" maxLength="72" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            <small>Usa 12 caracteres o más y no la reutilices. Se guarda con hash; compártela por un canal seguro.</small>
          </label>
          <div className="span-two">
            <Button type="submit" disabled={saving}>{saving ? "Creando…" : "Crear usuario"}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={`Cuentas · ${users.length}`}>
        {selectedIds.length > 0 && (
          <div className="selection-bar">
            <span>{selectedIds.length} seleccionado(s)</span>
            <button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionados</button>
          </div>
        )}
        {users.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Seleccionar usuarios eliminables" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : removableUsers.map((u) => u.id_usuario))} /></th>
                  <th>Usuario</th><th>Rol</th><th>Estado</th><th>Intentos</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id_usuario}>
                    <td><input type="checkbox" aria-label={`Seleccionar usuario ${u.email}`} disabled={!u.activo || u.id_usuario === user.id} checked={selectedIds.includes(u.id_usuario)} onChange={() => setSelectedIds((old) => old.includes(u.id_usuario) ? old.filter((id) => id !== u.id_usuario) : [...old, u.id_usuario])} /></td>
                    <td><b>{u.nombre}</b><small>{u.email}{u.id_usuario === user.id ? " · Tu cuenta" : ""}</small></td>
                    <td>{formatRole(u.rol)}</td>
                    <td><span className={`badge ${u.activo ? "" : "inactive"}`}>{u.activo ? "Activo" : "Inactivo"}</span></td>
                    <td>{u.intentos_fallidos}</td>
                    <td>
                      {u.activo ? (
                        <button className="small-button danger-button" disabled={u.id_usuario === user.id} onClick={() => archive([u.id_usuario])}>Eliminar</button>
                      ) : (
                        <button className="small-button" onClick={() => toggle(u)}>Reactivar</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty />}
      </Panel>
    </div>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
