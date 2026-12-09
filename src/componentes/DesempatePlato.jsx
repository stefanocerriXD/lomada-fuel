import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Scale, Star } from "lucide-react";
import { useDatos } from "../lib/datos.jsx";
import { aFecha, fechaLocal, haceDias } from "../lib/fechas.js";
import { tipoInfo } from "../lib/macros.js";
import { promedioTexto, rankingSemana } from "../lib/estrellas.js";
import { vibrar } from "./Base.jsx";
import IconoComida from "./IconoComida.jsx";
import Visor from "./Visor.jsx";

const nombrePlato = (c) => c.descripcion || tipoInfo(c.tipo).texto;
const diaCierre = (f) => aFecha(f).toLocaleDateString("es-AR", { weekday: "long" });

// El desempate de la semana pasada (SQL 078), si está abierto.
export function useDesempatePasado() {
  const { usuario, perfiles, comidas, puntajes, desempates } = useDatos();
  return useMemo(() => {
    if (!puntajes || !desempates) return null;
    const r = rankingSemana({ comidas, puntajes, perfiles, fecha: haceDias(7), desempates, hoy: fechaLocal(), yoId: usuario.id });
    return r.desempate?.estado === "abierto" ? r.desempate : null;
  }, [comidas, puntajes, perfiles, desempates, usuario.id]);
}

// Los finalistas, con su foto: cada uno elige uno (el suyo no). Hasta que cierra no se ve cuántos tiene cada uno.
export function VotacionDesempate({ desempate }) {
  const { usuario, perfiles, fotos, elegirDesempate } = useDatos();
  const [aviso, setAviso] = useState("");
  const [viendo, setViendo] = useState(null);
  const ids = desempate.finalistas.map((f) => f.comida.id);

  async function elegir(f) {
    if (desempate.miEleccion === f.comida.id) return;
    vibrar(12);
    setAviso("");
    if ((await elegirDesempate(f.comida.id, ids)) === false) setAviso("No se pudo guardar. Probá de nuevo.");
  }

  return (
    <div className="desempate">
      <ul className="desempate-finalistas">
        {desempate.finalistas.map((f) => {
          const c = f.comida;
          const mio = c.usuario_id === usuario.id;
          const elegido = desempate.miEleccion === c.id;
          const url = fotos[c.foto_path || c.postre_foto];
          const autor = mio ? "Vos" : perfiles[c.usuario_id]?.nombre || "Alguien";
          return (
            <li key={c.id} className={elegido ? "elegido" : undefined}>
              <button type="button" className="desempate-foto" onClick={() => setViendo(c)} aria-label={`Ver ${nombrePlato(c)}`}>
                {url ? <img src={url} alt="" loading="lazy" /> : <IconoComida tipo={c.tipo} size={30} />}
                {elegido && <span className="desempate-tilde" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>}
              </button>
              <strong>{nombrePlato(c)}</strong>
              <small>{autor} · <Star size={11} fill="currentColor" aria-hidden="true" /> {promedioTexto(f.promedio)}</small>
              {f.retador && <span className="desempate-retador">Retador</span>}
              {mio ? (
                <span className="desempate-tuyo">Es tuyo</span>
              ) : (
                <button type="button" className={elegido ? "boton-chico acento" : "boton-chico"} aria-pressed={elegido} onClick={() => elegir(f)}>
                  {elegido ? <><Check size={15} /> Elegido</> : "Elegir este"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="desempate-nota">
        {desempate.eligieron} de {desempate.pueden} ya {desempate.eligieron === 1 ? "eligió" : "eligieron"}. Se cierra cuando eligen todos o el {diaCierre(desempate.cierra)} a la noche.
      </p>
      {aviso && <p className="desempate-aviso" role="status">{aviso}</p>}
      <AnimatePresence>{viendo && <Visor lista={[viendo]} onCerrar={() => setViendo(null)} />}</AnimatePresence>
    </div>
  );
}

// El cartel del Resumen: mientras el desempate está abierto, arriba de todo, para que vote todo el grupo.
// A quien no puede elegir (todos los finalistas son suyos) no le aparece.
export default function DesempatePlato() {
  const desempate = useDesempatePasado();
  if (!desempate?.puedoElegir) return null;
  const falta = !desempate.miEleccion;
  const empatados = desempate.finalistas.filter((f) => !f.retador);
  return (
    <motion.section className={falta ? "tarjeta desempate-cartel falta" : "tarjeta desempate-cartel"} aria-label="Desempate del plato de la semana" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="desempate-cabecera">
        <span className="desempate-icono"><Scale size={20} aria-hidden="true" /></span>
        <div>
          <h2>Desempate del plato de la semana</h2>
          <p>
            {empatados.length} platos empataron con {promedioTexto(empatados[0].promedio)} estrellas
            {empatados.length < desempate.finalistas.length ? ", todos de la misma persona: compite también el mejor de otro." : "."}{" "}
            {falta ? "Elegí el que más te gustó." : "Ya elegiste. Podés cambiarlo hasta que cierre."}
          </p>
        </div>
      </div>
      <VotacionDesempate desempate={desempate} />
    </motion.section>
  );
}
