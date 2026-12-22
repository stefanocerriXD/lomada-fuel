// Exportar las comidas de un día, una semana o un mes: para la nutricionista (PDF), para Excel (CSV)
// o para pegar en ChatGPT (texto). Sale de lo que ya está cargado en el celu, sin consultas nuevas.
import { aFecha, fechaLocal, haceDias } from "./fechas.js";
import { esDeAppleSalud } from "./importar.js";
import { macrosDeItem, sumarComidas, TIPOS, tipoInfo } from "./macros.js";
import { MICROS, microsDe, sumarMicros, textoMicro } from "./micros.js";
import { revisar } from "./validarAlimento.js";

const entero = (n) => Math.round(Number(n) || 0);
const miles = (n) => entero(n).toLocaleString("es-AR");
const coma = (n) => (Number(n) || 0).toLocaleString("es-AR", { maximumFractionDigits: 1 });
const fechaCorta = (f) => aFecha(f).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
export const fechaLarga = (f) => aFecha(f).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// El rango: el día, la semana de lunes a domingo o el mes entero, sin pasar de hoy.
export function rango(tipo, fecha) {
  const d = aFecha(fecha);
  let desde = fecha;
  let hasta = fecha;
  if (tipo === "semana") {
    desde = haceDias((d.getDay() + 6) % 7, d);
    hasta = haceDias(-6, aFecha(desde));
  } else if (tipo === "mes") {
    desde = fechaLocal(new Date(d.getFullYear(), d.getMonth(), 1, 12));
    hasta = fechaLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
  }
  const hoy = fechaLocal();
  return { desde, hasta: hasta > hoy ? hoy : hasta };
}

export function mover(tipo, fecha, paso) {
  const d = aFecha(fecha);
  if (tipo === "mes") return fechaLocal(new Date(d.getFullYear(), d.getMonth() + paso, 1, 12));
  return haceDias(-paso * (tipo === "semana" ? 7 : 1), d);
}

export function tituloRango(tipo, { desde, hasta }) {
  if (tipo === "dia") return fechaLarga(desde);
  if (tipo === "mes") return aFecha(desde).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return `${fechaCorta(desde)} al ${fechaCorta(hasta)} de ${aFecha(hasta).getFullYear()}`;
}

// Las calorías salen de cada alimento (etiqueta, tabla o IA); los macros por 4, 4 y 9 no siempre dan lo mismo.
// El alcohol tiene calorías pero no es un macro, las etiquetas cuentan la fibra y hay cosas cargadas solo con calorías.
const CON_ALCOHOL = /cerveza|birra|\bvino|espumante|champa|fernet|whisky|vodka|\bgin\b|\bron\b|tequila|aperol|campari|licor|sidra|trago|mojito|caipi|daiquiri|gancia|cynar|vermut|sangria|clericot|negroni|spritz|j[aä]e?g+er/i;
const deMacros = (m) => m.p * 4 + m.c * 4 + m.g * 9;
const MOTIVOS = {
  alcohol: "alcohol (7 kcal por gramo, no es un macro)",
  alcoholEstimado: "probablemente alcohol, sin los gramos cargados (estimado)",
  soloKcal: "cargado solo con calorías",
  etiqueta: "valores de etiqueta o estimados que no cierran con sus macros (fibra, redondeos)",
  comida: "calorías y macros de la comida que no cierran entre sí",
};
function motivo(x, alcohol, sinAlimentos) {
  if (x.kcal > 0 && x.p + x.c + x.g === 0) return "soloKcal";
  if (alcohol) return "alcohol";
  return sinAlimentos ? "comida" : "etiqueta";
}

