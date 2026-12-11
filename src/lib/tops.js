// Los tops de alimentos, todo cada 100 g: los de menos calorías, las proteínas, carbos y grasas con menos
// calorías, y los que más proteína, carbos o grasa dan por caloría (en kcal por gramo, como el ratio).
// Sale de lo que ya está cargado en la app (no trae nada nuevo de la base) y de la tabla de la app.
import { macrosDeItem } from "./macros.js";
import { esBebida } from "./ratio.js";

export const TOP = 10;

const normal = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const numero = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

// Calorías y macros cada 100 g de un alimento cargado: los suyos, o lo que comió dividido por los gramos.
function por100De(a) {
  if (a.por100 && Number.isFinite(Number(a.por100.kcal))) {
    return { kcal: numero(a.por100.kcal), p: numero(a.por100.p), c: numero(a.por100.c), g: numero(a.por100.g) };
  }
  const gramos = Number(a.gramos);
  if (!(gramos > 0)) return null;
  const m = macrosDeItem(a);
  const f = 100 / gramos;
  return { kcal: m.kcal * f, p: m.p * f, c: m.c * f, g: m.g * f };
}

// Los alimentos distintos de una lista de comidas (por nombre), cada 100 g.
export function alimentosDeComidas(comidas = []) {
  const vistos = new Map();
  for (const c of comidas) {
    if (c.planeada || c.tipo === "resumen" || !Array.isArray(c.alimentos)) continue;
    for (const a of c.alimentos) {
      const clave = normal(a?.nombre);
      if (!clave || vistos.has(clave)) continue;
      const por100 = por100De(a);
      if (por100) vistos.set(clave, { nombre: String(a.nombre).trim(), ...por100 });
    }
  }
  return [...vistos.values()];
}

// Lo cargado más la tabla de la app (si está en los dos, vale lo cargado).
export function unirConTabla(cargados, tabla = []) {
  const porNombre = new Map(tabla.map((a) => [normal(a.nombre), { nombre: a.nombre, ...por100De(a) }]));
  for (const a of cargados) porNombre.set(normal(a.nombre), a);
  return [...porNombre.values()];
}

// Lo que se toma o condimenta (un cortado, la leche, el vinagre): no va en los tops de comida.
const NO_ES_COMIDA = /\b(leche|cafe|cortado|capuchino|lagrima|mate|te|infusion|caldo|agua|vinagre|ralladura|edulcorante)\b/;

// Lo que entra en los tops: comida (no bebidas), con calorías y macros que cierran.
function sirve(a) {
  if (esBebida(a) || NO_ES_COMIDA.test(normal(a.nombre)) || !(a.kcal >= 10) || a.kcal > 950) return false;
  const deMacros = a.p * 4 + a.c * 4 + a.g * 9;
  return deMacros > 0 && deMacros <= a.kcal * 1.5 + 10;
}

const entero = (x) => Math.round(x).toLocaleString("es-AR");
const unDecimal = (x) => x.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kcal100 = (a) => `${entero(a.kcal)} kcal`;

export const LISTAS = [
  { id: "kcal", grupo: "cada100", titulo: "Menos calorías", filtro: () => true, orden: (a) => a.kcal, valor: kcal100 },
  { id: "proteinas", grupo: "cada100", titulo: "Proteínas con menos calorías", filtro: (a) => a.p >= 10 && (a.p * 4) / a.kcal >= 0.4, orden: (a) => a.kcal, valor: kcal100 },
  { id: "carbos", grupo: "cada100", titulo: "Carbos con menos calorías", filtro: (a) => a.c >= 10 && (a.c * 4) / a.kcal >= 0.5, orden: (a) => a.kcal, valor: kcal100 },
  { id: "grasas", grupo: "cada100", titulo: "Grasas con menos calorías", filtro: (a) => a.g >= 10 && (a.g * 9) / a.kcal >= 0.5, orden: (a) => a.kcal, valor: kcal100 },
  { id: "porProteina", grupo: "ratio", titulo: "Más proteína por caloría", filtro: (a) => a.p >= 5, orden: (a) => a.kcal / a.p, valor: (a) => `${unDecimal(a.kcal / a.p)} kcal/g` },
  { id: "porCarbos", grupo: "ratio", titulo: "Más carbos por caloría", filtro: (a) => a.c >= 5, orden: (a) => a.kcal / a.c, valor: (a) => `${unDecimal(a.kcal / a.c)} kcal/g` },
  { id: "porGrasa", grupo: "ratio", titulo: "Más grasa por caloría", filtro: (a) => a.g >= 5, orden: (a) => a.kcal / a.g, valor: (a) => `${unDecimal(a.kcal / a.g)} kcal/g` },
];

// Cada lista con sus primeros (de menor a mayor; si empatan, por nombre).
export function armarTops(alimentos = [], cuantos = TOP) {
  const validos = alimentos.filter(sirve);
  return LISTAS.map((l) => ({
    ...l,
    lista: validos
      .filter(l.filtro)
      .sort((x, y) => l.orden(x) - l.orden(y) || x.nombre.localeCompare(y.nombre, "es"))
      .slice(0, cuantos),
  }));
}

export const macrosCortos = (a) => `${entero(a.p)} g prote · ${entero(a.c)} g carbos · ${entero(a.g)} g grasa`;
