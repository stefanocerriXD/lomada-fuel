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

export async function leerLogros(usuarioId) {
  try {
    const db = await abrir();
    const dato = await new Promise((ok, mal) => {
      const pedido = db.transaction(ALMACEN, "readonly").objectStore(ALMACEN).get(usuarioId);
      pedido.onsuccess = () => ok(pedido.result);
      pedido.onerror = () => mal(pedido.error);
    });
    db.close();
    if (!dato || dato.version !== VERSION || !dato.cursor || !Array.isArray(dato.filas)) return null;
    return dato;
  } catch {
    return null;
  }
}

export async function guardarLogros(usuarioId, filas, cursor) {
  try {
    const db = await abrir();
    await new Promise((ok, mal) => {
      const tx = db.transaction(ALMACEN, "readwrite");
      tx.objectStore(ALMACEN).put({ version: VERSION, filas, cursor }, usuarioId);
      tx.oncomplete = ok;
      tx.onerror = () => mal(tx.error);
    });
    db.close();
  } catch {
    // Sin lugar o navegación privada: la próxima vez se baja todo.
  }
}

// La "actualizado_en" más nueva (SQL 077); vacío si la base todavía no tiene la columna.
export const cursorDe = (filas) => filas.reduce((m, c) => (c.actualizado_en && c.actualizado_en > m ? c.actualizado_en : m), "");
