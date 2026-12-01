// El video del Wrapped queda guardado en el celu (IndexedDB) después de verlo una vez:
// así se puede compartir o guardar al toque, sin volver a pasarlo. Solo de meses ya cerrados.
import { fechaLocal } from "./fechas.js";
import { mesAnterior } from "./wrapped.js";

const BASE = "lomada-wrapped";
const ALMACEN = "videos";
// Sube cuando cambia cómo se arma: lo guardado antes se descarta (el 1/12 se guardaban grabaciones con la duración rota).
const VERSION = 2;
export const EVENTO_VIDEO = "lomada:wrapped-video";

function abrir() {
  return new Promise((ok, mal) => {
    try {
      if (typeof indexedDB === "undefined") return mal(new Error("sin indexedDB"));
      const pedido = indexedDB.open(BASE, 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore(ALMACEN);
      pedido.onsuccess = () => ok(pedido.result);
      pedido.onerror = () => mal(pedido.error);
    } catch (e) {
      mal(e);
    }
  });
}

const enCurso = (mes) => mes >= fechaLocal().slice(0, 7);

export async function guardarVideoMes(mes, archivo) {
  if (!archivo || enCurso(mes)) return;
  try {
    const db = await abrir();
    await new Promise((ok, mal) => {
      const tx = db.transaction(ALMACEN, "readwrite");
      const almacen = tx.objectStore(ALMACEN);
      almacen.put({ blob: archivo, nombre: archivo.name, tipo: archivo.type, version: VERSION }, mes);
      // Solo el del mes anterior (y este): no se llena el celu de videos viejos.
      const queda = new Set([mes, mesAnterior(fechaLocal())]);
      const claves = almacen.getAllKeys();
      claves.onsuccess = () => claves.result.filter((c) => !queda.has(c)).forEach((c) => almacen.delete(c));
      tx.oncomplete = ok;
      tx.onerror = () => mal(tx.error);
    });
    db.close();
    window.dispatchEvent(new CustomEvent(EVENTO_VIDEO, { detail: { mes } }));
  } catch {
    // Sin lugar o navegación privada: se vuelve a armar la próxima vez.
  }
}

export async function leerVideoMes(mes) {
  if (enCurso(mes)) return null;
  try {
    const db = await abrir();
    const dato = await new Promise((ok, mal) => {
      const pedido = db.transaction(ALMACEN, "readonly").objectStore(ALMACEN).get(mes);
      pedido.onsuccess = () => ok(pedido.result);
      pedido.onerror = () => mal(pedido.error);
    });
    db.close();
    if (!dato?.blob || dato.version !== VERSION) return null;
    return new File([dato.blob], dato.nombre || `lomada-${mes}.mp4`, { type: dato.tipo || dato.blob.type });
  } catch {
    return null;
  }
}

// Cuánto dura un video según el celu (null si no lo puede abrir). Sirve para no guardar uno con la duración rota.
export function duracionDe(archivo) {
  return new Promise((ok) => {
    if (typeof document === "undefined") return ok(null);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    const url = URL.createObjectURL(archivo);
    let listo = false;
    const fin = (d) => {
      if (listo) return;
      listo = true;
      clearTimeout(espera);
      URL.revokeObjectURL(url);
      ok(d);
    };
    const espera = setTimeout(() => fin(null), 6000);
    video.onloadedmetadata = () => fin(Number(video.duration));
    video.onerror = () => fin(null);
    video.src = url;
  });
}

// ¿Dura lo que tiene que durar? (con un margen; una duración rota da horas o infinito).
export const duracionBien = (d, esperada) => Number.isFinite(d) && Math.abs(d - esperada) < 4;