export function explicarDiferencia(dia) {
  const diferencia = dia.total.kcal - deMacros(dia.total);
  if (Math.abs(diferencia) < Math.max(30, dia.total.kcal * 0.03)) return null;
  const grupos = {};
  const sumar = (clave, kcal, nombre) => {
    const g = (grupos[clave] = grupos[clave] || { kcal: 0, nombres: [] });
    g.kcal += kcal;
    if (nombre && !g.nombres.includes(nombre)) g.nombres.push(nombre);
  };
  for (const c of dia.comidas) {
    const partes = c.alimentos.length ? c.alimentos : [{ ...c, nombre: c.nombre || c.tipo }];
    for (const a of partes) {
      const d = a.kcal - deMacros(a);
      // Solo se atribuye al alcohol lo que dicen sus gramos (7 kcal cada uno); el resto queda como diferencia de la etiqueta.
      if (a.alcoholG > 0) {
        sumar("alcohol", a.alcoholG * 7, a.nombre);
        const resto = d - a.alcoholG * 7;
        if (Math.abs(resto) >= 10) sumar(motivo({ ...a, kcal: resto }, false, !c.alimentos.length), resto, a.nombre);
      } else if (Math.abs(d) >= 10) {
        const m = motivo(a, false, !c.alimentos.length);
        sumar(m === "etiqueta" && CON_ALCOHOL.test(a.nombre) ? "alcoholEstimado" : m, d, a.nombre);
      }
    }
  }
  // Lo que no se explica por las comidas viene del total del día aparte (Apple Salud o un resumen).
  const explicado = Object.values(grupos).reduce((t, g) => t + g.kcal, 0);
  if (dia.conTotalAparte && Math.abs(diferencia - explicado) >= 30) sumar("aparte", diferencia - explicado, null);
  const partes = Object.entries(grupos)
    .filter(([, g]) => Math.abs(g.kcal) >= 10)
    .sort((a, b) => Math.abs(b[1].kcal) - Math.abs(a[1].kcal))
    .map(([clave, g]) => ({ motivo: clave === "aparte" ? `el total de ${dia.conTotalAparte}` : MOTIVOS[clave], kcal: g.kcal, nombres: g.nombres.slice(0, 4) }));
  return { kcal: diferencia, partes };
}

const conSigno = (n) => `${n > 0 ? "+" : "-"}${miles(Math.abs(n))}`;
export function textoDiferencia(x) {
  const detalle = x.partes.map((p) => `${p.motivo[0].toUpperCase()}${p.motivo.slice(1)}: ${conSigno(p.kcal)} kcal${p.nombres.length ? ` (${p.nombres.join(", ")})` : ""}`);
  return `Calorías que no salen de los macros (P×4 + C×4 + G×9): ${conSigno(x.kcal)} kcal${detalle.length ? `. ${detalle.join(". ")}` : ""}.`;
}

const ORDEN = [...TIPOS.map((t) => t.id), "fiesta"];
const horaDeCarga = (c) => {
  const d = new Date(c.creado_en);
  return fechaLocal(d) === c.fecha ? d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";
};

// Gramos de alcohol puro: los del vaso (modo fiesta) o los cada 100 ml por lo que se tomó.
export const alcoholDe = (a) => (Number(a?.alcohol) > 0 ? Number(a.alcohol) : a?.por100?.alcohol && Number(a.gramos) > 0 && !a.porPorcion ? (a.por100.alcohol * a.gramos) / 100 : 0);
// Lo que no salió de una etiqueta o una tabla: estimado por la IA, importado sin macros o calculado.
const esEstimado = (a) => Boolean(a.estimado || a.ia || (a.fuente === "importado" && !a.por100));

function alimentoParaExportar(a, conMicros, tabla) {
  const micros = conMicros ? microsDe(a, tabla) : null;
  const alcoholG = alcoholDe(a);
  return {
    nombre: a.nombre || "Sin nombre",
    marca: a.fuente === "receta" ? "" : a.marca || "",
    gramos: a.por100 && !a.porPorcion ? entero(a.gramos) : null,
    medida: a.unidad && a.unidad.g !== 1 ? `${coma(a.cantidad)} ${a.unidad.nombre}` : a.medida || "",
    ingredientes: (a.ingredientes || []).map((i) => i.nombre),
    ...macrosDeItem(a),
    alcohol: alcoholG > 0,
    alcoholG,
    estimado: esEstimado(a),
    // Los controles físicos solo avisan: los valores quedan como se cargaron.
    revisar: a.fuente === "foto" ? [] : revisar(a).problemas.map((x) => x.texto),
    micros: micros?.valores || null,
    microsCompletos: Boolean(micros?.completo),
  };
}

