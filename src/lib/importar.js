// Entiende resúmenes de otras apps: texto copiado, CSV o lo que se lee de una captura.
import { buscarTipicos } from "../data/alimentos-ar.js";

const ETIQUETAS = {
  kcal: /calor[ií]as?|calories?|energ[ií]a|energy|kcal|\bcal\b|ingeridas|consumidas|consumed/i,
  p: /prote[ií]nas?|proteins?|\bprot\b/i,
  c: /carbohidratos?|hidratos?|carbohydrates?|carbs?|carbos?/i,
  g: /grasas?|l[ií]pidos|\bfats?\b/i,
};

// El reconocimiento de capturas suele pegar los valores: "P20C50F15".
const LETRAS = { p: /(?:^|[^\p{L}])P\s*[:=]?\s*(\d+(?:[.,]\d+)?)/u, c: /(?:^|[^\p{L}])C\s*[:=]?\s*(\d+(?:[.,]\d+)?)/u, g: /(?:^|[^\p{L}])[GF]\s*[:=]?\s*(\d+(?:[.,]\d+)?)/u };

const COMIDAS = [
  ["desayuno", /^\W*(desayuno|breakfast)\b/i],
  ["almuerzo", /^\W*(almuerzo|comida|lunch)\b/i],
  ["merienda", /^\W*(merienda)\b/i],
  ["cena", /^\W*(cena|dinner)\b/i],
  ["colacion", /^\W*(colaci[oó]n(es)?|snacks?|tentempi[eé]s?|aperitivos?|refrigerios?)\b/i],
];

// "Almuerzo 640 kcal" es el título de la comida; "Snacks de arroz" o "Comida china" son alimentos.
const PALABRAS_DE_TITULO = /^(k?cal|calor[ií]as?|calories|kcal|editar|edit|agregar|a[nñ]adir|add|total|g|[pcgf])$/i;
export function tipoDeTitulo(linea) {
  const hallado = COMIDAS.find(([, re]) => re.test(linea));
  if (!hallado) return null;
  const resto = linea.replace(hallado[1], " ").match(/\p{L}+/gu) || [];
  return resto.every((p) => PALABRAS_DE_TITULO.test(p)) ? hallado[0] : null;
}

// Líneas que hablan de metas o de lo que queda, no de lo comido.
const IGNORAR = /restantes?|remaining|left\b|faltan?|objetivo|\bmeta\b|\bgoal\b|quemad|burned|exercise|ejercicio/i;

const NUMERO = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

export function leerNumero(texto) {
  const limpio = String(texto).trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(limpio)) return Number(limpio.replace(/[.,]/g, ""));
  return Number(limpio.replace(",", "."));
}

function numerosDe(linea) {
  return [...linea.matchAll(NUMERO)].map((m) => ({ valor: leerNumero(m[0]), posicion: m.index }));
}

function valorDeEtiqueta(lineas, clave) {
  const etiqueta = ETIQUETAS[clave];
  for (let i = 0; i < lineas.length; i += 1) {
    const linea = lineas[i];
    const hallada = linea.match(etiqueta);
    if (!hallada || IGNORAR.test(linea)) continue;

    const numeros = numerosDe(linea);
    // "Proteínas 120 g" es lo más común, pero también aparece "120 g Proteínas".
    // Con "420 kcal P 20", el 20 ya es de otra etiqueta: hay letras en el medio.
    const finEtiqueta = hallada.index + hallada[0].length;
    const despues = numeros.find((n) => n.posicion >= finEtiqueta);
    const antes = numeros.filter((n) => n.posicion < hallada.index).pop();
    const seguido = despues && !/\p{L}/u.test(linea.slice(finEtiqueta, despues.posicion));
    let valor = seguido ? despues.valor : (antes?.valor ?? despues?.valor);

    // En las capturas la etiqueta suele ir arriba del número.
    if (valor === undefined && lineas[i + 1] && !IGNORAR.test(lineas[i + 1])) {
      const siguiente = numerosDe(lineas[i + 1]);
      if (siguiente.length && !Object.values(ETIQUETAS).some((e) => e.test(lineas[i + 1]))) valor = siguiente[0].valor;
    }
    if (valor !== undefined) return valor;
  }
  return null;
}

function valorDeLetra(lineas, clave) {
  for (const linea of lineas) {
    if (IGNORAR.test(linea)) continue;
    const m = linea.match(LETRAS[clave]);
    if (m) return leerNumero(m[1]);
  }
  return null;
}

