// La presentación de los tops a pantalla completa, como las historias: un top por pantalla, con el podio de los
// tres primeros y abajo del 4 al 10. Se pasa tocando los costados, deslizando o con las flechas.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { vibrar } from "./Base.jsx";
import ImagenAlimento from "./ImagenAlimento.jsx";

export default function TopsPresentacion({ tops, inicio = 0, deDonde, onCerrar }) {
  const [indice, setIndice] = useState(inicio);
  const [direccion, setDireccion] = useState(1);
  const total = tops.length;
  const top = tops[indice];

  function ir(n) {
    if (n < 0) return;
    if (n >= total) return onCerrar();
    setDireccion(n > indice ? 1 : -1);
    setIndice(n);
    vibrar(5);
  }
  const irRef = useRef(ir);
  irRef.current = ir;

  // Sin el fondo moviéndose atrás, y con el teclado: flechas y Escape.
  useEffect(() => {
    document.documentElement.classList.add("tops-abierto");
    const tecla = (e) => {
      if (e.key === "Escape") onCerrar();
      else if (e.key === "ArrowRight") irRef.current(indiceRef.current + 1);
      else if (e.key === "ArrowLeft") irRef.current(indiceRef.current - 1);
    };
    window.addEventListener("keydown", tecla);
    return () => {
      document.documentElement.classList.remove("tops-abierto");
      window.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);
  const indiceRef = useRef(indice);
  indiceRef.current = indice;

  // Tocar a la izquierda vuelve, a la derecha avanza; deslizar de costado, lo mismo (deslizar para arriba es leer).
  const toque = useRef(null);
  const empezar = (e) => { toque.current = { x: e.clientX, y: e.clientY }; };
  function terminar(e) {
    const t = toque.current;
    toque.current = null;
    if (!t || e.target.closest("button")) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return;
    if (Math.abs(dx) > 40) return ir(indice + (dx < 0 ? 1 : -1));
    if (Math.abs(dx) < 10) ir(indice + (e.clientX < window.innerWidth * 0.3 ? -1 : 1));
  }

  const [primero, segundo, tercero] = top.lista;
  return createPortal(
    <motion.div
      className={`tops-presentacion top-${top.id}`}
      role="dialog"
      aria-modal="true"
      aria-label="Los tops"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
      onPointerDown={empezar}
      onPointerUp={terminar}
    >
      <div className="tp-barras" aria-hidden="true">
        {tops.map((t, n) => <i key={t.id} className={n <= indice ? "llena" : ""} />)}
      </div>
      <div className="tp-arriba">
        <span className="tp-marca">Los tops · {indice + 1} de {total}</span>
        <span className="tp-botones">
          <button type="button" className="tp-flecha" onClick={() => ir(indice - 1)} disabled={indice === 0} aria-label="Top anterior"><ChevronLeft size={20} /></button>
          <button type="button" className="tp-flecha" onClick={() => ir(indice + 1)} aria-label={indice === total - 1 ? "Terminar" : "Top siguiente"}><ChevronRight size={20} /></button>
          <button type="button" className="tp-cerrar" onClick={onCerrar} aria-label="Cerrar los tops"><X size={24} /></button>
        </span>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direccion}>
        <motion.div
          key={top.id}
          className="tp-hoja"
          initial={{ opacity: 0, x: direccion * 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direccion * -40 }}
          transition={{ duration: 0.22 }}
        >
          <p className="tp-sobre">{top.grupo === "cada100" ? "Cada 100 g" : "Calorías por gramo"}</p>
          <h2 className="tp-titulo">{top.titulo}</h2>
          <p className="tp-bajada">{top.bajada}</p>

          <div className="tp-podio" role="list" aria-label="Los tres primeros">
            {[[segundo, 2], [primero, 1], [tercero, 3]].map(([a, lugar]) => (
              <div key={lugar} role="listitem" className={`tp-puesto tp-p${lugar}`}>
                {a && (
                  <>
                    <motion.div className="tp-puesto-cara" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + (3 - lugar) * 0.12, type: "spring", stiffness: 260, damping: 22 }}>
                      <ImagenAlimento alimento={a} tam={lugar === 1 ? 80 : 58} />
                      <span className="tp-puesto-nombre">{a.nombre}</span>
                      {a.ejemplos && <span className="tp-ejemplos">{a.ejemplos.join(", ")}</span>}
                      <span className="tp-puesto-numero"><b>{top.numero(a)}</b> {top.grupo === "ratio" ? "kcal/g" : "kcal"}</span>
                    </motion.div>
                    <motion.div className="tp-escalon" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.05 + (3 - lugar) * 0.1, duration: 0.35, ease: "easeOut" }}>
                      <span aria-label={`Puesto ${lugar}`}>{lugar}</span>
                    </motion.div>
                  </>
                )}
              </div>
            ))}
          </div>
          <p className="tp-unidad">{top.unidad}</p>

          {top.lista.length > 3 && (
            <ol className="tp-resto" start={4}>
              {top.lista.slice(3).map((a, n) => (
                <motion.li key={a.nombre} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + n * 0.04 }}>
                  <span className="tp-lugar">{n + 4}</span>
                  <ImagenAlimento alimento={a} tam={30} />
                  <span className="tp-nombre">{a.nombre}{a.ejemplos && <small>{a.ejemplos.join(", ")}</small>}</span>
                  <b className="tp-numero">{top.valor(a)}</b>
                </motion.li>
              ))}
            </ol>
          )}
          <p className="tp-pie">{deDonde}</p>
        </motion.div>
      </AnimatePresence>

    </motion.div>,
    document.body,
  );
}
