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

// Los alimentos distintos de una lista de comidas (por nombre), cada 100 g. Con `fotoDe` (la foto que se puede
// mostrar de una comida, o nada) cada uno lleva una foto: la de la comida con menos alimentos, donde más se ve.
export function alimentosDeComidas(comidas = [], fotoDe = () => null) {
  const vistos = new Map();
  for (const c of comidas) {
    if (c.planeada || c.tipo === "resumen" || !Array.isArray(c.alimentos)) continue;
    const foto = fotoDe(c);
    for (const a of c.alimentos) {
      const clave = normal(a?.nombre);
      if (!clave) continue;
      let item = vistos.get(clave);
      if (!item) {
        const por100 = por100De(a);
        if (!por100) continue;
        item = { nombre: String(a.nombre).trim(), ...por100 };
        vistos.set(clave, item);
      }
      if (foto && (!item.foto || c.alimentos.length < item.fotoDeTantos)) {
        item.foto = foto;
        item.fotoDeTantos = c.alimentos.length;
      }
    }
  }
  return [...vistos.values()].map(({ fotoDeTantos: _t, ...a }) => a); // eslint-disable-line no-unused-vars
}

// Lo cargado más la tabla de la app (si está en los dos, vale lo cargado).
export function unirConTabla(cargados, tabla = []) {
  const porNombre = new Map(tabla.map((a) => [normal(a.nombre), { nombre: a.nombre, ...por100De(a) }]));
  for (const a of cargados) porNombre.set(normal(a.nombre), a);
  return [...porNombre.values()];
}

// Lo que se toma o condimenta (un cortado, la leche, el vinagre): no va en los tops de comida.
const NO_ES_COMIDA = /\b(leche|cafe|cortado|capuchino|lagrima|mate|te|infusion|caldo|agua|vinagre|ralladura|edulcorante)\b/;

// Solos se usan para condimentar (pero "pollo al limón" sí es comida).
const SOLO_CONDIMENTO = new Set(["limon", "lima", "ajo", "perejil"]);

// Lo que entra en los tops: comida (no bebidas), con calorías y macros que cierran.
function sirve(a) {
  if (esBebida(a) || NO_ES_COMIDA.test(normal(a.nombre)) || SOLO_CONDIMENTO.has(normal(a.nombre)) || !(a.kcal >= 10) || a.kcal > 950) return false;
  const deMacros = a.p * 4 + a.c * 4 + a.g * 9;
  return deMacros > 0 && deMacros <= a.kcal * 1.5 + 10;
}

const entero = (x) => Math.round(x).toLocaleString("es-AR");
const unDecimal = (x) => x.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const porGramo = (m) => (a) => unDecimal(a.kcal / a[m]);
const kcalCien = (a) => entero(a.kcal);

// Cada top: qué entra, cómo se ordena (de menor a mayor) y el número que se muestra, con su unidad.
export const LISTAS = [
  { id: "kcal", grupo: "cada100", titulo: "Menos calorías", bajada: "La comida más liviana", filtro: () => true, orden: (a) => a.kcal, numero: kcalCien, unidad: "kcal cada 100 g" },
  { id: "proteinas", grupo: "cada100", titulo: "Proteínas con menos calorías", bajada: "Proteína que casi no suma calorías", filtro: (a) => a.p >= 10 && (a.p * 4) / a.kcal >= 0.4, orden: (a) => a.kcal, numero: kcalCien, unidad: "kcal cada 100 g" },
  { id: "carbos", grupo: "cada100", titulo: "Carbos con menos calorías", bajada: "Los carbos más livianos", filtro: (a) => a.c >= 10 && (a.c * 4) / a.kcal >= 0.5, orden: (a) => a.kcal, numero: kcalCien, unidad: "kcal cada 100 g" },
  { id: "grasas", grupo: "cada100", titulo: "Grasas con menos calorías", bajada: "Las grasas más livianas", filtro: (a) => a.g >= 10 && (a.g * 9) / a.kcal >= 0.5, orden: (a) => a.kcal, numero: kcalCien, unidad: "kcal cada 100 g" },
  { id: "porProteina", grupo: "ratio", titulo: "Más proteína por caloría", bajada: "Menos calorías por cada gramo de proteína", filtro: (a) => a.p >= 5, orden: (a) => a.kcal / a.p, numero: porGramo("p"), unidad: "kcal por g de proteína" },
  { id: "porCarbos", grupo: "ratio", titulo: "Más carbos por caloría", bajada: "Menos calorías por cada gramo de carbos", filtro: (a) => a.c >= 5, orden: (a) => a.kcal / a.c, numero: porGramo("c"), unidad: "kcal por g de carbos" },
  { id: "porGrasa", grupo: "ratio", titulo: "Más grasa por caloría", bajada: "Menos calorías por cada gramo de grasa", filtro: (a) => a.g >= 5, orden: (a) => a.kcal / a.g, numero: porGramo("g"), unidad: "kcal por g de grasa" },
].map((l) => ({ ...l, valor: (a) => `${l.numero(a)} ${l.grupo === "ratio" ? "kcal/g" : "kcal"}` }));

