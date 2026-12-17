// Los tops de alimentos, abajo de todo en el Resumen: una tira de tarjetas (cada una con el primero de su top,
// en grande y con su foto o su dibujo). Al tocar una se abre la presentación de los tops a pantalla completa.
import { lazy, Suspense, useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Play } from "lucide-react";
import { useDatos, VENTANA_DIAS } from "../lib/datos.jsx";
import { alimentosTipicos } from "../data/alimentos-ar.js";
import { alimentosDeComidas, armarTops, unirConTabla } from "../lib/tops.js";
import { vibrar } from "./Base.jsx";
import ImagenAlimento from "./ImagenAlimento.jsx";

const TopsPresentacion = lazy(() => import("./TopsPresentacion.jsx"));

const FUENTES = [
  ["grupo", "El grupo"],
  ["vos", "Vos"],
  ["todos", "Toda la tabla"],
];

export default function TopsAlimentos() {
  const { usuario, comidas, fotos, castigo } = useDatos();
  const [fuente, setFuente] = useState("grupo");
  const [abierto, setAbierto] = useState(null); // el top con el que arranca la presentación

  const tops = useMemo(() => {
    // Las fotos de los demás, solo si se pueden ver (con el castigo del Bocha no).
    const fotoDe = (c) => {
      if (!c.foto_path || !fotos[c.foto_path]) return null;
      if (c.usuario_id !== usuario.id && (castigo.diario || castigo.calavera)) return null;
      return fotos[c.foto_path];
    };
    const propias = fuente === "vos" ? comidas.filter((c) => c.usuario_id === usuario.id) : comidas;
    const cargados = alimentosDeComidas(propias, fotoDe);
    return armarTops(fuente === "todos" ? unirConTabla(cargados, alimentosTipicos()) : cargados);
  }, [comidas, fotos, castigo.diario, castigo.calavera, fuente, usuario.id]);

  const conAlgo = tops.filter((t) => t.lista.length);
  const deDonde = fuente === "todos"
    ? "Todos los alimentos de la app y lo que cargó el grupo"
    : `Lo que ${fuente === "vos" ? "cargaste" : "cargó el grupo"} en los últimos ${VENTANA_DIAS} días`;

  function abrir(id) {
    vibrar(8);
    setAbierto(id);
  }

  return (
    <section className="tops" aria-labelledby="tops-titulo">
      <div className="tops-cabecera">
        <h2 id="tops-titulo" className="titulo-seccion">Los tops</h2>
        {conAlgo.length > 0 && (
          <button type="button" className="tops-ver" onClick={() => abrir(conAlgo[0].id)}>
            <Play size={15} aria-hidden="true" /> Ver todos
          </button>
        )}
      </div>
      <div className="fichas-personas" role="group" aria-label="De dónde salen los tops">
        {FUENTES.map(([id, texto]) => (
          <button key={id} className={fuente === id ? "ficha activa" : "ficha"} aria-pressed={fuente === id} onClick={() => { setFuente(id); vibrar(5); }}>
            {texto}
          </button>
        ))}
      </div>
      <p className="tops-aclaracion">{deDonde}. Todo cada 100 g.</p>

      <ul className="tops-tapas">
        {tops.map((t) => {
          const [primero] = t.lista;
          return (
            <li key={t.id}>
              <button type="button" className={`tops-tapa top-${t.id}`} disabled={!primero} onClick={() => abrir(t.id)} aria-label={primero ? `${t.titulo}: primero ${primero.nombre}, ${t.numero(primero)} ${t.unidad}. Ver el top` : `${t.titulo}: todavía no hay`}>
                <span className="tops-tapa-titulo">{t.titulo}</span>
                {primero ? (
                  <>
                    <span className="tops-tapa-imagen">
                      <ImagenAlimento alimento={primero} tam={80} />
                      <span className="tops-tapa-uno" aria-hidden="true">1</span>
                    </span>
                    <span className="tops-tapa-nombre">{primero.nombre}</span>
                    {primero.ejemplos && <span className="tops-tapa-ejemplos">{primero.ejemplos.slice(0, 3).join(", ")}</span>}
                    <span className="tops-tapa-numero"><b>{t.numero(primero)}</b> {t.unidad}</span>
                  </>
                ) : (
                  <span className="tops-tapa-vacia">Todavía no hay</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <AnimatePresence>
        {abierto && (
          <Suspense key="tops" fallback={null}>
            <TopsPresentacion tops={conAlgo} inicio={Math.max(0, conAlgo.findIndex((t) => t.id === abierto))} deDonde={deDonde} onCerrar={() => setAbierto(null)} />
          </Suspense>
        )}
      </AnimatePresence>
    </section>
  );
}
