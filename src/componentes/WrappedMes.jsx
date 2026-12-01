// El resumen del mes tipo Wrapped: se ve como un video (el mismo que se sube a Instagram) con tus números,
// tus mejores platos y lo que más comiste. Mientras lo mirás se graba; al terminar, se comparte o se guarda.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Download, Image as ImageIcon, LoaderCircle, RotateCcw, Share2, Volume2, VolumeX, X } from "lucide-react";
import { useDatos } from "../lib/datos.jsx";
import { armarWrapped, nombreMes } from "../lib/wrapped.js";
import { formatoVideo, imagenWrapped, prepararWrapped, reproducirWrapped } from "../lib/videoWrapped.js";
import { tocarMusicaWrapped } from "../lib/musicaWrapped.js";
import { audioMusica, sonidosPrendidos } from "../lib/sonidos.js";
import { datosMarco, FORMAS_MARCO, HUECO_MARCO, marcoDe, vibrar } from "./Base.jsx";
import { EVENTO_WRAPPED, mesDelWrapped } from "./CartelWrapped.jsx";

const ANCHO_VIDEO = 720;
const ALTO_VIDEO = 1280;

export default function WrappedMes({ abiertoAlInicio = false }) {
  // Desde el aviso del mes (?vista=wrapped) se abre solo.
  const [mes, setMes] = useState(() => (abiertoAlInicio ? mesDelWrapped() : null));
  useEffect(() => {
    const abrir = (e) => setMes(e.detail?.mes || null);
    window.addEventListener(EVENTO_WRAPPED, abrir);
    return () => window.removeEventListener(EVENTO_WRAPPED, abrir);
  }, []);
  return createPortal(
    <AnimatePresence>{mes && <Presentacion key={mes} mes={mes} onCerrar={() => setMes(null)} />}</AnimatePresence>,
    document.body,
  );
}

const puedeCompartir = (archivo) => {
  try {
    return Boolean(navigator.canShare?.({ files: [archivo] }));
  } catch {
    return false;
  }
};

