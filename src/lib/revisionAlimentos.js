// Ajustes > Revisar mis alimentos: recorre todo lo que cargaste (lo que ya está en el celu, sin consultas nuevas),
// junta cada alimento con todos sus registros y marca lo que no cierra. Nada se cambia sin tu aprobación,
// y antes de cambiar se guarda un respaldo para poder deshacer.
import { macrosDeItem } from "./macros.js";
import { claveAlimento, revisar, valoresDe } from "./validarAlimento.js";

const ORIGENES = {
  importado: "Importado de otra app",
  etiqueta: "Etiqueta escaneada",
  app: "Producto guardado en la app",
  usuario: "Producto guardado en la app",
  argentina: "Open Food Facts",
  mundo: "Open Food Facts",
  usda: "USDA",
  tipico: "Lista de la app",
  manual: "Cargado a mano",
  receta: "Receta",
  trago: "Trago",
};
export function origenDe(a) {
  if (a.ia === "armado") return "Calculado con IA";
  if (a.ia === "correccion") return "Corregido con IA";
  if (a.ia) return "Estimado por la IA";
  return ORIGENES[a.fuente] || "Sin dato del origen";
}

const redondo = (n, d = 1) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;

// Cada alimento distinto con sus registros, sus problemas y, si hay, una propuesta de la lista de referencia.
export function auditar(comidas, usuarioId) {
  const grupos = new Map();
  for (const c of comidas || []) {
    if (c.usuario_id !== usuarioId || c.planeada || c.tipo === "resumen" || c.tipo === "fiesta") continue;
    (Array.isArray(c.alimentos) ? c.alimentos : []).forEach((a, indice) => {
      if (!a?.nombre || a.fuente === "foto") return;
      const clave = claveAlimento(a);
      if (!clave.replace("|", "").trim()) return;
      let g = grupos.get(clave);
      if (!g) {
        g = { clave, nombre: a.nombre, marca: a.marca || "", registros: [], problemas: new Map(), origenes: new Set(), propuesta: null, valores: new Map() };
        grupos.set(clave, g);
      }
      const { problemas, propuesta } = revisar(a);
      const v = valoresDe(a);
      g.registros.push({ comidaId: c.id, indice, fecha: c.fecha, problemas: problemas.map((p) => p.id), base: v.base, kcal: v.valores.kcal });
      g.origenes.add(origenDe(a));
      for (const p of problemas) if (!g.problemas.has(p.id)) g.problemas.set(p.id, p);
      if (!g.propuesta && propuesta) g.propuesta = propuesta;
      // Los valores de cada versión (cada 100 g o por porción), para mostrar y para ver si hay duplicados distintos.
      const firma = `${v.base}:${Math.round(v.valores.kcal)}`;
      if (!g.valores.has(firma)) g.valores.set(firma, { base: v.base, ...Object.fromEntries(Object.entries(v.valores).map(([k, x]) => [k, redondo(x)])), registros: 0 });
      g.valores.get(firma).registros += 1;
    });
  }

  const lista = [];
  for (const g of grupos.values()) {
    const porPeso = [...g.valores.values()].filter((x) => x.base === "100 g" && x.kcal > 0);
    if (porPeso.length > 1) {
      const kcal = porPeso.map((x) => x.kcal);
      const [min, max] = [Math.min(...kcal), Math.max(...kcal)];
      if (max > min * 1.25 && max - min > 15) {
        g.problemas.set("duplicado", { id: "duplicado", texto: `el mismo alimento tiene valores distintos según el registro (${[...new Set(kcal.map(Math.round))].sort((a, b) => a - b).join(" y ")} kcal cada 100 g)`, grave: false });
        // Si hay una referencia, los que se alejan de ella son los que hay que mirar; si no, los que no son la versión más usada.
        const comun = porPeso.sort((a, b) => b.registros - a.registros)[0].kcal;
        const ref = g.propuesta?.por100.kcal;
        for (const r of g.registros) {
          const lejos = ref ? Math.abs(r.kcal - ref) / ref > 0.25 : Math.abs(r.kcal - comun) > Math.max(15, comun * 0.25);
          if (r.base === "100 g" && lejos && !r.problemas.includes("duplicado")) r.problemas.push("duplicado");
        }
      }
    }
    if (!g.problemas.size) continue;
    const afectados = g.registros.filter((r) => r.problemas.length);
    if (!afectados.length) continue;
    const graves = [...g.problemas.values()].some((p) => p.grave);
    lista.push({
      clave: g.clave,
      nombre: g.nombre,
      marca: g.marca,
      origen: [...g.origenes].join(", "),
      usos: g.registros.length,
      afectados,
      problemas: [...g.problemas.values()],
      graves,
      valores: [...g.valores.values()].sort((a, b) => b.registros - a.registros),
      propuesta: g.propuesta,
      // Con la propuesta se puede corregir lo que tiene peso (o lo que se puede pesar por sus calorías).
      corregible: Boolean(g.propuesta),
    });
  }
  // Primero lo que más usás; a igual uso, lo físicamente imposible.
  return lista.sort((a, b) => b.usos - a.usos || Number(b.graves) - Number(a.graves) || a.nombre.localeCompare(b.nombre));
}