// El mismo alimento cocinado de otra forma cuenta una sola vez en cada top ("Langostinos" y "Langostinos
// cocidos", la pechuga cruda, cocida o grillada): queda el que mejor sale.
const FORMAS = /\b(cocid[oa]s?|crud[oa]s?|grillad[oa]s?|hervid[oa]s?|a la plancha|a la parrilla|al horno|al vapor|plancha)\b/g;
export const mismoAlimento = (nombre) => normal(nombre).replace(FORMAS, " ").replace(/\s+/g, " ").trim();
// Las palabras que dicen qué es (sin "de", "con", cantidades ni plurales): "Sandías frescas (100 g)" -> sandia fresca.
const RELLENO = new Set(["de", "del", "con", "sin", "al", "a", "la", "el", "en", "y", "x", "g", "gr", "porcion", "unidad", "fresca", "fresco", "natural", "congelado", "congelada", "entero", "entera", "lavado", "lavada", "media", "medio", "mitad", "rodaja", "cucharada", "taza", "feta", "puñado", "pote", "vaso"]);
const palabras = (nombre) => mismoAlimento(nombre)
  .replace(/\(.*?\)/g, " ")
  .split(/[^a-z0-9ñ]+/)
  .filter((w) => w && !/\d/.test(w) && !RELLENO.has(w))
  .map(singular)
  .map((w) => SINONIMOS[w] || w);
// En singular: uvas -> uva, camarones -> camaron, nueces -> nuez (lo corto, como "gas", queda igual).
function singular(w) {
  if (w.length <= 3) return w;
  if (/ces$/.test(w)) return w.replace(/ces$/, "z");
  if (/[aeiou][nrld]es$/.test(w)) return w.replace(/es$/, "");
  return w.replace(/s$/, "");
}
// Distintas formas de decir lo mismo (ya en singular).
const SINONIMOS = {
  yogurt: "yogur", yoghurt: "yogur",
  camaron: "crustaceo", langostino: "crustaceo", gamba: "crustaceo", crustaceo: "crustaceo",
  clara: "clara", egg: "huevo", white: "clara",
  blueberrie: "arandano", blueberry: "arandano",
};
// La familia de un alimento: su primera palabra ("Palta hass", "Media palta" y "Palta" son palta). Si la primera
// es muy general, también la segunda ("pechuga de pollo" y "pechuga de pavo" no son lo mismo).
const GENERAL = new Set(["pechuga", "queso", "salsa", "jugo", "leche", "pan", "harina", "aceite", "carne", "bife", "filet", "filete", "yogur", "arroz", "fideo", "galletita", "ensalada", "sopa", "pure", "tarta", "empanada", "milanesa", "hamburguesa", "medallon", "pizza", "torta", "helado", "barra", "barrita", "crema", "dulce", "mermelada", "jamon", "lomo", "muslo", "pata", "colita", "tapa", "cerveza", "proteina"]);
const familia = (ws) => (GENERAL.has(ws[0]) ? ws.slice(0, 2) : ws.slice(0, 1)).join(" ");
// Es el mismo si dicen lo mismo, si son de la misma familia, o si uno es el otro con algo más ("Clara de huevo" y
// "Huevo, clara") y tienen calorías parecidas (así "Huevo" y "Clara de huevo" no se juntan).
function igual(x, y) {
  if (x.clave === y.clave) return true;
  if (x.palabras.length && y.palabras.length && familia(x.palabras) === familia(y.palabras)) return true;
  const [corto, largo] = x.palabras.length <= y.palabras.length ? [x, y] : [y, x];
  if (!corto.palabras.length || !corto.palabras.every((w) => largo.palabras.includes(w))) return false;
  const [poco, mucho] = [Math.min(x.kcal, y.kcal), Math.max(x.kcal, y.kcal)];
  return mucho <= poco * 1.3 + 5;
}
const sinRepetir = (lista) => {
  const quedan = [];
  for (const a of lista) {
    const este = { clave: mismoAlimento(a.nombre), palabras: palabras(a.nombre), kcal: a.kcal };
    if (quedan.some((q) => igual(q.este, este))) continue;
    quedan.push({ a, este });
  }
  return quedan.map((q) => q.a);
};

// En "Menos calorías" las verduras se llevarían todos los puestos: van juntas en uno ("Ensalada y verduras",
// con las más livianas de ejemplo) y el resto de los puestos queda para lo demás. Papa, batata y choclo no cuentan.
const ALMIDON = /\b(papa|papas|papines|batata|choclo|pure|mandioca)\b/;
export const esVerdura = (a) => {
  const tipo = tipoDeAlimento(a);
  return tipo === "hoja" || tipo === "ensalada" || (tipo === "verdura" && !ALMIDON.test(normal(a.nombre)));
};
function juntarVerduras(lista) {
  const verduras = lista.filter(esVerdura);
  if (verduras.length < 2) return lista;
  const [mejor] = verduras;
  const junta = { ...mejor, nombre: "Ensalada y verduras", ejemplos: verduras.slice(0, 4).map((a) => a.nombre) };
  const juntas = [];
  for (const a of lista) {
    if (!esVerdura(a)) juntas.push(a);
    else if (a === mejor) juntas.push(junta);
  }
  return juntas;
}