function descargar(archivo) {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = archivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Guardar: en iPhone el menú del celu (trae "Guardar video" / "Guardar imagen" para que vaya a Fotos); en el resto se baja.
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function guardar(archivo) {
  if (esIphone() && puedeCompartir(archivo)) return compartir(archivo);
  descargar(archivo);
}

async function compartir(archivo) {
  if (!puedeCompartir(archivo)) return descargar(archivo);
  try {
    await navigator.share({ files: [archivo] });
    vibrar(14);
  } catch (e) {
    if (e?.name !== "AbortError") descargar(archivo);
  }
}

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

function Presentacion({ mes, onCerrar: alCerrar }) {
  // Al cerrar, el fondo de la app vuelve en el acto (si no, mientras se va el Wrapped la app se ve oscura un instante).
  const onCerrar = useCallback(() => {
    document.documentElement.classList.remove("wrapped-abierto");
    alCerrar();
  }, [alCerrar]);
  const { usuario, perfiles, comidasLogros, puntajes, extras, aguaLogros, registrosLogros, fotos, firmarRutas } = useDatos();
  // Se arma una sola vez, cuando ya está toda tu historia y las estrellas (si después llega algo, no se rearma a la mitad).
  // Las estrellas se esperan un rato; si no llegan, se arma sin ellas.
  const [w, setW] = useState(null);
  const [sinEstrellas, setSinEstrellas] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSinEstrellas(true), 2500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (w || !comidasLogros || (puntajes === null && !sinEstrellas)) return;
    setW({ ...armarWrapped({ mes, usuarioId: usuario.id, comidas: comidasLogros, puntajes: puntajes || [], medallas: extras.medallas || [], agua: aguaLogros, registros: registrosLogros }), usuarioId: usuario.id });
  }, [w, mes, usuario.id, comidasLogros, puntajes, sinEstrellas, extras.medallas, aguaLogros, registrosLogros]);
  const rutas = useMemo(() => (w && !w.vacio ? rutasDe(w, comidasLogros) : null), [w]); // eslint-disable-line react-hooks/exhaustive-deps

  // Primero se firman las fotos (las del mes pasado pueden estar fuera de la ventana) y con esos links se arma el video.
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

  // Se reproduce (y se graba si el celu puede). "Ver de nuevo" lo vuelve a pasar.
  const lienzo = useRef(null);
  const [vuelta, setVuelta] = useState(0);
  const [avance, setAvance] = useState(0);
  const [video, setVideo] = useState(null);
  const [imagen, setImagen] = useState(null);
  const [termino, setTermino] = useState(false);
  useEffect(() => {
    if (!armado || !lienzo.current) return undefined;
    imagenWrapped(w, armado).then(setImagen).catch(() => {});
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
  const musicaActual = useRef(null);
  const soltar = () => {
    clearTimeout(sostener.current);
    if (!pausa.current) return;
    // En iPhone el audio se reactiva solo dentro del toque: acá mismo, no un instante después.
    musicaActual.current?.seguir();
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
    const grabar = Boolean(formatoVideo());
    const audio = audioMusica();
    const lienzoActual = lienzo.current;
    (async () => {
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
        musica = tocarMusicaWrapped(audio, { duracion: armado.duracion + 0.5, salidas: [salida, destino].filter(Boolean) });
        musicaActual.current = musica;
        corte.signal.addEventListener("abort", () => setTimeout(() => salida.disconnect(), 700));
      }
      reproducirWrapped(w, armado, lienzoActual, { grabar, audio: destino?.stream || null, musica, pausa, alAvanzar: setAvance, cancelar: corte.signal, velocidad })
        .then((archivo) => { if (archivo) setVideo(archivo); setTermino(true); vibrar(12); })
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
  const grabaVideo = Boolean(formatoVideo());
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
          <div className="wrapped-pantalla" onPointerDown={apretar} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar} onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={lienzo} width={ANCHO_VIDEO} height={ALTO_VIDEO} className={armado ? "" : "esperando"} aria-label={`Video de tu ${nombre}`} />
            {!armado && <p className="wrapped-cargando sobre"><LoaderCircle size={22} className="girando" /> Juntando tus fotos…</p>}
            {enPausa && <p className="wrapped-pausa" aria-live="polite">En pausa</p>}
          </div>
          <div className="wrapped-avance" aria-hidden="true"><i style={{ transform: `scaleX(${avance})` }} /></div>
          {/* Siempre a mano: mientras se graba dice "Preparando el video" y la imagen ya se puede compartir. */}
          <div className="wrapped-acciones">
            <div className="wrapped-botones">
              <button className="hp-boton wrapped-principal" aria-label="Compartir en Instagram" onClick={() => compartir(video || imagen)} disabled={!(video || ((termino || !grabaVideo) && imagen))}>
                {video || termino || !grabaVideo ? <><Share2 size={18} /> Compartir en Instagram</> : <><LoaderCircle size={18} className="girando" /> Preparando el video…</>}
              </button>
            </div>
            <div className="wrapped-botones">
              <button className="hp-boton claro" onClick={() => guardar(video)} disabled={!video}><Download size={18} /> Guardar video</button>
              <button className="hp-boton claro" onClick={() => (video ? guardar(imagen) : compartir(imagen))} disabled={!imagen}><ImageIcon size={18} /> Imagen</button>
              <button className="hp-boton claro" onClick={() => setVuelta((v) => v + 1)} disabled={!termino} aria-label="Ver de nuevo"><RotateCcw size={18} /></button>
            </div>
          </div>
          <p className="wrapped-nota">{termino ? "En el menú elegí Instagram y después Historia. El video ya trae la música." : armado ? "Mantené apretado para frenar · el video queda listo al terminar" : " "}</p>
        </>
      )}
    </motion.div>
  );
}