// El alimento con los valores de la referencia, para el mismo peso. Si no se sabía el peso (por porción, importado
// con solo calorías), se calcula con sus calorías: queda marcado como estimado.
export function corregirAlimento(a, propuesta, fecha) {
  const antes = macrosDeItem(a);
  const p100 = propuesta.por100;
  const conPeso = Number(a.gramos) > 0 && !a.porPorcion;
  const gramos = conPeso ? Number(a.gramos) : antes.kcal > 0 && p100.kcal > 0 ? redondo((antes.kcal * 100) / p100.kcal) : null;
  if (!gramos) return null;
  const mantieneMedida = conPeso && a.unidad?.g > 0 && Math.abs(Number(a.cantidad) * a.unidad.g - gramos) < 0.5;
  const nuevo = {
    ...a,
    por100: { kcal: p100.kcal, p: p100.p, c: p100.c, g: p100.g },
    gramos,
    unidad: mantieneMedida ? a.unidad : { nombre: "g", g: 1 },
    cantidad: mantieneMedida ? a.cantidad : gramos,
    revisado: { fecha, fuente: propuesta.fuente, referencia: propuesta.nombre, antes: { ...antes, gramos: conPeso ? gramos : null }, ...(conPeso ? {} : { pesoEstimado: true }) },
  };
  delete nuevo.porPorcion;
  delete nuevo.estimado;
  if (!conPeso) nuevo.estimado = true;
  const despues = macrosDeItem(nuevo);
  Object.assign(nuevo, { kcal: redondo(despues.kcal), p: redondo(despues.p), c: redondo(despues.c), g: redondo(despues.g) });
  return { nuevo, antes, despues };
}

// La comida con los alimentos corregidos y sus totales movidos solo por la diferencia (los ajustes a mano se respetan).
export function corregirComida(comida, indices, propuesta, fecha) {
  const alimentos = [...comida.alimentos];
  const delta = { kcal: 0, p: 0, c: 0, g: 0 };
  let cambios = 0;
  for (const i of indices) {
    const r = alimentos[i] && corregirAlimento(alimentos[i], propuesta, fecha);
    if (!r) continue;
    alimentos[i] = r.nuevo;
    for (const k of Object.keys(delta)) delta[k] += r.despues[k] - r.antes[k];
    cambios += 1;
  }
  if (!cambios) return null;
  return {
    alimentos,
    calorias: Math.max(0, Math.round((Number(comida.calorias) || 0) + delta.kcal)),
    proteinas: Math.max(0, redondo((Number(comida.proteinas) || 0) + delta.p)),
    carbohidratos: Math.max(0, redondo((Number(comida.carbohidratos) || 0) + delta.c)),
    grasas: Math.max(0, redondo((Number(comida.grasas) || 0) + delta.g)),
  };
}

