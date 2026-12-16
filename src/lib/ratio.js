import { macrosDeItem } from "./macros.js";
import { FIBRA_AZUCAR, fibraAzucarTipico } from "../data/fibraAzucar.js";

// Ratio de una comida (0 a 10): cuánta comida te da cada caloría y qué tan buena es. No mira el sabor.
//  - Volumen (45%): calorías por gramo. Un plato de carne con papas y verduras (~1 kcal/g) es mucha comida
//    por caloría; una torta (~4 kcal/g) es poca. Las bebidas no suman volumen: sus calorías no llenan.
//  - Proteína (30%): cuántas calorías trae cada gramo de proteína. Hasta 10 kcal por gramo (pollo, atún, huevo:
//    la proteína es casi todo) es lo máximo; desde 40 (una torta, un arroz solo) no suma nada.
//  - Calidad (25%): el promedio de lo que se sepa de lo demás, todo en calorías de la comida por gramo:
//      Fibra: hasta 40 kcal por gramo de fibra es lo máximo (una manzana, avena, lentejas); desde 200, nada
//             (arroz blanco). Si casi no hay harinas, arroz o papa (una carne, un yogur), no cuenta.
//      Azúcar agregado (el de golosinas, gaseosas, jugos, dulces; el de la fruta y la leche no resta): desde
//             80 kcal por gramo de azúcar agregado está bien (es poco); hasta 11, nada (es casi todo azúcar).
//      Grasas saturadas: desde 90 kcal por gramo bien; hasta 36, nada. Si no se saben, las grasas totales:
//             desde 30 kcal por gramo de grasa bien, hasta 13 nada (el aceite es 9: todo grasa).
//    Sin datos de fibra ni de azúcar (algo cargado a mano, la IA, MyFitnessPal), en su lugar van los carbos:
//    desde 10 kcal por gramo de carbos bien, hasta 5,3 nada.
//    En proteína y fibra, menos calorías por gramo es mejor (hay más); en azúcar, grasas y carbos, más (hay menos).
// Si casi no tiene calorías (una salsa 0 kcal, un café), el ratio es 10. Si faltan los gramos de buena parte
// de la comida no se sabe el volumen: el ratio sale del resto, y se avisa.
const CASI_NADA = 40; // kcal
const CUBRE = 0.7; // un dato cuenta si lo tienen los alimentos que suman al menos el 70% de las calorías
const PESOS = { volumen: 0.45, proteina: 0.3, calidad: 0.25 };

const entre01 = (x) => Math.min(1, Math.max(0, x));
// 1 hasta "bien", 0 desde "mal", en el medio, una recta.
const escala = (x, bien, mal) => entre01((mal - x) / (mal - bien));
const esNumero = (x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x));
const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const BEBIDA = /\b(gaseosa|cola|coca|pepsi|sprite|fanta|7 ?up|jugo|licuado|cerveza|vino|espumante|champagne|sidra|fernet|gin|vodka|whisky|ron|aperol|trago|isotonica|gatorade|powerade|energizante|speed|red bull|monster|agua saborizada|levite|cepita|tonica|chocolatada|yogur bebible|batido|smoothie)\b/;
export const esBebida = (a) => BEBIDA.test(normal(a?.nombre));

// Fibra (fib), azúcares totales (azt), azúcar agregado (az) y saturadas (sat).
const EXTRAS = ["fib", "azt", "az", "sat"];

// Fibra, azúcar y saturadas de un alimento (en gramos, para lo que comió), lo que se sepa.
// Las comidas típicas de la app los tienen aunque se hayan cargado antes de que existieran.
export function extrasDeItem(a) {
  if (!a.por100) return {};
  const f = (Number(a.gramos) || 0) / 100;
  let valores = a.por100;
  if (!esNumero(valores.fib) && (a.fuente === "tipico" || FIBRA_AZUCAR[a.nombre])) valores = { ...valores, ...fibraAzucarTipico(a.nombre, Number(valores.c) || 0) };
  return Object.fromEntries(EXTRAS.filter((k) => esNumero(valores[k])).map((k) => [k, Number(valores[k]) * f]));
}

// Fibra, azúcar y saturadas de una lista de alimentos: cada uno, solo si lo tienen casi todos (por calorías).
export function sumarExtras(alimentos = []) {
  let kcal = 0;
  const suma = Object.fromEntries(EXTRAS.map((k) => [k, 0]));
  const cubierto = Object.fromEntries(EXTRAS.map((k) => [k, 0]));
  for (const a of alimentos) {
    const m = macrosDeItem(a);
    kcal += m.kcal;
    const e = extrasDeItem(a);
    for (const k of Object.keys(suma)) {
      if (e[k] === undefined) continue;
      suma[k] += e[k];
      cubierto[k] += m.kcal;
    }
  }
  return Object.fromEntries(Object.keys(suma).filter((k) => kcal > 0 && cubierto[k] >= kcal * CUBRE).map((k) => [k, suma[k]]));
}

const unDecimal = (x) => x.toLocaleString("es-AR", { maximumFractionDigits: 1 });

