// Los tops de alimentos cada 100 g, abajo de todo en el Resumen: cada top dice quién va primero y al tocarlo
// se despliega la lista entera.
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useDatos, VENTANA_DIAS } from "../lib/datos.jsx";
import { alimentosTipicos } from "../data/alimentos-ar.js";
import { alimentosDeComidas, armarTops, macrosCortos, TOP, unirConTabla } from "../lib/tops.js";
import { vibrar } from "./Base.jsx";

const FUENTES = [
  ["grupo", "El grupo"],
  ["vos", "Vos"],
  ["todos", "Toda la tabla"],
];

export default function TopsAlimentos() {
  const { usuario, comidas } = useDatos();
  const [fuente, setFuente] = useState("grupo");

  const tops = useMemo(() => {
    const propias = fuente === "vos" ? comidas.filter((c) => c.usuario_id === usuario.id) : comidas;
    const cargados = alimentosDeComidas(propias);
    return armarTops(fuente === "todos" ? unirConTabla(cargados, alimentosTipicos()) : cargados);
  }, [comidas, fuente, usuario.id]);

  const aclaracion = fuente === "todos"
    ? "Todos los alimentos de la app y lo que cargó el grupo."
    : `De lo que ${fuente === "vos" ? "cargaste" : "cargó el grupo"} en los últimos ${VENTANA_DIAS} días.`;

  return (
    <section className="tops" aria-labelledby="tops-titulo">
      <h2 id="tops-titulo" className="titulo-seccion">Los tops cada 100 g</h2>
      <div className="fichas-personas" role="group" aria-label="De dónde salen los tops">
        {FUENTES.map(([id, texto]) => (
          <button key={id} className={fuente === id ? "ficha activa" : "ficha"} aria-pressed={fuente === id} onClick={() => { setFuente(id); vibrar(5); }}>
            {texto}
          </button>
        ))}
      </div>
      <p className="tops-aclaracion">{aclaracion}</p>

      <h3 className="tops-grupo">Calorías cada 100 g</h3>
      {tops.filter((t) => t.grupo === "cada100").map((t) => <Top key={t.id} top={t} />)}
      <h3 className="tops-grupo">Calorías por gramo de cada macro</h3>
      {tops.filter((t) => t.grupo === "ratio").map((t) => <Top key={t.id} top={t} />)}
    </section>
  );
}

function Top({ top }) {
  const [primero] = top.lista;
  return (
    <details className="top">
      <summary>
        <span className="top-cabeza">
          <span className="top-titulo">{top.titulo}</span>
          <span className="top-primero">{primero ? <>{primero.nombre} · <b>{top.valor(primero)}</b></> : "Todavía no hay"}</span>
        </span>
        {top.lista.length > 1 && <ChevronDown size={18} className="top-flecha" aria-hidden="true" />}
      </summary>
      {top.lista.length > 0 && (
        <ol className="top-lista" aria-label={`${top.titulo}: los ${Math.min(TOP, top.lista.length)} primeros`}>
          {top.lista.map((a, i) => (
            <li key={a.nombre}>
              <span className="top-lugar">{i + 1}</span>
              <span className="top-nombre">{a.nombre}<small>{macrosCortos(a)}</small></span>
              <strong>{top.valor(a)}</strong>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