// Todo lo del período, ordenado y sumado. Las planeadas que todavía no se comieron no cuentan.
export function juntar({ tipo, fecha, usuarioId, comidas, agua = [], pesos = [], whoop = {}, perfil = {}, plan = null, salud = null, tabla = {} }) {
  const r = rango(tipo, fecha);
  const propias = comidas.filter((c) => c.usuario_id === usuarioId && c.fecha >= r.desde && c.fecha <= r.hasta && !c.planeada);
  const fechas = [...new Set(propias.map((c) => c.fecha))].sort();
  const dias = fechas.map((f) => {
    const delDia = propias.filter((c) => c.fecha === f);
    const lista = delDia
      .filter((c) => c.tipo !== "resumen")
      .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || (a.creado_en < b.creado_en ? -1 : 1))
      .map((c) => {
        const alimentos = (c.alimentos || []).filter((a) => a.fuente !== "foto").map((a) => alimentoParaExportar(a, c.tipo !== "fiesta", tabla));
        return {
          id: c.tipo,
          tipo: tipoInfo(c.tipo).texto,
          nombre: c.descripcion || "",
          hora: horaDeCarga(c),
          kcal: Number(c.calorias) || 0,
          p: Number(c.proteinas) || 0,
          c: Number(c.carbohidratos) || 0,
          g: Number(c.grasas) || 0,
          alimentos,
          micros: sumarMicros(alimentos.map((a) => a.micros)),
        };
      });
    const dia = {
      fecha: f,
      total: sumarComidas(delDia),
      // El total del día puede ser más que la suma de las comidas: Apple Salud o un resumen importado.
      conTotalAparte: delDia.some(esDeAppleSalud) ? "Apple Salud" : delDia.some((c) => c.tipo === "resumen") ? "un resumen importado" : null,
      comidas: lista,
      micros: sumarMicros(lista.map((c) => c.micros)),
      alcohol: lista.reduce((t, c) => t + c.alimentos.reduce((s, a) => s + a.alcoholG, 0), 0),
      agua: Number(agua.find((a) => a.usuario_id === usuarioId && a.fecha === f)?.ml) || null,
      peso: Number(pesos.find((x) => x.fecha === f)?.peso_kg) || null,
      whoop: whoop[f] || null,
    };
    return { ...dia, diferencia: explicarDiferencia(dia) };
  });

  const conDatos = dias.filter((d) => d.total.kcal > 0);
  const promedio = (leer, lista = conDatos) => (lista.length ? lista.reduce((t, d) => t + (leer(d) || 0), 0) / lista.length : 0);
  const conMicros = conDatos.filter((d) => Object.keys(d.micros).length);
  const conAgua = dias.filter((d) => d.agua);
  // Qué parte de las calorías tiene sus micronutrientes: si es poca, el promedio queda corto.
  const deComida = dias.flatMap((d) => d.comidas).filter((c) => c.id !== "fiesta");
  const kcalTotal = deComida.reduce((t, c) => t + Math.max(c.kcal, c.alimentos.reduce((s, a) => s + a.kcal, 0)), 0);
  const kcalCubiertas = deComida.flatMap((c) => c.alimentos).filter((a) => a.microsCompletos).reduce((t, a) => t + a.kcal, 0);
  // Cobertura de cada nutriente por separado: un alimento sin el dato no suma cero, suma "desconocido".
  const coberturaMicros = Object.fromEntries(MICROS.map(({ id }) => [id, kcalTotal > 0
    ? Math.min(1, deComida.flatMap((c) => c.alimentos).filter((a) => a.micros?.[id] != null).reduce((t, a) => t + a.kcal, 0) / kcalTotal)
    : 0]));
  // Todos los días del período, tengan o no comidas.
  const diasPeriodo = [];
  for (let f = r.desde; f <= r.hasta; f = haceDias(-1, aFecha(f))) diasPeriodo.push(f);
  const aguaDe = (f) => Number(agua.find((a) => a.usuario_id === usuarioId && a.fecha === f)?.ml) || 0;
  const diasConAgua = diasPeriodo.filter((f) => aguaDe(f) > 0);
  const aguaTotal = diasConAgua.reduce((t, f) => t + aguaDe(f), 0);
  const alcoholTotal = dias.reduce((t, d) => t + d.alcohol, 0);
  const anio = Number(salud?.anio_nacimiento);
  const metaKcal = Number(perfil.meta_calorias) || null;

  return {
    tipo,
    ...r,
    titulo: tituloRango(tipo, r),
    nombre: perfil.nombre || "",
    persona: salud
      ? { edad: anio ? aFecha(r.hasta).getFullYear() - anio : null, sexo: salud.sexo || "", altura: Number(salud.altura_cm) || null, peso: Number(salud.peso_kg) || null, pesoObjetivo: Number(salud.peso_objetivo) || null }
      : null,
    meta: {
      kcal: metaKcal,
      // Los carbos completan la meta de calorías, igual que en Resumen.
      ...(plan && metaKcal ? { p: plan.proteinas, c: Math.max(0, Math.round((metaKcal - plan.proteinas * 4 - plan.grasas * 9) / 4)), g: plan.grasas, objetivo: plan.objetivo, gasto: plan.gasto } : {}),
    },
    dias,
    diasConDatos: conDatos.length,
    promedio: { kcal: promedio((d) => d.total.kcal), p: promedio((d) => d.total.p), c: promedio((d) => d.total.c), g: promedio((d) => d.total.g) },
    microsPromedio: conMicros.length
      ? Object.fromEntries(MICROS.map(({ id }) => [id, conMicros.some((d) => d.micros[id] != null) ? promedio((d) => d.micros[id], conMicros) : null]))
      : null,
    cobertura: kcalTotal > 0 ? Math.min(1, kcalCubiertas / kcalTotal) : 0,
    coberturaMicros,
    diasPeriodo: diasPeriodo.length,
    diasSinComidas: diasPeriodo.filter((f) => !conDatos.some((d) => d.fecha === f)),
    // Agua: el promedio de los días que se cargó y el del período entero (los días sin cargar cuentan como sin dato, no como cero tomado).
    aguaPromedio: diasConAgua.length ? aguaTotal / diasConAgua.length : conAgua.length ? promedio((d) => d.agua, conAgua) : null,
    agua: { diasConRegistro: diasConAgua.length, promedioRegistrados: diasConAgua.length ? aguaTotal / diasConAgua.length : null, promedioPeriodo: diasPeriodo.length ? aguaTotal / diasPeriodo.length : null },
    alcohol: { gramos: alcoholTotal, kcal: alcoholTotal * 7, dias: dias.filter((d) => d.alcohol > 0).length },
    revisar: dias.flatMap((d) => d.comidas.flatMap((c) => c.alimentos.filter((a) => a.revisar.length).map((a) => ({ fecha: d.fecha, comida: c.tipo, nombre: a.nombre, marca: a.marca, problemas: a.revisar })))),
    pesos: pesos.filter((x) => x.fecha >= r.desde && x.fecha <= r.hasta && x.peso_kg).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map((x) => ({ fecha: x.fecha, kg: Number(x.peso_kg) })),
    alimentos: propias.filter((c) => !["fiesta", "resumen"].includes(c.tipo)).flatMap((c) => c.alimentos || []).filter((a) => a.fuente !== "foto"),
  };
}