// Cada lista con sus primeros (de menor a mayor; si empatan, por nombre), sin repetir el mismo alimento.
export function armarTops(alimentos = [], cuantos = TOP) {
  const validos = alimentos.filter(sirve);
  return LISTAS.map((l) => ({
    ...l,
    lista: (l.id === "kcal" ? juntarVerduras : (x) => x)(sinRepetir(validos
      .filter(l.filtro)
      .sort((x, y) => l.orden(x) - l.orden(y) || x.nombre.localeCompare(y.nombre, "es"))))
      .slice(0, cuantos),
  }));
}

export const macrosCortos = (a) => `${entero(a.p)} g prote · ${entero(a.c)} g carbos · ${entero(a.g)} g grasa`;

// El tipo de alimento por el nombre, para el dibujo cuando no hay foto (el orden importa: "lomo de cerdo" es cerdo).
const TIPOS_ALIMENTO = [
  ["ensalada", /\bensalada/],
  ["sopa", /\b(sopa|guiso|locro|estofado|cazuela)/],
  ["pizza", /\b(pizza|fugazz)/],
  ["hamburguesa", /\bhamburgues/],
  ["sandwich", /\b(sandwich|sanguche|tostado|lomito|pancho|wrap|tarta|empanada)/],
  ["mariscos", /\b(langostino|camaron|calamar|mejillon|marisco|pulpo)/],
  ["pescado", /\b(pescado|merluza|atun|salmon|trucha|abadejo|sardina|caballa|pejerrey|surimi|filet de|brotola|lenguado)/],
  ["pollo", /\b(pollo|pechuga|suprema|pavo|muslo|patamuslo|alita)/],
  ["huevo", /\b(huevo|clara|omelette|revuelto)/],
  ["cerdo", /\b(cerdo|bondiola|jamon|chorizo|salame|panceta|fiambre|leberwurst|bondiola|costillita|chancho)/],
  ["carne", /\b(carne|bife|lomo|nalga|peceto|cuadril|asado|vacio|entrana|matambre|milanesa|albondiga|picada|colita|osobuco|tapa de)/],
  ["lacteo", /\b(proteina en polvo|whey|leche|yogur|queso|ricota|cottage|crema|manteca|flan|postrecito|muzzarella|mozzarella)/],
  ["dulce", /\b(torta|chocotorta|brownie|budin|alfajor|galletita|cookie|helado|caramelo|chocolate|golosina|miel|dulce|azucar|mermelada|factura|medialuna|turron|bombon)/],
  ["fruto-seco", /\b(palta|aceituna|nuez|nueces|almendra|mani|castana|semilla|chia|girasol|pistacho)/],
  ["aceite", /\b(aceite|mayonesa|salsa golf|chimichurri|pesto|aderezo|ketchup|mostaza)/],
  ["legumbre", /\b(lenteja|garbanzo|poroto|hummus|soja|tofu|arveja|edamame)/],
  ["citrico", /\b(naranja|mandarina|pomelo|limon|lima)/],
  ["uva", /\b(uva|pasas)/],
  ["banana", /\bbanana/],
  ["frutilla", /\b(cereza|frutilla|frambuesa|arandano|mora)/],
  ["fruta", /\b(manzana|pera|durazno|pelon|ciruela|damasco|anana|kiwi|mango|melon|sandia|fruta|higo|datil|membrillo)/],
  ["hoja", /\b(palmito|lechuga|espinaca|acelga|rucula|repollo|brocoli|kale|verdura|zapallito|pepino|apio|radicheta|chaucha|esparrago)/],
  ["verdura", /\b(zanahoria|tomate|remolacha|zapallo|calabaza|papa|papines|batata|choclo|cebolla|morron|champinon|hongo|berenjena|coliflor|pure)/],
  ["pan", /\b(pan|tostada|croissant|bizcocho|grisin|rosca)/],
  ["cereal", /\b(arroz|fideo|pasta|avena|granola|cereal|harina|quinoa|polenta|trigo|ravioles|noquis|lasagna|canelones|sorrentinos)/],
];
export function tipoDeAlimento(a) {
  const n = normal(a.nombre);
  const hallado = TIPOS_ALIMENTO.find(([, re]) => re.test(n));
  if (hallado) return hallado[0];
  // Sin pistas en el nombre: por lo que más tiene.
  if (a.p * 4 >= a.c * 4 && a.p * 4 >= a.g * 9) return "carne";
  if (a.g * 9 >= a.c * 4) return "aceite";
  return "cereal";
}
