import { supabase } from "./supabase.js";
import { comprimirImagen } from "./imagen.js";

async function encabezados() {
  const { data } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${data.session?.access_token}` };
}

async function leer(resp) {
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json.error || "No se pudo completar la consulta");
  return json;
}

export async function accionWhoop(accion, forzar = false) {
  const params = new URLSearchParams({ accion, ...(forzar ? { forzar: "1" } : {}) });
  const resp = await fetch(`/api/whoop?${params}`, { method: "POST", headers: await encabezados() });
  return leer(resp);
}

// Una notificación que no sale no debe frenar lo que hizo la persona.
export async function avisarGrupo(tipo, id, nombre) {
  try {
    await fetch("/api/notificar", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await encabezados()) },
      body: JSON.stringify({ tipo, id, nombre }),
      // Si quien publica cierra la app enseguida, el pedido igual termina y el aviso sale.
      keepalive: true,
    });
  } catch {
    // Sin conexión no hay aviso.
  }
}

// Panel del dueño: una notificación a todos. Devuelve a cuántos celulares llegó o qué pasó.
const ERRORES_ANUNCIO = {
  no_sos_dueno: "Solo el dueño de la app puede mandar avisos a todos.",
  texto_invalido: "Revisá el título y el texto.",
  muy_seguido: "Ya se mandó un aviso hace menos de 10 minutos.",
  falta_sql: "Falta correr el SQL 058 en Supabase.",
};
export async function mandarAnuncio({ titulo, cuerpo, vista }) {
  try {
    const r = await fetch("/api/notificar", {
      method: "POST",
      headers: { "content-type": "application/json", ...(await encabezados()) },
      body: JSON.stringify({ tipo: "anuncio", titulo, cuerpo, vista }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: ERRORES_ANUNCIO[datos.error] || "No se pudo mandar. Probá de nuevo." };
    return { ok: true, enviadas: datos.enviadas || 0 };
  } catch {
    return { ok: false, error: "Sin conexión. Probá de nuevo." };
  }
}

// Lo que dictaste ("dos empanadas y una coca"): Gemini lo pasa a alimentos con cantidades.
export async function reconocerTexto(texto) {
  const resp = await fetch("/api/reconocer", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await encabezados()) },
    body: JSON.stringify({ modo: "texto", texto }),
  });
  if (resp.status === 503) {
    ia.apagada = true;
    const error = new Error("La IA todavía no está activada");
    error.apagado = true;
    throw error;
  }
  return leer(resp);
}

// Pedidos a la IA sin foto: armar un plato con sus ingredientes, corregir una comida, estimar micronutrientes.
async function pedirTexto(cuerpo) {
  const resp = await fetch("/api/reconocer", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await encabezados()) },
    body: JSON.stringify(cuerpo),
  });
  if (resp.status === 503) {
    ia.apagada = true;
    const error = new Error("La IA todavía no está activada");
    error.apagado = true;
    throw error;
  }
  return leer(resp);
}
const livianos = (items) => items.map((i) => ({ nombre: i.nombre, gramos: i.gramos }));
export const armarPlato = (texto, aclaracion = "", actuales = []) => pedirTexto({ modo: "armar", texto, aclaracion, actuales: livianos(actuales) });
export const corregirComida = (texto, actuales) => pedirTexto({ modo: "corregir", texto, actuales: livianos(actuales) });
export const estimarMicros = async (nombres) => (await pedirTexto({ modo: "micros", alimentos: nombres })).micros || [];

// "¿Qué puedo comer?" con lo que escribiste: Gemini arma 3 opciones para lo que te falta del día.
export async function sugerirConIA(datos) {
  const resp = await fetch("/api/sugerir", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await encabezados()) },
    body: JSON.stringify(datos),
  });
  if (resp.status === 503) {
    ia.apagada = true;
    const error = new Error("La IA todavía no está activada");
    error.apagado = true;
    throw error;
  }
  return leer(resp);
}

export const URL_SALUD = `${window.location.origin}/api/salud`;

// Enlace de iCloud del Atajo compartido, sin ninguna llave adentro.
export const ATAJO_SALUD = "https://www.icloud.com/shortcuts/55d8f38bf6544514a40b1bb5f0d24a1b";

// Nombre con el que se instala el Atajo compartido.
export const NOMBRE_ATAJO = "Lomada fuel compartido";

const memoria = new Map();

export async function buscarAlimentos(texto, signal) {
  const clave = texto.trim().toLowerCase();
  if (memoria.has(clave)) return memoria.get(clave);
  const resp = await fetch(`/api/alimentos?q=${encodeURIComponent(clave)}`, { headers: await encabezados(), signal });
  const json = await leer(resp);
  if (!json.parcial) memoria.set(clave, json);
  return json;
}

export async function buscarCodigo(codigo) {
  const resp = await fetch(`/api/alimentos?codigo=${encodeURIComponent(codigo)}`, { headers: await encabezados() });
  return (await leer(resp)).alimento;
}

// Si en Vercel todavía no está la clave de Gemini, no se vuelve a intentar en esta sesión.
export const ia = { apagada: false };

// La foto viaja chica (alcanza para reconocer el plato) y la analiza Gemini desde /api/reconocer.
// Para una etiqueta va más grande: los números son chicos.
export async function reconocerFoto(blob, modo = "plato") {
  const chica = await comprimirImagen(blob, modo === "etiqueta" ? 1600 : 1024, modo === "etiqueta" ? 0.85 : 0.75);
  const imagen = await new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).split(",")[1]);
    lector.onerror = () => rechazar(new Error("No se pudo leer la foto"));
    lector.readAsDataURL(chica);
  });
  const resp = await fetch("/api/reconocer", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await encabezados()) },
    body: JSON.stringify({ imagen, modo }),
  });
  if (resp.status === 503) {
    ia.apagada = true;
    const error = new Error("El reconocimiento de fotos todavía no está activado");
    error.apagado = true;
    throw error;
  }
  return leer(resp);
}
