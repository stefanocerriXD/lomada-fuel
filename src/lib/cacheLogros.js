// Tu historia completa de comidas (para los logros) queda guardada en el celu: al abrir la app se baja solo
// lo que cambió desde la última vez, no toda la historia de nuevo. Si algo falla, se baja todo como antes.
const BASE = "lomada-cache";
const ALMACEN = "logros";
const VERSION = 1;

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

async function leerDato(clave) {
  try {
    const db = await abrir();
    const dato = await new Promise((ok, mal) => {
      const pedido = db.transaction(ALMACEN, "readonly").objectStore(ALMACEN).get(clave);
      pedido.onsuccess = () => ok(pedido.result);
      pedido.onerror = () => mal(pedido.error);
    });
    db.close();
    return dato && dato.version === VERSION && Array.isArray(dato.filas) ? dato : null;
  } catch {
    return null;
  }
}

export async function leerLogros(usuarioId) {
  const dato = await leerDato(usuarioId);
  return dato?.cursor ? dato : null;
}

async function guardarDato(clave, dato) {
  try {
    const db = await abrir();
    await new Promise((ok, mal) => {
      const tx = db.transaction(ALMACEN, "readwrite");
      tx.objectStore(ALMACEN).put({ ...dato, version: VERSION }, clave);
      tx.oncomplete = ok;
      tx.onerror = () => mal(tx.error);
    });
    db.close();
  } catch {
    // Sin lugar o navegación privada: la próxima vez se baja todo.
  }
}

export const guardarLogros = (usuarioId, filas, cursor) => guardarDato(usuarioId, { filas, cursor });

// Lo del grupo (comidas de la ventana, estrellas y reacciones) también queda en el celu, una copia por grupo.
// "completaEn": cuándo se bajó entero por última vez; cada tanto se baja todo de nuevo por las dudas.
export const leerGrupo = (clave) => leerDato(`grupo:${clave}`);
export const guardarGrupo = (clave, dato) => guardarDato(`grupo:${clave}`, dato);

// Al cerrar sesión no queda nada del grupo en el teléfono.
export async function borrarCache() {
  try {
    const db = await abrir();
    await new Promise((ok, mal) => {
      const tx = db.transaction(ALMACEN, "readwrite");
      tx.objectStore(ALMACEN).clear();
      tx.oncomplete = ok;
      tx.onerror = () => mal(tx.error);
    });
    db.close();
  } catch {
    // Nada que borrar.
  }
}

// La "actualizado_en" más nueva (SQL 077); vacío si la base todavía no tiene la columna.
export const cursorDe = (filas) => filas.reduce((m, c) => (c.actualizado_en && c.actualizado_en > m ? c.actualizado_en : m), "");
