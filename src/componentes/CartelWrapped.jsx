// El cartel del resumen del mes (tipo Wrapped) arriba del Resumen: los primeros días de cada mes, con el mes anterior.
// Es el único lugar para compartirlo: el video se arma solo en segundo plano (en segundos, sin reproducirlo)
// y queda guardado en el celu, así "Compartir" es al instante. La presentación (WrappedMes) se baja recién al abrirla.
import { lazy, Suspense, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Download, Play, Share2, X } from "lucide-react";
import { fechaLocal } from "../lib/fechas.js";
import { mesAnterior, nombreMes, wrappedListo } from "../lib/wrapped.js";
import { Hoja, vibrar } from "./Base.jsx";
import { compartir, guardar } from "../lib/compartirArchivo.js";
import { EVENTO_VIDEO, leerVideoMes } from "../lib/videoGuardado.js";
import Logo from "./Logo.jsx";

const GeneradorWrapped = lazy(() => import("./GeneradorWrapped.jsx"));

export const EVENTO_WRAPPED = "lomada:wrapped";
// Terminó de armarse el video pedido desde "Compartir" (mirándolo): el cartel abre las opciones.
export const EVENTO_COMPARTIR = "lomada:wrapped-compartir";
// Sin mes: los primeros días, el anterior; el resto del mes, el que va corriendo.
export const mesDelWrapped = (hoy = fechaLocal()) => (wrappedListo(hoy) ? mesAnterior(hoy) : hoy.slice(0, 7));
export const abrirWrapped = (mes = mesDelWrapped(), { compartir: paraCompartir = false } = {}) => window.dispatchEvent(new CustomEvent(EVENTO_WRAPPED, { detail: { mes, compartir: paraCompartir } }));

const CLAVE_CERRADO = "lomada-wrapped-cerrado";
const leerCerrado = () => { try { return localStorage.getItem(CLAVE_CERRADO); } catch { return null; } };

export default function CartelWrapped() {
  const hoy = fechaLocal();
  const mes = mesAnterior(hoy);
  const [cerrado, setCerrado] = useState(() => leerCerrado() === mes);
  const visible = wrappedListo(hoy) && !cerrado;
  // El video: "buscando" (en el celu), "armando" (en segundo plano), "listo", "mirando" (este celu no lo arma solo:
  // se arma mirándolo) o "vacio" (no hubo comidas).
  const [video, setVideo] = useState(null);
  const [estado, setEstado] = useState("buscando");
  const [progreso, setProgreso] = useState(0);
  const [opciones, setOpciones] = useState(false);
  const esVideo = Boolean(video?.type?.startsWith("video/"));

  useEffect(() => {
    if (!visible) return undefined;
    let vivo = true;
    const cargar = async () => {
      const v = await leerVideoMes(mes);
      if (!vivo) return;
      if (v) {
        setVideo(v);
        setEstado("listo");
      } else setEstado((e) => (e === "buscando" ? "armando" : e));
    };
    // Si se armó mirándolo desde "Compartir", al terminar se abren las opciones con el video ya listo.
    const listoParaCompartir = async (e) => {
      // Si el celu no dejó guardarlo (navegación privada), viene en el aviso.
      const v = (await leerVideoMes(mes)) || e.detail?.archivo || null;
      if (!vivo || !v) return;
      setVideo(v);
      setEstado("listo");
      setOpciones(true);
    };
    cargar();
    window.addEventListener(EVENTO_VIDEO, cargar);
    window.addEventListener(EVENTO_COMPARTIR, listoParaCompartir);
    return () => {
      vivo = false;
      window.removeEventListener(EVENTO_VIDEO, cargar);
      window.removeEventListener(EVENTO_COMPARTIR, listoParaCompartir);
    };
  }, [visible, mes]);

  function alTerminarGenerador(archivo, como) {
    if (archivo) {
      setVideo(archivo);
      setEstado("listo");
    } else setEstado(como === "vacio" ? "vacio" : "mirando");
  }

  function cerrar(e) {
    e.stopPropagation();
    vibrar(8);
    setCerrado(true);
    try { localStorage.setItem(CLAVE_CERRADO, mes); } catch { /* opcional */ }
  }

  return (
    <>
      <AnimatePresence initial>
        {visible && (
          <motion.div
            className="cartel-informe-marco cartel-wrapped"
            initial={{ opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          >
            <motion.button className="cartel-informe" onClick={() => { vibrar(10); abrirWrapped(mes); }} whileTap={{ scale: 0.97 }} aria-label={`Ver tu resumen de ${nombreMes(mes)}`}>
              <span className="cartel-brillo" aria-hidden="true" />
              <span className="cartel-chispas" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ "--i": i }} />)}</span>
              <span className="cartel-logo" aria-hidden="true">
                <span className="cartel-pulso" />
                <Logo tam={44} />
              </span>
              <span className="cartel-texto">
                <small>Resumen del mes</small>
                <strong>Así fue tu {nombreMes(mes)}</strong>
                <span>Tus mejores platos y tus números, listo para la historia de Instagram</span>
              </span>
              <span className="cartel-flecha" aria-hidden="true"><ChevronRight size={20} /></span>
            </motion.button>
            <button className="cartel-cerrar" onClick={cerrar} aria-label="Cerrar el cartel del resumen del mes"><X size={16} /></button>
            <div className="cartel-wrapped-acciones">
              <button type="button" onClick={() => { vibrar(8); abrirWrapped(mes); }}><Play size={15} /> Ver</button>
              <button type="button" onClick={() => { vibrar(8); setOpciones(true); }}><Share2 size={15} /> Compartir</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* El video se arma solo, sin que se vea (unos segundos). */}
      {visible && estado === "armando" && (
        <Suspense fallback={null}>
          <GeneradorWrapped mes={mes} alAvanzar={setProgreso} alTerminar={alTerminarGenerador} />
        </Suspense>
      )}
      <Hoja abierta={opciones} onCerrar={() => setOpciones(false)} titulo={`Compartir tu ${nombreMes(mes)}`}>
        {estado === "listo" && video ? (
          <div className="wrapped-opciones">
            <button className="boton" onClick={() => compartir(video)}><Share2 size={17} /> Compartir en Instagram</button>
            <button className="boton boton-secundario" onClick={() => guardar(video)}><Download size={17} /> {esVideo ? "Guardar video" : "Guardar imagen"}</button>
            <p className="nota">En el menú elegí Instagram y después Historia.{esVideo ? " El video ya trae la música." : ""}</p>
          </div>
        ) : estado === "vacio" ? (
          <div className="wrapped-opciones">
            <p className="nota">No cargaste comidas en {nombreMes(mes)}: no hay resumen para compartir.</p>
          </div>
        ) : estado === "mirando" ? (
          <div className="wrapped-opciones">
            <p className="nota">En este celu el video se arma mientras lo mirás (unos 20 segundos). Después queda guardado y lo compartís desde acá al toque.</p>
            <button className="boton" onClick={() => { setOpciones(false); abrirWrapped(mes, { compartir: true }); }}><Play size={17} /> Armar mi video</button>
          </div>
        ) : (
          <div className="wrapped-opciones">
            <p className="nota" aria-live="polite">Armando tu video… {Math.round(progreso * 100)}%</p>
            <div className="wrapped-progreso" aria-hidden="true"><i style={{ transform: `scaleX(${progreso})` }} /></div>
            <button className="boton" disabled><Share2 size={17} /> Compartir en Instagram</button>
          </div>
        )}
      </Hoja>
    </>
  );
}
