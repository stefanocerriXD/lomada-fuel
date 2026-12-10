import { macrosDeItem } from "./macros.js";

// Ratio de una comida (0 a 10): cuánta comida y cuánta proteína te da cada caloría. No mira el sabor.
//  - Volumen (45%): calorías por gramo. Un plato de carne con papas y verduras (~1 kcal/g) es mucha comida
//    por caloría; una torta (~4 kcal/g) es poca.
//  - Proteína (30%): qué parte de las calorías viene de la proteína (30% o más es lo máximo).
//  - Grasas (12,5%): hasta 30% de las calorías está bien; desde 70% no suma nada.
//  - Carbos (12,5%): hasta 40% de las calorías está bien; desde 75% (arroz o pan solos, golosinas) no suma nada.
// Si casi no tiene calorías (una salsa 0 kcal, un café), el ratio es 10. Si faltan los gramos de buena parte
// de la comida no se sabe el volumen: el ratio sale solo de los macros, y se avisa.
const CASI_NADA = 40; // kcal
const DENSIDAD_TOPE = 0.6; // kcal/g: de acá para abajo, volumen al máximo
const DENSIDAD_PISO = 4.5; // kcal/g: de acá para arriba, volumen cero
const PROTEINA_TOPE = 0.3;
const GRASA_BIEN = 0.3;
const GRASA_MAL = 0.7;
const CARBOS_BIEN = 0.4;
const CARBOS_MAL = 0.75;
const PESOS = { volumen: 0.45, proteina: 0.3, grasas: 0.125, carbos: 0.125 };

const entre01 = (x) => Math.min(1, Math.max(0, x));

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
    if (peso > 0) {
      gramos += peso;
      kcalConGramos += m.kcal;
    }
  }
  // Con las calorías y macros ajustados a mano mandan esos, que son los que se ven al lado del ratio.
  if (ajuste) {
    kcalConGramos = kcal > 0 ? (kcalConGramos * ajuste.kcal) / kcal : 0;
    ({ kcal, p, c, g } = ajuste);
  }
  if (kcal < CASI_NADA) return kcal > 0 || gramos > 0 ? { puntaje: 10, casiNada: true, kcal } : null;

  const parteProteina = (p * 4) / kcal;
  const parteGrasa = (g * 9) / kcal;
  const parteCarbos = (c * 4) / kcal;
  const proteina = entre01(parteProteina / PROTEINA_TOPE);
  const grasas = entre01((GRASA_MAL - parteGrasa) / (GRASA_MAL - GRASA_BIEN));
  const carbos = entre01((CARBOS_MAL - parteCarbos) / (CARBOS_MAL - CARBOS_BIEN));
  // El volumen solo se calcula si al menos el 70% de las calorías tiene gramos.
  const densidad = gramos > 0 && kcalConGramos >= kcal * 0.7 ? kcalConGramos / gramos : null;
  const volumen = densidad === null ? null : entre01((DENSIDAD_PISO - densidad) / (DENSIDAD_PISO - DENSIDAD_TOPE));

  const base = volumen === null
    ? (PESOS.proteina * proteina + PESOS.grasas * grasas + PESOS.carbos * carbos) / (1 - PESOS.volumen)
    : PESOS.volumen * volumen + PESOS.proteina * proteina + PESOS.grasas * grasas + PESOS.carbos * carbos;
  return {
    puntaje: Math.round(base * 100) / 10,
    kcal,
    densidad,
    parteProteina,
    parteGrasa,
    parteCarbos,
    partes: { volumen, proteina, grasas, carbos },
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
