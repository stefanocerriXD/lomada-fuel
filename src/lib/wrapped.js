// El Wrapped del mes: tu mes en Lomada Fuel con números, tus mejores platos y lo que más comiste.
// Todo sale de lo cargado (sin IA ni gastos). Se arma con tu historia completa (comidasLogros).
import { sumarComidas } from "./macros.js";
import { fechaLocal } from "./fechas.js";
import { puntajesPorComida, votable, PREFIJO_CHEF } from "./estrellas.js";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// Los alimentos de verdad (sin el "Importado" ni el que dejó la foto), como en DetalleAlimentos.
const alimentosVisibles = (lista) => lista.filter((a) => a.fuente !== "foto" && !/^(importado|foto)$/i.test(a.nombre || ""));
const normal = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// "2026-11" → "noviembre". El mes del Wrapped: el anterior (los primeros días del mes) o el que pidas.
export const nombreMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];
export function mesAnterior(hoy = fechaLocal()) {
  const [a, m] = hoy.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
// El cartel aparece los primeros días del mes (del 1 al 5).
export const wrappedListo = (hoy = fechaLocal()) => Number(hoy.slice(8, 10)) <= 5;

const diasDelMes = (mes) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(a, m, 0).getDate();
};

export function armarWrapped({ mes, usuarioId, comidas = [], puntajes = [], medallas = [], agua = [], registros = [] }) {
  const delMes = comidas.filter((c) => c.usuario_id === usuarioId && String(c.fecha).startsWith(mes) && !c.planeada);
  const platos = delMes.filter((c) => !["resumen", "fiesta"].includes(c.tipo));
  const fechas = [...new Set(delMes.map((c) => c.fecha))].sort();

  // Racha más larga del mes: días seguidos con algo cargado.
  let racha = 0;
  let actual = 0;
  let anterior = null;
  for (const f of fechas) {
    const seguido = anterior && (new Date(`${f}T12:00:00`) - new Date(`${anterior}T12:00:00`)) / 86400000 === 1;
    actual = seguido ? actual + 1 : 1;
    racha = Math.max(racha, actual);
    anterior = f;
  }

  // Calorías por día (con lo que haya: platos y el total importado).
  const porDia = fechas.map((f) => ({ fecha: f, ...sumarComidas(delMes.filter((c) => c.fecha === f)) })).map((d) => ({ ...d, kcal: Math.round(d.kcal) })).filter((d) => d.kcal > 0);
  const promedioDe = (k) => (porDia.length ? Math.round(porDia.reduce((t, d) => t + (Number(d[k]) || 0), 0) / porDia.length) : 0);
  const promedio = promedioDe("kcal");
  const macrosDia = { p: promedioDe("p"), c: promedioDe("c"), g: promedioDe("g") };
  const diaPesado = porDia.reduce((m, d) => (!m || d.kcal > m.kcal ? d : m), null);

  // Fotos: las de cada comida (más las extra y el postre).
  const fotos = delMes.reduce((t, c) => t + [c.foto_path, ...(c.fotos_extra || []), c.postre_foto].filter(Boolean).length, 0);

  // Lo que más comiste (cada alimento cuenta una vez por comida) y la comida del día que más cargaste.
  const veces = new Map();
  for (const c of platos) {
    for (const nombre of new Set(alimentosVisibles(c.alimentos || []).map((a) => a.nombre).filter(Boolean))) {
      const clave = normal(nombre);
      const previo = veces.get(clave);
      veces.set(clave, { nombre: previo?.nombre || nombre, veces: (previo?.veces || 0) + 1 });
    }
  }
  const masComido = [...veces.values()].sort((a, b) => b.veces - a.veces).slice(0, 3);

  // Estrellas: las que recibieron tus platos con foto, tu mejor plato y el top 3; y las que pusiste vos.
  const porComida = puntajesPorComida(puntajes);
  const puntuados = platos
    .filter((c) => votable(c) && porComida.get(c.id)?.votos > 0)
    .map((c) => ({ comida: c, ...porComida.get(c.id) }))
    .sort((a, b) => b.promedio - a.promedio || b.votos - a.votos);
  const recibidas = puntuados.reduce((t, p) => t + p.suma, 0);
  const votosRecibidos = puntuados.reduce((t, p) => t + p.votos, 0);
  const diste = puntajes.filter((p) => p.usuario_id === usuarioId && String(p.creado_en || "").startsWith(mes)).length;
  const semanasChef = medallas.filter((m) => m.usuario_id === usuarioId && String(m.codigo).startsWith(PREFIJO_CHEF) && m.codigo.slice(PREFIJO_CHEF.length).startsWith(mes)).length;

  // Fiesta, agua y gym.
  const noches = delMes.filter((c) => c.tipo === "fiesta");
  const vasos = noches.reduce((t, c) => t + (Array.isArray(c.alimentos) ? c.alimentos.length : 0), 0);
  const litros = agua.filter((a) => (!a.usuario_id || a.usuario_id === usuarioId) && String(a.fecha).startsWith(mes)).reduce((t, a) => t + (Number(a.ml) || 0), 0) / 1000;
  const diasGym = new Set(registros.filter((r) => r.codigo === "gym" && String(r.fecha).startsWith(mes)).map((r) => r.fecha)).size;

  return {
    mes,
    nombre: nombreMes(mes),
    diasDelMes: diasDelMes(mes),
    comidas: platos.length,
    fotos,
    dias: fechas.length,
    racha,
    promedio,
    macrosDia,
    diaPesado,
    masComido,
    mejores: puntuados.slice(0, 3),
    recibidas,
    votosRecibidos,
    promedioEstrellas: votosRecibidos ? recibidas / votosRecibidos : 0,
    diste,
    semanasChef,
    noches: noches.length,
    vasos,
    litros: Math.round(litros * 10) / 10,
    diasGym,
    vacio: platos.length === 0,
  };
}

// Tu puesto en las estrellas del grupo en el mes: por persona, el promedio de las estrellas que recibieron
// sus platos con foto (como el ranking de la semana). `comidas`: las del grupo en el mes; `miembros`: ids del grupo.
export function puestoEstrellasMes({ mes, usuarioId, comidas = [], puntajes = [], miembros = [] }) {
  const porComida = puntajesPorComida(puntajes);
  const delGrupo = new Set(miembros);
  const porPersona = new Map();
  for (const c of comidas) {
    if (!delGrupo.has(c.usuario_id) || !String(c.fecha).startsWith(mes) || !votable(c)) continue;
    const d = porComida.get(c.id);
    if (!d?.votos) continue;
    const p = porPersona.get(c.usuario_id) || { usuarioId: c.usuario_id, votos: 0, suma: 0 };
    p.votos += d.votos;
    p.suma += d.suma;
    porPersona.set(c.usuario_id, p);
  }
  const ranking = [...porPersona.values()]
    .map((p) => ({ ...p, promedio: p.suma / p.votos }))
    .sort((a, b) => b.promedio - a.promedio || b.votos - a.votos);
  const indice = ranking.findIndex((p) => p.usuarioId === usuarioId);
  if (indice < 0 || ranking.length < 2) return null;
  return { puesto: indice + 1, total: ranking.length, promedio: ranking[indice].promedio, votos: ranking[indice].votos };
}
