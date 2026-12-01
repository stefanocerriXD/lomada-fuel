// El resumen del mes tipo Wrapped: se ve como un video (el mismo que se sube a Instagram) con tus números,
// tus mejores platos y lo que más comiste. Mientras lo mirás se graba y queda guardado en el celu;
// se comparte desde el cartel del Resumen (acá solo se mira, a pantalla completa).
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle, Volume2, VolumeX, X } from "lucide-react";
import { nombreMes } from "../lib/wrapped.js";
import { useArmadoWrapped } from "../lib/armadoWrapped.js";
import { formatoVideo, imagenWrapped, reproducirWrapped } from "../lib/videoWrapped.js";
import { tocarMusicaWrapped } from "../lib/musicaWrapped.js";
import { audioMusica, sonidosPrendidos } from "../lib/sonidos.js";
import { vibrar } from "./Base.jsx";
import { EVENTO_COMPARTIR, EVENTO_WRAPPED, mesDelWrapped } from "./CartelWrapped.jsx";
import { duracionBien, duracionDe, guardarVideoMes, leerVideoMes } from "../lib/videoGuardado.js";
import { puedeVideoRapido } from "../lib/videoRapido.js";

const ANCHO_VIDEO = 720;
const ALTO_VIDEO = 1280;

export default function WrappedMes({ abiertoAlInicio = false }) {
  // Desde el aviso del mes (?vista=wrapped) se abre solo.
  const [pedido, setPedido] = useState(() => (abiertoAlInicio ? { mes: mesDelWrapped() } : null));
  useEffect(() => {
    // `compartir`: se abrió desde "Compartir" en el cartel sin video armado; al terminar vuelve a las opciones.
    const abrir = (e) => setPedido(e.detail?.mes ? { mes: e.detail.mes, compartir: Boolean(e.detail.compartir) } : null);
    window.addEventListener(EVENTO_WRAPPED, abrir);
    return () => window.removeEventListener(EVENTO_WRAPPED, abrir);
  }, []);
  return createPortal(
    <AnimatePresence>{pedido && <Presentacion key={pedido.mes} mes={pedido.mes} paraCompartir={pedido.compartir} onCerrar={() => setPedido(null)} />}</AnimatePresence>,
    document.body,
  );
}

