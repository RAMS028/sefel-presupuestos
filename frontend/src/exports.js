// Utilidades para crear los archivos Excel y documentos imprimibles de SEFEL.

export const clp = (value) =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
export const signedClp = (value) =>
  `${Number(value) > 0 ? "+" : Number(value) < 0 ? "−" : ""}${clp(Math.abs(Number(value || 0)))}`;
export const today = () => new Date().toISOString().slice(0, 10);

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const u16 = (view, index, value) => view.setUint16(index, value, true);
  const u32 = (view, index, value) => view.setUint32(index, value >>> 0, true);

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const localView = new DataView(local.buffer);

    u32(localView, 0, 0x04034b50);
    u16(localView, 4, 20);
    u16(localView, 6, 0x0800);
    u16(localView, 8, 0);
    u16(localView, 10, 0);
    u16(localView, 12, 0x0021);
    u32(localView, 14, checksum);
    u32(localView, 18, data.length);
    u32(localView, 22, data.length);
    u16(localView, 26, name.length);
    u16(localView, 28, 0);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    localParts.push(local);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    u32(centralView, 0, 0x02014b50);
    u16(centralView, 4, 20);
    u16(centralView, 6, 20);
    u16(centralView, 8, 0x0800);
    u16(centralView, 10, 0);
    u16(centralView, 12, 0);
    u16(centralView, 14, 0x0021);
    u32(centralView, 16, checksum);
    u32(centralView, 20, data.length);
    u32(centralView, 24, data.length);
    u16(centralView, 28, name.length);
    u16(centralView, 30, 0);
    u16(centralView, 32, 0);
    u16(centralView, 34, 0);
    u16(centralView, 36, 0);
    u32(centralView, 38, 0);
    u32(centralView, 42, offset);
    central.set(name, 46);
    centralParts.push(central);
    offset += local.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  u32(endView, 0, 0x06054b50);
  u16(endView, 4, 0);
  u16(endView, 6, 0);
  u16(endView, 8, files.length);
  u16(endView, 10, files.length);
  u32(endView, 12, centralSize);
  u32(endView, 16, offset);
  u16(endView, 20, 0);

  return new Blob([...localParts, ...centralParts, end], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function exportGridXlsx(rows, sheetName, filename, layout = {}) {
  const escapeXml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&apos;");
  const columnName = (number) => {
    let name = "";
    for (let value = number; value > 0; value = Math.floor((value - 1) / 26)) {
      name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
    }
    return name;
  };
  const styleIds = { title: 1, metaLabel: 2, metaValue: 3, header: 4, section: 5, item: 6, subtotal: 7, total: 8, numeric: 9, quantity: 10, percent: 11 };
  const sheetRows = rows
    .map((row, rowIndex) => {
      const values = Array.isArray(row) ? row : row.values;
      const rowStyle = Array.isArray(row) ? "" : row.style || "";
      return `<row r="${rowIndex + 1}"${row.height ? ` ht="${row.height}" customHeight="1"` : ""}>${values
          .map((value, columnIndex) => {
            const reference = `${columnName(columnIndex + 1)}${rowIndex + 1}`;
            const explicitStyle = Array.isArray(row) ? undefined : row.cellStyles?.[columnIndex];
            const style = explicitStyle || rowStyle;
            const styleAttr = styleIds[style] ? ` s="${styleIds[style]}"` : "";
            return typeof value === "number" && Number.isFinite(value)
              ? `<c r="${reference}"${styleAttr}><v>${value}</v></c>`
              : `<c r="${reference}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
          })
          .join("")}</row>`;
    })
    .join("");
  const merges = (layout.merges || []).length ? `<mergeCells count="${layout.merges.length}">${layout.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` : "";
  const cols = layout.widths ? `<cols>${layout.widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>` : "";

  const xmlFiles = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: "xl/styles.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot; #,##0;[Red]-&quot;$&quot; #,##0"/><numFmt numFmtId="165" formatCode="#,##0.####"/><numFmt numFmtId="166" formatCode="0.00%"/></numFmts><fonts count="4"><font><sz val="10"/><name val="Aptos"/><color rgb="FF263238"/></font><font><b/><sz val="18"/><name val="Aptos Display"/><color rgb="FF9E2027"/></font><font><b/><sz val="10"/><name val="Aptos"/><color rgb="FF68747A"/></font><font><b/><sz val="10"/><name val="Aptos"/><color rgb="FFFFFFFF"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8F3F2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9ECEF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF9E2027"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFE0E4E7"/></left><right style="thin"><color rgb="FFE0E4E7"/></right><top style="thin"><color rgb="FFE0E4E7"/></top><bottom style="thin"><color rgb="FFE0E4E7"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="FF9E2027"/></top><bottom style="thin"><color rgb="FFCBD1D5"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="2" borderId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="4" borderId="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="2" fillId="3" borderId="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="164" fontId="3" fillId="4" borderId="2" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf></cellXfs></styleSheet>`,
    },
    {
      name: "xl/worksheets/sheet1.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${layout.freezeRows || 0}" topLeftCell="A${(layout.freezeRows || 0) + 1}" activePane="bottomLeft" state="${layout.freezeRows ? "frozen" : ""}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/>${cols}<sheetData>${sheetRows}</sheetData>${merges}<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;LSEFEL&amp;C&amp;P / &amp;N&amp;RConfidencial</oddFooter></headerFooter></worksheet>`,
    },
  ];

  const url = URL.createObjectURL(zipStore(xmlFiles));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBudgetXlsx(budget) {
  const rows = [
    { values: ["SEFEL LTDA. - PRESUPUESTO"], style: "title", height: 32 },
    { values: ["N.º presupuesto", budget.id_presupuesto], cellStyles: ["metaLabel", "metaValue"] },
    { values: ["Proyecto", budget.proyecto], cellStyles: ["metaLabel", "metaValue"] },
    { values: ["Fecha", budget.fecha], cellStyles: ["metaLabel", "metaValue"] },
    { values: ["Utilidad (%)", Number(budget.utilidad_pct) / 100], cellStyles: ["metaLabel", "percent"] },
    [],
    { values: ["Partida", "Unidad", "Cantidad", "Costo unitario", "Costo total"], style: "header", height: 28 },
    ...budget.partidas.map((item) => ({ values: [
      item.descripcion, item.unidad, Number(item.cantidad), Number(item.costo_unitario_neto), Number(item.costo_presupuestado),
    ], cellStyles: ["item", "item", "quantity", "numeric", "numeric"] })),
    { values: ["TOTAL PRESUPUESTO", "", "", "", Number(budget.total)], cellStyles: ["total", "total", "total", "total", "total"] },
  ];
  exportGridXlsx(rows, "Presupuesto", `SEFEL-presupuesto-${budget.id_presupuesto}.xlsx`, { widths: [42, 13, 15, 21, 21], merges: ["A1:E1"], freezeRows: 7 });
}

export const resourceTypeOrder = ["MATERIAL", "MANO_OBRA", "EQUIPO", "HERRAMIENTA"];
const resourceTypeLabels = {
  MATERIAL: "Materiales",
  MANO_OBRA: "Mano de obra",
  EQUIPO: "Máquinas y equipos",
  HERRAMIENTA: "Herramientas",
};
export const resourceTypeLabel = (type) => resourceTypeLabels[type] || "Otros recursos";

function apuRows(apu) {
  const rows = [
    { values: ["ANÁLISIS DE PRECIOS UNITARIOS - SEFEL"], style: "title", height: 32 },
    { values: ["Partida", apu.nombre], cellStyles: ["metaLabel", "metaValue"] },
    { values: ["Unidad de análisis", apu.unidad || "un"], cellStyles: ["metaLabel", "metaValue"] },
    [],
    { values: ["Ítem", "Partida / recurso", "Unidad", "Rendimiento", "Cantidad", "P. unitario", "Sub-total"], style: "header", height: 30 },
  ];
  let itemNo = 0;
  for (const type of resourceTypeOrder) {
    const items = apu.items.filter((item) => item.tipo === type);
    if (!items.length) continue;
    rows.push({ values: [resourceTypeLabel(type), "", "", "", "", "", ""], style: "section", height: 24 });
    for (const item of items) {
      itemNo += 1;
      rows.push({ values: [
        `${itemNo}.0`, `${item.codigo} - ${item.descripcion}`, item.unidad, Number(item.cantidad), 1,
        Number(item.precio), Number(item.cantidad) * Number(item.precio),
      ], cellStyles: ["item", "item", "item", "quantity", "quantity", "numeric", "numeric"] });
    }
    rows.push({ values: ["", `Subtotal ${resourceTypeLabel(type)}`, "", "", "", "", items.reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio), 0)], cellStyles: ["subtotal", "subtotal", "subtotal", "subtotal", "subtotal", "subtotal", "subtotal"] });
  }
  rows.push([], { values: ["COSTO DIRECTO UNITARIO", "", "", "", "", "", Number(apu.costo_unitario)], cellStyles: ["total", "total", "total", "total", "total", "total", "total"] });
  return rows;
}

