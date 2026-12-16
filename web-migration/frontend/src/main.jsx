// Interfaz web de SEFEL: componentes React, utilidades de exportación y llamadas a la API.
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  clp,
  signedClp,
  today,
  exportBudgetXlsx,
  exportApuXlsx,
  exportApuPdf,
  exportBudgetChangePdf,
  resourceTypeOrder,
  resourceTypeLabel,
} from "./exports.js";
import { unitOptions, defaultUnit, formatRutInput, request } from "./utils.js";
import "./styles.css";

// Rutas visibles del menú; App las filtra según los permisos que devuelve el servidor.
const nav = [
  ["dashboard", "Resumen", "01"], ["resources", "Recursos y precios", "02"],
  ["apus", "Análisis APU", "03"], ["budgets", "Presupuestos", "04"], ["parts", "Partidas", "05"],
  ["projects", "Costos de proyecto", "06"], ["indicators", "Indicadores", "07"], ["audit", "Auditoría", "08"], ["users", "Crear usuario", "09"],
];
const roleTitle = {
  ADMINISTRADOR: "Administrador", ENCARGADO_PRESUPUESTOS: "Encargado de presupuestos",
  JEFE_PROYECTO: "Jefe de proyecto", GERENCIA: "Gerencia", SISTEMA: "Sistema",
};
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
        {page === "parts" && <Parts notify={setNotice} />}
        {page === "projects" && <Projects user={user} notify={setNotice} />}
        {page === "indicators" && <Indicators notify={setNotice} />}
        {page === "audit" && <Audit notify={setNotice} />}
        {page === "users" && <Users user={user} notify={setNotice} />}
      </section>
      <footer className="footer">SEFEL · Proyecto migrado a web <span>Los cambios se guardan en PostgreSQL</span></footer>
    </main>
  </div>;
}

// Formulario de acceso; nunca almacena la contraseña en el navegador.
function Login({ onLogin, busy, notice }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  return <div className="login-shell">
    <section className="login-art"><div className="brand brand-light"><div className="brand-mark">S</div><div><b>SEFEL</b><small>GESTIÓN DE OBRA</small></div></div><div className="login-copy"><span className="eyebrow">CONTROL DE COSTOS · CHILE</span><h1>Una obra.<br /><em>Todos los costos.</em></h1><p>Recursos, análisis de precios unitarios, presupuestos y seguimiento real en un solo espacio.</p></div><div className="login-bottom">PLATAFORMA WEB · ACCESO MULTIUSUARIO</div></section>
    <section className="login-panel"><form onSubmit={(e) => { e.preventDefault(); onLogin(email, password); }}><span className="eyebrow">BIENVENIDO/A</span><h2>Iniciar sesión</h2><p className="muted">Ingresa con tu cuenta de SEFEL.</p>{notice && <div className={`form-notice ${notice.kind}`}>{notice.text}</div>}<label>Correo electrónico<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label><label>Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label><button className="button primary full" disabled={busy}>{busy ? "Validando…" : "Ingresar a SEFEL"}</button><div className="login-foot">El acceso y los permisos se verifican en el servidor.</div></form></section>
  </div>;
}

