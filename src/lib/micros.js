// Micronutrientes de lo que comiste. La fibra, el azúcar y las saturadas salen del producto cuando se conocen;
// el resto lo estima la IA una sola vez por alimento y queda guardado en el celu (no pasa por la base).
import { estimarMicros } from "./api.js";
import { extrasDeItem } from "./ratio.js";

const CLAVE = "lomada-micros";
const TOPE = 800;
const POR_PEDIDO = 20; // Igual que MAXIMO_MICROS en api/reconocer.js.

// Referencia diaria general para un adulto (valores de las etiquetas en Argentina; sodio y potasio, OMS).
// tope: conviene no pasarlo; sin tope: conviene llegar.
export const MICROS = [
  { id: "fibra", nombre: "Fibra", unidad: "g", ref: 25 },
  { id: "azucares", nombre: "Azúcares totales", unidad: "g", ref: null },
  { id: "saturadas", nombre: "Grasas saturadas", unidad: "g", ref: 22, tope: true },
  { id: "sodio", nombre: "Sodio", unidad: "mg", ref: 2000, tope: true },
  { id: "potasio", nombre: "Potasio", unidad: "mg", ref: 3510 },
  { id: "calcio", nombre: "Calcio", unidad: "mg", ref: 1000 },
  { id: "hierro", nombre: "Hierro", unidad: "mg", ref: 14 },
  { id: "magnesio", nombre: "Magnesio", unidad: "mg", ref: 260 },
  { id: "zinc", nombre: "Zinc", unidad: "mg", ref: 7 },
  { id: "vitamina_a", nombre: "Vitamina A", unidad: "µg", ref: 600 },
  { id: "vitamina_c", nombre: "Vitamina C", unidad: "mg", ref: 45 },
  { id: "vitamina_d", nombre: "Vitamina D", unidad: "µg", ref: 5 },
  { id: "vitamina_b12", nombre: "Vitamina B12", unidad: "µg", ref: 2.4 },
  { id: "folato", nombre: "Folato", unidad: "µg", ref: 400 },
];
const DEL_PRODUCTO = { fibra: "fib", azucares: "azt", saturadas: "sat" };

const normal = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const nombreCompleto = (a) => [a.nombre, a.fuente === "receta" ? "" : a.marca].filter(Boolean).join(" ").slice(0, 80);
export const claveMicro = (a) => normal(nombreCompleto(a));

export function leerMicros() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) || "{}") || {};
  } catch {
    return {};
  }
}

function guardar(tabla) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(Object.fromEntries(Object.entries(tabla).slice(-TOPE))));
  } catch {
    // Sin lugar: se vuelven a pedir la próxima vez.
  }
}

// Sin gramos (importado sin peso, "1 porción") no se puede saber cuánto trae.
const conPeso = (a) => Boolean(a?.por100 && !a.porPorcion && Number(a.gramos) > 0);

// Un alimento armado se mide por sus ingredientes, en la proporción de lo que se comió.
export function desarmar(a) {
  if (!conPeso(a)) return [];
  const partes = (a.ingredientes || []).filter(conPeso);
  if (!partes.length || partes.length !== a.ingredientes.length) return [a];
  const peso = partes.reduce((t, i) => t + Number(i.gramos), 0);
  return partes.map((i) => ({ ...i, gramos: (i.gramos * a.gramos) / peso }));
}

// Los alimentos que todavía no tienen sus micronutrientes guardados, sin repetir.
export function faltanMicros(alimentos, tabla) {
  const vistos = new Map();
  for (const a of alimentos.flatMap(desarmar)) {
    const clave = claveMicro(a);
    if (clave && !tabla[clave] && !vistos.has(clave)) vistos.set(clave, nombreCompleto(a));
  }
  return [...vistos].map(([clave, nombre]) => ({ clave, nombre }));
}

// De a tandas. Si una falla, lo que ya llegó queda guardado y el error sube para avisar.
export async function buscarMicros(faltan, onAvance = () => {}) {
  let tabla = leerMicros();
  for (let i = 0; i < faltan.length; i += POR_PEDIDO) {
    const tanda = faltan.slice(i, i + POR_PEDIDO);
    const filas = await estimarMicros(tanda.map((f) => f.nombre));
    // Lo que la IA no entendió queda marcado vacío, para no pedirlo siempre.
    tabla = { ...tabla, ...Object.fromEntries(tanda.map((f, n) => [f.clave, filas[n] || { nada: true }])) };
    guardar(tabla);
    onAvance(tabla, Math.min(i + POR_PEDIDO, faltan.length));
  }
  return tabla;
}

// Lo que trae un alimento en lo que se comió. null: no se sabe.
export function microsDe(alimento, tabla) {
  const partes = desarmar(alimento);
  const suma = {};
  for (const a of partes) {
    const fila = tabla[claveMicro(a)];
    const propios = extrasDeItem(a);
    for (const { id } of MICROS) {
      const v = propios[DEL_PRODUCTO[id]] ?? (fila?.[id] != null ? (fila[id] * a.gramos) / 100 : null);
      if (v != null) suma[id] = (suma[id] || 0) + v;
    }
  }
  if (!Object.keys(suma).length) return null;
  return { valores: suma, completo: partes.every((a) => tabla[claveMicro(a)] && !tabla[claveMicro(a)].nada) };
}

export function sumarMicros(listas) {
  const total = {};
  for (const l of listas) for (const [k, v] of Object.entries(l || {})) total[k] = (total[k] || 0) + v;
  return total;
}

export function textoMicro(v, unidad) {
  if (v == null) return "-";
  return `${v.toLocaleString("es-AR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${unidad}`;
}