function Presentacion({ mes, paraCompartir = false, onCerrar: alCerrar }) {
  // Al cerrar, el fondo de la app vuelve en el acto (si no, mientras se va el Wrapped la app se ve oscura un instante).
  const onCerrar = useCallback(() => {
    document.documentElement.classList.remove("wrapped-abierto");
    alCerrar();
  }, [alCerrar]);
  const { w, armado } = useArmadoWrapped(mes);

  // Se reproduce (y se graba si el celu puede). "Ver de nuevo" lo vuelve a pasar.
  const lienzo = useRef(null);
  const [vuelta, setVuelta] = useState(0);
  const [avance, setAvance] = useState(0);
  // La imagen (para los celus que no graban video) y el aviso de que terminó.
  const imagen = useRef(null);
  const [termino, setTermino] = useState(false);
  useEffect(() => {
    if (!armado || !lienzo.current) return undefined;
    imagenWrapped(w, armado).then((archivo) => { imagen.current = archivo; }).catch(() => {});
  }, [armado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manteniendo el dedo se frena (el video, la grabación y la música).
  const pausa = useRef(false);
  const [enPausa, setEnPausa] = useState(false);
  const sostener = useRef(null);
  const apretar = () => {
    if (termino || !armado) return;
    clearTimeout(sostener.current);
    sostener.current = setTimeout(() => { pausa.current = true; setEnPausa(true); }, 180);
  };
  const soltar = () => {
    clearTimeout(sostener.current);
    if (!pausa.current) return;
    pausa.current = false;
    setEnPausa(false);
  };

  // La música: siempre va al video; por el parlante, si el sonido está prendido (se cambia con el botón de arriba).
  const [conSonido, setConSonido] = useState(sonidosPrendidos);
  const conSonidoRef = useRef(conSonido);
  conSonidoRef.current = conSonido;
  const parlante = useRef(null);
  function alternarSonido() {
    const nuevo = !conSonido;
    setConSonido(nuevo);
    vibrar(6);
    const p = parlante.current;
    if (p) p.gain.setTargetAtTime(nuevo ? 1 : 0, p.context.currentTime, 0.05);
  }

  useEffect(() => {
    if (!armado || !lienzo.current) return undefined;
    setTermino(false);
    setAvance(0);
    pausa.current = false;
    setEnPausa(false);
    const corte = new AbortController();
    const velocidad = window.__wrappedVelocidad || 1;
    const audio = audioMusica();
    const lienzoActual = lienzo.current;
    (async () => {
      // Se graba mirándolo solo en los celus que no arman el video solo (y si no hay uno bueno guardado).
      const grabar = Boolean(formatoVideo()) && !(await puedeVideoRapido()) && !(await leerVideoMes(mes));
      if (corte.signal.aborted) return;
      // El audio se destraba con el primer toque: si todavía no terminó, se espera un instante.
      if (audio && audio.state !== "running") await Promise.race([audio.resume().catch(() => {}), new Promise((ok) => setTimeout(ok, 600))]);
      if (corte.signal.aborted) return;
      let musica = null;
      let destino = null;
      if (audio?.state === "running") {
        const salida = audio.createGain();
        salida.gain.value = conSonidoRef.current ? 1 : 0;
        salida.connect(audio.destination);
        parlante.current = salida;
        destino = grabar ? audio.createMediaStreamDestination() : null;
        // Al frenar, la música se para; al seguir, arranca otra vez desde el mismo segundo del video
        // (sin suspender el audio del celu: en iPhone después no siempre se deja reactivar).
        const total = armado.duracion + 0.5;
        const salidas = [salida, destino].filter(Boolean);
        let tema = tocarMusicaWrapped(audio, { duracion: total, salidas });
        musica = {
          pausar() { tema?.parar(); tema = null; },
          seguir(t) { if (!tema && !corte.signal.aborted && t < total - 0.3) tema = tocarMusicaWrapped(audio, { duracion: total, salidas, desde: t }); },
          parar() { tema?.parar(); tema = null; },
        };
        corte.signal.addEventListener("abort", () => setTimeout(() => salida.disconnect(), 700));
      }
      reproducirWrapped(w, armado, lienzoActual, { grabar, audio: destino?.stream || null, musica, pausa, alAvanzar: setAvance, cancelar: corte.signal, velocidad })
        .then(async (archivo) => {
          // Queda guardado en el celu (el video, o la imagen si no se pudo grabar) para compartirlo desde el Resumen.
          // Una grabación con la duración rota no se guarda (queda la imagen).
          const dura = archivo ? await duracionDe(archivo) : null;
          const sana = Boolean(archivo) && (dura === null || duracionBien(dura, armado.duracion + 0.5));
          const guardar = (sana ? archivo : null) || imagen.current;
          if (guardar && grabar) await guardarVideoMes(mes, guardar);
          setTermino(true);
          vibrar(12);
          if (paraCompartir && guardar && !corte.signal.aborted) {
            onCerrar();
            window.dispatchEvent(new CustomEvent(EVENTO_COMPARTIR, { detail: { mes, archivo: guardar } }));
          }
        })
        .catch((e) => { if (e?.name !== "AbortError") setTermino(true); });
    })();
    return () => corte.abort();
  }, [armado, vuelta]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tecla = (e) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Fondo oscuro también detrás: que no asome nada claro abajo (la barra del iPhone).
    document.documentElement.classList.add("wrapped-abierto");
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
      document.documentElement.classList.remove("wrapped-abierto");
    };
  }, [onCerrar]);

  const nombre = nombreMes(mes);
  return (
    <motion.div
      className="wrapped"
      role="dialog"
      aria-modal="true"
      aria-label={`Tu resumen de ${nombre}`}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
    >
      <header className="wrapped-cabecera">
        <span><small>Resumen del mes</small><strong>Tu {nombre}</strong></span>
        <button className="historia-cerrar" onClick={alternarSonido} aria-label={conSonido ? "Silenciar la música" : "Escuchar la música"} aria-pressed={!conSonido}>{conSonido ? <Volume2 size={21} /> : <VolumeX size={21} />}</button>
        <button className="historia-cerrar" onClick={onCerrar} aria-label="Cerrar el resumen del mes"><X size={22} /></button>
      </header>

      {!w ? (
        <p className="wrapped-cargando"><LoaderCircle size={22} className="girando" /> Armando tu mes…</p>
      ) : w.vacio ? (
        <div className="wrapped-vacio">
          <h2>No cargaste comidas en {nombre}</h2>
          <p>Cuando cargues tus comidas, acá vas a ver tus números, tus mejores platos y lo que más comiste, listo para subir a Instagram.</p>
          <button className="hp-boton claro" onClick={onCerrar}>Listo</button>
        </div>
      ) : (
        <>
          {/* Solo para mirar: el video a pantalla completa. Al terminar, un toque lo pasa de nuevo. */}
          <div className="wrapped-pantalla" onPointerDown={apretar} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar} onClick={() => termino && setVuelta((v) => v + 1)} onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={lienzo} width={ANCHO_VIDEO} height={ALTO_VIDEO} className={armado ? "" : "esperando"} aria-label={`Video de tu ${nombre}`} />
            {!armado && <p className="wrapped-cargando sobre"><LoaderCircle size={22} className="girando" /> Juntando tus fotos…</p>}
            {enPausa && <p className="wrapped-pausa" aria-live="polite">En pausa</p>}
          </div>
          <div className="wrapped-avance" aria-hidden="true"><i style={{ transform: `scaleX(${avance})` }} /></div>
          <p className="wrapped-nota">{termino ? "Tocá el video para verlo de nuevo · lo compartís desde el Resumen" : armado ? "Mantené apretado para frenar" : " "}</p>
        </>
      )}
    </motion.div>
  );
}