// Piezas comunes de presentación para conservar títulos y métricas consistentes.
function PageHeading({ eyebrow, title, description, action }) { return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>{action}</div>; }
function Metric({ label, value, note, dark = false, accent = false, positive = false }) { return <article className={`metric ${dark ? "dark" : ""} ${accent ? "accent" : ""} ${positive ? "positive" : ""}`}><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</article>; }
function Empty({ text = "Todavía no hay registros." }) { return <div className="empty">{text}</div>; }
function Panel({ title, action, children, className = "" }) { return <article className={`panel ${className}`}><div className="panel-head"><h3>{title}</h3>{action}</div>{children}</article>; }
// Diálogo reutilizable: cierra con Escape, botón de cierre o clic en el fondo.
function Modal({ title, onClose, children, wide = false, className = "" }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`modal-dialog ${wide ? "modal-wide" : ""} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="modal-header"><h2>{title}</h2><button className="modal-close" type="button" aria-label="Cerrar ventana" onClick={onClose}>×</button></header>
      <div className="modal-body">{children}</div>
    </section>
  </div>;
}
function Button({ children, onClick, type = "button", secondary = false, disabled = false }) { return <button type={type} className={`button ${secondary ? "secondary" : "primary"}`} onClick={onClick} disabled={disabled}>{children}</button>; }
function formatRole(role) { return roleTitle[role] || role; }
function moneyPct(n, total) { return total ? `${((n / total) * 100).toFixed(1)}%` : "0%"; }

// Resumen de proyectos, costos y accesos que el rol actual puede utilizar.
function Dashboard({ go, user, notify }) {
  const [projects, setProjects] = useState([]); const [loading, setLoading] = useState(true);
  useEffect(() => { request("/projects").then((d) => setProjects(d.projects)).catch((e) => notify({ kind: "error", text: e.message })).finally(() => setLoading(false)); }, []);
  const budget = projects.reduce((s, p) => s + Number(p.presupuestado), 0); const actual = projects.reduce((s, p) => s + Number(p.real), 0);
  return <><PageHeading eyebrow="VISTA GENERAL" title="Resumen de obra" description="Un vistazo al presupuesto y los costos registrados." action={<span className="tag">{projects.length} PROYECTO{projects.length === 1 ? "" : "S"}</span>} />
    <div className="metrics"><Metric label="PROYECTOS ACTIVOS" value={loading ? "…" : projects.filter((p) => p.estado !== "CERRADO").length} note="En cartera, sin cerrar" /><Metric label="PRESUPUESTO" value={clp(budget)} note="Total presupuestado" /><Metric label="COSTO REAL" value={clp(actual)} note="Costos ejecutados" dark /><Metric label="DIFERENCIA" value={signedClp(budget - actual)} note={budget >= actual ? "Ahorro frente al costo real" : "Pérdida sobre presupuesto"} accent={actual > budget} positive={budget >= actual} /></div>
    <div className="two-col"><Panel title="Proyectos recientes" action={<button className="text-button" onClick={() => go("projects")}>Ver proyectos →</button>}>{loading ? <Empty text="Cargando información…" /> : projects.length ? <div className="table-wrap"><table><thead><tr><th>Proyecto</th><th>Cliente</th><th>Estado</th><th className="numeric">Presupuesto</th><th className="numeric">Costo real</th></tr></thead><tbody>{projects.slice(0, 6).map((p) => <tr key={p.id_proyecto}><td><b>{p.nombre}</b><small>{p.ubicacion || "Sin ubicación"}</small></td><td>{p.cliente}</td><td><span className="badge">{p.estado.replaceAll("_", " ")}</span></td><td className="numeric">{clp(p.presupuestado)}</td><td className="numeric">{clp(p.real)}</td></tr>)}</tbody></table></div> : <Empty text="Crea un proyecto para comenzar." />}</Panel>
      <Panel title="Accesos rápidos"><div className="quick-actions">{[["resources","02","Administrar recursos","Catálogo y precios vigentes"],["apus","03","Análisis APU","Crear y revisar análisis"],["budgets","04","Crear presupuesto","Usa las APU registradas"],["parts","05","Partidas de proyecto","Crear partidas para asociar costos"],["projects","06","Proyectos","Avance y costos reales"],["indicators","07","Ver indicadores","Desviación por proyecto"],["audit","08","Auditoría","Revisar actividad del sistema"],["users","09","Crear usuario","Administrar cuentas y roles"]].filter(([key]) => user.permissions.includes(key)).map(([key,number,title,description]) => <button key={key} onClick={() => go(key)}><span>{number}</span><b>{title}</b><small>{description}</small></button>)}</div></Panel></div>
  </>;
}

// Catálogo de recursos, precios vigentes, historial y operaciones de alta/baja.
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

// Crea y mantiene APU; la ficha agrupa materiales, mano de obra, equipos y herramientas.
function Apus({ notify }) {
  const [apus, setApus] = useState([]);
  const [resources, setResources] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [form, setForm] = useState({ nombre: "", selected: {} });
  const [editingId, setEditingId] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [saving, setSaving] = useState(false);
  const load = () => Promise.all([request("/apus"), request("/resources")]).then(([a, r]) => { setApus(a.apus); setResources(r.resources); }).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);
  function resetForm() { setForm({ nombre: "", selected: {} }); setEditingId(null); }
  function edit(apu) {
    setEditingId(apu.id_apu);
    setForm({ nombre: apu.nombre, selected: Object.fromEntries(apu.items.map((item) => [item.id_recurso, String(item.cantidad)])) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function save(e) {
    e.preventDefault();
    const items = Object.entries(form.selected).filter(([, qty]) => Number(qty) > 0).map(([id_recurso, cantidad]) => ({ id_recurso, cantidad }));
    if (!items.length) { notify({ kind: "error", text: "Agrega al menos un recurso a la APU." }); return; }
    setSaving(true);
    try {
      await request(editingId ? `/apus/${editingId}` : "/apus", { method: editingId ? "PUT" : "POST", body: { nombre: form.nombre, items } });
      notify({ kind: "success", text: editingId ? "APU actualizada." : "APU registrada." });
      resetForm(); await load();
    } catch (err) { notify({ kind: "error", text: err.message }); }
    finally { setSaving(false); }
  }
  async function archive(ids) {
    if (!ids.length || !window.confirm(`¿Eliminar ${ids.length} APU del catálogo activo? Las partidas de presupuestos existentes se conservarán.`)) return;
    try { await request("/apus", { method: "DELETE", body: { ids } }); setSelectedIds((old) => old.filter((id) => !ids.includes(id))); notify({ kind: "success", text: `Se eliminaron ${ids.length} APU del catálogo activo.` }); await load(); }
    catch (e) { notify({ kind: "error", text: e.message }); }
  }
  const allSelected = apus.length > 0 && apus.every((a) => selectedIds.includes(a.id_apu));
  const resourceGroups = resourceTypeOrder.map((type) => ({ type, resources: resources.filter((resource) => resource.tipo === type) })).filter((group) => group.resources.length);
  function renderApuGroups(apu) {
    const groups = resourceTypeOrder.map((type) => ({ type, items: apu.items.filter((item) => item.tipo === type) })).filter((group) => group.items.length);
    if (!groups.length) return <Empty text="Esta APU no tiene componentes." />;
    return groups.map(({ type, items }) => {
      const subtotal = items.reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio), 0);
      return <section className="apu-detail-group" key={type}>
        <h5><span>{resourceTypeLabel(type)}</span><b>Subtotal {clp(subtotal)}</b></h5>
        <div className="table-wrap apu-detail-table-wrap"><table><thead><tr><th>Código</th><th>Recurso</th><th>Unidad</th><th className="numeric">Cantidad</th><th className="numeric">Precio unitario</th><th className="numeric">Subtotal</th></tr></thead>
          <tbody>{items.map((item) => <tr key={item.id_recurso}><td className="mono">{item.codigo}</td><td>{item.descripcion}</td><td>{item.unidad}</td><td className="numeric">{Number(item.cantidad).toLocaleString("es-CL", { maximumFractionDigits: 4 })}</td><td className="numeric">{clp(item.precio)}</td><td className="numeric">{clp(Number(item.cantidad) * Number(item.precio))}</td></tr>)}</tbody>
        </table></div>
      </section>;
    });
  }
  return <><PageHeading eyebrow="ANÁLISIS DE PRECIOS UNITARIOS" title="APU registradas" description="Organiza materiales, equipos y mano de obra como en la planilla de SEFEL." />
    <div className="split-layout"><Panel title={editingId ? "Editar APU" : "Crear análisis"} className={editingId ? "apu-editing-panel" : ""}>{editingId && <div className="apu-editing-banner"><b>Edición activa</b><span>{apus.find((apu) => apu.id_apu === editingId)?.nombre}</span><button type="button" onClick={resetForm}>Cancelar</button></div>}<form className="form-grid" onSubmit={save}>
      <label className="span-two">Nombre de la partida<input maxLength="150" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required /></label>
      <div className="span-two resource-picker"><b>Recursos · cantidad y costo unitario vigente</b>
        {resourceGroups.map(({ type, resources: group }) => <section className="apu-resource-group" key={type}><h4>{resourceTypeLabel(type)}</h4>{group.map((resource) => <label key={resource.id_recurso} className="pick-row"><span>{resource.codigo} · {resource.descripcion}<small>{resource.unidad} · {clp(resource.precio_vigente)} por unidad</small></span><input aria-label={`Cantidad ${resource.descripcion}`} type="number" min="0" step="1" placeholder="0" value={form.selected[resource.id_recurso] || ""} onChange={(e) => setForm({ ...form, selected: { ...form.selected, [resource.id_recurso]: e.target.value } })} /></label>)}</section>)}
        {!resources.length && <Empty text="Primero registra recursos para agregarlos al análisis." />}
      </div>
      <div className="span-two form-actions"><Button type="submit" disabled={saving || resources.length === 0}>{saving ? "Guardando…" : editingId ? "Guardar cambios" : "Guardar APU"}</Button>{editingId && <Button secondary onClick={resetForm}>Cancelar edición</Button>}</div>
    </form></Panel>
    <Panel title={`Análisis guardados · ${apus.length}`}>
      {selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionada(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionadas</button></div>}
      {apus.length ? <div className="apu-list"><label className="select-all-row"><input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : apus.map((a) => a.id_apu))} /> Seleccionar todas</label>
        {apus.map((apu, i) => <article className="apu-card" key={apu.id_apu}>
          <input type="checkbox" aria-label={`Seleccionar APU ${apu.nombre}`} checked={selectedIds.includes(apu.id_apu)} onChange={() => setSelectedIds((old) => old.includes(apu.id_apu) ? old.filter((id) => id !== apu.id_apu) : [...old, apu.id_apu])} />
          <div className="apu-id">APU-{String(i + 1).padStart(2, "0")}</div>
          <div className="apu-info"><h4>{apu.nombre}</h4><small>{apu.items.length} recursos · costos separados por tipo</small>
            <div className="apu-primary-actions"><button className="button apu-edit-button" onClick={() => edit(apu)}><span aria-hidden="true">✎</span> Editar APU</button><button className="small-button apu-view-button" onClick={() => setViewing(apu)}>Ver detalle completo ↗</button></div>
          </div>
          <div className="apu-cost"><small>COSTO DIRECTO</small><b>{clp(apu.costo_unitario)}</b><div className="apu-actions"><button className="small-button" onClick={() => exportApuPdf(apu)}>PDF</button><button className="small-button" onClick={() => exportApuXlsx(apu)}>Excel</button><button className="small-button danger-button" onClick={() => archive([apu.id_apu])}>Eliminar</button></div></div>
        </article>)}
      </div> : <Empty />}
    </Panel></div>
    {viewing && <Modal title={`Detalle APU · ${viewing.nombre}`} onClose={() => setViewing(null)} wide className="apu-detail-modal"><div className="apu-detail-modal-summary"><div><span>Partida</span><b>{viewing.nombre}</b></div><div><span>Recursos</span><b>{viewing.items.length}</b></div><div><span>Costo directo</span><b>{clp(viewing.costo_unitario)}</b></div></div><div className="apu-detail-grid">{renderApuGroups(viewing)}</div><div className="apu-modal-actions"><button className="button apu-edit-button" onClick={() => { setViewing(null); edit(viewing); }}><span aria-hidden="true">✎</span> Editar esta APU</button><button className="small-button" onClick={() => exportApuPdf(viewing)}>Exportar PDF</button><button className="small-button" onClick={() => exportApuXlsx(viewing)}>Exportar Excel</button></div></Modal>}
  </>;
}

// Administra proyectos, avance y costos; las diferencias comparan lo esperado con lo ejecutado.
function Projects({ user, notify }) {
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [form, setForm] = useState({ nombre: "", cliente: "", rut: "", ubicacion: "", avance: "0" });
  const [cost, setCost] = useState({ tipo: "COMPRA", categoria: "DIRECTO", estado: "EJECUTADO", partida_ref: "", monto: "", descripcion: "", fecha: today() });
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
  async function addCost(e) { e.preventDefault(); if (cost.categoria === "DIRECTO" && !cost.partida_ref) { notify({ kind: "error", text: "Selecciona una partida para el costo directo." }); return; } try { const [source, rawId] = cost.partida_ref.split(":"); const { partida_ref, ...fields } = cost; await request(`/projects/${selected.id_proyecto}/costs`, { method: "POST", body: { ...fields, id_partida: source === "PRESUPUESTO" ? Number(rawId) : null, id_partida_proyecto: source === "PROYECTO" ? Number(rawId) : null, monto: Number(cost.monto) } }); setCost({ ...cost, partida_ref: "", monto: "", descripcion: "" }); notify({ kind: "success", text: "Costo registrado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  async function markCostExecuted(item) { if (!window.confirm(`¿Marcar como ejecutado el costo de ${clp(item.monto)}?`)) return; try { await request(`/projects/${selected.id_proyecto}/costs/${item.id_costo}/state`, { method: "PATCH", body: { estado: "EJECUTADO" } }); notify({ kind: "success", text: "Costo actualizado a ejecutado." }); await load(); } catch (err) { notify({ kind: "error", text: err.message }); } }
  const allSelected = projects.length > 0 && projects.every((p) => selectedIds.includes(p.id_proyecto));
  const totalCost = selected?.costos?.filter((c) => c.estado === "EJECUTADO").reduce((s, c) => s + Number(c.monto), 0) || 0;
  const expectedSpend = Number(selected?.presupuestado || 0) * Number(selected?.avance || 0) / 100;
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
        <Metric label="DIFERENCIA AL AVANCE" value={signedClp(expectedSpend - totalCost)} note={totalCost > expectedSpend ? "Pérdida sobre el avance esperado" : "Ahorro frente al avance esperado"} accent={totalCost > expectedSpend} positive={totalCost <= expectedSpend} />
        <h4 className="subheading">PARTIDAS DISPONIBLES</h4>{selected.partidas.length ? <div className="table-wrap"><table><thead><tr><th>Partida</th><th>Origen</th><th>Unidad</th><th className="numeric">Presupuesto</th></tr></thead><tbody>{selected.partidas.map((x) => <tr key={`${x.origen}:${x.id_partida || x.id_partida_proyecto}`}><td>{x.descripcion}</td><td>{x.origen === "PROYECTO" ? "Proyecto" : `Presupuesto #${x.id_presupuesto}`}</td><td>{x.unidad}</td><td className="numeric">{x.costo_presupuestado == null ? "—" : clp(x.costo_presupuestado)}</td></tr>)}</tbody></table></div> : <Empty text="Crea una partida desde el menú Partidas o agrégala a un presupuesto." />}
        <h4 className="subheading">COSTOS REALES Y COMPROMETIDOS</h4>{selected.costos?.length ? <div className="cost-details-list">{selected.costos.map((c) => <details className="cost-detail" key={c.id_costo}><summary><span><b>{c.descripcion || (c.tipo === "COMPRA" ? "Compra" : "Ejecución")}</b><small>{c.fecha} · {c.estado === "COMPROMETIDO" ? "Comprometido" : "Ejecutado"}</small></span><strong>{clp(c.monto)}</strong></summary><div className="cost-detail-body"><div><small>Tipo</small><b>{c.tipo === "COMPRA" ? "Compra" : "Ejecución"}</b></div><div><small>Categoría</small><b>{c.categoria === "DIRECTO" ? "Directo" : "Indirecto"}</b></div><div><small>Partida</small><b>{c.partida || "Sin partida asociada"}</b></div><div><small>Presupuesto</small><b>{c.presupuesto ? `#${c.presupuesto}` : "Sin presupuesto vinculado"}</b></div><div><small>Responsable</small><b>{c.responsable || "No indicado"}</b></div><div><small>Estado</small><b><span className={`badge ${c.estado === "EJECUTADO" ? "cost-status-done" : "cost-status-pending"}`}>{c.estado === "COMPROMETIDO" ? "Comprometido" : "Ejecutado"}</span></b></div>{c.estado === "COMPROMETIDO" && canCreate && <button className="small-button cost-execute" onClick={() => markCostExecuted(c)}>Pasar a ejecutado</button>}</div></details>)}</div> : <Empty text="Aún no hay costos registrados." />}
      </Panel>
      {canCreate && <Panel title="Registrar costo real"><form className="form-grid" onSubmit={addCost}><label>Tipo<select value={cost.tipo} onChange={(e) => setCost({ ...cost, tipo: e.target.value })}><option value="COMPRA">Compra</option><option value="EJECUCION">Ejecución</option></select></label><label>Categoría<select value={cost.categoria} onChange={(e) => setCost({ ...cost, categoria: e.target.value, partida_ref: e.target.value === "INDIRECTO" ? "" : cost.partida_ref })}><option value="DIRECTO">Directo</option><option value="INDIRECTO">Indirecto</option></select></label><label>Estado<select value={cost.estado} onChange={(e) => setCost({ ...cost, estado: e.target.value })}><option value="EJECUTADO">Ejecutado</option><option value="COMPROMETIDO">Comprometido</option></select></label><label>Fecha<input type="date" value={cost.fecha} onChange={(e) => setCost({ ...cost, fecha: e.target.value })} /></label>{cost.categoria === "DIRECTO" && <label className="span-two">Partida<select value={cost.partida_ref} onChange={(e) => setCost({ ...cost, partida_ref: e.target.value })} required><option value="">Seleccionar partida</option>{selected.partidas.map((p) => { const ref = p.origen === "PROYECTO" ? `PROYECTO:${p.id_partida_proyecto}` : `PRESUPUESTO:${p.id_partida}`; return <option key={ref} value={ref}>{p.descripcion} · {p.origen === "PROYECTO" ? "Partida del proyecto" : `Presupuesto #${p.id_presupuesto}`}</option>; })}</select><small className="field-hint">También puedes crear partidas propias desde el menú Partidas.</small></label>}<label className="span-two">Descripción<input maxLength="200" value={cost.descripcion} onChange={(e) => setCost({ ...cost, descripcion: e.target.value })} required /></label><label className="span-two">Monto CLP<input type="number" min="1" max="99999999999999.99" step="0.01" value={cost.monto} onChange={(e) => setCost({ ...cost, monto: e.target.value })} required /></label><div className="span-two"><Button type="submit">Guardar costo</Button></div></form></Panel>}
    </div></Modal>}
  </>;
}