export function exportApuXlsx(apu) {
  exportGridXlsx(apuRows(apu), "Análisis APU", `SEFEL-APU-${apu.id_apu}.xlsx`, { widths: [10, 46, 12, 15, 14, 19, 20], merges: ["A1:G1"], freezeRows: 5 });
}

function htmlEscape(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function printDocument(title, body) {
  const popup = window.open("", "_blank", "width=1000,height=800");
  if (!popup) {
    window.alert("Permite las ventanas emergentes para generar el documento PDF.");
    return;
  }
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${htmlEscape(title)}</title><style>
    @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#222;margin:0}.head{border-bottom:3px solid #a82027;padding-bottom:12px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-start}.brand{font-size:23px;font-weight:800;letter-spacing:.08em}.muted{color:#666;font-size:10px}.document-title{font-size:19px;margin:5px 0;text-transform:uppercase}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 20px;margin:16px 0}.meta div{border-bottom:1px solid #ddd;padding:6px 0}.meta b{display:block;font-size:9px;text-transform:uppercase;color:#777;margin-bottom:4px}table{width:100%;border-collapse:collapse;margin-top:14px}th{background:#262626;color:#fff;text-align:left;font-size:9px;text-transform:uppercase}td,th{padding:8px;border:1px solid #ddd}td.num,th.num{text-align:right}.total{margin:18px 0 0 auto;width:300px}.total div{display:flex;justify-content:space-between;border-bottom:1px solid #ddd;padding:7px}.total .grand{background:#f2f2ef;font-size:15px;font-weight:bold;border-top:2px solid #a82027}.note{font-size:9px;color:#777;margin-top:22px}.section{background:#eee;font-weight:bold;text-transform:uppercase}.actions{margin-top:20px;text-align:right}button{padding:8px 16px;background:#a82027;color:white;border:0;cursor:pointer}@media print{.actions{display:none}}
  </style></head><body>${body}<div class="actions"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250))</script></body></html>`);
  popup.document.close();
}

export function exportBudgetChangePdf(budget) {
  const rows = budget.partidas
    .map(
      (item) =>
        `<tr><td>${htmlEscape(item.descripcion)}</td><td class="num">${Number(item.cantidad).toLocaleString("es-CL")}</td><td>${htmlEscape(item.unidad)}</td><td class="num">${clp(item.costo_unitario_neto)}</td><td class="num">${clp(item.costo_presupuestado)}</td></tr>`,
    )
    .join("");
  const body = `<header class="head"><div><div class="brand">SEFEL LTDA.</div><div class="muted">CONTROL DE COSTOS · COTIZACIÓN</div></div><div style="text-align:right"><div class="document-title">Boleta de cambio de presupuesto</div><b>N.º ${htmlEscape(budget.id_presupuesto)}</b><div class="muted">${new Date(budget.fecha).toLocaleDateString("es-CL")}</div></div></header><section class="meta"><div><b>Proyecto</b>${htmlEscape(budget.proyecto)}</div><div><b>Cliente</b>${htmlEscape(budget.cliente || "No informado")}</div><div><b>RUT cliente</b>${htmlEscape(budget.rut_cliente || "No informado")}</div><div><b>Ubicación</b>${htmlEscape(budget.ubicacion || "No informada")}</div><div><b>Detalle</b>${budget.partidas.length} partida(s)</div><div><b>Utilidad aplicada</b>${htmlEscape(budget.utilidad_pct)}%</div></section><table><thead><tr><th>Descripción</th><th class="num">Cantidad</th><th>Unidad</th><th class="num">Valor unitario</th><th class="num">Valor total</th></tr></thead><tbody>${rows}</tbody></table><section class="total"><div><span>Total del presupuesto</span><b>${clp(budget.total)}</b></div><div class="grand"><span>Total</span><span>${clp(budget.total)}</span></div></section><div class="signatures"><div>____________________________<br><b>Firma de la empresa</b></div><div>____________________________<br><b>Firma del cliente</b></div></div><p class="note">Documento generado desde SEFEL. Los montos corresponden al total registrado; impuestos no desglosados.</p>`;
  printDocument(`Boleta de cambio de presupuesto ${budget.id_presupuesto}`, body);
}

export function exportApuPdf(apu) {
  const sections = resourceTypeOrder
    .map((type) => {
      const items = apu.items.filter((item) => item.tipo === type);
      if (!items.length) return "";
      const subtotal = items.reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio), 0);
      return `<tr class="section"><td colspan="5">${htmlEscape(resourceTypeLabel(type))}</td></tr>${items
        .map((item) => `<tr><td>${htmlEscape(item.codigo)}</td><td>${htmlEscape(item.descripcion)}</td><td>${htmlEscape(item.unidad)}</td><td class="num">${Number(item.cantidad).toLocaleString("es-CL", { maximumFractionDigits: 4 })}</td><td class="num">${clp(Number(item.cantidad) * Number(item.precio))}</td></tr>`)
        .join("")}<tr><td colspan="4" class="num"><b>Subtotal ${htmlEscape(resourceTypeLabel(type))}</b></td><td class="num"><b>${clp(subtotal)}</b></td></tr>`;
    })
    .join("");
  const body = `<header class="head"><div><div class="brand">SEFEL LTDA.</div><div class="muted">ANÁLISIS DE PRECIOS UNITARIOS</div></div><div style="text-align:right"><div class="document-title">${htmlEscape(apu.nombre)}</div><b>APU-${String(apu.id_apu).padStart(4, "0")}</b><div class="muted">${new Date().toLocaleDateString("es-CL")}</div></div></header><table><thead><tr><th>Código</th><th>Recurso</th><th>Unidad</th><th class="num">Cantidad</th><th class="num">Subtotal</th></tr></thead><tbody>${sections}</tbody></table><section class="total"><div class="grand"><span>Costo directo unitario</span><span>${clp(apu.costo_unitario)}</span></div></section><p class="note">Cantidades y costos calculados con los precios vigentes del catálogo SEFEL.</p>`;
  printDocument(`Análisis APU ${apu.nombre}`, body);
}