export function ratioComida(alimentos = [], tipo, ajuste = null) {
  if (tipo === "fiesta" || tipo === "resumen" || !Array.isArray(alimentos) || !alimentos.length) return null;
  let kcal = 0;
  let p = 0;
  let c = 0;
  let g = 0;
  let kcalConGramos = 0;
  let gramos = 0;
  for (const a of alimentos) {
    const m = macrosDeItem(a);
    kcal += m.kcal;
    p += m.p;
    c += m.c;
    g += m.g;
    const peso = Number(a.gramos) || 0;
    // Lo que se toma suma calorías pero no volumen.
    if (peso > 0 || esBebida(a)) {
      if (!esBebida(a)) gramos += peso;
      kcalConGramos += m.kcal;
    }
  }
  const extras = sumarExtras(alimentos);
  // Con las calorías y macros ajustados a mano mandan esos, que son los que se ven al lado del ratio.
  if (ajuste) {
    const f = kcal > 0 ? ajuste.kcal / kcal : 0;
    kcalConGramos *= f;
    for (const k of Object.keys(extras)) extras[k] *= f;
    ({ kcal, p, c, g } = ajuste);
  }
  if (kcal < CASI_NADA) return kcal > 0 || gramos > 0 ? { puntaje: 10, casiNada: true, kcal, partes: [] } : null;

  const parteProteina = (p * 4) / kcal;
  const parteCarbos = (c * 4) / kcal;
  const parteGrasa = (g * 9) / kcal;
  const densidad = gramos > 0 && kcalConGramos >= kcal * CUBRE ? kcalConGramos / gramos : null;
  const volumen = densidad === null ? null : escala(densidad, 0.6, 4.5);
  // Calorías de la comida por cada gramo de algo (sin nada de eso, infinitas).
  const kcalPor = (x) => (x > 0 ? kcal / x : Infinity);
  const textoPor = (v, de, nada) => (v > 999 ? nada : `${Math.round(v)} kcal por gramo de ${de}`);
  const kcalPorProteina = kcalPor(p);
  const proteina = escala(kcalPorProteina, 10, 40);

  // La calidad: lo que se sepa de fibra, azúcar y grasas.
  const calidad = [];
  if (extras.fib !== undefined) {
    // Los carbos que no son azúcar (si no se sabe el azúcar, todos).
    const almidon = Math.max(0, c - (extras.azt ?? 0));
    const porFibra = kcalPor(extras.fib);
    if ((almidon * 4) / kcal >= 0.15) calidad.push({ clave: "fibra", nombre: "Fibra", valor: escala(porFibra, 40, 200), texto: textoPor(porFibra, "fibra", "Sin fibra") });
    else calidad.push({ clave: "fibra", nombre: "Fibra", valor: null, texto: "Casi sin harinas: no cuenta" });
  }
  if (extras.az !== undefined) {
    const porAzucar = kcalPor(extras.az);
    calidad.push({ clave: "azucar", nombre: "Azúcar", valor: escala(porAzucar, 80, 11.4), texto: textoPor(porAzucar, "azúcar agregado", "Sin azúcar agregado") });
  }
  if (extras.fib === undefined && extras.az === undefined) {
    const porCarbos = kcalPor(c);
    calidad.push({ clave: "carbos", nombre: "Carbos", valor: escala(porCarbos, 10, 5.3), texto: textoPor(porCarbos, "carbos", "Sin carbos") });
  }
  if (extras.sat !== undefined) {
    const porSaturadas = kcalPor(extras.sat);
    calidad.push({ clave: "saturadas", nombre: "Saturadas", valor: escala(porSaturadas, 90, 36), texto: textoPor(porSaturadas, "grasa saturada", "Sin grasas saturadas") });
  } else {
    const porGrasa = kcalPor(g);
    calidad.push({ clave: "grasas", nombre: "Grasas", valor: escala(porGrasa, 30, 12.9), texto: textoPor(porGrasa, "grasa", "Sin grasa") });
  }
  const cuentan = calidad.filter((x) => x.valor !== null);
  const notaCalidad = cuentan.reduce((t, x) => t + x.valor, 0) / cuentan.length;

  const base = volumen === null
    ? (PESOS.proteina * proteina + PESOS.calidad * notaCalidad) / (1 - PESOS.volumen)
    : PESOS.volumen * volumen + PESOS.proteina * proteina + PESOS.calidad * notaCalidad;
  return {
    puntaje: Math.round(base * 100) / 10,
    kcal,
    densidad,
    parteProteina,
    kcalPorProteina,
    parteCarbos,
    parteGrasa,
    calidad: notaCalidad,
    // Sin fibra ni azúcar: la calidad sale de los carbos.
    sinFibraNiAzucar: extras.fib === undefined && extras.az === undefined,
    partes: [
      { clave: "volumen", nombre: "Volumen", valor: volumen, texto: densidad === null ? "Faltan los gramos" : `${unDecimal(densidad)} kcal por gramo` },
      { clave: "proteina", nombre: "Proteína", valor: proteina, texto: textoPor(kcalPorProteina, "proteína", "Sin proteína") },
      ...calidad,
    ],
  };
}

export const ratioDe = (c) => ratioComida(c.alimentos, c.tipo, c.macros_editados
  ? { kcal: Number(c.calorias) || 0, p: Number(c.proteinas) || 0, c: Number(c.carbohidratos) || 0, g: Number(c.grasas) || 0 }
  : null);

export function nivelRatio(puntaje) {
  if (puntaje >= 8) return "Muy bueno";
  if (puntaje >= 6) return "Bueno";
  if (puntaje >= 4) return "Regular";
  return "Bajo";
}

export const textoRatio = (puntaje) => puntaje.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