// Lo que cambiaría en total, para mostrarlo antes de aprobar.
export function impactoDe(grupo, comidasPorId, fecha) {
  const t = { registros: 0, kcal: 0, p: 0, c: 0, g: 0 };
  if (!grupo.propuesta) return t;
  for (const r of grupo.afectados) {
    const a = comidasPorId.get(r.comidaId)?.alimentos?.[r.indice];
    const x = a && corregirAlimento(a, grupo.propuesta, fecha);
    if (!x) continue;
    t.registros += 1;
    for (const k of ["kcal", "p", "c", "g"]) t[k] += x.despues[k] - x.antes[k];
  }
  return t;
}

// Respaldo en el celu de las comidas tal como estaban, para deshacer. Se guardan las últimas correcciones.
const CLAVE_RESPALDO = "lomada-respaldo-revision";
export function guardarRespaldo(usuarioId, nombre, comidas) {
  const lista = leerRespaldos(usuarioId);
  lista.unshift({ fecha: new Date().toISOString(), nombre, comidas });
  try {
    localStorage.setItem(`${CLAVE_RESPALDO}:${usuarioId}`, JSON.stringify(lista.slice(0, 10)));
    return true;
  } catch {
    return false;
  }
}
export function leerRespaldos(usuarioId) {
  try {
    const v = JSON.parse(localStorage.getItem(`${CLAVE_RESPALDO}:${usuarioId}`) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function quitarRespaldo(usuarioId, fecha) {
  try {
    localStorage.setItem(`${CLAVE_RESPALDO}:${usuarioId}`, JSON.stringify(leerRespaldos(usuarioId).filter((r) => r.fecha !== fecha)));
  } catch {
    // Nada.
  }
}

// Lo que se marcó como "está bien así" no vuelve a aparecer (salvo que cambien sus valores).
const CLAVE_OK = "lomada-alimentos-ok";
const firmaOk = (g) => `${g.clave}#${g.valores.map((v) => `${v.base}:${Math.round(v.kcal)}`).join(",")}`;
export function leerVistos(usuarioId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(`${CLAVE_OK}:${usuarioId}`) || "[]"));
  } catch {
    return new Set();
  }
}
export function marcarVisto(usuarioId, grupo) {
  const vistos = leerVistos(usuarioId);
  vistos.add(firmaOk(grupo));
  try {
    localStorage.setItem(`${CLAVE_OK}:${usuarioId}`, JSON.stringify([...vistos].slice(-500)));
  } catch {
    // Nada.
  }
}
export const estaVisto = (vistos, grupo) => vistos.has(firmaOk(grupo));

// El informe completo, para Excel: un alimento por fila con todo lo pedido para revisar.
export function informeCSV(grupos, comidasPorId, fecha) {
  const celda = (v) => {
    if (v == null) return "";
    if (typeof v === "number") return String(redondo(v, 2)).replace(".", ",");
    const t = /^[=+\-@\t]/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const valores = (v) => `${v.base}: ${Math.round(v.kcal)} kcal, P ${v.p} g, C ${v.c} g, G ${v.g} g${v.alcohol ? `, alcohol ${v.alcohol} g` : ""} (${v.registros} ${v.registros === 1 ? "registro" : "registros"})`;
  const filas = [["Alimento", "Marca", "Valores actuales", "Anomalía", "Grave", "Fuente original", "Valores propuestos (cada 100 g)", "Fuente de la corrección", "Confianza", "Registros totales", "Registros afectados", "Cambio total en kcal si se corrige"]];
  for (const g of grupos) {
    const p = g.propuesta;
    const imp = impactoDe(g, comidasPorId, fecha);
    filas.push([
      g.nombre, g.marca, g.valores.map(valores).join(" | "), g.problemas.map((x) => x.texto).join("; "), g.graves ? "sí" : "no", g.origen,
      p ? `${p.nombre}${p.estado ? ` (${p.estado})` : ""}: ${p.por100.kcal} kcal, P ${p.por100.p} g, C ${p.por100.c} g, G ${p.por100.g} g` : "sin propuesta: revisar con la etiqueta",
      p ? p.fuente : "", p ? p.confianza : "", g.usos, g.afectados.length, p ? Math.round(imp.kcal) : null,
    ]);
  }
  return `﻿${filas.map((f) => f.map(celda).join(";")).join("\r\n")}`;
}