// Mantiene partidas de control del proyecto separadas de las líneas de presupuesto.
function Parts({ notify }) {
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [form, setForm] = useState({ descripcion: "", unidad: "un" });
  const selected = projects.find((p) => String(p.id_proyecto) === String(projectId));
  const load = () => request("/projects").then((d) => {
    setProjects(d.projects);
    setProjectId((old) => d.projects.some((p) => String(p.id_proyecto) === String(old)) ? old : String(d.projects[0]?.id_proyecto || ""));
  }).catch((e) => notify({ kind: "error", text: e.message }));
  useEffect(() => { load(); }, []);

  async function add(e) {
    e.preventDefault();
    try {
      await request("/parts", { method: "POST", body: { id_proyecto: Number(projectId), ...form } });
      setForm({ descripcion: "", unidad: "un" });
      notify({ kind: "success", text: "Partida creada y disponible para registrar costos directos." });
      await load();
    } catch (err) { notify({ kind: "error", text: err.message }); }
  }

  async function archive(part) {
    if (!window.confirm(`¿Archivar la partida “${part.descripcion}”? Los costos ya registrados conservarán su referencia.`)) return;
    try {
      await request(`/parts/${part.id_partida_proyecto}`, { method: "DELETE" });
      notify({ kind: "success", text: "Partida archivada." });
      await load();
    } catch (err) { notify({ kind: "error", text: err.message }); }
  }

  return <><PageHeading eyebrow="CATÁLOGO DE OBRA" title="Partidas" description="Crea partidas de control para asociar costos directos, aunque el proyecto todavía no tenga presupuesto." />
    <div className="split-layout">
      <Panel title="Crear partida de proyecto"><form className="form-grid" onSubmit={add}>
        <label className="span-two">Proyecto<select value={projectId} onChange={(e) => setProjectId(e.target.value)} required><option value="">Seleccionar proyecto</option>{projects.map((p) => <option key={p.id_proyecto} value={p.id_proyecto}>{p.nombre} · {p.cliente}</option>)}</select></label>
        <label className="span-two">Nombre de la partida<input maxLength={200} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} placeholder="Ej.: Instalaciones eléctricas" required /></label>
        <label>Unidad<input maxLength={30} value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} placeholder="un, m², m³…" required /></label>
        <div className="span-two"><Button type="submit" disabled={!projectId}>Crear partida</Button></div>
      </form><small className="field-hint">Las partidas creadas aquí sirven para clasificar costos del proyecto; no modifican el presupuesto.</small></Panel>
      <Panel title={selected ? `Partidas de ${selected.nombre}` : "Partidas del proyecto"}>
        {selected?.partidas?.length ? <div className="table-wrap"><table><thead><tr><th>Partida</th><th>Origen</th><th>Unidad</th><th>Presupuesto</th><th></th></tr></thead><tbody>{selected.partidas.map((part) => <tr key={`${part.origen}:${part.id_partida || part.id_partida_proyecto}`}><td>{part.descripcion}</td><td>{part.origen === "PROYECTO" ? "Proyecto" : `Presupuesto #${part.id_presupuesto}`}</td><td>{part.unidad}</td><td>{part.costo_presupuestado == null ? "—" : clp(part.costo_presupuestado)}</td><td>{part.origen === "PROYECTO" && <button type="button" className="small-button danger-button" onClick={() => archive(part)}>Archivar</button>}</td></tr>)}</tbody></table></div> : <Empty text="Este proyecto aún no tiene partidas. Crea una para habilitar el registro de costos directos." />}
      </Panel>
    </div>
  </>;
}

