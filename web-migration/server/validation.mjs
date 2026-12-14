// Validaci?n de datos recibidos por la API.
export async function jsonBody(req) {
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
export function textField(value, label, max, { required = true } = {}) {
  if (value == null && !required) return "";
  if (typeof value !== "string") throw Object.assign(new Error(`${label} no es válido.`), { status: 400 });
  const text = value.trim();
  if ((required && !text) || text.length > max || /[\u0000-\u001f\u007f]/.test(text)) {
    throw Object.assign(new Error(`${label} es obligatorio y admite hasta ${max} caracteres.`), { status: 400 });
  }
  return text;
}
// Convierte y limita números antes de enviarlos a consultas y cálculos monetarios.
export function numericField(value, label, { min = 0, max = 99999999999999.99, scale = 4, allowZero = true } = {}) {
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
export function positiveId(value, label = "Identificador") {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw Object.assign(new Error(`${label} no es válido.`), { status: 400 });
  }
  return Number(raw);
}
export function idList(value, label) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) {
    throw Object.assign(new Error(`Selecciona entre 1 y 100 ${label.toLowerCase()}.`), { status: 400 });
  }
  return [...new Set(value.map((item) => positiveId(item, label)))];
}
// Calcula el dígito verificador chileno con módulo 11.
export function isValidRut(value) {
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
export function validDate(value, label = "Fecha") {
  const text = textField(value, label, 10);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00.000Z`) : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw Object.assign(new Error(`${label} no es válida.`), { status: 400 });
  }
  return text;
}
