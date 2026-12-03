import { aFecha, fechaLocal, haceDias } from "./fechas.js";

// Las cuatro comidas del día; el recomendador reparte lo que falta entre estas.
export const TIPOS_PRINCIPALES = [
  { id: "desayuno", texto: "Desayuno" },
  { id: "almuerzo", texto: "Almuerzo" },
  { id: "merienda", texto: "Merienda" },
  { id: "cena", texto: "Cena" },
];

// Las colaciones son lo que se come entre comidas; puede haber varias por día.
export const TIPOS = [...TIPOS_PRINCIPALES, { id: "colacion", texto: "Colación", plural: "Colaciones" }];

export const TIPOS_TODOS = [{ id: "resumen", texto: "Todo el día" }, ...TIPOS];

// La fiesta no es una comida para elegir: se carga desde el modo fiesta.
const FIESTA = { id: "fiesta", texto: "Fiesta" };
export const tipoInfo = (id) => (id === "fiesta" ? FIESTA : TIPOS_TODOS.find((t) => t.id === id) || TIPOS[0]);

export const VACIO = { kcal: 0, p: 0, c: 0, g: 0 };

const macrosDe = (c) => ({ kcal: Number(c.calorias) || 0, p: Number(c.proteinas) || 0, c: Number(c.carbohidratos) || 0, g: Number(c.grasas) || 0 });
const CLAVES = ["kcal", "p", "c", "g"];
const sumar = (a, b) => Object.fromEntries(CLAVES.map((k) => [k, a[k] + b[k]]));

// Cómo combina cada persona el total del día (Apple Salud o importado) con lo cargado.
// Por defecto cuenta el mayor entre lo de Apple Salud y lo cargado en la app. Nada de lo guardado se modifica.
const MODOS = new Map();
export function configurarTotales(perfiles) {
  MODOS.clear();
  Object.values(perfiles).forEach((p) => MODOS.set(p.id, p.modo_total || "mayor"));
}

const combinar = (modo, cargado, total) => {
  if (modo === "sumar") return cargado + total;
  if (modo === "mayor") return Math.max(cargado, total);
  return total;
};

export function sumarComidas(lista) {
  const dias = new Map();
  for (const c of lista) {
    const clave = `${c.usuario_id}|${c.fecha}`;
    const dia = dias.get(clave) || { cargado: VACIO, total: VACIO, conTotal: false, usuario: c.usuario_id };
    if (c.tipo === "resumen") {
      dia.total = sumar(dia.total, macrosDe(c));
      dia.conTotal = true;
    }
    else dia.cargado = sumar(dia.cargado, macrosDe(c));
    dias.set(clave, dia);
  }
  let total = VACIO;
  for (const { cargado, total: delDia, conTotal, usuario } of dias.values()) {
    const modo = MODOS.get(usuario) || "mayor";
    total = sumar(total, conTotal ? Object.fromEntries(CLAVES.map((k) => [k, combinar(modo, cargado[k], delDia[k])])) : cargado);
  }
  return total;
}

export function macrosDeItem(item) {
  if (!item.por100) return { kcal: item.kcal || 0, p: item.p || 0, c: item.c || 0, g: item.g || 0 };
  const f = (Number(item.gramos) || 0) / 100;
  return { kcal: item.por100.kcal * f, p: item.por100.p * f, c: item.por100.c * f, g: item.por100.g * f };
}

// El postre de una comida (se carga dentro de la cena, el almuerzo...): si tiene, su nombre y sus macros.
// El postre existe solo en el almuerzo y la cena: en el desayuno, la merienda o una colación es un alimento más.
export const llevaPostre = (tipo) => tipo === "almuerzo" || tipo === "cena";

const sinMarcaPostre = ({ postre: _p, ...a }) => a; // eslint-disable-line no-unused-vars
export const sinPostre = (a) => (a?.postre ? sinMarcaPostre(a) : a);

// Los alimentos de una comida con el postre al final (lo que se suma después no queda "debajo del postre").
// Si la comida no lleva postre, se les saca la marca (por ejemplo, un yogur que antes fue postre de una cena).
export function conPostreAlFinal(alimentos = [], tipo) {
  if (!llevaPostre(tipo)) return alimentos.map(sinPostre);
  return [...alimentos.filter((a) => !a.postre), ...alimentos.filter((a) => a.postre)];
}

export function postreDe(c) {
  if (!llevaPostre(c?.tipo)) return null;
  const items = (Array.isArray(c?.alimentos) ? c.alimentos : []).filter((a) => a.postre);
  if (!c?.postre_foto && !c?.postre_nombre && !items.length) return null;
  const nombre = c.postre_nombre || items.map((a) => a.nombre).filter(Boolean).join(", ") || "";
  return { nombre, macros: items.length ? sumarItems(items) : null, foto: c.postre_foto || null };
}

// Comida y postre por separado, y el total (solo si el postre tiene sus alimentos cargados).
export function desglosePostre(c) {
  const postre = postreDe(c);
  const total = { kcal: Number(c?.calorias) || 0, p: Number(c?.proteinas) || 0, c: Number(c?.carbohidratos) || 0, g: Number(c?.grasas) || 0 };
  if (!postre?.macros || postre.macros.kcal <= 0 || postre.macros.kcal > total.kcal) return null;
  const m = postre.macros;
  return {
    total,
    comida: { kcal: total.kcal - m.kcal, p: Math.max(0, total.p - m.p), c: Math.max(0, total.c - m.c), g: Math.max(0, total.g - m.g) },
    postre: { ...m, nombre: postre.nombre },
  };
}

export function sumarItems(items) {
  return items.map(macrosDeItem).reduce((t, m) => ({ kcal: t.kcal + m.kcal, p: t.p + m.p, c: t.c + m.c, g: t.g + m.g }), VACIO);
}

// Días seguidos con al menos una comida, contando hasta hoy o ayer.
export function calcularRacha(fechas) {
  const dias = new Set(fechas);
  let dia = dias.has(fechaLocal()) ? fechaLocal() : haceDias(1);
  let racha = 0;
  while (dias.has(dia)) {
    racha += 1;
    dia = haceDias(1, aFecha(dia));
  }
  return racha;
}