const macros = (m) => `${miles(m.kcal)} kcal | P ${coma(m.p)} g | C ${coma(m.c)} g | G ${coma(m.g)} g`;
const OBJETIVO = { definir: "bajar grasa cuidando el músculo", mantener: "mantener el peso", bulk: "ganar masa muscular" };
export const cantidadDe = (a) => [a.medida, a.gramos ? `${a.gramos} g` : ""].filter(Boolean).join(", ");
export const notaMicros = (d) => `Son estimaciones (tablas de referencia e IA), no mediciones. Están completos para el ${Math.round(d.cobertura * 100)}% de las calorías.${d.cobertura < 0.8 ? " Lo que falta no está sumado: el consumo real es mayor." : ""}`;

export function lineasPersona(d, conCuerpo) {
  const l = [];
  if (conCuerpo && d.persona) {
    const p = d.persona;
    l.push([p.edad && `${p.edad} años`, p.sexo, p.altura && `${p.altura} cm`, p.peso && `${coma(p.peso)} kg`, p.pesoObjetivo && `peso objetivo ${coma(p.pesoObjetivo)} kg`].filter(Boolean).join(", "));
    if (d.meta.objetivo) l.push(`Objetivo: ${OBJETIVO[d.meta.objetivo] || d.meta.objetivo}. Gasto diario estimado: ${miles(d.meta.gasto)} kcal`);
    if (d.pesos.length > 1) l.push(`Peso en el período: de ${coma(d.pesos[0].kg)} kg (${fechaCorta(d.pesos[0].fecha)}) a ${coma(d.pesos.at(-1).kg)} kg (${fechaCorta(d.pesos.at(-1).fecha)})`);
  }
  if (d.meta.kcal) l.push(`Meta diaria: ${miles(d.meta.kcal)} kcal${d.meta.p ? `, P ${d.meta.p} g, C ${d.meta.c} g, G ${d.meta.g} g` : ""}`);
  return l.filter(Boolean);
}

