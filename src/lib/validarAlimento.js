// Controles físicos de un alimento. Solo avisan: nunca cambian los datos (ni los de una etiqueta oficial).
// Se usan al exportar y en Ajustes > Revisar mis alimentos.
import { buscarTipicos } from "../data/alimentos-ar.js";

const normal = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const NUTRIENTES = ["p", "c", "g", "fib", "az", "azt", "sat", "alcohol"];
const NOMBRES = { p: "proteínas", c: "carbohidratos", g: "grasas", fib: "fibra", az: "azúcares", azt: "azúcares", sat: "grasas saturadas", alcohol: "alcohol" };

// Los valores cada 100 g (o cada porción, si no se sabe cuánto pesa) de un alimento cargado.
export function valoresDe(item) {
  if (!item) return null;
  if (item.por100) {
    const v = Object.fromEntries(Object.entries(item.por100).map(([k, x]) => [k, Number(x) || 0]));
    return { valores: v, base: item.porPorcion ? "porción" : "100 g" };
  }
  const gramos = Number(item.gramos) || 0;
  const v = { kcal: Number(item.kcal) || 0, p: Number(item.p) || 0, c: Number(item.c) || 0, g: Number(item.g) || 0, alcohol: Number(item.alcohol) || 0 };
  if (gramos > 0) return { valores: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, (x / gramos) * 100])), base: "100 g" };
  return { valores: v, base: "porción" };
}

// Qué tipo de alimento es, para saber qué valores son raros. Solo lo que se reconoce con seguridad por el nombre.
const CATEGORIAS = [
  {
    id: "carne",
    nombre: "una carne o un pescado",
    re: /\b(cuadril|bife|ojo de bife|lomo|nalga|peceto|vacio|entrana|matambre|colita|tapa de asado|asado|carne vacuna|carne picada|pollo|pechuga|muslo|suprema|cerdo|bondiola|solomillo|merluza|salmon|atun|trucha|abadejo|pescado|langostino)\b/,
    no: /milanesa|empanad|rebozad|hamburguesa|salchicha|pancho|nugget|sandwich|sanguche|wrap|taco|burrito|fajita|tarta|pastel|pizza|ensalada|wok|guiso|estofado|salsa|caldo|sopa|pure|fideo|arroz|relleno|con /,
    revisar: (v) => (v.p < 12 ? "poca proteína para una carne o un pescado (menos de 12 g cada 100 g)" : v.c > 8 ? "demasiados carbos para una carne sola" : null),
  },
  {
    id: "papa",
    nombre: "papa o batata",
    re: /\b(papa|papas|papines|batata)\b/,
    no: /frita|chips|snack|pure con|gratin|tortilla|pastel|noqui|ñoqui|rellena|dulce|con /,
    revisar: (v) => (v.p < 1 ? "muy poca proteína para papa (tiene unos 2 g cada 100 g)" : v.c < 12 ? "pocos carbos para papa" : v.g > 6 ? "mucha grasa para papa sin freír" : null),
  },
  {
    id: "pan",
    nombre: "pan",
    re: /\b(pan|flauta|baguette|mignon|pan frances|felipe|miga)\b/,
    no: /rallado|pancho|panqueque|pancake|budin|dulce|brioche|lactal con|sandwich|sanguche|hamburguesa|tostado|con /,
    revisar: (v) => (v.c < 35 ? "pocos carbos para pan (suele tener 45 a 55 g cada 100 g)" : v.g > 10 ? "mucha grasa para pan común" : null),
  },
  {
    id: "verdura",
    nombre: "verdura",
    re: /\b(verdura|verduras|lechuga|tomate|zapallito|zapallo|brocoli|espinaca|acelga|zanahoria|morron|berenjena|repollo|coliflor|pepino|rucula|cebolla|chaucha|apio|remolacha|hongos|champinones)\b/,
    no: /tarta|empanad|canelon|pastel|pizza|frita|rebozad|milanesa|tortilla|budin|souffle|crema|sopa crema|con queso|gratinad/,
    revisar: (v) => (v.c < 1.5 && v.kcal > 15 ? "casi sin carbos para una verdura" : v.kcal > 150 ? "demasiadas calorías para verdura" : null),
  },
  {
    id: "fruta",
    nombre: "fruta",
    re: /\b(arandanos?|frutillas?|manzana|banana|naranja|mandarina|pera|durazno|kiwi|uvas?|sandia|melon|ciruela|cerezas?|frambuesas?|ananá|anana|mango|pomelo)\b/,
    no: /seca|secas|deshidrat|pasa|pasas|mermelada|jugo|licuado|yogur|helado|tarta|torta|crumble|en almibar|con /,
    revisar: (v) => (v.kcal > 120 ? "demasiadas calorías para fruta fresca" : v.kcal < 20 ? "muy pocas calorías para fruta" : v.p > 3 ? "demasiada proteína para fruta" : null),
  },
  {
    id: "galletita",
    nombre: "galletitas o snacks secos",
    re: /\b(galletitas?|galletas?|crackers?|figacitas?|tostadas?|grisines|bizcochitos?|criollitas?|marineras?|tostaditas?)\b/,
    no: /de arroz|arroz inflado|con /,
    revisar: (v) => (v.kcal < 300 ? "pocas calorías para galletitas: puede ser el valor de una porción tomado como 100 g" : null),
  },
  {
    id: "aceite",
    nombre: "aceite",
    re: /^aceite\b/,
    no: /spray|aerosol/,
    revisar: (v) => (v.g < 90 ? "poca grasa para aceite (es casi todo grasa)" : null),
  },
];

export const categoriaDe = (nombre) => {
  const n = normal(nombre);
  return CATEGORIAS.find((cat) => cat.re.test(n) && !cat.no.test(n)) || null;
};

