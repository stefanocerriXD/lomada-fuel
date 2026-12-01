// Prepara el Wrapped de un mes: los números (con tu puesto en las estrellas del grupo), las fotos firmadas y bajadas,
// y las escenas listas para dibujar. Lo usan la presentación (WrappedMes) y el video que se arma solo (GeneradorWrapped).
import { useEffect, useMemo, useRef, useState } from "react";
import { useDatos } from "./datos.jsx";
import { supabase } from "./supabase.js";
import { armarWrapped, puestoEstrellasMes } from "./wrapped.js";
import { prepararWrapped } from "./videoWrapped.js";
import { datosMarco, FORMAS_MARCO, HUECO_MARCO, marcoDe } from "../componentes/Base.jsx";

// Las fotos: las de los mejores platos y, para el mosaico del final, esas y las últimas del mes (hasta 6).
function rutasDe(w, comidas) {
  const foto = (c) => c.foto_path || c.postre_foto || null;
  const mejores = w.mejores.map((p) => foto(p.comida));
  const delMes = comidas
    .filter((c) => c.usuario_id === w.usuarioId && String(c.fecha).startsWith(w.mes) && !["resumen", "fiesta"].includes(c.tipo) && foto(c))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .map(foto);
  return { mejores, mosaico: [...new Set([...mejores.filter(Boolean), ...delMes])].slice(0, 6) };
}

// Las comidas del grupo en el mes, solo lo justo para el puesto en las estrellas (la app guarda 21 días nomás).
async function comidasDelGrupo(mes) {
  try {
    const { data, error } = await supabase.from("comidas").select("id, usuario_id, fecha, tipo, foto_path, postre_foto, privada, planeada").gte("fecha", `${mes}-01`);
    return error ? [] : (data || []).filter((c) => String(c.fecha).startsWith(mes));
  } catch {
    return [];
  }
}

export function useArmadoWrapped(mes) {
  const { usuario, perfiles, comidasLogros, puntajes, extras, aguaLogros, registrosLogros, fotos, firmarRutas } = useDatos();
  // Se arma una sola vez, cuando ya está toda tu historia y las estrellas (si después llega algo, no se rearma a la mitad).
  // Las estrellas se esperan un rato; si no llegan, se arma sin ellas.
  const [w, setW] = useState(null);
  const [sinEstrellas, setSinEstrellas] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSinEstrellas(true), 2500);
    return () => clearTimeout(t);
  }, []);
  const contando = useRef(false);
  useEffect(() => {
    if (w || contando.current || !comidasLogros || (puntajes === null && !sinEstrellas)) return;
    contando.current = true;
    (async () => {
      const base = armarWrapped({ mes, usuarioId: usuario.id, comidas: comidasLogros, puntajes: puntajes || [], medallas: extras.medallas || [], agua: aguaLogros, registros: registrosLogros });
      const ranking = base.vacio ? null : puestoEstrellasMes({ mes, usuarioId: usuario.id, comidas: await comidasDelGrupo(mes), puntajes: puntajes || [], miembros: Object.keys(perfiles) });
      setW({ ...base, usuarioId: usuario.id, ranking });
    })();
  }, [w, mes, usuario.id, perfiles, comidasLogros, puntajes, sinEstrellas, extras.medallas, aguaLogros, registrosLogros]);
  const rutas = useMemo(() => (w && !w.vacio ? rutasDe(w, comidasLogros) : null), [w]); // eslint-disable-line react-hooks/exhaustive-deps

  // Primero se firman las fotos (las del mes pasado pueden estar fuera de la ventana) y con esos links se arma.
  const fotosAhora = useRef(fotos);
  fotosAhora.current = fotos;
  const yo = perfiles[usuario.id];
  const [armado, setArmado] = useState(null);
  useEffect(() => {
    if (!rutas) return undefined;
    let vivo = true;
    (async () => {
      const firmados = (await firmarRutas([...rutas.mejores, ...rutas.mosaico, yo?.foto_path]).catch(() => null)) || {};
      const url = (r) => (r ? firmados[r] || fotosAhora.current[r] || null : null);
      const marco = marcoDe(yo?.nivel);
      const perfil = yo ? {
        nombre: yo.nombre, color: yo.color, nivel: yo.nivel || 0, marco,
        forma: marco ? FORMAS_MARCO[marco] || null : null, hueco: marco ? HUECO_MARCO[marco] ?? 8.5 : 0,
        nombreMarco: marco ? datosMarco(marco)?.[2] : null,
        foto: yo.foto || url(yo.foto_path),
      } : null;
      let listo = await prepararWrapped(w, { mejores: rutas.mejores.map(url), mosaico: rutas.mosaico.map(url), perfil });
      // Si alguna foto no bajó: link nuevo para esas y otra vuelta.
      const rutaDe = new Map([...rutas.mejores, ...rutas.mosaico].filter(Boolean).map((r) => [url(r), r]));
      const fallaron = [...new Set(listo.faltan.map((u) => rutaDe.get(u)).filter(Boolean))];
      if (vivo && fallaron.length) {
        const nuevos = (await firmarRutas(fallaron, { forzar: true }).catch(() => null)) || {};
        const url2 = (r) => (r ? nuevos[r] || url(r) : null);
        listo = await prepararWrapped(w, { mejores: rutas.mejores.map(url2), mosaico: rutas.mosaico.map(url2), perfil });
      }
      if (vivo) setArmado(listo);
    })();
    return () => { vivo = false; };
  }, [rutas]); // eslint-disable-line react-hooks/exhaustive-deps

  return { w, armado };
}
