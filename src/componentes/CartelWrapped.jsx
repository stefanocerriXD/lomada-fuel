// El cartel del resumen del mes (tipo Wrapped) arriba del Resumen: los primeros días de cada mes, con el mes anterior.
// La presentación (WrappedMes) se baja recién al abrirla.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, Download, Play, Share2, X } from "lucide-react";
import { fechaLocal } from "../lib/fechas.js";
import { mesAnterior, nombreMes, wrappedListo } from "../lib/wrapped.js";
import { Hoja, vibrar } from "./Base.jsx";
import { compartir, guardar } from "../lib/compartirArchivo.js";
import { EVENTO_VIDEO, leerVideoMes } from "../lib/videoGuardado.js";
import Logo from "./Logo.jsx";

export const EVENTO_WRAPPED = "lomada:wrapped";
// Sin mes: los primeros días, el anterior; el resto del mes, el que va corriendo.
export const mesDelWrapped = (hoy = fechaLocal()) => (wrappedListo(hoy) ? mesAnterior(hoy) : hoy.slice(0, 7));
export const abrirWrapped = (mes = mesDelWrapped()) => window.dispatchEvent(new CustomEvent(EVENTO_WRAPPED, { detail: { mes } }));

const CLAVE_CERRADO = "lomada-wrapped-cerrado";
const leerCerrado = () => { try { return localStorage.getItem(CLAVE_CERRADO); } catch { return null; } };

export default function CartelWrapped() {
  const hoy = fechaLocal();
  const mes = mesAnterior(hoy);
  const [cerrado, setCerrado] = useState(() => leerCerrado() === mes);
  const visible = wrappedListo(hoy) && !cerrado;
  // El video ya armado (si lo viste): se comparte al toque, sin volver a pasarlo.
  const [video, setVideo] = useState(null);
  const [opciones, setOpciones] = useState(false);
  useEffect(() => {
    if (!visible) return undefined;
    let vivo = true;
    const cargar = () => leerVideoMes(mes).then((v) => vivo && setVideo(v));
    cargar();
    window.addEventListener(EVENTO_VIDEO, cargar);
    return () => { vivo = false; window.removeEventListener(EVENTO_VIDEO, cargar); };
  }, [visible, mes]);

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
    <Hoja abierta={opciones} onCerrar={() => setOpciones(false)} titulo={`Compartir tu ${nombreMes(mes)}`}>
        {video ? (
          <div className="wrapped-opciones">
            <button className="boton" onClick={() => compartir(video)}><Share2 size={17} /> Compartir en Instagram</button>
            <button className="boton boton-secundario" onClick={() => guardar(video)}><Download size={17} /> Guardar video</button>
            <p className="nota">En el menú elegí Instagram y después Historia. El video ya trae la música.</p>
          </div>
        ) : (
          <div className="wrapped-opciones">
            <p className="nota">Tu video se arma mientras lo mirás (unos 20 segundos). Después queda guardado y lo compartís desde acá al toque.</p>
            <button className="boton" onClick={() => { setOpciones(false); abrirWrapped(mes); }}><Play size={17} /> Armar mi video</button>
          </div>
        )}
    </Hoja>
    </>
  );
}
