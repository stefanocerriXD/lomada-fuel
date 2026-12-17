// Las fotos de más de 30 días se recomprimen para que entren en el plan gratis (1 GB de Supabase).
// Las nuevas quedan como se subieron. Cada uno achica las suyas desde su celu, de a poco y una vez por día:
// si la foto ya está guardada en el celu se usa esa (no gasta datos); si no, se baja una vez.
// La foto queda en la misma ruta, así que nada más cambia: las comidas, el chat y las recetas siguen igual.
import { supabase } from "./supabase.js";
import { comprimirImagen } from "./imagen.js";

export const LADO_ACHICADA = 1080;
export const CALIDAD_ACHICADA = 0.72;
const POR_VEZ = 20;
// Si al recomprimir no baja al menos un 15 %, no vale la pena perder calidad: queda como estaba.
const AHORRO_MINIMO = 0.85;
const CACHE = "lomada-fotos-v1";
const MARCA = "lomada-achicar-fotos";

let corriendo = false;

const hoy = () => new Date().toLocaleDateString("en-CA");

async function delCelu(ruta) {
  try {
    if (!("caches" in window)) return null;
    const resp = await (await caches.open(CACHE)).match(`/foto-guardada/${encodeURIComponent(ruta)}`);
    return resp ? await resp.blob() : null;
  } catch {
    return null;
  }
}

async function bajar(ruta) {
  const { data, error } = await supabase.storage.from("fotos").download(ruta);
  return error ? null : data;
}

// Devuelve cuántas fotos revisó (para las pruebas). Sin el SQL 081 no hace nada.
export async function achicarFotosViejas(usuarioId) {
  if (corriendo || !usuarioId || (typeof navigator !== "undefined" && navigator.onLine === false)) return 0;
  const marca = `${MARCA}:${usuarioId}`;
  try {
    if (localStorage.getItem(marca) === hoy()) return 0;
  } catch {
    // Sin localStorage se intenta igual: la base no devuelve las que ya se achicaron.
  }
  corriendo = true;
  let revisadas = 0;
  try {
    const { data, error } = await supabase.rpc("mis_fotos_para_achicar", { p_limite: POR_VEZ });
    if (error) return 0;
    for (const { ruta, peso } of data || []) {
      const original = (await delCelu(ruta)) || (await bajar(ruta));
      if (!original) continue;
      const chica = await comprimirImagen(original, LADO_ACHICADA, CALIDAD_ACHICADA).catch(() => null);
      if (!chica) continue;
      let despues = Number(peso) || original.size;
      if (chica.size < despues * AHORRO_MINIMO) {
        const { error: errSubida } = await supabase.storage.from("fotos").upload(ruta, chica, { contentType: "image/jpeg", upsert: true });
        if (errSubida) continue;
        despues = chica.size;
      }
      await supabase.rpc("anotar_foto_achicada", { p_ruta: ruta, p_antes: Number(peso) || original.size, p_despues: despues });
      revisadas += 1;
    }
    try {
      localStorage.setItem(marca, hoy());
    } catch {
      // Nada.
    }
    return revisadas;
  } finally {
    corriendo = false;
  }
}