// Cobertura de un nutriente: si falta el dato en buena parte de lo comido, el total es parcial.
export const textoCobertura = (d, id) => {
  const c = d.coberturaMicros?.[id];
  if (c == null || c >= 0.95) return "";
  return ` [parcial: dato para el ${Math.round(c * 100)}% de las calorías]`;
};

// Días, agua y alcohol del período: qué se cargó y qué no, sin rellenar con ceros lo que no se sabe.
export function lineasPeriodo(d) {
  const l = [];
  if (d.tipo !== "dia") {
    const sin = d.diasSinComidas || [];
    l.push(`Días con comidas: ${d.diasConDatos} de ${d.diasPeriodo}${sin.length ? ` (sin registros: ${sin.map(fechaCorta).join(", ")}; no cuentan en los promedios)` : ""}`);
  }
  const a = d.agua;
  if (a?.diasConRegistro) {
    l.push(d.tipo === "dia"
      ? `Agua: ${coma(a.promedioRegistrados / 1000)} litros`
      : `Agua: cargada ${a.diasConRegistro} de ${d.diasPeriodo} días. Promedio de los días cargados: ${coma(a.promedioRegistrados / 1000)} l. Repartido en todo el período: ${coma(a.promedioPeriodo / 1000)} l por día`);
  } else if (d.aguaPromedio) l.push(`Agua: ${coma(d.aguaPromedio / 1000)} litros por día`);
  else l.push("Agua: sin registros en el período");
  if (d.alcohol?.gramos > 0) l.push(`Alcohol puro: ${coma(d.alcohol.gramos)} g (${miles(d.alcohol.kcal)} kcal)${d.tipo === "dia" ? "" : ` en ${d.alcohol.dias} ${d.alcohol.dias === 1 ? "día" : "días"}`}. Se calcula como ml × graduación × 0,789`);
  if (d.revisar?.length) l.push(`Alimentos para revisar: ${d.revisar.length} (valores que no cierran físicamente; se marcan con REVISAR y no se cambiaron)`);
  return l;
}

