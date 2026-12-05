// Herramientas para exportar libros Excel. Separadas de las pantallas para que su lógica binaria no distraiga al leer React.
// XLSX es un ZIP que contiene XML. Estas funciones preparan ese contenedor en
// el navegador para no agregar una dependencia externa al proyecto.
// CRC32 calcula la suma de comprobación que ZIP guarda para cada archivo interno.
const crcTable = Uint32Array.from({ length: 256 },(_, value) => { let crc = value; for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1; return crc >>> 0; });
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8); return (crc ^ 0xffffffff) >>> 0; }
// Construye un archivo ZIP sin compresión; XLSX es un contenedor ZIP con varios XML.
function zipStore(files) {
  const encoder = new TextEncoder(); const localParts = []; const centralParts = []; let offset = 0;
  // ZIP escribe números de varios bytes en orden little-endian.
  const u16 = (view, index, value) => view.setUint16(index, value, true);
  const u32 = (view, index, value) => view.setUint32(index, value >>> 0, true);
  for (const file of files) {
    const name = encoder.encode(file.name); const data = encoder.encode(file.content); const checksum = crc32(data);
    // Cada archivo ZIP empieza con su encabezado local seguido por nombre y contenido.
    const local = new Uint8Array(30 + name.length + data.length); const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0); u16(lv, 10, 0); u16(lv, 12, 0x0021);
    // En el encabezado: checksum, tamaño de datos, tamaño del nombre y extras.
    u32(lv, 14, checksum); u32(lv, 18, data.length); u32(lv, 22, data.length); u16(lv, 26, name.length); u16(lv, 28, 0);
    local.set(name, 30); local.set(data, 30 + name.length); localParts.push(local);
    // El directorio central permite al programa que abre el ZIP encontrar el archivo.
    const central = new Uint8Array(46 + name.length); const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800); u16(cv, 10, 0); u16(cv, 12, 0); u16(cv, 14, 0x0021);
    // El índice repite el checksum y guarda en qué byte comienza el encabezado local.
    u32(cv, 16, checksum); u32(cv, 20, data.length); u32(cv, 24, data.length); u16(cv, 28, name.length); u16(cv, 30, 0); u16(cv, 32, 0); u16(cv, 34, 0); u16(cv, 36, 0); u32(cv, 38, 0); u32(cv, 42, offset);
    central.set(name, 46); centralParts.push(central); offset += local.length;
  }
  // El registro final indica cuántos archivos contiene el ZIP y dónde empieza su índice.
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0); const end = new Uint8Array(22); const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0); u16(ev, 8, files.length); u16(ev, 10, files.length); u32(ev, 12, centralSize); u32(ev, 16, offset); u16(ev, 20, 0);
  return new Blob([...localParts, ...centralParts, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
// Convierte una matriz de datos a una hoja XLSX y escapa XML antes de escribir celdas.
function exportGridXlsx(rows, sheetName, filename) {
  // Los nombres de columnas siguen la convención de Excel: A, B, ..., Z, AA.
  const escapeXml = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  const columnName = (number) => { let name = ""; for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => { const ref = `${columnName(columnIndex + 1)}${rowIndex + 1}`; return typeof value === "number" && Number.isFinite(value) ? `<c r="${ref}"><v>${value}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`; }).join("")}</row>`).join("");
  // Un libro mínimo necesita tipos de archivo, relaciones, libro y una hoja.
  const xmlFiles = [
    { name: "[Content_Types].xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: "_rels/.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: "xl/worksheets/sheet1.xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>` },
  ];
  // El navegador descarga el ZIP como .xlsx y luego se libera su URL temporal.
  const url = URL.createObjectURL(zipStore(xmlFiles)); const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Exporta el presupuesto y sus partidas como una hoja Excel que abre Excel o LibreOffice.
export function exportBudgetXlsx(budget) {
  const rows = [["Presupuesto SEFEL"], ["Número", budget.id_presupuesto], ["Proyecto", budget.proyecto], ["Fecha", budget.fecha], ["Utilidad (%)", Number(budget.utilidad_pct)], [], ["Partida", "Unidad", "Cantidad", "Costo unitario", "Costo total"], ...budget.partidas.map((item) => [item.descripcion, item.unidad, Number(item.cantidad), Number(item.costo_unitario_neto), Number(item.costo_presupuestado)]), ["Total", "", "", "", Number(budget.total)]];
  exportGridXlsx(rows, "Presupuesto", `SEFEL-presupuesto-${budget.id_presupuesto}.xlsx`);
}
// Mantiene el orden y los nombres de las familias de recursos usados en fichas APU.
export const resourceTypeOrder = ["MATERIAL", "MANO_OBRA", "EQUIPO", "HERRAMIENTA"];
const resourceTypeLabels = { MATERIAL: "Materiales", MANO_OBRA: "Mano de obra", EQUIPO: "Máquinas y equipos", HERRAMIENTA: "Herramientas" };
export const resourceTypeLabel = (type) => resourceTypeLabels[type] || "Otros recursos";
// Prepara filas agrupadas por tipo y calcula subtotales desde cantidad por precio vigente.
function apuRows(apu) {
  const rows = [["ANÁLISIS DE PRECIOS UNITARIOS"], ["Partida", apu.nombre], [], ["Tipo de recurso", "Código", "Descripción", "Unidad", "Cantidad", "Precio unitario", "Subtotal"]];
  for (const type of resourceTypeOrder) {
    const items = apu.items.filter((item) => item.tipo === type);
    if (!items.length) continue;
    rows.push([resourceTypeLabel(type)]);
    for (const item of items) rows.push(["", item.codigo, item.descripcion, item.unidad, Number(item.cantidad), Number(item.precio), Number(item.cantidad) * Number(item.precio)]);
    rows.push(["", "", "Subtotal", "", "", "", items.reduce((sum, item) => sum + Number(item.cantidad) * Number(item.precio), 0)]);
  }
  rows.push([], ["COSTO DIRECTO UNITARIO", "", "", "", "", "", Number(apu.costo_unitario)]);
  return rows;
}
// Descarga una ficha Excel del análisis APU con subtotales por familia de recursos.
export function exportApuXlsx(apu) {
  exportGridXlsx(apuRows(apu), "Análisis APU", `SEFEL-APU-${apu.id_apu}.xlsx`);
}
