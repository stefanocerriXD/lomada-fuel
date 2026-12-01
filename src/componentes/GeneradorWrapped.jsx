// Arma el video del Wrapped en segundo plano (sin mostrarlo) y lo deja guardado en el celu para compartirlo al toque.
// Se baja aparte (con la librería del mp4) solo cuando hace falta.
import { useEffect, useRef } from "react";
import { useArmadoWrapped } from "../lib/armadoWrapped.js";
import { armarVideoRapido, puedeVideoRapido } from "../lib/videoRapido.js";
import { guardarVideoMes } from "../lib/videoGuardado.js";

export default function GeneradorWrapped({ mes, alAvanzar, alTerminar }) {
  const { w, armado } = useArmadoWrapped(mes);
  const hecho = useRef(false);
  const avisar = useRef(alTerminar);
  avisar.current = alTerminar;

  useEffect(() => {
    if (hecho.current || !w) return undefined;
    if (w.vacio) {
      hecho.current = true;
      avisar.current(null, "vacio");
      return undefined;
    }
    if (!armado) return undefined;
    hecho.current = true;
    const corte = new AbortController();
    (async () => {
      try {
        if (!(await puedeVideoRapido())) return avisar.current(null, "mirando");
        const archivo = await armarVideoRapido(w, armado, { alAvanzar, cancelar: corte.signal });
        if (corte.signal.aborted) return;
        if (!archivo) return avisar.current(null, "mirando");
        await guardarVideoMes(mes, archivo);
        avisar.current(archivo, "listo");
      } catch {
        if (!corte.signal.aborted) avisar.current(null, "mirando");
      }
    })();
    return () => corte.abort();
  }, [w, armado]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