// Para pegar en ChatGPT o mandar por mensaje.
export function comoTexto(d, { cuerpo = true } = {}) {
  const l = [`# Registro de comidas: ${d.titulo}`, ...lineasPersona(d, cuerpo)];
  l.push("", `## Promedio por día (${d.diasConDatos} ${d.diasConDatos === 1 ? "día" : "días"} con comidas)`, macros(d.promedio));
  l.push(...lineasPeriodo(d));
  if (d.dias.some((dia) => dia.diferencia)) l.push("Las calorías son las de cada alimento. Si no coinciden con P×4 + C×4 + G×9, cada día dice de dónde sale la diferencia.");
  if (d.microsPromedio) {
    l.push("", "## Micronutrientes, promedio por día", notaMicros(d));
    for (const m of MICROS) {
      const v = d.microsPromedio[m.id];
      if (v != null) l.push(`- ${m.nombre}: ${textoMicro(v, m.unidad)}${m.ref ? ` (referencia: ${m.tope ? "hasta" : "al menos"} ${textoMicro(m.ref, m.unidad)})` : ""}${textoCobertura(d, m.id)}`);
    }
  }
  for (const dia of d.dias) {
    l.push("", `## ${fechaLarga(dia.fecha)}`, `Total: ${macros(dia.total)}${dia.conTotalAparte ? ` (incluye el total de ${dia.conTotalAparte})` : ""}`);
    if (dia.diferencia) l.push(textoDiferencia(dia.diferencia));
    const datos = [
      dia.agua && `agua ${coma(dia.agua / 1000)} l`,
      dia.alcohol > 0 && `alcohol ${coma(dia.alcohol)} g (${miles(dia.alcohol * 7)} kcal)`,
      cuerpo && dia.peso && `peso ${coma(dia.peso)} kg`,
      cuerpo && dia.whoop?.calorias_quemadas && `gasto medido ${miles(dia.whoop.calorias_quemadas)} kcal`,
      cuerpo && dia.whoop?.sueno_horas && `sueño ${coma(dia.whoop.sueno_horas)} h`,
    ].filter(Boolean);
    if (datos.length) l.push(`Además: ${datos.join(", ")}`);
    for (const c of dia.comidas) {
      l.push("", `### ${c.tipo}${c.nombre ? `: ${c.nombre}` : ""}${c.hora ? ` (cargada ${c.hora})` : ""}`, macros(c));
      for (const a of c.alimentos) {
        const cantidad = cantidadDe(a);
        l.push(`- ${a.nombre}${a.marca ? ` (${a.marca})` : ""}${cantidad ? `, ${cantidad}` : ""}: ${macros(a)}${a.alcoholG > 0 ? ` | alcohol ${coma(a.alcoholG)} g` : ""}${a.estimado ? " (estimado)" : ""}${a.ingredientes.length ? `. Ingredientes: ${a.ingredientes.join(", ")}` : ""}${a.revisar.length ? `. REVISAR: ${a.revisar.join("; ")}` : ""}`);
      }
      const micros = MICROS.filter((m) => c.micros[m.id] != null).map((m) => `${m.nombre[0].toLowerCase()}${m.nombre.slice(1)} ${textoMicro(c.micros[m.id], m.unidad)}`);
      if (micros.length) l.push(`Micronutrientes: ${micros.join(", ")}`);
    }
  }
  return l.join("\n");
}

// Una fila por alimento. Con punto y coma y coma decimal, como lo abre Excel en español.
export function comoCSV(d) {
  const celda = (v) => {
    if (v == null) return "";
    if (typeof v === "number") return String(Math.round(v * 100) / 100).replace(".", ",");
    // Un texto que empieza como fórmula no se ejecuta al abrir la planilla.
    const t = /^[=+\-@\t]/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const CLAVES = ["kcal", "p", "c", "g"];
  const filas = [["Fecha", "Comida", "Título", "Alimento", "Marca", "Cantidad", "Gramos", "Calorías (kcal)", "Proteínas (g)", "Carbohidratos (g)", "Grasas (g)", "Alcohol (g)", "Origen", "Revisar", ...MICROS.map((m) => `${m.nombre} (${m.unidad})`)]];
  for (const dia of d.dias) {
    for (const c of dia.comidas) {
      const base = [dia.fecha, c.tipo, c.nombre];
      for (const a of c.alimentos) filas.push([...base, a.nombre, a.marca, a.medida, a.gramos, ...CLAVES.map((k) => a[k]), a.alcoholG || null, a.estimado ? "estimado" : "", a.revisar.join("; "), ...MICROS.map((m) => a.micros?.[m.id])]);
      // Los totales corregidos a mano (o una comida sin alimentos): la diferencia va en su fila, así la suma da igual que en la app.
      const diferencia = CLAVES.map((k) => c[k] - c.alimentos.reduce((t, a) => t + a[k], 0));
      if (Math.abs(diferencia[0]) > 3) filas.push([...base, c.alimentos.length ? "Ajuste del total a mano" : "Total de la comida", "", "", null, ...diferencia, null, "", "", ...MICROS.map(() => null)]);
    }
  }
  return `﻿${filas.map((f) => f.map(celda).join(";")).join("\r\n")}`;
}

export const nombreArchivo = (d, extension) => `comidas-${d.desde}${d.hasta !== d.desde ? `-a-${d.hasta}` : ""}.${extension}`;
