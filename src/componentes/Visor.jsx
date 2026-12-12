import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Lock, Pin, Reply, Share2, Star, X } from "lucide-react";
import { promedioTexto, puntajesPorComida } from "../lib/estrellas.js";
import { useDatos } from "../lib/datos.jsx";
import { haceCuanto } from "../lib/fechas.js";
import { tipoInfo, llevaPostre } from "../lib/macros.js";
import { Avatar } from "./Base.jsx";
import DetalleAlimentos, { ChipRatio, RatioComida, alimentosVisibles } from "./DetalleAlimentos.jsx";
import { ratioDe } from "../lib/ratio.js";
import { Reacciones } from "./TarjetaComida.jsx";
import CompartirInstagram from "./CompartirInstagram.jsx";
import ImagenZoom from "./ImagenZoom.jsx";

// Foto a pantalla completa, con sus datos y una respuesta que cae en el chat del grupo.
export default function Visor({ lista, inicio = 0, inicioFoto = 0, onCerrar, onFijar, esFijada }) {
  const { perfiles, fotos, abrirPerfil, responder, castigo, usuario, puntajes } = useDatos();
  const estrellasPorComida = useMemo(() => puntajesPorComida(puntajes || []), [puntajes]);
  const [indice, setIndice] = useState(inicio);
  const [paso, setPaso] = useState(0);
  const [cual, setCual] = useState(inicioFoto);
  const [instagram, setInstagram] = useState(false);
  const [agrandada, setAgrandada] = useState(false);
  const [verAlimentos, setVerAlimentos] = useState(false);
  // Desde el chip del ratio, el ratio se ve abierto; desde los alimentos, plegado.
  const [verRatio, setVerRatio] = useState(false);
  const comida = lista[indice];
  // Al pasar a otra comida vuelve a su primera foto (al abrir, la que tocaste).
  const anterior = useRef(indice);
  useEffect(() => {
    if (anterior.current === indice) return;
    anterior.current = indice;
    setCual(0);
  }, [indice]);

  function mover(sentido) {
    const proxima = indice + sentido;
    if (proxima < 0 || proxima >= lista.length) return;
    setPaso(sentido);
    setIndice(proxima);
  }

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === "Escape") onCerrar();
      if (e.key === "ArrowLeft") setIndice((i) => Math.max(i - 1, 0));
      if (e.key === "ArrowRight") setIndice((i) => Math.min(i + 1, lista.length - 1));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [lista.length, onCerrar]);

  if (!comida) return null;
  const perfil = perfiles[comida.usuario_id];
  const tipo = tipoInfo(comida.tipo);
  const titulo = comida.descripcion || tipo.texto;
  const soloFoto = comida.alimentos?.[0]?.fuente === "foto" && !comida.calorias;
  const ratio = soloFoto ? null : ratioDe(comida);
  const rutas = [comida.foto_path, ...(comida.fotos_extra || []), comida.postre_foto].filter(Boolean);
  const ruta = rutas[Math.min(cual, rutas.length - 1)];
  const esPostre = Boolean(comida.postre_foto) && ruta === comida.postre_foto;
  // Con el castigo, las fotos de los demás no se destapan ampliándolas.
  const ajena = comida.usuario_id !== usuario.id;
  const oculta = ajena && castigo.calavera;
  const tapada = ajena && castigo.diario;

  function verPerfil() {
    abrirPerfil(comida.usuario_id);
    onCerrar();
  }

  return createPortal(
    <motion.div className={agrandada ? "visor-foto agrandada" : "visor-foto"} role="dialog" aria-modal="true" aria-label={`Foto: ${titulo}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="visor-cabecera">
        <button className="visor-autor" onClick={verPerfil} aria-label={`Ver perfil de ${perfil?.nombre || "Amigo"}`}>
          <Avatar perfil={perfil} tam={38} />
          <span>
            <strong>{perfil?.nombre || "Amigo"}</strong>
            <small>{tipo.texto} · {haceCuanto(comida.creado_en)}{comida.privada && <> · <Lock size={12} /> Solo vos</>}</small>
          </span>
        </button>
        {ratio && !agrandada && <ChipRatio puntaje={ratio.puntaje} onClick={() => { setVerRatio(true); setVerAlimentos((v) => !v); }} />}
        <button className="boton-icono" onClick={onCerrar} aria-label="Cerrar foto"><X size={22} /></button>
      </header>

      <div className={oculta ? "visor-imagen oculta" : tapada ? "visor-imagen tapada" : "visor-imagen"}>
        {/* La misma foto, desenfocada, llena la pantalla: sin franjas negras y sin recortar la foto. */}
        {!oculta && !tapada && fotos[ruta] && <div key={ruta} className="visor-fondo" style={{ backgroundImage: `url("${fotos[ruta]}")` }} aria-hidden="true" />}
        {esPostre && <span className="visor-postre">🍮 Postre{comida.postre_nombre ? ` · ${comida.postre_nombre}` : ""}</span>}
        {(oculta || tapada) && <span className="foto-castigo-texto">{oculta ? "💀 Dos semanas sin subir fotos. Subí la tuya para volver a verlas." : "Subí tu foto de hoy para ver las del grupo"}</span>}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={`${comida.id}-${cual}`}
            className="visor-capa-foto"
            initial={{ opacity: 0, x: paso * 70 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
          >
            {/* Con dos dedos o doble toque se agranda; de costado cambia de foto y hacia abajo cierra. */}
            <ImagenZoom src={fotos[ruta]} alt={titulo} desactivado={oculta || tapada} onDeslizar={mover} onBajar={onCerrar} onZoom={setAgrandada} />
          </motion.div>
        </AnimatePresence>
        {!agrandada && indice > 0 && <button className="visor-flecha izquierda" onClick={() => mover(-1)} aria-label="Foto anterior"><ChevronLeft size={24} /></button>}
        {!agrandada && indice < lista.length - 1 && <button className="visor-flecha derecha" onClick={() => mover(1)} aria-label="Foto siguiente"><ChevronRight size={24} /></button>}
      </div>

      {/* Los datos van encima de la foto, sobre un degradé. */}
      <div className="visor-abajo">
      {rutas.length > 1 && (
        <div className="visor-miniaturas" role="group" aria-label="Fotos de esta comida">
          {rutas.map((r, n) => (
            <button key={r} className={n === cual ? "activa" : undefined} onClick={() => setCual(n)} aria-label={r === comida.postre_foto ? "Foto del postre" : `Foto ${n + 1} de ${rutas.length}`} aria-pressed={n === cual}>
              {fotos[r] && <img src={fotos[r]} alt="" />}
              {r === comida.postre_foto && <span className="miniatura-postre" aria-hidden="true">🍮</span>}
            </button>
          ))}
        </div>
      )}

      <footer className="visor-pie">
        <p className="visor-texto">{titulo}</p>
        {onFijar && comida.foto_path && (
          <button type="button" className={esFijada?.(comida) ? "visor-fijar activo" : "visor-fijar"} onClick={() => onFijar(comida)} aria-pressed={Boolean(esFijada?.(comida))}>
            <Pin size={14} fill={esFijada?.(comida) ? "currentColor" : "none"} /> {esFijada?.(comida) ? "Soltar del perfil" : "Fijar arriba de tu perfil"}
          </button>
        )}
        {llevaPostre(comida.tipo) && (comida.postre_nombre || comida.postre_foto) && <p className="visor-datos">🍮 Postre{comida.postre_nombre ? `: ${comida.postre_nombre}` : ""}</p>}
        <p className="visor-datos">
          {soloFoto ? "Contada en el total del día" : `${(comida.calorias || 0).toLocaleString("es-AR")} kcal · P ${Math.round(comida.proteinas || 0)} · C ${Math.round(comida.carbohidratos || 0)} · G ${Math.round(comida.grasas || 0)}`}
        </p>
        {!soloFoto && verAlimentos && <RatioComida key={verRatio ? "abierto" : "plegado"} comida={comida} abierto={verRatio} />}
        {/* Las estrellas del plato (en la grilla del perfil no se muestran; acá sí). */}
        {estrellasPorComida.get(comida.id)?.votos > 0 && (
          <p className="visor-estrellas"><Star size={14} fill="currentColor" aria-hidden="true" /> {promedioTexto(estrellasPorComida.get(comida.id).promedio)} · {estrellasPorComida.get(comida.id).votos} {estrellasPorComida.get(comida.id).votos === 1 ? "voto" : "votos"}</p>
        )}
        {alimentosVisibles(comida.alimentos).length > 0 && (
          <details className="visor-alimentos" open={verAlimentos} onToggle={(e) => { if (e.target !== e.currentTarget) return; if (e.currentTarget.open !== verAlimentos) setVerRatio(false); setVerAlimentos(e.currentTarget.open); }}>
            <summary>Ver alimentos</summary>
            <DetalleAlimentos alimentos={comida.alimentos} autorComida={comida.usuario_id} tipo={comida.tipo} />
          </details>
        )}
        {!comida.privada && <Reacciones comidaId={comida.id} />}
        {!ajena && !soloFoto && comida.tipo !== "fiesta" && comida.tipo !== "resumen" && (
          <button className="boton-texto visor-instagram" onClick={() => setInstagram(true)}><Share2 size={16} /> Compartir en Instagram</button>
        )}
        {instagram && <CompartirInstagram abierta onCerrar={() => setInstagram(false)} comida={comida} foto={fotos[ruta]} />}
        {!comida.privada && (
          <button className="boton visor-responder" onClick={() => { responder(comida); onCerrar(); }}>
            <Reply size={18} /> Responder en el chat
          </button>
        )}
      </footer>
      </div>
    </motion.div>,
    document.body,
  );
}