function leerMacros(lineas) {
  const v = {};
  for (const k of ["kcal", "p", "c", "g"]) v[k] = valorDeEtiqueta(lineas, k) ?? (k === "kcal" ? null : valorDeLetra(lineas, k));
  return v;
}

// Los macros no pueden aportar más calorías que las que tiene la comida: "C 71g" leído como "C713".
// Si un macro es imposible, se prueba sin el último dígito (la "g" mal leída) o con la coma perdida;
// si sigue sin cerrar, se deja en lo que queda de calorías.
const KCAL_POR_GRAMO = { p: 4, c: 4, g: 9 };
const kcalDeMacros = (v) => (v.p || 0) * 4 + (v.c || 0) * 4 + (v.g || 0) * 9;
const margen = (kcal) => Math.max(25, kcal * 0.25);
export function macrosPosibles(v, kcal = v.kcal) {
  if (!(kcal >= 20)) return v;
  const r = { ...v };
  for (let vuelta = 0; vuelta < 3 && kcalDeMacros(r) > kcal + margen(kcal); vuelta += 1) {
    const peor = ["p", "c", "g"].sort((a, b) => (r[b] || 0) * KCAL_POR_GRAMO[b] - (r[a] || 0) * KCAL_POR_GRAMO[a])[0];
    const valor = r[peor] || 0;
    const libre = Math.max(0, (kcal - kcalDeMacros({ ...r, [peor]: 0 })) / KCAL_POR_GRAMO[peor]);
    const candidatos = [Math.floor(valor / 10), valor / 10].filter((x) => x * KCAL_POR_GRAMO[peor] <= libre * KCAL_POR_GRAMO[peor] + margen(kcal));
    const elegido = candidatos.sort((a, b) => Math.abs(a - libre) - Math.abs(b - libre))[0];
    r[peor] = Math.round((elegido ?? libre) * 10) / 10;
  }
  return r;
}

function completar(entrada) {
  const v = macrosPosibles(entrada);
  const p = v.p ?? 0;
  const c = v.c ?? 0;
  const g = v.g ?? 0;
  const estimadas = p * 4 + c * 4 + g * 9;
  const kcal = v.kcal && v.kcal >= 20 ? v.kcal : estimadas;
  return { kcal: Math.round(kcal), p: Math.round(p * 10) / 10, c: Math.round(c * 10) / 10, g: Math.round(g * 10) / 10 };
}

const tieneDatos = (v) => Boolean((v.kcal && v.kcal >= 20) || v.p || v.c || v.g);

function dividirCSV(linea) {
  const celdas = [];
  let actual = "";
  let comillas = false;
  for (const ch of linea) {
    if (ch === '"') comillas = !comillas;
    else if ((ch === "," || ch === ";" || ch === "\t") && !comillas) {
      celdas.push(actual.trim());
      actual = "";
    } else actual += ch;
  }
  celdas.push(actual.trim());
  return celdas;
}

function leerCSV(lineas) {
  const titulos = dividirCSV(lineas[0]).map((t) => t.toLowerCase());
  const indice = (re) => titulos.findIndex((t) => re.test(t));
  const col = { kcal: indice(/energy|kcal|calor/), p: indice(/protein/), c: indice(/^carbs|carbohydrate|hidratos/), g: indice(/^fat|grasa|lipid/), grupo: indice(/group|grupo|meal|comida/), dia: indice(/^day$|^date$|fecha|^dia$/), nombre: indice(/food name|alimento|^food$|^nombre$/), cantidad: indice(/amount|cantidad/) };
  if (col.kcal < 0 || titulos.length < 3) return null;

  const filas = lineas.slice(1).map(dividirCSV).filter((f) => f.length >= titulos.length - 1);
  if (!filas.length) return null;
  const ultimoDia = col.dia >= 0 ? filas.map((f) => f[col.dia]).filter(Boolean).sort().pop() : null;
  const delDia = ultimoDia ? filas.filter((f) => f[col.dia] === ultimoDia) : filas;

  const grupos = new Map();
  for (const f of delDia) {
    const nombre = col.grupo >= 0 ? f[col.grupo] : "";
    const tipo = COMIDAS.find(([, re]) => re.test(nombre))?.[0] || "resumen";
    const t = grupos.get(tipo) || { kcal: 0, p: 0, c: 0, g: 0, alimentos: [] };
    const fila = { kcal: 0, p: 0, c: 0, g: 0 };
    for (const k of ["kcal", "p", "c", "g"]) if (col[k] >= 0) fila[k] = Number(String(f[col[k]]).replace(",", ".")) || 0;
    for (const k of ["kcal", "p", "c", "g"]) t[k] += fila[k];
    if (col.nombre >= 0 && f[col.nombre]) {
      const medida = col.cantidad >= 0 ? datosDeLinea(f[col.cantidad]) : {};
      t.alimentos.push({ nombre: f[col.nombre], ...(medida.medida ? { medida: medida.medida } : {}), ...(medida.gramos ? { gramos: medida.gramos } : {}), ...fila, kcal: Math.round(fila.kcal) });
    }
    grupos.set(tipo, t);
  }
  return [...grupos].map(([tipo, { alimentos, ...v }]) => ({ tipo, ...completar(v), ...(alimentos.length ? { alimentos } : {}) }));
}