// Los problemas de un alimento: cada uno con un id, un texto y si es grave (físicamente imposible) o solo raro.
export function problemasDe(item) {
  const r = valoresDe(item);
  if (!r) return [];
  const v = r.valores;
  const porPeso = r.base === "100 g";
  const lista = [];
  const agregar = (id, texto, grave = false) => lista.push({ id, texto, grave });

  const negativos = ["kcal", ...NUTRIENTES].filter((k) => v[k] < 0);
  if (negativos.length) agregar("negativo", `valores negativos (${negativos.map((k) => NOMBRES[k] || "calorías").join(", ")})`, true);

  if (porPeso) {
    const pasados = NUTRIENTES.filter((k) => v[k] > 100.5);
    if (pasados.length) agregar("mas100", `${pasados.map((k) => NOMBRES[k]).join(", ")} por encima de 100 g cada 100 g`, true);
    // La fibra no se suma: en las etiquetas argentinas va aparte, pero en otras tablas ya está dentro de los carbos.
    const peso = (v.p || 0) + (v.c || 0) + (v.g || 0) + (v.alcohol || 0);
    if (!pasados.length && peso > 103) agregar("peso", `los macros pesan más que el alimento (${Math.round(peso)} g cada 100 g)`, true);
    if (v.kcal > 902) agregar("kcal", "más de 900 kcal cada 100 g (ni el aceite llega)", true);
  }

  const deMacros = (v.p || 0) * 4 + (v.c || 0) * 4 + (v.g || 0) * 9 + (v.alcohol || 0) * 7;
  if (v.kcal >= 20 && deMacros === 0) agregar("solo-kcal", "tiene calorías pero no tiene cargados los macros que las explican", true);
  else if (v.kcal >= 40) {
    const dif = v.kcal - deMacros;
    // Margen: redondeos de la etiqueta y la fibra (2 kcal por gramo en algunas tablas, 0 en otras).
    // La lista propia ya está revisada: ahí la diferencia es la fibra o lo que no se digiere (cacao, levadura).
    const margenFibra = (v.fib || 0) * 4 + 10;
    if (item.fuente !== "tipico" && Math.abs(dif) > Math.max(20, v.kcal * 0.12) && Math.abs(dif) > margenFibra) {
      agregar("atwater", dif > 0
        ? `las calorías (${Math.round(v.kcal)}) son más de lo que explican sus macros (${Math.round(deMacros)}): puede faltar grasa o alcohol`
        : `sus macros explican ${Math.round(deMacros)} kcal pero tiene ${Math.round(v.kcal)}`);
    }
  } else if (v.kcal < 5 && deMacros > 30) agregar("sin-kcal", "tiene macros pero casi no tiene calorías", true);

  if (porPeso) {
    const cat = categoriaDe(item.nombre);
    const raro = cat?.revisar(v);
    if (raro) agregar("atipico", raro);
  }
  return lista;
}

// El valor de referencia de la lista propia para comparar, con qué tan seguro es que sea el mismo alimento.
export function propuestaPara(item) {
  const nombre = normal(item?.nombre).replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  if (!nombre) return null;
  // "Papa hervida sin cáscara" no está entera en la lista: se prueba sacando palabras del final ("Papa hervida").
  const todas = nombre.split(" ");
  let base = null;
  let usadas = todas.length;
  for (; usadas > 0 && !base; usadas -= 1) base = buscarTipicos(todas.slice(0, usadas).join(" "))[0] || null;
  usadas += 1;
  if (!base?.por100) return null;
  const nb = normal(base.nombre);
  const palabras = (t) => t.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const propias = palabras(nombre);
  const deLaBase = palabras(nb);
  const comunes = deLaBase.filter((w) => propias.some((p) => p.startsWith(w) || w.startsWith(p)));
  let confianza = nb === nombre ? "alta" : comunes.length === deLaBase.length ? "alta" : comunes.length ? "media" : "baja";
  // Con una sola palabra encontrada de un nombre largo ("Verduras" de "Verduras mixtas"), es solo parecido.
  if (confianza === "alta" && usadas === 1 && todas.length > 1) confianza = "media";
  // Si la marca es otra cosa que la lista genérica, el valor de la etiqueta manda: la propuesta queda como referencia.
  if (item.marca && confianza === "alta") confianza = "media";
  if (confianza === "baja") return null;
  return {
    nombre: base.nombre,
    estado: base.estado || null,
    por100: { kcal: base.por100.kcal, p: base.por100.p, c: base.por100.c, g: base.por100.g },
    fuente: "lista de referencia de la app (tablas argentinas y USDA)",
    confianza,
  };
}

// Mismo alimento con valores muy distintos según el registro (por ejemplo, arándanos con 33 y 57 kcal).
export const claveAlimento = (a) => `${normal(a.nombre).replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim()}|${normal(a.marca)}`;

// Problemas y propuesta juntos. Si el alimento es seguro el de la lista y sus calorías están muy lejos, también avisa.
export function revisar(item) {
  const problemas = problemasDe(item);
  const propuesta = propuestaPara(item);
  const r = valoresDe(item);
  if (propuesta?.confianza === "alta" && r?.base === "100 g" && propuesta.por100.kcal > 0) {
    const dif = Math.abs(r.valores.kcal - propuesta.por100.kcal) / propuesta.por100.kcal;
    if (dif > 0.3) problemas.push({ id: "referencia", texto: `${Math.round(r.valores.kcal)} kcal cada 100 g, muy lejos de las ${Math.round(propuesta.por100.kcal)} de referencia`, grave: false });
  }
  return { problemas, propuesta };
}

export function hayProblemasGraves(item) {
  return problemasDe(item).some((p) => p.grave);
}
