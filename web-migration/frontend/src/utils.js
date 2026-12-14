// Opciones compartidas por los formularios y comunicación con la API.
export const unitOptions = {
  MATERIAL: ["m3", "m2", "kg", "g", "l", "saco", "bolsa", "un"],
  MANO_OBRA: ["hora", "jornada", "día", "mes", "un"],
  EQUIPO: ["hora", "día", "mes", "un"],
  HERRAMIENTA: ["un", "día", "mes", "set"],
};

export const apuUnitOptions = [
  "un", "m", "m2", "m3", "cm", "mm", "kg", "g", "t", "l", "ml",
  "hora", "jornada", "día", "mes", "saco", "bolsa", "set",
];

export const defaultUnit = (type) => unitOptions[type]?.[0] || "un";

export function formatRutInput(value) {
  const raw = value.replace(/[^0-9kK]/g, "").toUpperCase().slice(0, 9);
  if (raw.length < 2) return raw;
  const body = raw.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${body}-${raw.slice(-1)}`;
}

export async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}
