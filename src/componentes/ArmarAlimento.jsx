import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle, Search, Sparkles, X } from "lucide-react";
import { armarPlato } from "../lib/api.js";
import { buscarTipicos } from "../data/alimentos-ar.js";
import { cambiarPor, conIngredientes, conMacros } from "../lib/armar.js";
import { macrosDeItem } from "../lib/macros.js";
import { guardarAMano, sumarAlCatalogo } from "../lib/productosPropios.js";
import { itemsDeFoto } from "../lib/reconocer.js";
import { totalesDeReceta } from "../lib/recetasPropias.js";
import { leerCantidad, mostrarCantidad, paraCargar, prepararItem } from "../lib/unidades.js";
import { FilaItem, Resultados } from "../vistas/NuevaComida.jsx";
import { Hoja, vibrar } from "./Base.jsx";

const redondo = (n) => Math.round(n).toLocaleString("es-AR");
const CAMPOS = [["kcal", "Calorías"], ["p", "Proteínas (g)"], ["c", "Carbos (g)"], ["g", "Grasas (g)"]];
// Los ingredientes van en gramos exactos: acá no se redondea a una medida casera.
const enGramos = (i, gramos) => ({ ...prepararItem({ ...i, unidad: undefined, cantidad: undefined, gramos }), id: crypto.randomUUID() });

// Armar un alimento que no está en la base ("Ensalada de atún y arvejas") o corregir uno ya cargado:
// con la IA, sumando los ingredientes o poniendo los macros a mano. Queda como un solo alimento de la comida.
export default function ArmarAlimento({ pedido, onCerrar, ...resto }) {
  return (
    <Hoja abierta={!!pedido} onCerrar={onCerrar} titulo={pedido?.item ? "Corregir alimento" : "Armar alimento"} ancha>
      {pedido && <Formulario key={pedido.item?.id || pedido.nombre} pedido={pedido} {...resto} />}
    </Hoja>
  );
}

