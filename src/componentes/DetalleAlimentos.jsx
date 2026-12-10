import { ChefHat, ChevronDown, ChevronRight } from "lucide-react";
import { conPostreAlFinal, macrosDeItem } from "../lib/macros.js";
import { nivelRatio, ratioDe, textoRatio } from "../lib/ratio.js";
import { mostrarCantidad } from "../lib/unidades.js";
import { useDatos } from "../lib/datos.jsx";
import { irARecetas } from "../lib/navegar.js";

const OCULTOS = /^(importado|foto)$/i;

export function alimentosVisibles(alimentos = []) {
  return alimentos.filter((a) => a.fuente !== "foto" && !OCULTOS.test(a.nombre || ""));
}

function medidaDe(a) {
  if (a.porPorcion) return `${mostrarCantidad(a.cantidad)} ${a.unidad.nombre}`;
  if (a.unidad && a.unidad.g !== 1) return `${mostrarCantidad(a.cantidad)} ${a.unidad.nombre} (${Math.round(a.gramos)} g)`;
  if (a.gramos) return `${Math.round(a.gramos)} g`;
  return a.medida || "";
}

// De quién es la receta: la guardada manda; si ya no está, lo que quedó escrito al cargarla.
function autorDeReceta(a, recetas, perfiles, yoId, autorComida) {
  const receta = recetas.find((r) => r.id === a.receta_id);
  const id = receta?.usuario_id || (a.marca === "Tu receta" ? autorComida : null);
  if (id) return id === yoId ? "vos" : perfiles[id]?.nombre || null;
  return a.marca?.startsWith("Receta de ") ? a.marca.slice(10) : null;
}

const porciento = (x) => `${Math.round(x * 100)}%`;

function Parte({ nombre, valor, texto }) {
  return (
    <li>
      <span className="ratio-parte-nombre">{nombre}</span>
      <span className="ratio-barra" aria-hidden="true"><i style={{ width: `${Math.round((valor ?? 0) * 100)}%` }} /></span>
      <small>{texto}</small>
    </li>
  );
}

// El ratio de la comida, a la vista debajo de las calorías y los macros: al tocarlo se ve de dónde sale.
// Con "abierto" (cuando se abre el detalle de la comida) ya viene desplegado.
export function RatioComida({ comida, abierto = false }) {
  const r = ratioDe(comida);
  if (!r) return null;
  return (
    <details className="ratio-comida" open={abierto} onClick={(e) => e.stopPropagation()}>
      <summary>
        <span>Ratio</span>
        <strong>{textoRatio(r.puntaje)}</strong>
        <small>de 10 · {nivelRatio(r.puntaje)}</small>
        <ChevronDown size={14} className="ratio-flecha" aria-hidden="true" />
      </summary>
      {r.casiNada ? (
        <p className="ratio-nota">Casi sin calorías ({Math.round(r.kcal)} kcal): no suma nada, así que el ratio es perfecto.</p>
      ) : (
        <ul className="ratio-partes">
          <Parte nombre="Volumen" valor={r.partes.volumen} texto={r.densidad === null ? "Faltan los gramos" : `${r.densidad.toLocaleString("es-AR", { maximumFractionDigits: 1 })} kcal por gramo`} />
          <Parte nombre="Proteína" valor={r.partes.proteina} texto={`${porciento(r.parteProteina)} de las calorías`} />
          <Parte nombre="Carbos" valor={r.partes.carbos} texto={`${porciento(r.parteCarbos)} de las calorías`} />
          <Parte nombre="Grasas" valor={r.partes.grasas} texto={`${porciento(r.parteGrasa)} de las calorías`} />
        </ul>
      )}
      <p className="ratio-nota">Cuánta comida y cuánta proteína te da cada caloría (cada barra es cuánto suma). No tiene en cuenta el sabor.{!r.casiNada && r.densidad === null ? " Sin los gramos sale solo de los macros." : ""}</p>
    </details>
  );
}

// El ratio sobre la foto (historia y foto abierta): chico, arriba, al lado de la X.
export function ChipRatio({ puntaje, onClick }) {
  return (
    <button type="button" className="chip-ratio" onClick={onClick} aria-label={`Ver ratio: ${textoRatio(puntaje)} de 10, ${nivelRatio(puntaje)}`}>
      <small>Ratio</small> <strong>{textoRatio(puntaje)}</strong>
    </button>
  );
}

export default function DetalleAlimentos({ alimentos, autorComida, tipo }) {
  const { usuario, perfiles, extras } = useDatos();
  const recetas = [...(extras.recetas || []), ...(extras.recetasGrupo || [])];
  return (
    <ul className="detalle-alimentos">
      {conPostreAlFinal(alimentosVisibles(alimentos), tipo).map((a, i, todos) => {
        const m = macrosDeItem(a);
        const medida = medidaDe(a);
        // El postre, separado de la comida con una línea y su título.
        const empiezaPostre = a.postre && !todos.slice(0, i).some((x) => x.postre) && todos.some((x) => !x.postre);
        return (
          <li key={`${a.nombre}-${i}`} className={empiezaPostre ? "detalle-empieza-postre" : undefined} data-titulo={empiezaPostre ? "Postre" : undefined}>
            <span className="detalle-nombre">
              <strong>{a.nombre}</strong>
              {a.receta_id && (() => {
                const autor = autorDeReceta(a, recetas, perfiles, usuario?.id, autorComida);
                return (
                  <span className="detalle-receta">
                    <ChefHat size={12} aria-hidden="true" /> Receta{autor ? ` · de ${autor}` : ""}
                    <button type="button" className="detalle-receta-link" onClick={(e) => { e.stopPropagation(); irARecetas(a.receta_id); }}>
                      Ver receta <ChevronRight size={12} aria-hidden="true" />
                    </button>
                  </span>
                );
              })()}
              {medida && <small>{medida}</small>}
            </span>
            <span className="detalle-macros">
              <strong>{Math.round(m.kcal).toLocaleString("es-AR")} kcal</strong>
              <small>P {Math.round(m.p)} · C {Math.round(m.c)} · G {Math.round(m.g)}{a.estimado ? " · estimado" : ""}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
