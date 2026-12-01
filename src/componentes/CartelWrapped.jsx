// El cartel del resumen del mes (tipo Wrapped) arriba del Resumen: los primeros días de cada mes, con el mes anterior.
// La presentación (WrappedMes) se baja recién al abrirla.
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, X } from "lucide-react";
import { fechaLocal } from "../lib/fechas.js";
import { mesAnterior, nombreMes, wrappedListo } from "../lib/wrapped.js";
import { vibrar } from "./Base.jsx";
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

  function cerrar(e) {
    e.stopPropagation();
    vibrar(8);
    setCerrado(true);
    try { localStorage.setItem(CLAVE_CERRADO, mes); } catch { /* opcional */ }
  }

  return (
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