function Formulario({ pedido, propios, conIA, onListo }) {
  const { item = null } = pedido;
  const [nombre, setNombre] = useState(pedido.nombre || item?.nombre || "");
  const [ingredientes, setIngredientes] = useState(() => (item?.ingredientes || []).map((i) => ({ ...(i.por100 ? prepararItem(i) : i), id: crypto.randomUUID() })));
  // Al corregir algo sin ingredientes se arranca por sus macros; si es nuevo o armado, por los ingredientes.
  const [modo, setModo] = useState(item && !item.ingredientes ? "macros" : "ingredientes");
  const [aclaracion, setAclaracion] = useState("");
  const [texto, setTexto] = useState("");
  const [calculando, setCalculando] = useState(false);
  const [usoIA, setUsoIA] = useState(item?.ia === "armado");
  const [guardar, setGuardar] = useState(false);
  const [error, setError] = useState("");
  const [valores, setValores] = useState(() => {
    if (!item) return { kcal: "", p: "", c: "", g: "" };
    return Object.fromEntries(Object.entries(macrosDeItem(item)).map(([k, v]) => [k, mostrarCantidad(Math.round(v * 10) / 10)]));
  });
  const [tocados, setTocados] = useState(false);
  const [peso, setPeso] = useState(item?.por100 && !item.porPorcion ? mostrarCantidad(item.gramos) : "");
  const total = useMemo(() => totalesDeReceta(ingredientes), [ingredientes]);
  // Otro de la lista con el nombre nuevo: se cambia con un toque y conserva los gramos.
  const otros = useMemo(() => {
    const limpio = nombre.trim();
    if (!item || limpio.length < 3 || limpio === item.nombre) return [];
    return buscarTipicos(limpio).slice(0, 3);
  }, [nombre, item]);

  const enCurso = useRef(false);
  async function calcular() {
    const plato = nombre.trim();
    if (plato.length < 3) return setError("Escribí qué plato o alimento es.");
    if (enCurso.current) return;
    enCurso.current = true;
    setCalculando(true);
    setError("");
    try {
      // Al corregir uno sin ingredientes, se le dice cuánto pesaba para que reparta bien.
      const pesaba = item?.por100 && !item.porPorcion && !ingredientes.length ? `Pesa ${Math.round(item.gramos)} g en total. ` : "";
      const r = await armarPlato(plato, `${pesaba}${aclaracion.trim()}`.trim(), ingredientes.filter((i) => i.por100));
      if (!r.esComida || !r.alimentos.length) return setError("La IA no entendió qué es. Cambiá el nombre o sumá los ingredientes abajo.");
      setIngredientes(itemsDeFoto(r.alimentos, propios, "armado").map((i, n) => enGramos(i, r.alimentos[n].gramos)));
      setModo("ingredientes");
      setUsoIA(true);
      setAclaracion("");
      vibrar(14);
    } catch (err) {
      setError(`${err.message}. Podés sumar los ingredientes abajo.`.replace("..", "."));
    } finally {
      enCurso.current = false;
      setCalculando(false);
    }
  }
  function sumarIngrediente(alimento) {
    sumarAlCatalogo(alimento);
    setIngredientes((prev) => [...prev, { ...paraCargar(alimento), id: crypto.randomUUID() }]);
    setTexto("");
    setError("");
    vibrar(8);
  }

  function listo() {
    const limpio = nombre.trim().slice(0, 80);
    if (!limpio) return setError("Ponele un nombre.");
    let nuevo;
    if (modo === "ingredientes") {
      if (!ingredientes.length || total.gramos <= 0) return setError("Sumá al menos un ingrediente.");
      nuevo = conIngredientes({ nombre: limpio, ingredientes, item, conIA: usoIA });
    } else {
      const numeros = Object.fromEntries(CAMPOS.map(([k]) => [k, leerCantidad(valores[k]) ?? 0]));
      if (leerCantidad(valores.kcal) === null) return setError("Poné al menos las calorías.");
      const gramos = leerCantidad(peso) || 0;
      // Solo cambió el nombre: los valores quedan como estaban, sin redondear de nuevo.
      const igual = item && !tocados;
      nuevo = igual ? { ...item, nombre: limpio } : conMacros({ nombre: limpio, valores: numeros, peso: gramos, item });
    }
    if (guardar && nuevo.por100 && !nuevo.porPorcion) guardarAMano({ nombre: limpio, marca: "", por100: nuevo.por100 });
    onListo(nuevo);
  }

  return (
    <div className="carga armar-alimento">
      <label className="campo">
        <span>Qué es</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ensalada de atún y arvejas" maxLength={80} aria-label="Nombre del alimento" />
      </label>

      {otros.length > 0 && (
        <div className="cambiar-por" role="group" aria-label="Cambiarlo por uno de la lista">
          <small>Cambiarlo por:</small>
          {otros.map((a) => (
            <button key={a.id || a.nombre} type="button" className="boton-chico" onClick={() => onListo(cambiarPor(item, a))}>{a.nombre}<small>{a.por100.kcal} kcal/100 g</small></button>
          ))}
        </div>
      )}

      {conIA && (
        <div className="armar-ia">
          <input value={aclaracion} onChange={(e) => setAclaracion(e.target.value)} placeholder={ingredientes.length ? "Qué corregir: sin aceite, 2 latas de atún…" : "Aclaración opcional: sin aceite, 1 lata de atún…"} maxLength={300} aria-label="Aclaración para la IA" />
          <button type="button" className="boton boton-secundario" onClick={calcular} disabled={calculando || nombre.trim().length < 3}>
            {calculando ? <motion.span className="girando" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}><LoaderCircle size={17} /></motion.span> : <Sparkles size={17} />}
            {calculando ? "Calculando…" : ingredientes.length ? "Recalcular con IA" : "Calcular con IA"}
          </button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="armar-modos" role="group" aria-label="Cómo cargar los macros">
        {[["ingredientes", "Por ingredientes"], ["macros", "Macros a mano"]].map(([id, t]) => (
          <button key={id} type="button" className={modo === id ? "activo" : ""} aria-pressed={modo === id} onClick={() => setModo(id)}>{t}</button>
        ))}
      </div>

      {modo === "ingredientes" ? (
        <>
          <AnimatePresence initial={false}>
            {ingredientes.map((i) => (
              <FilaItem key={i.id} item={{ ...i, ia: undefined }} onCambiar={(n) => setIngredientes((prev) => prev.map((x) => (x.id === i.id ? { ...n, id: i.id } : x)))} onQuitar={() => setIngredientes((prev) => prev.filter((x) => x.id !== i.id))} />
            ))}
          </AnimatePresence>
          <div className="buscador-campo">
            <Search size={19} />
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Sumar ingrediente" aria-label="Buscar ingrediente" autoComplete="off" />
            {texto && <button type="button" className="limpiar" onClick={() => setTexto("")} aria-label="Borrar búsqueda"><X size={17} /></button>}
          </div>
          {texto.trim() && <Resultados texto={texto} onElegir={sumarIngrediente} propios={propios} />}
          {ingredientes.length > 0 && (
            <div className="resumen-receta" role="status">
              <p><strong>{redondo(total.kcal)} kcal</strong> · P {redondo(total.p)} · C {redondo(total.c)} · G {redondo(total.g)} · {redondo(total.gramos)} g</p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="ajuste-macros">
            {CAMPOS.map(([k, t]) => (
              <label key={k}>
                <span>{t}</span>
                <input type="text" inputMode="decimal" value={valores[k]} onChange={(e) => { setTocados(true); setValores({ ...valores, [k]: e.target.value }); }} aria-label={t} />
              </label>
            ))}
          </div>
          {!item?.porPorcion && (
            <label className="campo">
              <span>Cuánto pesa lo que comiste (g, opcional)</span>
              <input type="text" inputMode="decimal" value={peso} onChange={(e) => { setTocados(true); setPeso(e.target.value); }} aria-label="Peso en gramos" />
            </label>
          )}
        </>
      )}

      {!item && (
        <label className="interruptor">
          <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} />
          <span>Sumarlo al buscador de todos<small>A vos te queda igual en Recientes cuando publicás la comida.</small></span>
        </label>
      )}
      <button type="button" className="boton boton-grande" onClick={listo} disabled={calculando}>{item ? "Guardar cambios" : "Agregar a la comida"}</button>
    </div>
  );
}