// Crea presupuestos a partir de APU y ofrece exportación CSV, XLSX y documento imprimible.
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
      <Panel title={`Presupuestos emitidos · ${budgets.length}`}>{selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionado(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionados</button></div>}{budgets.length ? <div className="budget-list"><label className="select-all-row"><input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : budgets.map((b) => b.id_presupuesto))} /> Seleccionar todos</label>{budgets.map((b) => <article className="budget-card" key={b.id_presupuesto}><input type="checkbox" aria-label={`Seleccionar presupuesto ${b.id_presupuesto}`} checked={selectedIds.includes(b.id_presupuesto)} onChange={() => setSelectedIds((old) => old.includes(b.id_presupuesto) ? old.filter((id) => id !== b.id_presupuesto) : [...old, b.id_presupuesto])} /><div className="budget-info"><span className="eyebrow">PRESUPUESTO #{b.id_presupuesto}</span><h3>{b.proyecto}</h3><small>{new Date(b.fecha).toLocaleDateString("es-CL")} · Utilidad {b.utilidad_pct}% · {b.partidas.length} partidas</small></div><div className="budget-total"><b>{clp(b.total)}</b><div><button className="small-button" onClick={() => exportCsv(b)}>Exportar CSV</button> <button className="small-button" onClick={() => exportBudgetXlsx(b)}>Excel .xlsx</button> <button className="small-button" onClick={() => exportBudgetChangePdf(b)}>Boleta PDF</button> <button className="small-button danger-button" onClick={() => archive([b.id_presupuesto])}>Eliminar</button></div></div></article>)}</div> : <Empty />}</Panel></div>
  </>;
}

// Compara el presupuesto acumulado con los costos ejecutados por proyecto.
function Indicators({ notify }) {
  const [projects, setProjects] = useState([]);
  useEffect(() => { request("/projects").then((d) => setProjects(d.projects)).catch((e) => notify({ kind: "error", text: e.message })); }, []);
  const totalBudget = projects.reduce((s, p) => s + Number(p.presupuestado), 0); const totalReal = projects.reduce((s, p) => s + Number(p.real), 0);
  return <><PageHeading eyebrow="CONTROL Y DESEMPEÑO" title="Indicadores" description="Compara lo ejecutado con el presupuesto disponible de cada proyecto." /><div className="metrics"><Metric label="PROYECTOS ACTIVOS" value={projects.filter((p) => p.estado !== "CERRADO").length} note="En cartera, sin cerrar" /><Metric label="PRESUPUESTO TOTAL" value={clp(totalBudget)} /><Metric label="COSTO REAL" value={clp(totalReal)} dark /><Metric label="CONSUMO" value={moneyPct(totalReal, totalBudget)} note="Costo real / presupuesto" accent={totalBudget > 0 && totalReal > totalBudget} /></div><Panel title="Desempeño por proyecto">{projects.length ? <div className="table-wrap"><table><thead><tr><th>Proyecto</th><th>Estado</th><th className="numeric">Presupuesto</th><th className="numeric">Real</th><th className="numeric">Desviación</th><th>Consumo</th></tr></thead><tbody>{projects.map((p) => { const variance = Number(p.presupuestado) - Number(p.real); return <tr key={p.id_proyecto}><td><b>{p.nombre}</b><small>{p.cliente}</small></td><td><span className="badge">{p.estado.replaceAll("_", " ")}</span></td><td className="numeric">{clp(p.presupuestado)}</td><td className="numeric">{clp(p.real)}</td><td className={`numeric ${variance < 0 ? "negative" : "positive"}`}>{signedClp(variance)}</td><td><div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, Number(p.presupuestado) ? Number(p.real) / Number(p.presupuestado) * 100 : 0))}%` }} /></div>{moneyPct(p.real, p.presupuestado)}</td></tr>; })}</tbody></table></div> : <Empty />}</Panel></>;
}

// Presenta eventos de auditoría registrados por la API; no modifica el historial.
function Audit({ notify }) {
  const [events, setEvents] = useState([]);
  useEffect(() => { request("/audit").then((d) => setEvents(d.events)).catch((e) => notify({ kind: "error", text: e.message })); }, []);
  return <><PageHeading eyebrow="TRAZABILIDAD" title="Auditoría" description="Historial de accesos y operaciones registradas por el servidor." /><Panel title={`Eventos recientes · ${events.length}`}>{events.length ? <div className="table-wrap"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Detalle</th></tr></thead><tbody>{events.map((e) => <tr key={e.id_auditoria}><td>{new Date(e.fecha).toLocaleString("es-CL")}</td><td>{e.nombre}<small>{e.email}</small></td><td><span className="badge">{e.accion}</span></td><td>{e.entidad || "—"} {e.id_entidad || ""}</td><td>{e.detalle || "—"}</td></tr>)}</tbody></table></div> : <Empty text="No hay eventos registrados." />}</Panel></>;
}

// Administración de cuentas, roles, activación y baja lógica de usuarios.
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
  return <><PageHeading eyebrow="ADMINISTRACIÓN" title="Crear usuario" description="Asigna el rol mínimo necesario. El servidor verifica los permisos y protege las contraseñas." />
    <div className="split-layout"><Panel title="Crear usuario"><form className="form-grid" onSubmit={add}><label className="span-two">Nombre<input autoComplete="name" maxLength="100" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} required /></label><label className="span-two">Correo<input type="email" autoComplete="email" maxLength="150" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label><label className="span-two">Rol<select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}><option value="ENCARGADO_PRESUPUESTOS">Encargado de presupuestos</option><option value="JEFE_PROYECTO">Jefe de proyecto</option><option value="GERENCIA">Gerencia</option><option value="ADMINISTRADOR">Administrador</option></select><small>Asigna solo el acceso que necesita. Administrador puede crear cuentas y consultar auditoría.</small></label><label className="span-two">Contraseña inicial<input type="password" minLength="12" maxLength="72" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /><small>Usa 12 caracteres o más y no la reutilices. Se guarda con hash; compártela por un canal seguro.</small></label><div className="span-two"><Button type="submit" disabled={saving}>{saving ? "Creando…" : "Crear usuario"}</Button></div></form></Panel>
      <Panel title={`Cuentas · ${users.length}`}>{selectedIds.length > 0 && <div className="selection-bar"><span>{selectedIds.length} seleccionado(s)</span><button className="small-button danger-button" onClick={() => archive(selectedIds)}>Eliminar seleccionados</button></div>}{users.length ? <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Seleccionar usuarios eliminables" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : removableUsers.map((u) => u.id_usuario))} /></th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Intentos</th><th>Acciones</th></tr></thead><tbody>{users.map((u) => <tr key={u.id_usuario}><td><input type="checkbox" aria-label={`Seleccionar usuario ${u.email}`} disabled={!u.activo || u.id_usuario === user.id} checked={selectedIds.includes(u.id_usuario)} onChange={() => setSelectedIds((old) => old.includes(u.id_usuario) ? old.filter((id) => id !== u.id_usuario) : [...old, u.id_usuario])} /></td><td><b>{u.nombre}</b><small>{u.email}{u.id_usuario === user.id ? " · Tu cuenta" : ""}</small></td><td>{formatRole(u.rol)}</td><td><span className={`badge ${u.activo ? "" : "inactive"}`}>{u.activo ? "Activo" : "Inactivo"}</span></td><td>{u.intentos_fallidos}</td><td>{u.activo ? <button className="small-button danger-button" disabled={u.id_usuario === user.id} onClick={() => archive([u.id_usuario])}>Eliminar</button> : <button className="small-button" onClick={() => toggle(u)}>Reactivar</button>}</td></tr>)}</tbody></table></div> : <Empty />}</Panel></div>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