// En las capturas la "g" de gramos a veces se lee como "9": "Grasas 629" era "62 g".
export function corregirCaptura(texto) {
  if (!/\d\s*g\b/i.test(texto)) return texto;
  const macros = new RegExp(`${ETIQUETAS.p.source}|${ETIQUETAS.c.source}|${ETIQUETAS.g.source}`, "i");
  return texto
    .split("\n")
    .map((linea) => (macros.test(linea) && !/\dg\b|\d\s+g\b/i.test(linea) ? linea.replace(/(\d{2,3})9\s*$/, "$1 g") : linea))
    .join("\n");
}

// ---------- Alimentos uno por uno ----------
const UNIDADES = "gramos?|grs?|g|ml|mi|oz|tazas?|cups?|unidad(?:es)?|units?|cucharadas?|cucharaditas?|tbsp|tsp|rebanadas?|slices?|fetas?|porci[oó]n(?:es)?|servings?|vasos?|potes?|scoops?|medidas?";
const MEDIDA = new RegExp(`(\\d+(?:[.,]\\d+)?|\\d+/\\d+)\\s*(${UNIDADES})(?![\\p{L}])`, "iu");
const KCAL = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*k?cal(?:or[ií]as?)?(?![\p{L}])/iu;
const NUMERO_SUELTO = /\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?(?!\s*%)/g;
const ES_PESO = /^(g|gr|grs|gramos?|ml|mi|oz)$/i;

