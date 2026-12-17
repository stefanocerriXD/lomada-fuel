// Un alimento armado a medida ("Ensalada de atún y arvejas"): la suma de sus ingredientes, o los macros a mano.
// También corrige lo que la IA calculó mal, en un alimento o en toda la comida.
import { macrosDeItem } from "./macros.js";
import { pesoDeReceta, totalesDeReceta } from "./recetasPropias.js";
import { sumarExtras } from "./ratio.js";
import { itemsDeFoto } from "./reconocer.js";
import { conCantidad, prepararItem } from "./unidades.js";

const normal = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const decimal = (n) => Math.round((Number(n) || 0) * 10) / 10;
const PORCION = "porción";

// Lo que se conserva de un alimento al corregirlo: lo demás (marca, código, receta, fuente) era del que estaba mal.
const delAnterior = (item) => ({ ...(item?.id ? { id: item.id } : {}), ...(item?.postre ? { postre: true } : {}), ...(item?.salud_id ? { salud_id: item.salud_id } : {}) });

// Los ingredientes viajan dentro del alimento (livianos) para poder corregirlo después.
const ingredienteLiviano = (i) => {
  const m = macrosDeItem(i);
  return i.por100
    ? { nombre: i.nombre, ...(i.marca ? { marca: i.marca } : {}), ...(i.fuente ? { fuente: i.fuente } : {}), gramos: i.gramos, por100: i.por100 }
    : { nombre: i.nombre, ...m };
};

export function conIngredientes({ nombre, ingredientes, item = null, conIA = false }) {
  const peso = pesoDeReceta({ ingredientes, porciones: 1 });
  const total = totalesDeReceta(ingredientes);
  const valores = { kcal: total.kcal, p: total.p, c: total.c, g: total.g, ...sumarExtras(ingredientes) };
  const por100 = Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, decimal((v * 100) / peso)]));
  // Si ya era un alimento armado y se cargaron 2 porciones, siguen siendo 2.
  const cantidad = item?.ingredientes && item.unidad?.nombre === PORCION ? item.cantidad : 1;
  return {
    ...prepararItem({ nombre, marca: "", fuente: "manual", por100, unidad: { nombre: PORCION, g: decimal(peso) }, cantidad }),
    ...(conIA ? { ia: "armado" } : {}),
    ingredientes: ingredientes.map(ingredienteLiviano),
    ...delAnterior(item),
  };
}

// Macros a mano: son los de la porción que se comió, que pesa `peso` gramos (si no se sabe, va sin peso).
export function conMacros({ nombre, valores, peso, item = null }) {
  const v = Object.fromEntries(["kcal", "p", "c", "g"].map((k) => [k, Math.max(0, Number(valores[k]) || 0)]));
  if (item?.porPorcion || (item?.por100 && peso > 0 && Math.abs(peso - item.gramos) < 0.5)) {
    const por100 = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decimal((x * 100) / item.gramos)]));
    return { nombre, marca: "", fuente: "manual", por100, unidad: item.unidad, cantidad: item.cantidad, gramos: item.gramos, ...(item.porPorcion ? { porPorcion: true } : {}), ...delAnterior(item) };
  }
  if (peso > 0) {
    const por100 = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decimal((x * 100) / peso)]));
    return { ...prepararItem({ nombre, marca: "", fuente: "manual", por100, gramos: peso }), ...delAnterior(item) };
  }
  return { nombre, fuente: "manual", ...(item?.medida ? { medida: item.medida } : {}), ...v, ...delAnterior(item) };
}

// Es otro de la lista ("no es pollo, es merluza"): entra ese, con los gramos que ya tenía.
export function cambiarPor(item, alimento) {
  const { cantidad: _c, unidad: _u, gramos: _g, id: _i, postre: _p, salud_id: _s, ...limpio } = alimento; // eslint-disable-line no-unused-vars
  const conPeso = item?.por100 && !item.porPorcion && item.gramos > 0;
  return { ...prepararItem(conPeso ? { ...limpio, gramos: item.gramos } : limpio), ...delAnterior(item) };
}

// Solo lo que tiene gramos se le puede pasar a la IA para corregir; lo demás (importado sin peso) no se toca.
export const corregible = (i) => Boolean(i.por100 && !i.porPorcion && !i.salud_id);

// La IA devuelve la comida corregida entera: lo que no cambió queda tal cual estaba (con su medida y sus ingredientes).
export function aplicarCorreccion(items, alimentosIA, propios = []) {
  const libres = items.filter(corregible);
  const corregidos = alimentosIA.map((a) => {
    const n = libres.findIndex((i) => normal(i.nombre) === normal(a.nombre));
    if (n < 0) return itemsDeFoto([a], propios, "correccion")[0];
    const [previo] = libres.splice(n, 1);
    if (Math.abs(previo.gramos - a.gramos) < 1.5) return previo;
    return conCantidad(previo, a.gramos / previo.unidad.g);
  });
  return [...items.filter((i) => !corregible(i)), ...corregidos];
}