// Lo que aparece en cualquier pantalla y no es un alimento.
const NO_ES_ALIMENTO = /^\W*(total(es)?|resumen|summary|daily|hoy|today|ayer|yesterday|ma[nñ]ana|agregar|a[nñ]adir|add|buscar|search|diario|diary|fecha|date|consumidas|ingeridas|consumed|eaten|comidas|meals|nutrici[oó]n|nutrition|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i;
// "C 22g G 1g P 9g": los macros del encabezado de una comida, solo letras de macro y números.
const SOLO_MACROS = /^\W*([CPGF]\s*\d+(?:[.,]\d+)?\s*g?\s*){2,4}\W*$/i;
const ES_DATO = /^\W*(calor|prote|prot\b|carbo|carbs|hidrat|grasa|l[ií]pido|\bfat|kcal|cal\b|energ|fibra|fiber|sodio|sodium|az[uú]car|sugar|colesterol)/i;

const UNA_DE = (texto, re) => {
  const m = texto.match(re);
  return m ? { valor: leerNumero(m[1]), resto: texto.replace(m[0], " ") } : null;
};

function datosDeLinea(linea) {
  const d = {};
  let resto = ` ${linea} `;
  const kcal = UNA_DE(resto, KCAL);
  if (kcal) {
    d.kcal = kcal.valor;
    resto = kcal.resto;
  }
  for (const k of ["p", "c", "g"]) {
    const conNombre = new RegExp(`(?:${ETIQUETAS[k].source})\\s*[:=]?\\s*(\\d+(?:[.,]\\d+)?)\\s*g?(?![\\p{L}])`, "iu");
    const conNombreAtras = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*g?\\s*(?:de\\s+)?(?:${ETIQUETAS[k].source})`, "iu");
    const hallado = UNA_DE(resto, conNombre) || UNA_DE(resto, conNombreAtras) || UNA_DE(resto, LETRAS[k]);
    if (hallado) {
      d[k] = hallado.valor;
      resto = hallado.resto;
    }
  }
  // MyFitnessPal muestra "1 porción (150 g)": la porción es la medida y el peso sale del paréntesis.
  // Todas las medidas salen de la línea, así el peso nunca se confunde con las calorías.
  const medidas = [...resto.matchAll(new RegExp(MEDIDA.source, "giu"))];
  if (medidas.length) {
    const texto = (m) => `${m[1]} ${m[2].toLowerCase().replace(/^mi$/, "ml")}`;
    const cantidadDe = (m) => (m[1].includes("/") ? Number(m[1].split("/")[0]) / Number(m[1].split("/")[1]) : leerNumero(m[1]));
    const [primera] = medidas;
    const peso = medidas.find((m) => ES_PESO.test(m[2]));
    d.medida = peso && peso !== primera ? `${texto(primera)} (${texto(peso)})` : texto(primera);
    if (!ES_PESO.test(primera[2])) d.cantidad = cantidadDe(primera);
    if (peso) d.gramos = /^oz$/i.test(peso[2]) ? Math.round(cantidadDe(peso) * 28.35) : cantidadDe(peso);
    for (const m of medidas) resto = resto.replace(m[0], " ");
  }

  // Las tablas traen los números sin unidad: "Avena 40 g 150 5 27 3".
  const sueltos = [...resto.matchAll(NUMERO_SUELTO)].map((m) => leerNumero(m[0]));
  const sinNumeros = resto.replace(NUMERO_SUELTO, (n, i, t) => (t.slice(i + n.length).trimStart().startsWith("%") ? n : " "));
  d.nombre = sinNumeros.replace(/[·•|;:()[\]_=]+/g, " ").replace(/\s+/g, " ").replace(/^[\s,.\-–—/]+|[\s,.\-–—/]+$/g, "").trim();
  if (d.kcal === undefined && sueltos.length) {
    if (sueltos.length >= 4) Object.assign(d, ordenarColumnas(sueltos.slice(-4)));
    else if (sueltos[sueltos.length - 1] >= 10 && sueltos[sueltos.length - 1] <= 4000) d.kcal = sueltos[sueltos.length - 1];
  }
  return d;
}

// Cada app ordena las columnas distinto. Se elige el orden que cierra con las calorías.
function ordenarColumnas([kcal, a, b, c]) {
  const opciones = [{ p: a, c: b, g: c }, { c: a, g: b, p: c }, { c: a, p: b, g: c }];
  const error = (o) => Math.abs(o.p * 4 + o.c * 4 + o.g * 9 - kcal);
  return { kcal, ...opciones.reduce((mejor, o) => (error(o) < error(mejor) ? o : mejor)) };
}

// "Proteínas 20 g" o "Grasa saturada 3 g" son datos; "Proteína en polvo" es un alimento.
const PALABRAS_DE_DATO = /^(totale?s?|saturadas?|trans|mono|poli|monoinsaturadas?|poliinsaturadas?|insaturadas?|dietarias?|dietary|alimentarias?|a[nñ]adidos?|added|total|de|en|y|mg|g|kcal|cal)$/i;
const esDato = (linea, nombre) => ES_DATO.test(linea) && nombre.split(/\s+/).slice(1).every((p) => !p || PALABRAS_DE_DATO.test(p));
const esNombre = (linea, nombre) =>
  /^\W{0,3}\p{L}/u.test(linea) && nombre.replace(/[^\p{L}]/gu, "").length >= 3 && !NO_ES_ALIMENTO.test(linea) && !esDato(linea, nombre) && !IGNORAR.test(linea);

// Un alimento de la lista que se llama así (no alcanza con que la palabra aparezca entre sus términos de búsqueda).
const sinTildes = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const esAlimentoConocido = (t) => buscarTipicos(t).some((a) => sinTildes(a.nombre).startsWith(sinTildes(t).replace(/e?s$/, "")));

// Una o dos palabras sin números que no son un alimento de la lista: "Festa", "La Serenísima".
const esMarcaSuelta = (linea) => {
  const t = linea.trim();
  return /^\p{Lu}[\p{L}'’.&-]*(\s\p{L}[\p{L}'’.&-]*)?$/u.test(t) && t.length <= 24 && !esAlimentoConocido(t) && !tipoDeTitulo(t);
};

const conDatos = (a) => a.kcal !== undefined || a.p !== undefined || a.c !== undefined || a.g !== undefined || a.gramos !== undefined || a.cantidad !== undefined;

// Varias apps muestran los alimentos en inglés y la lista propia está en español.
const EN_INGLES = [
  [/\boats?\b|oatmeal/i, "avena"], [/\beggs?\b/i, "huevo"], [/chicken/i, "pollo"], [/\brice\b/i, "arroz"], [/\bmilk\b/i, "leche"],
  [/\bbread\b|toast/i, "pan"], [/\bbeef\b|steak/i, "bife"], [/\bapple/i, "manzana"], [/\byogh?urt/i, "yogur"], [/cheese/i, "queso"],
  [/\btuna\b/i, "atun"], [/potato/i, "papa"], [/\bpasta\b|noodles|spaghetti/i, "fideos"], [/\bsalmon\b/i, "salmon"], [/\bbutter\b/i, "manteca"],
  [/\bavocado/i, "palta"], [/\bbanana/i, "banana"], [/\bcoffee\b/i, "cafe"], [/peanut/i, "mani"],
];

function enLaLista(nombre) {
  const directo = buscarTipicos(nombre)[0] || buscarTipicos(nombre.split(/[\s,]+/)[0])[0];
  if (directo) return directo;
  const traducido = EN_INGLES.find(([re]) => re.test(nombre))?.[1];
  return traducido ? buscarTipicos(traducido)[0] : undefined;
}

// Si la otra app no muestra los macros de un alimento, se estiman con la lista propia.
function completarAlimento(a) {
  const tieneMacros = a.p !== undefined || a.c !== undefined || a.g !== undefined;
  const base = tieneMacros ? null : enLaLista(a.nombre);
  const gramos = a.gramos ?? (base?.porcion && a.cantidad ? a.cantidad * Number(base.porcion.g) : undefined);
  let factor = 0;
  if (base) factor = a.kcal && base.por100.kcal ? a.kcal / base.por100.kcal : (gramos || 0) / 100;
  const macro = (k) => Math.round((a[k] ?? (base ? base.por100[k] * factor : 0)) * 10) / 10;
  const kcal = Math.round(a.kcal ?? (base && factor ? base.por100.kcal * factor : macro("p") * 4 + macro("c") * 4 + macro("g") * 9));
  const { p, c, g } = macrosPosibles({ p: macro("p"), c: macro("c"), g: macro("g") }, kcal);
  return {
    nombre: a.marca ? `${a.nombre} (${a.marca})` : a.nombre,
    ...(a.medida ? { medida: a.medida } : {}),
    ...(gramos ? { gramos: Math.round(gramos * 10) / 10 } : {}),
    kcal, p, c, g,
    ...(base && factor ? { estimado: true } : {}),
  };
}

export function leerAlimentos(lineas, totalDelTitulo) {
  return leerComida(lineas, totalDelTitulo).alimentos;
}

// Los alimentos de una comida y, si la captura los trae, los macros de toda la comida.
function leerComida(lineas, totalDelTitulo) {
  const hallados = [];
  let actual = null;
  let agregadas = 0;
  let macrosDeLaComida = null;
  for (const linea of lineas) {
    // Los macros sueltos sin un alimento abierto son los del encabezado de la comida.
    const deLaComida = !actual && SOLO_MACROS.test(linea);
    if (deLaComida && !macrosDeLaComida) macrosDeLaComida = leerMacrosSueltos(linea);
    if (tipoDeTitulo(linea) || NO_ES_ALIMENTO.test(linea) || IGNORAR.test(linea) || deLaComida) {
      actual = null;
      continue;
    }
    const d = datosDeLinea(linea);
    // MyFitnessPal pone debajo del alimento la marca y la porción: "Festa, 1 porción". Es el mismo alimento.
    const marca = actual && actual.medida === undefined && actual.gramos === undefined && actual.cantidad === undefined
      && linea.match(/^\W{0,3}(\p{L}[\p{L}\d.&'’]*(?:\s[\p{L}\d.&'’]+){0,4})\s*[,•·+\-–—]\s*\d/u);
    if (marca) {
      actual.marca = marca[1].trim();
      for (const k of ["kcal", "p", "c", "g", "medida", "gramos", "cantidad"]) if (actual[k] === undefined && d[k] !== undefined) actual[k] = d[k];
      agregadas += 1;
      continue;
    }
    // "Queso cottage" y abajo solo "Festa": una palabra suelta que no es un alimento conocido es la marca del de arriba.
    if (actual && !conDatos(actual) && !conDatos(d) && esMarcaSuelta(linea)) {
      actual.marca = actual.marca ? `${actual.marca} ${linea.trim()}` : linea.trim();
      continue;
    }
    // Un nombre largo que siguió en el renglón de abajo (empieza en minúscula): es el mismo alimento.
    if (actual && !conDatos(actual) && /^\p{Ll}/u.test(linea) && esNombre(linea, d.nombre)) {
      actual.nombre = `${actual.nombre.replace(/\s*(\.{3}|…)$/, "")} ${d.nombre}`;
      for (const k of ["kcal", "p", "c", "g", "medida", "gramos", "cantidad"]) if (d[k] !== undefined) actual[k] = d[k];
      continue;
    }
    if (esNombre(linea, d.nombre)) {
      actual = { ...d };
      hallados.push(actual);
      agregadas = 0;
    } else if (actual && agregadas < 4 && conDatos(d)) {
      // "Avena" arriba y "40 g · 150 kcal" abajo: la línea de datos completa lo que falta.
      for (const k of ["kcal", "p", "c", "g", "medida", "gramos", "cantidad"]) if (actual[k] === undefined && d[k] !== undefined) actual[k] = d[k];
      agregadas += 1;
    } else {
      actual = null;
    }
  }
  // Algunas capturas muestran cada alimento dos veces (en la lista y en el detalle): se deja uno.
  // Si un alimento trae sus números en la captura, se descarta la copia que la app tuvo que estimar.
  const limpiar = (t) => t.replace(/(\.{3}|…)/g, " ").replace(/[^\p{L}\d]+/gu, " ").trim();
  const nombreDe = (a) => {
    const t = a.nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const m = t.match(/^(.*?)\s*\(([^()]*)\)$/);
    return m ? `${limpiar(m[1])} (${limpiar(m[2])})` : limpiar(t);
  };
  // Con nombres largos la app corta uno ("Mix de verduras salte…") y muestra el otro entero: es el mismo si empieza igual.
  // La marca va al final entre paréntesis ("Mix de verduras salte… (Genérico)"): se compara aparte.
  const mismoNombre = (a, b) => {
    if (a === b) return true;
    const partes = (n) => {
      const m = n.match(/^(.*?)\s*\(([^()]*)\)$/);
      return m ? [m[1], m[2]] : [n, ""];
    };
    const [[nombreA, marcaA], [nombreB, marcaB]] = [partes(a), partes(b)];
    const [corto, largo] = nombreA.length <= nombreB.length ? [nombreA, nombreB] : [nombreB, nombreA];
    return marcaA === marcaB && corto.length >= 12 && largo.startsWith(corto);
  };
  const completos = hallados
    .filter(conDatos)
    .map((a) => ({ alimento: completarAlimento(a), propias: a.kcal !== undefined }))
    .filter(({ alimento }) => alimento.kcal > 0);
  const conCaloriasPropias = completos.filter((x) => x.propias).map((x) => nombreDe(x.alimento));
  const unicos = [];
  for (const { alimento, propias } of completos) {
    const nombre = nombreDe(alimento);
    if (!propias && conCaloriasPropias.some((n) => mismoNombre(n, nombre))) continue;
    const previo = unicos.find((u) => Math.abs(u.kcal - alimento.kcal) <= 1 && mismoNombre(nombreDe(u), nombre));
    if (previo) {
      // Queda el nombre entero y el peso, venga de la copia que venga.
      if (nombreDe(alimento).length > nombreDe(previo).length) previo.nombre = alimento.nombre;
      if (previo.gramos === undefined && alimento.gramos !== undefined) previo.gramos = alimento.gramos;
      if (previo.medida === undefined && alimento.medida !== undefined) previo.medida = alimento.medida;
      continue;
    }
    unicos.push(alimento);
  }
  const alimentos = cuadrarPesoYCalorias(sinFilaDeTotal(unicos), totalDelTitulo);
  return { alimentos, macros: macrosDeLaCaptura(alimentos, macrosDeLaComida) };
}

// Peso y calorías cruzados: nada tiene más de 9 kcal por gramo, así que "Aceite 90 g 10 kcal" estaba al revés.
// Con el total de la comida (el número del título) también se detecta el alimento que quedó cruzado.
export function cuadrarPesoYCalorias(lista, totalDelTitulo) {
  const cruzar = (a) => {
    // Los macros leídos ya eran de las calorías de verdad; los estimados salieron de las calorías y se recalculan.
    const f = a.estimado && a.kcal > 0 ? a.gramos / a.kcal : 1;
    const macro = (v) => Math.round(v * f * 10) / 10;
    return { ...a, gramos: a.kcal, kcal: Math.round(a.gramos), p: macro(a.p), c: macro(a.c), g: macro(a.g), ...(a.medida ? { medida: a.medida.replace(/\d+(?:[.,]\d+)?(?=\s*(g|ml)\b)/i, String(a.kcal)) } : {}) };
  };
  const puedeCruzarse = (a) => a.gramos > 0 && a.kcal > 0 && a.gramos !== a.kcal;
  let r = lista.map((a) => (puedeCruzarse(a) && a.kcal > a.gramos * 9.2 && a.kcal >= 20 ? cruzar(a) : a));
  const suma = (l) => l.reduce((t, a) => t + a.kcal, 0);
  if (totalDelTitulo >= 20) {
    const cerca = (l) => Math.abs(suma(l) - totalDelTitulo) <= Math.max(5, totalDelTitulo * 0.02);
    if (!cerca(r)) {
      const i = r.findIndex((a, j) => puedeCruzarse(a) && cerca(r.map((b, k) => (k === j ? cruzar(b) : b))));
      if (i >= 0) r = r.map((b, k) => (k === i ? cruzar(b) : b));
    }
  }
  return r;
}

function leerMacrosSueltos(linea) {
  const valor = (letras) => {
    const m = linea.match(new RegExp(`[${letras}]\\s*(\\d+(?:[.,]\\d+)?)`, "i"));
    return m ? Number(m[1].replace(",", ".")) : undefined;
  };
  return { p: valor("P"), c: valor("C"), g: valor("GF") };
}

// Si la captura trae los macros de toda la comida y hay alimentos estimados, esos macros son los de la comida.
// Antes se repartían entre los estimados con un factor distinto para cada macro, y eso inventaba composiciones
// imposibles (un cuadril con 5 g de proteína, verduras sin carbos). Ahora cada alimento queda con la composición
// de la lista (proporcional a sus calorías) y la comida guarda los macros de la captura.
function macrosDeLaCaptura(lista, leido) {
  if (!leido || !lista.some((a) => a.estimado)) return null;
  const objetivo = macrosPosibles(leido, lista.reduce((t, a) => t + a.kcal, 0));
  const r = {};
  for (const k of ["p", "c", "g"]) if (objetivo[k] !== undefined) r[k] = objetivo[k];
  return Object.keys(r).length ? r : null;
}

// Muchas apps muestran al final el total de la comida como si fuera otra fila: si una fila suma exactamente lo de las demás, es el total.
function sinFilaDeTotal(lista) {
  if (lista.length < 3) return lista;
  const total = lista.reduce((t, a) => t + a.kcal, 0);
  const i = lista.findIndex((a) => {
    const resto = total - a.kcal;
    return Math.abs(a.kcal - resto) <= Math.max(5, resto * 0.02);
  });
  return i >= 0 ? lista.filter((_, j) => j !== i) : lista;
}

function sumarAlimentos(alimentos, macrosDeLaComida = null) {
  const total = alimentos.reduce((t, a) => ({ kcal: t.kcal + a.kcal, p: t.p + a.p, c: t.c + a.c, g: t.g + a.g }), { kcal: 0, p: 0, c: 0, g: 0 });
  return { ...completar({ ...total, ...(macrosDeLaComida || {}) }), alimentos };
}

// Con el peso se puede seguir ajustando la cantidad después de importar.
export function itemImportado(a) {
  const base = { nombre: a.nombre, fuente: "importado", kcal: a.kcal, p: a.p, c: a.c, g: a.g, ...(a.medida ? { medida: a.medida } : {}), ...(a.estimado ? { estimado: true } : {}) };
  if (!(a.gramos > 0)) return base;
  const por100 = Object.fromEntries(["kcal", "p", "c", "g"].map((k) => [k, (a[k] / a.gramos) * 100]));
  return { ...base, gramos: a.gramos, por100 };
}

// Lo importado desde una comida: la que corresponde, o lo único que se haya leído.
export function filaDeComida(filas, tipo) {
  const propia = filas.find((f) => f.tipo === tipo);
  if (propia) return propia;
  return filas.length === 1 ? { ...filas[0], tipo } : null;
}

// Las comidas del día que todavía no tienen foto, más las que faltan si solo se importó el total.
export function ranurasDeFotos(guardadas, propias, tipos) {
  const sinFoto = (c) => c.tipo !== "resumen" && !c.foto_path;
  const previas = propias.filter((c) => !guardadas.some((g) => g.id === c.id));
  const hechas = [...guardadas, ...previas].filter(sinFoto).map((c) => ({ clave: c.id, id: c.id, tipo: c.tipo, privada: Boolean(c.privada) }));
  const ocupados = new Set([...guardadas, ...previas].map((c) => c.tipo));
  const faltantes = guardadas.some((g) => g.tipo === "resumen")
    // Las colaciones son opcionales: solo se pide su foto si se importó alguna.
    ? tipos.filter((t) => t !== "colacion" && !ocupados.has(t)).map((t) => ({ clave: t, id: null, tipo: t, privada: false }))
    : [];
  return [...hechas, ...faltantes].sort((a, b) => tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo));
}

export function leerResumen(texto) {
  const lineas = String(texto || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lineas.length) return [];

  if (/[,;\t]/.test(lineas[0]) && /energy|kcal|calor/i.test(lineas[0]) && lineas.length > 1) {
    const csv = leerCSV(lineas);
    if (csv?.length) return csv;
  }

  // Separa el texto por comidas cuando aparecen como títulos.
  const secciones = [];
  let actual = { tipo: null, lineas: [] };
  for (const linea of lineas) {
    const comida = tipoDeTitulo(linea);
    if (comida) {
      secciones.push(actual);
      actual = { tipo: comida, lineas: [linea] };
    } else {
      if (actual.tipo && /^\W*(total|resumen|summary|daily)/i.test(linea)) {
        secciones.push(actual);
        actual = { tipo: null, lineas: [] };
      }
      actual.lineas.push(linea);
    }
  }
  secciones.push(actual);

  const porComida = new Map();
  for (const s of secciones.filter((x) => x.tipo)) {
    const v = leerMacros(s.lineas);
    // "Almuerzo 640" sin etiqueta: el número del título son las calorías.
    const delTitulo = numerosDe(s.lineas[0])[0]?.valor;
    if (!v.kcal && delTitulo >= 20) v.kcal = delTitulo;
    const { alimentos, macros } = leerComida(s.lineas.slice(1), delTitulo);
    if (porComida.has(s.tipo)) continue;
    if (alimentos.length) porComida.set(s.tipo, sumarAlimentos(alimentos, macros));
    else if (tieneDatos(v)) porComida.set(s.tipo, completar(v));
  }

  const sueltas = secciones.filter((x) => !x.tipo).flatMap((x) => x.lineas);
  const general = leerMacros(sueltas);
  const sueltos = porComida.size ? { alimentos: [] } : leerComida(sueltas);
  if (sueltos.alimentos.length) return [{ tipo: "resumen", ...sumarAlimentos(sueltos.alimentos, sueltos.macros) }];
  const comidasConMacros = [...porComida.values()].some((v) => v.p || v.c || v.g);
  const generalConMacros = general.p || general.c || general.g;

  // Si las comidas solo traen calorías y el total trae macros, conviene el total.
  if (porComida.size && (comidasConMacros || !generalConMacros)) {
    return [...porComida].map(([tipo, v]) => ({ tipo, ...v }));
  }
  return tieneDatos(general) ? [{ tipo: "resumen", ...completar(general) }] : [];
}

// El resumen que manda Apple Salud cuenta para el total del día, pero no se muestra como una comida más.
export const esDeAppleSalud = (c) => c.tipo === "resumen" && c.descripcion === "Resumen de Apple Salud";

const sinMacros = (c) => !(Number(c.calorias) > 0);
const esImportada = (c) => c.alimentos?.[0]?.fuente === "importado";

// La comida de Lomada que completa cada comida importada (el almuerzo de MyFitnessPal va al almuerzo ya publicado).
// Primero lo importado antes, después la que tiene foto pero no calorías, después cualquiera del mismo tipo.
// Los snacks de MyFitnessPal pueden ser la merienda que se publicó solo con foto.
export function destinosDeImportacion(filas, propias) {
  const usadas = new Set();
  return filas.map((f) => {
    const libres = propias.filter((c) => !usadas.has(c.id) && c.tipo !== "fiesta" && !esDeAppleSalud(c));
    let destino;
    if (f.tipo === "resumen") {
      destino = libres.find((c) => c.tipo === "resumen");
    } else {
      const mismas = libres.filter((c) => c.tipo === f.tipo);
      destino = mismas.find(esImportada) || mismas.find((c) => sinMacros(c) && c.foto_path) || mismas.find(sinMacros) || mismas.find((c) => c.foto_path) || mismas[0];
      if (!destino && f.tipo === "colacion") destino = libres.find((c) => c.tipo === "merienda" && sinMacros(c));
    }
    if (destino) usadas.add(destino.id);
    return destino || null;
  });
}

// Un nombre que diga qué se comió: "Pollo, arroz y ensalada".
export function descripcionImportada(alimentos, texto) {
  const nombres = (alimentos || []).map((a) => String(a.nombre || "").replace(/\s*\(.*\)$/, "").trim()).filter(Boolean);
  if (!nombres.length) return `${texto} importado`;
  const primeros = nombres.slice(0, 3);
  const lista = primeros.length > 1 ? `${primeros.slice(0, -1).join(", ")} y ${primeros[primeros.length - 1]}` : primeros[0];
  return (nombres.length > 3 ? `${lista} y más` : lista).slice(0, 120);
}
