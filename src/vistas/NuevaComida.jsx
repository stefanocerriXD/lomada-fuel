import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, BookmarkPlus, CalendarClock, ChevronDown, HeartPulse, Camera, ClipboardPaste, ListChecks, LoaderCircle, Martini, Mic, Minus, PenLine, Plus, RectangleVertical, ScanBarcode, Search, Sparkles, Star, Trash2, Undo2, Users, X, Share2 } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useDatos } from "../lib/datos.jsx";
import { avisarGrupo, buscarAlimentos, buscarCodigo, corregirComida, ia, reconocerFoto, reconocerTexto } from "../lib/api.js";
import { itemsDelDictado, partesDelDictado } from "../lib/dictado.js";
import { itemsDeFoto } from "../lib/reconocer.js";
import { comprimirImagen } from "../lib/imagen.js";
import CamaraHistoria from "../componentes/CamaraHistoria.jsx";
import ArmarAlimento from "../componentes/ArmarAlimento.jsx";
import { aplicarCorreccion, corregible } from "../lib/armar.js";
import { filaDeComida, itemImportado } from "../lib/importar.js";
import { alimentosUsados, buscarCombos, buscarEnHistorial, claveAlimento, combosDe, haceTanto, vecesPorAlimento } from "../lib/historial.js";
import { buscarRecetas, recetaComoAlimento } from "../lib/recetasPropias.js";
import { buscarCatalogo, guardarAMano, sumarAlCatalogo } from "../lib/productosPropios.js";
import { aFecha, fechaLocal, nombreDia, tipoSegunHora } from "../lib/fechas.js";

// "Ayer", "Mañana" o "Lun 16": para el título cuando la carga no es de hoy.
const diaDeLaCarga = (fecha) => {
  const nombre = nombreDia(fecha);
  if (nombre.length <= 7) return nombre;
  const corto = aFecha(fecha).toLocaleDateString("es-AR", { weekday: "short", day: "numeric" }).replace(".", "");
  return corto.charAt(0).toUpperCase() + corto.slice(1);
};
import { conPostreAlFinal, llevaPostre, macrosDeItem, sinPostre, sumarItems, tipoInfo, TIPOS } from "../lib/macros.js";
import { problemasDe } from "../lib/validarAlimento.js";
import { conCantidad, conUnidad, leerCantidad, mostrarCantidad, paraCargar, prepararItem, restar, sumar, textoMedida, unidadesDe } from "../lib/unidades.js";
import { buscarTipicos } from "../data/alimentos-ar.js";
import { buscarMcDonalds } from "../data/mcdonalds.js";
import { etiquetaEstado } from "../lib/estadoAlimento.js";
import { Avatar, Hoja, Numero, vibrar } from "../componentes/Base.jsx";
import IconoComida from "../componentes/IconoComida.jsx";
import Lector from "../componentes/Lector.jsx";
import Escaner from "./Escaner.jsx";
import EditorReceta from "../componentes/EditorReceta.jsx";
import CompartirInstagram from "../componentes/CompartirInstagram.jsx";
import { createPortal } from "react-dom";
import { filaParaSalud } from "../lib/capturasSalud.js";

const CAMPOS = [["kcal", "Calorías"], ["p", "Proteínas (g)"], ["c", "Carbos (g)"], ["g", "Grasas (g)"]];
const horaDe = (momento) => new Date(momento).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
const MAX_FOTOS_EXTRA = 3;
const PLURALES = { desayuno: "desayunos", almuerzo: "almuerzos", merienda: "meriendas", cena: "cenas", colacion: "colaciones", resumen: "días" };

export default function NuevaComida({ carga, onCerrar, onGuardar, onImportarDia, onFiesta, onPostre, avisar }) {
  const editando = carga?.comida;
  return (
    <Hoja abierta={!!carga} onCerrar={onCerrar} titulo={carga?.postre ? "Agregar postre" : editando ? "Editar comida" : carga?.fecha && carga.fecha !== fechaLocal() ? `Subir comida · ${diaDeLaCarga(carga.fecha)}` : "Subir comida"} ancha>
      {carga && <Formulario key={editando?.id || "nueva"} carga={carga} onGuardar={onGuardar} onImportarDia={onImportarDia} onFiesta={onFiesta} onPostre={onPostre} avisar={avisar} />}
    </Hoja>
  );
}

function Formulario({ carga, onGuardar, onImportarDia, onFiesta, onPostre, avisar }) {
  // Lo que se está cargando se puede guardar como receta propia (un budín, el desayuno de siempre).
  const [recetaNueva, setRecetaNueva] = useState(null);
  const [instagram, setInstagram] = useState(false);
  const { usuario, yo, perfiles, comidas, comidasLogros, fotos, cargarComidas, extras, avisarEstado, invitaciones, cargarInvitaciones, grupo, misGrupos, emitirChat } = useDatos();
  // En varios grupos: dónde se publica según el ajuste de cada uno, o eligiendo acá.
  const variosGrupos = misGrupos.length > 1;
  const eligeGrupos = variosGrupos && yo.publicar_en === "elegir";
  const [gruposElegidos, setGruposElegidos] = useState(() => {
    const propios = (carga.comida?.grupos || []).filter((id) => misGrupos.some((g) => g.id === id));
    return propios.length ? propios : [grupo.id];
  });
  const alternarGrupo = (id) => setGruposElegidos((lista) => (lista.includes(id) ? (lista.length > 1 ? lista.filter((x) => x !== id) : lista) : [...lista, id]));
  // Comida grupal: a quién sumar. Solo la comida original invita, no las copias de los que aceptaron.
  const [companeros, setCompaneros] = useState([]);
  const otrosIntegrantes = Object.values(perfiles).filter((p) => p.id !== usuario.id);
  const estadoCompanero = (id) => {
    if (!original) return "";
    if (comidas.some((c) => c.grupo_comida === original.id && c.usuario_id === id)) return "Comió";
    if (invitaciones.some((i) => i.comida_id === original.id && i.para_usuario === id && i.estado === "pendiente")) return "Pendiente";
    return "";
  };
  const alternarCompanero = (id) => setCompaneros((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]));
  const original = carga.comida;

  // Mientras arma una comida nueva, el grupo ve "está publicando su comida…".
  useEffect(() => {
    if (original) return undefined;
    avisarEstado({ publicando: true });
    return () => avisarEstado({ publicando: false });
  }, [original, avisarEstado]);

  const [tipo, setTipo] = useState(original?.tipo || carga.tipo || tipoSegunHora());
  const [descripcion, setDescripcion] = useState(original?.descripcion || carga.receta?.descripcion || carga.copia?.descripcion || "");
  const [items, setItems] = useState(() => {
    // Una comida copiada en Resumen (y pegada en este día): sus alimentos con las mismas cantidades.
    if (!original && carga.copia) return carga.copia.alimentos.map((a) => ({ ...sinPostre(paraCargar(a)), id: crypto.randomUUID() }));
    if (!original) return (carga.receta?.items || []).map((i) => ({ ...sinPostre(prepararItem(i)), id: crypto.randomUUID() }));
    // Lo que se había cargado como colación y resultó ser el postre pasa adentro de esta comida.
    const delPostre = (carga.extra?.items || []).map((a) => ({ ...a, id: crypto.randomUUID(), postre: true }));
    if (original.alimentos?.length) return [...original.alimentos.map((a) => ({ ...paraCargar(a), id: a.id || crypto.randomUUID() })), ...delPostre];
    if (delPostre.length && !original.calorias) return delPostre;
    if (delPostre.length) return [{ id: "base", nombre: original.descripcion || "Comida", fuente: "manual", kcal: original.calorias, p: original.proteinas, c: original.carbohidratos, g: original.grasas }, ...delPostre];
    return [{ id: "base", nombre: original.descripcion || "Comida", fuente: "manual", kcal: original.calorias, p: original.proteinas, c: original.carbohidratos, g: original.grasas }];
  });
  const [foto, setFoto] = useState(null);
  // La cámara de la app para la foto en formato historia: { extra: true } si es una foto más de la comida.
  const [camara, setCamara] = useState(null);
  const [vistaFoto, setVistaFoto] = useState(() => (original ? fotos[original.foto_path] : null));
  // El postre tiene su foto y su nombre, aparte de los de la comida: en el grupo se ve como una foto más, marcada.
  // Si la base todavía no tiene las columnas del postre, se guarda como antes (solo los alimentos).
  const postreGuardable = Boolean(original && "postre_nombre" in original);
  const [fotoPostre, setFotoPostre] = useState(carga.postre ? carga.extra?.foto || null : null);
  const [vistaPostre, setVistaPostre] = useState(() => (carga.postre && carga.extra?.foto ? URL.createObjectURL(carga.extra.foto) : fotos[original?.postre_foto] || null));
  const [nombrePostre, setNombrePostre] = useState(original?.postre_nombre || carga.extra?.nombre || "");
  const conPostre = Boolean(carga.postre || original?.postre_foto || original?.postre_nombre);
  // Más fotos de la misma comida (la principal es la de arriba).
  const [fotosExtra, setFotosExtra] = useState(() => (original?.fotos_extra || []).map((ruta) => ({ id: ruta, ruta, vista: fotos[ruta] })));
  const [extrasQuitadas, setExtrasQuitadas] = useState([]);
  const [texto, setTexto] = useState(carga.buscar || "");
  const [sugerir, setSugerir] = useState(false);
  // Una comida de un día que todavía no llegó: se deja planeada, sin foto (la foto es la del día) y sin avisar al grupo.
  const futura = (original?.fecha || carga.fecha || fechaLocal()) > fechaLocal();
  // También de hoy, si ya está pesada pero todavía no se comió (SQL 062). Cuando se come, se le suma la foto
  // con "Ya la comí" y recién ahí le llega el aviso al grupo.
  const columnaPlaneada = comidas.some((c) => "planeada" in c);
  const [planear, setPlanear] = useState(false);
  const yaPlaneada = Boolean(original?.planeada);
  const planeadaNueva = !original && (futura || planear);
  const [comiendo, setComiendo] = useState(false);
  const [comboAbierto, setComboAbierto] = useState(null);
  const [panel, setPanel] = useState(null);
  // Armar un alimento que no está en la base ({ nombre }) o corregir uno ya cargado ({ item }).
  const [armando, setArmando] = useState(null);
  const [importado, setImportado] = useState(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [faltan, setFaltan] = useState(null);
  const [ajuste, setAjuste] = useState(
    original?.macros_editados ? { kcal: original.calorias, p: original.proteinas, c: original.carbohidratos, g: original.grasas } : carga.copia?.ajuste || null,
  );
  const [privada, setPrivada] = useState(original?.privada ?? yo.comidas_privadas ?? false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const campo = useRef(null);
  // La IA reconoce los alimentos de la foto: se suman solos y después se ajustan las cantidades.
  const [reconociendo, setReconociendo] = useState(false);
  const [deFoto, setDeFoto] = useState(null);
  const [conIA, setConIA] = useState(!ia.apagada);

  // Lo que llegó de Apple Salud (MyFitnessPal escribe una entrada por comida): se precarga y solo falta la foto.
  const [deSalud, setDeSalud] = useState([]);
  // Las capturas de MyFitnessPal que mandó el Atajo (toque atrás): traen los alimentos de cada comida.
  const [capturas, setCapturas] = useState([]);
  useEffect(() => {
    if (original || carga.postre || !extras.disponible) return undefined;
    let vigente = true;
    const fecha = carga.fecha || fechaLocal();
    supabase
      .from("salud_capturas")
      .select("id, texto, creado_en")
      .eq("usuario_id", usuario.id)
      .eq("fecha", fecha)
      .order("creado_en", { ascending: false })
      .limit(15)
      .then(({ data, error }) => { if (vigente && !error) setCapturas(data || []); });
    supabase
      .from("salud_comidas")
      .select("id, momento, kcal, proteinas, carbohidratos, grasas")
      .eq("usuario_id", usuario.id)
      .eq("fecha", fecha)
      .order("momento", { ascending: false })
      .then(({ data, error }) => { if (vigente && !error) setDeSalud(data || []); });
    return () => { vigente = false; };
  }, [original, carga.postre, carga.fecha, extras.disponible, usuario.id]);
  const usadasDeSalud = useMemo(() => new Set(comidas.filter((c) => c.usuario_id === usuario.id).flatMap((c) => (c.alimentos || []).map((a) => a.salud_id).filter(Boolean))), [comidas, usuario.id]);
  const sugeridasDeSalud = deSalud.filter((e) => !usadasDeSalud.has(e.id) && !items.some((i) => i.salud_id === e.id)).slice(0, 3);

  // Al tocar +, si MyFitnessPal (vía Apple Salud) ya mandó la comida de esta hora, se carga sola: solo falta la foto.
  const saludAutomatica = useRef(false);
  const [precargada, setPrecargada] = useState(null);
  useEffect(() => {
    if (saludAutomatica.current || original || carga.postre || carga.receta || carga.copia || carga.buscar || !deSalud.length) return;
    saludAutomatica.current = true;
    if (items.length) return;
    const actual = carga.tipo || tipo;
    const candidata = deSalud.find((e) => !usadasDeSalud.has(e.id) && tipoSegunHora(e.momento) === actual);
    if (!candidata) return;
    usarDeSalud(candidata);
    setPrecargada(candidata);
  }, [deSalud]); // eslint-disable-line react-hooks/exhaustive-deps

  function deshacerPrecarga() {
    setItems((prev) => prev.filter((i) => i.salud_id !== precargada.id));
    setPrecargada(null);
  }

  function usarDeSalud(e) {
    const t = carga.tipo || tipoSegunHora(e.momento);
    setTipo(t);
    setItems((prev) => [...prev, {
      id: crypto.randomUUID(),
      nombre: `${tipoInfo(t).texto} de Apple Salud`,
      fuente: "importado",
      medida: `cargado a las ${horaDe(e.momento)}`,
      kcal: Number(e.kcal) || 0,
      p: Number(e.proteinas) || 0,
      c: Number(e.carbohidratos) || 0,
      g: Number(e.grasas) || 0,
      salud_id: e.id,
    }]);
    setError("");
    vibrar(12);
  }

  const calculado = useMemo(() => sumarItems(items), [items]);
  const total = ajuste ? { kcal: Number(ajuste.kcal) || 0, p: Number(ajuste.p) || 0, c: Number(ajuste.c) || 0, g: Number(ajuste.g) || 0 } : calculado;

  const historial = useMemo(() => alimentosUsados(comidasLogros || comidas, usuario.id), [comidasLogros, comidas, usuario.id]);
  const combos = useMemo(() => combosDe(comidasLogros || comidas, usuario.id, tipo), [comidasLogros, comidas, usuario.id, tipo]);
  const anterioresBuscadas = useMemo(() => buscarCombos(comidasLogros || comidas, usuario.id, texto), [comidasLogros, comidas, usuario.id, texto]);

  // Solo se libera la vista previa propia: la foto guardada en el celu la usan otras pantallas.
  useEffect(() => () => { if (vistaFoto?.startsWith("blob:") && vistaFoto !== fotos[original?.foto_path]) URL.revokeObjectURL(vistaFoto); }, [vistaFoto]); // eslint-disable-line react-hooks/exhaustive-deps

  function agregar(alimento) {
    setSugerir(false);
    sumarAlCatalogo(alimento);
    // Lo que viene sin valores por 100 g (importado o a mano) se repite tal cual.
    // En modo postre, lo que se suma queda marcado como postre de esa comida.
    setItems((prev) => [...prev, { ...sinPostre(paraCargar(alimento)), id: crypto.randomUUID(), ...(carga.postre ? { postre: true } : {}) }]);
    setTexto("");
    setPanel(null);
    setImportado(null);
    setError("");
    campo.current?.blur(); // Baja el teclado para ver lo agregado y elegir la medida.
    vibrar(8);
  }

  function usarFavorita(favorita) {
    setSugerir(false);
    setItems((prev) => [...prev, ...favorita.alimentos.map((a) => ({ ...sinPostre(paraCargar(a)), id: crypto.randomUUID() }))]);
    setDescripcion((d) => d || favorita.nombre);
    setError("");
    vibrar(8);
  }

  function alternarPanel(nombre) {
    setPanel(panel === nombre ? null : nombre);
    setImportado(null);
  }

  // Lo leído pasa por la carga manual: ahí se corrige antes de sumarlo a la comida.
  // La comida que llegó de Apple Salud trae solo los totales: con la captura de MyFitnessPal se cambia por sus alimentos.
  const [detallando, setDetallando] = useState(null);
  const deSaludCargado = items.find((i) => i.salud_id && i.fuente === "importado" && !i.detalle_salud);
  const entradaCargada = deSaludCargado ? deSalud.find((e) => e.id === deSaludCargado.salud_id) : null;

  function verAlimentosDeSalud() {
    setDetallando(deSaludCargado.salud_id);
    setPanel("importar");
    setImportado(null);
  }

  function detallarSalud(filas, saludId = detallando, elegida = null) {
    const base = items.find((i) => i.salud_id === saludId && !i.detalle_salud);
    const fila = elegida || filaDeComida(filas, tipo) || filas.find((f) => f.alimentos?.length);
    if (!base || !fila?.alimentos?.length) {
      if (!elegida) setError("No encontramos alimentos en la captura. Probá con la captura de esa comida en el diario de MyFitnessPal.");
      return false;
    }
    let nuevos = fila.alimentos.map((a) => {
      const item = itemImportado(a);
      return { ...paraCargar(item), id: crypto.randomUUID(), salud_id: saludId, detalle_salud: true };
    });
    // Lo que la app tuvo que estimar se lleva a las calorías de Salud con un solo factor (la composición no cambia).
    // Antes cada macro tenía su propio factor y eso inventaba alimentos imposibles (un cuadril con 5 g de proteína).
    // Si los macros siguen sin dar lo de Salud, la comida guarda los totales de Salud como ajuste, a la vista.
    const deSalud = macrosDeItem(base);
    const kcalPropias = sumarItems(nuevos.filter((i) => !i.estimado)).kcal;
    const kcalEstimadas = sumarItems(nuevos.filter((i) => i.estimado)).kcal;
    if (kcalEstimadas > 0 && deSalud.kcal > kcalPropias) {
      const f = (deSalud.kcal - kcalPropias) / kcalEstimadas;
      nuevos = nuevos.map((i) => {
        if (!i.estimado) return i;
        if (i.por100) return { ...i, por100: Object.fromEntries(Object.entries(i.por100).map(([k, v]) => [k, typeof v === "number" ? v * f : v])) };
        return { ...i, kcal: i.kcal * f, p: i.p * f, c: i.c * f, g: i.g * f };
      });
    }
    const conNuevos = sumarItems(nuevos);
    if (!ajuste && ["kcal", "p", "c", "g"].some((k) => Math.abs((Number(deSalud[k]) || 0) - conNuevos[k]) > 1)) {
      const resto = sumarItems(items.filter((i) => i.id !== base.id));
      setAjuste(Object.fromEntries(["kcal", "p", "c", "g"].map((k) => [k, Math.round(resto[k] + (Number(deSalud[k]) || 0))])));
    }
    setItems((prev) => {
      const lugar = prev.findIndex((i) => i.id === base.id);
      return [...prev.slice(0, lugar), ...nuevos, ...prev.slice(lugar + 1)];
    });
    setDetallando(null);
    setPanel(null);
    setError("");
    vibrar(14);
    return true;
  }

  // Si ya llegó la captura de esa comida (toque atrás en MyFitnessPal), los alimentos se ponen solos.
  const [deCaptura, setDeCaptura] = useState(null);
  const capturasProbadas = useRef(new Set());
  useEffect(() => {
    if (!deSaludCargado || !capturas.length || capturasProbadas.current.has(deSaludCargado.salud_id)) return;
    capturasProbadas.current.add(deSaludCargado.salud_id);
    const entrada = deSalud.find((e) => e.id === deSaludCargado.salud_id) || { kcal: deSaludCargado.kcal };
    const hallada = filaParaSalud(capturas, entrada);
    if (!hallada) return;
    const base = deSaludCargado;
    if (detallarSalud([hallada.fila], base.salud_id, hallada.fila)) setDeCaptura({ saludId: base.salud_id, base });
  }, [deSaludCargado?.salud_id, capturas]); // eslint-disable-line react-hooks/exhaustive-deps

  function deshacerCaptura() {
    setItems((prev) => {
      const lugar = prev.findIndex((i) => i.salud_id === deCaptura.saludId && i.detalle_salud);
      const resto = prev.filter((i) => !(i.salud_id === deCaptura.saludId && i.detalle_salud));
      const en = lugar < 0 ? resto.length : lugar;
      return [...resto.slice(0, en), deCaptura.base, ...resto.slice(en)];
    });
    setDeCaptura(null);
  }

  function alLeer(filas) {
    if (detallando) return detallarSalud(filas);
    // El postre suele estar en la colación (Aperitivos/Snacks) de la otra app.
    const fila = carga.postre ? filas.find((f) => f.tipo === "colacion") || (filas.length === 1 ? filas[0] : null) : filaDeComida(filas, tipo);
    if (!fila && filas.length && !carga.postre) return onImportarDia(carga.fecha || fechaLocal(), filas);
    if (fila?.alimentos?.length) {
      // Si un alimento igual ya está en la comida, no se vuelve a sumar.
      const firma = (a) => `${String(a.nombre).toLowerCase().trim()}|${Math.round(macrosDeItem(a).kcal)}`;
      setItems((prev) => {
        const ya = new Set(prev.map(firma));
        const nuevos = fila.alimentos
          .map((a) => {
            const item = itemImportado(a);
            return { ...paraCargar(item), id: crypto.randomUUID(), ...(carga.postre ? { postre: true } : {}) };
          })
          .filter((a) => !ya.has(firma(a)));
        return [...prev, ...nuevos];
      });
      setPanel(null);
      setImportado(null);
      setError("");
      vibrar(12);
      return;
    }
    setImportado({
      clave: Date.now(),
      nombre: carga.postre ? "Postre importado" : `${tipoInfo(tipo).texto} importado`,
      fuente: "importado",
      aviso: fila ? "Revisá los números y tocá Agregar." : "No encontramos calorías ni macros. Cargalos acá.",
      ...(fila ? { kcal: fila.kcal, p: fila.p, c: fila.c, g: fila.g } : {}),
    });
    setPanel("mano");
  }

  async function borrar() {
    if (!confirmarBorrado) return setConfirmarBorrado(true);
    setGuardando(true);
    const { data, error: err } = await supabase.from("comidas").delete().eq("id", original.id).select("id");
    if (err || data?.length === 0) {
      setError(err?.message || "No se pudo borrar");
      setGuardando(false);
      return;
    }
    // La foto de una comida grupal la siguen usando los demás.
    if ((original.foto_path || original.postre_foto) && !original.grupo_comida) await supabase.storage.from("fotos").remove([original.foto_path, ...(original.fotos_extra || []), original.postre_foto].filter(Boolean));
    await cargarComidas();
    onGuardar("borrada");
  }

  // Repite una comida anterior completa, con sus cantidades.
  function usarCombo(combo) {
    setItems(combo.alimentos.map((a) => ({ ...sinPostre(paraCargar(a)), id: crypto.randomUUID() })));
    setDescripcion((d) => d || combo.nombre);
    setError("");
    vibrar(10);
  }

  // Desde el buscador: se suma a lo que ya estaba cargado.
  function sumarCombo(combo) {
    setItems((prev) => [...prev, ...combo.alimentos.map((a) => ({ ...sinPostre(paraCargar(a)), id: crypto.randomUUID() }))]);
    setDescripcion((d) => d || combo.nombre);
    setError("");
    vibrar(10);
  }

  const cambiarItem = (id, nuevo) => setItems((prev) => prev.map((i) => (i.id === id ? nuevo : i)));

  async function reconocer(blob, pedido) {
    setReconociendo(true);
    setError("");
    try {
      const { alimentos, titulo, esComida } = await reconocerFoto(blob);
      if (!esComida) {
        if (pedido) setError("No vimos comida en la foto. Buscá los alimentos o cargalos a mano.");
        return;
      }
      const nuevos = itemsDeFoto(alimentos, historial.todos);
      setItems((prev) => [...prev, ...nuevos]);
      setDescripcion((d) => d || titulo);
      setDeFoto({ ids: nuevos.map((i) => i.id), titulo });
      vibrar(14);
    } catch (err) {
      if (err.apagado) setConIA(false);
      if (pedido || !err.apagado) setError(err.message);
    } finally {
      setReconociendo(false);
    }
  }

  function deshacerFoto() {
    setItems((prev) => prev.filter((i) => !deFoto.ids.includes(i.id)));
    setDescripcion((d) => (d === deFoto.titulo ? "" : d));
    setDeFoto(null);
  }

  // Con la foto de un plato nuevo y nada cargado, la IA arranca sola. Desde el botón de la foto, siempre.
  async function elegirFoto(e, pedido = false) {
    const archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    setError("");
    try {
      ponerFoto(await comprimirImagen(archivo), pedido);
    } catch (err) {
      setError(err.message);
    }
  }

  function ponerFoto(blob, pedido = false) {
    setFoto(blob);
    setVistaFoto(URL.createObjectURL(blob));
    if (conIA && !reconociendo && (pedido || (!original && !carga.postre && !items.length))) reconocer(blob, pedido);
  }

  // La foto sacada con la cámara de la app (vertical, a pantalla completa), o elegida desde ahí en la galería.
  async function fotoDeCamara(blob, archivo) {
    const extra = camara?.extra;
    setCamara(null);
    try {
      const lista = archivo ? await comprimirImagen(archivo) : blob;
      if (extra) setFotosExtra((prev) => [...prev, { id: crypto.randomUUID(), blob: lista, vista: URL.createObjectURL(lista) }].slice(0, MAX_FOTOS_EXTRA));
      else ponerFoto(lista);
      vibrar(10);
    } catch (err) {
      setError(err.message);
    }
  }

  async function elegirFotoPostre(e) {
    const archivo = e.target.files[0];
    e.target.value = "";
    if (!archivo) return;
    try {
      const blob = await comprimirImagen(archivo);
      setFotoPostre(blob);
      setVistaPostre(URL.createObjectURL(blob));
      vibrar(8);
    } catch (err) {
      setError(err.message);
    }
  }

  async function sumarFotos(e) {
    const archivos = [...e.target.files].slice(0, MAX_FOTOS_EXTRA - fotosExtra.length);
    e.target.value = "";
    try {
      const nuevas = [];
      for (const archivo of archivos) {
        const blob = await comprimirImagen(archivo);
        nuevas.push({ id: crypto.randomUUID(), blob, vista: URL.createObjectURL(blob) });
      }
      setFotosExtra((prev) => [...prev, ...nuevas].slice(0, MAX_FOTOS_EXTRA));
      vibrar(8);
    } catch (err) {
      setError(err.message);
    }
  }

  function quitarFotoExtra(x) {
    setFotosExtra((prev) => prev.filter((f) => f.id !== x.id));
    if (x.ruta) setExtrasQuitadas((prev) => [...prev, x.ruta]);
    else URL.revokeObjectURL(x.vista);
  }

  // Sin alimentos pero con foto, se publica solo la foto: queda el registro y no suma calorías.
  const soloFoto = !items.length && !ajuste && Boolean(vistaFoto);

  // Antes de publicar algo nuevo, avisa qué quedó sin completar y deja seguir igual.
  // "Ya la comí" (comi = true) publica una comida planeada: si le falta la foto, pregunta antes.
  function publicar(comi = comiendo) {
    setComiendo(comi);
    if (!original) {
      const vacios = [!vistaFoto && !planeadaNueva && "la foto de la comida", !items.length && !ajuste && !vistaFoto && "los alimentos", !descripcion.trim() && "el título"].filter(Boolean);
      if (vacios.length && !faltan) return setFaltan(vacios);
    } else if (comi && !vistaFoto && !faltan) {
      return setFaltan(["la foto de la comida"]);
    }
    setFaltan(null);
    guardar(comi);
  }

  async function guardar(comi = false) {
    if (!items.length && !ajuste && !foto && !original?.foto_path) return setError("Agregá una comida o una foto.");
    setError("");
    setGuardando(true);
    let rutaNueva = null;
    let rutaPostre = null;
    const subidas = [];
    try {
      const id = original?.id || crypto.randomUUID();
      if (foto) {
        rutaNueva = `${usuario.id}/${id}-${Date.now()}.jpg`;
        const { error: errFoto } = await supabase.storage.from("fotos").upload(rutaNueva, foto, { contentType: "image/jpeg" });
        if (errFoto) throw errFoto;
      }
      if (fotoPostre && postreGuardable) {
        rutaPostre = `${usuario.id}/${id}-postre-${Date.now()}.jpg`;
        const { error: errPostre } = await supabase.storage.from("fotos").upload(rutaPostre, fotoPostre, { contentType: "image/jpeg" });
        if (errPostre) throw errPostre;
        subidas.push(rutaPostre);
      }
      // Sin nombre, el postre se llama como lo que se cargó de postre.
      const nombreDelPostre = (nombrePostre.trim() || items.filter((i) => i.postre).map((i) => i.nombre).join(", ")).slice(0, 80) || null;
      const rutasExtra = [];
      for (const [n, x] of fotosExtra.entries()) {
        if (x.ruta) { rutasExtra.push(x.ruta); continue; }
        const ruta = `${usuario.id}/${id}-${Date.now()}-${n + 1}.jpg`;
        const { error: errExtra } = await supabase.storage.from("fotos").upload(ruta, x.blob, { contentType: "image/jpeg" });
        if (errExtra) throw errExtra;
        subidas.push(ruta);
        rutasExtra.push(ruta);
      }
      const fila = {
        tipo,
        foto_path: rutaNueva || original?.foto_path || null,
        descripcion: descripcion.trim() || items.map((i) => i.nombre).join(", ").slice(0, 200) || null,
        calorias: Math.round(total.kcal),
        proteinas: Math.round(total.p * 10) / 10,
        carbohidratos: Math.round(total.c * 10) / 10,
        grasas: Math.round(total.g * 10) / 10,
        macros_editados: !!ajuste,
        ...(extras.disponible ? { privada } : {}),
        ...(eligeGrupos ? { grupos: gruposElegidos } : {}),
        alimentos: items.length
          ? conPostreAlFinal(items, tipo).map(({ indice, ...i }) => ({ ...i, ...(i.por100 ? macrosDeItem(i) : {}) }))
          : !ajuste && (foto || original?.foto_path) ? [{ nombre: "Foto", fuente: "foto" }] : [],
        // Solo se manda si hay fotos extra (o había): así sigue andando aunque falte el SQL nuevo.
        ...(rutasExtra.length || original?.fotos_extra?.length ? { fotos_extra: rutasExtra } : {}),
        // El postre: nombre y foto. La hora la pone la base y con eso se le avisa al grupo.
        ...(postreGuardable && conPostre && llevaPostre(tipo) ? {
          postre_nombre: nombreDelPostre,
          postre_foto: rutaPostre || original.postre_foto || null,
          ...(carga.postre ? { postre_en: new Date().toISOString() } : {}),
        } : {}),
        // Planeada: sin aviso hasta que se come. Al comerla, la hora se renueva (así aparece como recién subida
        // y la base deja pasar el aviso, que solo sale para lo recién creado).
        ...(columnaPlaneada || planeadaNueva ? { planeada: original ? yaPlaneada && !comi : planeadaNueva } : {}),
        ...(comi && yaPlaneada ? { creado_en: new Date().toISOString() } : {}),
      };
      const escribir = (f) => (original
        ? supabase.from("comidas").update(f).eq("id", id)
        : supabase.from("comidas").insert({ ...f, id, usuario_id: usuario.id, fecha: carga.fecha || fechaLocal() }));
      let { error: errFila } = await escribir(fila);
      // Sin el SQL 062 se guarda como antes (las de mañana igual quedan sin aviso).
      if (errFila && /planeada/.test(errFila.message || "") && !planear) {
        const { planeada: _sinColumna, ...sinPlaneada } = fila;
        ({ error: errFila } = await escribir(sinPlaneada));
      }
      if (errFila) throw errFila;
      // Al grupo que tiene la app abierta le llega al instante, directo (sin esperar a la base).
      if (privada || (planeadaNueva && !original)) {
        if (original) emitirChat("comida_quitada", { id });
      } else {
        emitirChat("comida", {
          ...(original ? {} : { fecha: carga.fecha || fechaLocal(), creado_en: new Date().toISOString() }),
          ...fila,
          id,
          usuario_id: usuario.id,
        });
      }
      // El aviso al grupo sale apenas se guarda (antes de limpiar fotos viejas o recargar la lista): llega al momento.
      // Al grupo le llega cuando se come: al subirla (aunque sea sin foto) o al tocar "Ya la comí" en una planeada.
      if (!privada && ((!original && !planeadaNueva) || (comi && yaPlaneada))) avisarGrupo("comida", id);
      // Sumar postre también le avisa al grupo, con el nombre del postre.
      if (carga.postre && postreGuardable && !privada) avisarGrupo("postre", id);
      if (rutaNueva && original?.foto_path && !original.grupo_comida) await supabase.storage.from("fotos").remove([original.foto_path]);
      if (extrasQuitadas.length && !original?.grupo_comida) await supabase.storage.from("fotos").remove(extrasQuitadas);
      if (rutaPostre && original?.postre_foto && !original.grupo_comida) await supabase.storage.from("fotos").remove([original.postre_foto]);
      if (companeros.length) {
        const { error: errInvitar } = await supabase.rpc("invitar_a_comida", { p_comida: id, p_para: companeros });
        if (!errInvitar) {
          avisarGrupo("invitacion", id);
          cargarInvitaciones().catch(() => {});
        }
      }
      await cargarComidas();
      onGuardar(planeadaNueva ? "planeada" : !original || (comi && yaPlaneada));
    } catch (err) {
      if (rutaNueva || subidas.length) await supabase.storage.from("fotos").remove([rutaNueva, ...subidas].filter(Boolean));
      setError(err.message || "No se pudo guardar");
      setGuardando(false);
    }
  }

  const buscando = texto.trim().length > 0;
  // Si ya almorzaste o cenaste ese día, una opción discreta: lo que vas a cargar puede ser el postre de esa comida.
  // Aparece en Colación o si la comida elegida ya está cargada (por ejemplo, tocás + después de cenar).
  const fechaCarga = carga.fecha || fechaLocal();
  const principales = comidas
    .filter((c) => c.usuario_id === usuario.id && c.fecha === fechaCarga && (c.tipo === "almuerzo" || c.tipo === "cena"))
    .sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
  const yaCargada = principales.find((c) => c.tipo === tipo);
  const paraPostre = original || carga.postre || !onPostre || !principales.length || (tipo !== "colacion" && !yaCargada)
    ? null
    : yaCargada || principales[0];

  // Tus comidas anteriores, favoritas, recientes y recetas: al abrir el + y cada vez que tocás el buscador.
  const haySugerencias = combos.length > 0 || extras.favoritas.length > 0 || historial.recientes.length > 0 || extras.recetas?.length > 0;
  const sugerencias = (
            <div className="historial">
              {combos.length > 0 && (
                <>
                  <h3 className="titulo-lista">Tus {PLURALES[tipo]} anteriores</h3>
                  <ul className="resultados">
                    {combos.map((c) => (
                      <li key={c.id} className="combo">
                        <div className="combo-fila">
                          <button className="combo-usar" onClick={() => usarCombo(c)} aria-label={`Repetir ${c.nombre}`}>
                            <span className="resultado-datos">
                              <strong>{c.nombre}</strong>
                              <span>{nombreDia(c.fecha)} · {c.kcal.toLocaleString("es-AR")} kcal · {c.alimentos.length} {c.alimentos.length === 1 ? "alimento" : "alimentos"}</span>
                            </span>
                            <span className="resultado-mas" aria-hidden="true"><Plus size={18} /></span>
                          </button>
                          <button className={comboAbierto === c.id ? "combo-ver abierto" : "combo-ver"} onClick={() => { setComboAbierto(comboAbierto === c.id ? null : c.id); vibrar(5); }} aria-expanded={comboAbierto === c.id} aria-label={`Ver los alimentos de ${c.nombre}`}>
                            <ChevronDown size={18} />
                          </button>
                        </div>
                        <AnimatePresence initial={false}>
                          {comboAbierto === c.id && (
                            <motion.ul className="combo-alimentos" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                              {c.alimentos.map((a, i) => {
                                const r = resumenAlimento(a);
                                return (
                                  <li key={i}>
                                    <span>{a.nombre}{a.marca ? <small> · {a.marca}</small> : null}</span>
                                    <small>{r.medida ? `${r.medida} · ` : ""}{r.kcal} kcal</small>
                                  </li>
                                );
                              })}
                            </motion.ul>
                          )}
                        </AnimatePresence>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {extras.favoritas.length > 0 && (
                <>
                  <h3 className="titulo-lista">Favoritas</h3>
                  <ul className="resultados">
                    {extras.favoritas.slice(0, 4).map((f) => (
                      <li key={f.id}>
                        <button className="favorita-chip" onClick={() => usarFavorita(f)}>
                          <Star size={15} fill="currentColor" />
                          <span className="resultado-datos"><strong>{f.nombre}</strong></span>
                          <span className="resultado-mas" aria-hidden="true"><Plus size={18} /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {historial.recientes.length > 0 && (
                <>
                  <h3 className="titulo-lista">Recientes</h3>
                  <ul className="resultados">
                    {historial.recientes.map((h) => <FilaHistorial key={h.alimento.nombre} uso={h} onElegir={agregar} />)}
                  </ul>
                </>
              )}
              {historial.frecuentes.length > 0 && (
                <>
                  <h3 className="titulo-lista">Los que más usás</h3>
                  <ul className="resultados">
                    {historial.frecuentes.map((h) => <FilaHistorial key={h.alimento.nombre} uso={h} onElegir={agregar} />)}
                  </ul>
                </>
              )}
              {extras.recetas?.length > 0 && (
                <>
                  <h3 className="titulo-lista">Tus recetas</h3>
                  <ul className="resultados">
                    {extras.recetas.slice(0, 4).map((r) => <FilaResultado key={r.id} alimento={recetaComoAlimento(r)} onElegir={agregar} />)}
                  </ul>
                </>
              )}
            </div>
  );

  return (
    <div className="carga">
      {!buscando && items.length === 0 && sugeridasDeSalud.length > 0 && (
        <div className="de-salud">
          <p className="de-salud-titulo"><HeartPulse size={15} /> Llegó de Apple Salud · tocá para precargar</p>
          {sugeridasDeSalud.map((e) => {
            const t = carga.tipo || tipoSegunHora(e.momento);
            return (
              <button key={e.id} className="de-salud-boton" onClick={() => usarDeSalud(e)}>
                <IconoComida tipo={t} />
                <span>
                  <strong>{tipoInfo(t).texto} · {horaDe(e.momento)}</strong>
                  <small>{Math.round(e.kcal)} kcal · P {Math.round(e.proteinas)} · C {Math.round(e.carbohidratos)} · G {Math.round(e.grasas)}</small>
                </span>
                <span className="de-salud-usar">Usar</span>
              </button>
            );
          })}
        </div>
      )}
      {!buscando && (
        <div className="tipos" role="radiogroup" aria-label="Tipo de comida">
          {TIPOS.map((t) => (
            <button key={t.id} role="radio" aria-checked={tipo === t.id} className={tipo === t.id ? "activo" : ""} onClick={() => setTipo(t.id)}>
              <IconoComida tipo={t.id} /> {t.plural || t.texto}
            </button>
          ))}
        </div>
      )}

      {!buscando && paraPostre && (
        <button className="postre-opcion" onClick={() => onPostre(paraPostre, items.length || foto ? { items, foto, nombre: descripcion.trim() } : null)}>
          🍮 ¿Es postre? <strong>{items.length ? "Pasalo" : "Sumalo"} a tu {paraPostre.tipo === "cena" ? "cena" : "almuerzo"}</strong>
        </button>
      )}
      {carga.postre && (
        <>
          <p className="postre-nota">🍮 Buscá el postre o importalo. Queda dentro de tu {original?.tipo === "cena" ? "cena" : "almuerzo"}.</p>
          {!buscando && (
            <button className={panel === "importar" ? "tarjeta accion activa postre-importar" : "tarjeta accion postre-importar"} onClick={() => alternarPanel("importar")} aria-pressed={panel === "importar"}>
              <ClipboardPaste size={22} />
              <span><strong>Importar postre</strong><small>Captura o texto de tu otra app</small></span>
            </button>
          )}
        </>
      )}
      {createPortal(
        <ArmarAlimento
          pedido={armando}
          onCerrar={() => setArmando(null)}
          propios={historial.todos}
          conIA={conIA}
          onListo={(alimento) => {
            if (armando.item) cambiarItem(armando.item.id, alimento);
            else agregar(alimento);
            setArmando(null);
            vibrar(10);
          }}
        />,
        document.body,
      )}
      <div className="fila-busqueda">
        <div className="buscador-campo">
          <Search size={19} />
          <input ref={campo} autoFocus={Boolean(carga.postre)} value={texto} onFocus={() => setSugerir(true)} onChange={(e) => setTexto(e.target.value)} placeholder="¿Qué comiste?" aria-label="Buscar alimento o producto" enterKeyHint="search" autoComplete="off" />
          {texto && <button className="limpiar" onClick={() => setTexto("")} aria-label="Borrar búsqueda"><X size={17} /></button>}
        </div>
        {!buscando && (
          <>
            <button className={panel === "voz" ? "boton-icono activo" : "boton-icono"} onClick={() => alternarPanel("voz")} aria-label="Dictar la comida" aria-pressed={panel === "voz"}><Mic size={20} /></button>
            <button className={panel === "codigo" ? "boton-icono activo" : "boton-icono"} onClick={() => alternarPanel("codigo")} aria-label="Escanear código" aria-pressed={panel === "codigo"}><ScanBarcode size={20} /></button>
            <button className={panel === "mano" ? "boton-icono activo" : "boton-icono"} onClick={() => alternarPanel("mano")} aria-label="Cargar a mano" aria-pressed={panel === "mano"}><PenLine size={19} /></button>
          </>
        )}
      </div>

      {buscando ? (
        <Resultados
          texto={texto}
          onElegir={agregar}
          propios={historial.todos}
          onArmar={(nombre) => setArmando({ nombre })}
          anteriores={anterioresBuscadas.length > 0 && (
            <div className="comidas-anteriores">
              <h3 className="titulo-lista">Tus comidas anteriores</h3>
              <ul className="resultados">
                {anterioresBuscadas.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => { sumarCombo(c); setTexto(""); }} aria-label={`Repetir ${c.nombre}`}>
                      <span className="resultado-datos">
                        <strong>{c.nombre}</strong>
                        <span>{tipoInfo(c.tipo).texto} · {nombreDia(c.fecha)} · {c.kcal.toLocaleString("es-AR")} kcal · {c.alimentos.length} {c.alimentos.length === 1 ? "alimento" : "alimentos"}</span>
                      </span>
                      <span className="resultado-mas" aria-hidden="true"><Plus size={18} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        />
      ) : (
        <>
          {!original && !items.length && !reconociendo && panel !== "codigo" && panel !== "mano" && panel !== "voz" && (
            <div className="acciones-rapidas">
              {conIA && !carga.postre && (
                <label className="tarjeta accion accion-foto">
                  <input type="file" accept="image/*" onChange={(e) => elegirFoto(e, true)} aria-label="Foto del plato para reconocer los alimentos" />
                  <Sparkles size={22} />
                  <span><strong>Foto del plato</strong><small>La IA lo reconoce</small></span>
                </label>
              )}
              <button className={panel === "importar" ? "tarjeta accion activa" : "tarjeta accion"} onClick={() => alternarPanel("importar")} aria-pressed={panel === "importar"}>
                <ClipboardPaste size={22} />
                <span><strong>Importar</strong><small>Captura o texto</small></span>
              </button>
              {onFiesta && (
                <button className="enlace-fiesta" onClick={onFiesta}>
                  <Martini size={16} /> ¿Estás de fiesta? Cargá tus vasos
                </button>
              )}
            </div>
          )}

          {panel === "importar" && (
            <div className="tarjeta-interna">
              <Lector
                onLeido={alLeer}
                nota={detallando ? "Sacale captura a esta comida en el diario de MyFitnessPal (con sus alimentos) y subila o pegala acá." : undefined}
              />
              {detallando && <button type="button" className="boton-texto" onClick={() => { setDetallando(null); setPanel(null); }}>Dejarlo así, solo con los totales</button>}
            </div>
          )}
          {panel === "voz" && (
            <PanelVoz
              propios={historial.todos}
              onListo={(nuevos, titulo, sinEncontrar = []) => {
                setItems((prev) => [...prev, ...nuevos.map((i) => (carga.postre ? { ...i, postre: true } : i))]);
                setDescripcion((d) => d || titulo || "");
                setDeFoto({ ids: nuevos.map((i) => i.id), titulo: titulo || "", origen: "voz", sinEncontrar });
                setPanel(null);
                setError("");
                vibrar(14);
              }}
              onBuscar={(frase) => { setPanel(null); setTexto(frase); }}
            />
          )}
          {panel === "codigo" && <Escaner onAlimento={agregar} buscar={buscarCodigo} />}
          {panel === "mano" && <CargaManual key={importado?.clave || "vacia"} inicial={importado} onAgregar={agregar} />}

          {deCaptura && !deSaludCargado && items.some((i) => i.salud_id === deCaptura.saludId && i.detalle_salud) && (
            <div className="nota-ia nota-salud nota-captura">
              <HeartPulse size={15} aria-hidden="true" />
              <span>Los alimentos llegaron de tu captura de MyFitnessPal, con los totales que mandó Apple Salud. Sumá la foto y publicá.</span>
              <button type="button" className="boton-texto" onClick={deshacerCaptura}><Undo2 size={14} /> Solo totales</button>
            </div>
          )}
          {deSaludCargado && panel !== "importar" && (
            <div className="nota-ia nota-salud">
              <HeartPulse size={15} aria-hidden="true" />
              <span>
                Lo trajimos de MyFitnessPal (Apple Salud){entradaCargada ? `, cargado a las ${horaDe(entradaCargada.momento)}` : ""}. Sumá la foto y publicá.
                <button type="button" className="enlace-buscar ver-alimentos-salud" onClick={verAlimentosDeSalud}><ListChecks size={14} /> Ver los alimentos</button>
                <small> con una captura de esa comida en MyFitnessPal</small>
              </span>
              {precargada?.id === deSaludCargado.salud_id && <button type="button" className="boton-texto" onClick={deshacerPrecarga}><Undo2 size={14} /> Deshacer</button>}
            </div>
          )}
          {reconociendo && (
            <p className="buscando reconociendo" role="status">
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}><LoaderCircle size={17} /></motion.span>
              Mirando la foto…
            </p>
          )}
          {deFoto && deFoto.ids.some((id) => items.some((i) => i.id === id)) && (
            <div className="nota-ia">
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {deFoto.origen === "voz" ? "Lo armamos con lo que escribiste o dictaste. Revisá las cantidades." : "Lo reconoció la IA en la foto. Revisá las cantidades; si algo está mal, corregilo abajo."}
                {deFoto.sinEncontrar?.length > 0 && (
                  <> No encontramos: {deFoto.sinEncontrar.map((s, n) => (
                    <button key={s} type="button" className="enlace-buscar" onClick={() => setTexto(s)}>{n ? ", " : ""}{s}</button>
                  ))}. Tocalo para buscarlo.</>
                )}
              </span>
              <button type="button" className="boton-texto" onClick={deshacerFoto}><Undo2 size={14} /> Deshacer</button>
            </div>
          )}
          {items.length > 0 && sugerir && !panel && haySugerencias && sugerencias}
          <AnimatePresence initial={false}>
            {conPostreAlFinal(items, tipo).map((i, n, lista) => (
              <Fragment key={i.id}>
                {i.postre && !lista.slice(0, n).some((x) => x.postre) && lista.some((x) => !x.postre) && <p className="separador-postre">Postre</p>}
                <FilaItem item={i} onCambiar={(nuevo) => cambiarItem(i.id, nuevo)} onQuitar={() => setItems((prev) => prev.filter((x) => x.id !== i.id))} onCorregir={original?.tipo === "fiesta" ? null : () => setArmando({ item: i })} />
              </Fragment>
            ))}
          </AnimatePresence>

          {conIA && !panel && !reconociendo && original?.tipo !== "fiesta" && items.some(corregible) && (
            <CorregirConIA items={items} propios={historial.todos} onCorregida={(nuevos) => { setItems(nuevos); vibrar(14); }} />
          )}
          {items.length > 0 && !panel && (
            <button type="button" className="boton-texto guardar-receta" onClick={() => setRecetaNueva({ nombre: descripcion.trim().slice(0, 80), ingredientes: items.map(sinPostre), porciones: 1 })}>
              <BookmarkPlus size={15} /> Guardar como receta
            </button>
          )}
          {createPortal(<EditorReceta receta={recetaNueva} onCerrar={() => setRecetaNueva(null)} avisar={avisar || (() => {})} />, document.body)}

          {/* Sin nada cargado, o al tocar el buscador: tus comidas anteriores, favoritas, recientes y recetas. */}
          {!items.length && !panel && haySugerencias && sugerencias}

          {original?.tipo === "fiesta" && (
            <button type="button" className="boton boton-secundario compartir-noche" onClick={() => setInstagram(true)}>
              <Share2 size={18} /> Compartir la noche en Instagram
            </button>
          )}
          {instagram && original && (
            <CompartirInstagram
              abierta
              onCerrar={() => setInstagram(false)}
              fiesta={{
                fotos: [vistaFoto, ...fotosExtra.map((x) => x.vista)].filter(Boolean),
                vasos: items,
                kcal: Math.round(total.kcal),
                fecha: original.fecha,
              }}
            />
          )}
          {futura && !carga.postre && (
            <p className="nota comida-planeada"><CalendarClock size={15} aria-hidden="true" /> Comida planeada para {nombreDia(original?.fecha || carga.fecha).toLowerCase()}. La foto se suma ese día; al grupo no le llega aviso hasta que la comas.</p>
          )}
          {yaPlaneada && !futura && !carga.postre && (
            <p className="nota comida-planeada"><CalendarClock size={15} aria-hidden="true" /> La tenías planeada. Cuando la comas, sumale la foto y tocá Ya la comí: ahí le llega el aviso al grupo.</p>
          )}
          {planear && (
            <p className="nota comida-planeada"><CalendarClock size={15} aria-hidden="true" /> Comida planeada: sin foto y sin aviso hasta que la comas.</p>
          )}
          {!carga.postre && (
            <div className="foto-y-nota">
              {!futura && !planear && (
                <label className={vistaFoto ? "miniatura con-foto" : "miniatura"}>
                  <input type="file" accept="image/*" onChange={elegirFoto} aria-label="Foto de la comida" />
                  {vistaFoto ? <img src={vistaFoto} alt="Foto de la comida" /> : <Camera size={24} />}
                </label>
              )}
              <input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Título de la comida" aria-label="Nota de la comida" maxLength={200} />
            </div>
          )}
          {!carga.postre && !futura && !planear && (
            <button type="button" className="boton-vertical" onClick={() => setCamara({ extra: false })}>
              <RectangleVertical size={16} aria-hidden="true" /> {vistaFoto ? "Sacarla de nuevo en vertical" : "Sacar la foto en vertical"}
            </button>
          )}
          {camara && <CamaraHistoria onCerrar={() => setCamara(null)} onListo={(blob) => fotoDeCamara(blob)} onGaleria={(archivo) => fotoDeCamara(null, archivo)} />}
          {conPostre && postreGuardable && (
            <div className="foto-y-nota postre-datos">
              <label className={vistaPostre ? "miniatura con-foto" : "miniatura"}>
                <input type="file" accept="image/*" onChange={elegirFotoPostre} aria-label="Foto del postre" />
                {vistaPostre ? <img src={vistaPostre} alt="Foto del postre" /> : <span className="miniatura-emoji" aria-hidden="true">🍮</span>}
              </label>
              <input value={nombrePostre} onChange={(e) => setNombrePostre(e.target.value)} placeholder="Nombre del postre (ej: Flan con dulce de leche)" aria-label="Nombre del postre" maxLength={80} />
            </div>
          )}
          {vistaFoto && !carga.postre && (
            <div className="fotos-extra" role="group" aria-label="Más fotos de esta comida">
              {fotosExtra.map((x) => (
                <span key={x.id} className="miniatura con-foto chica">
                  {x.vista && <img src={x.vista} alt="Otra foto de la comida" />}
                  <button type="button" className="quitar-foto" onClick={() => quitarFotoExtra(x)} aria-label="Quitar esta foto"><X size={13} /></button>
                </span>
              ))}
              {fotosExtra.length < MAX_FOTOS_EXTRA && (
                <label className="miniatura chica agregar-foto">
                  <input type="file" accept="image/*" multiple onChange={sumarFotos} aria-label="Sumar otra foto de esta comida" />
                  <Plus size={18} />
                </label>
              )}
              {fotosExtra.length < MAX_FOTOS_EXTRA && (
                <button type="button" className="miniatura chica agregar-foto" onClick={() => setCamara({ extra: true })} aria-label="Sacar otra foto en vertical">
                  <RectangleVertical size={18} />
                </button>
              )}
              {fotosExtra.length === 0 && <small>Sumá más fotos de esta comida</small>}
            </div>
          )}
          {soloFoto && !reconociendo && (
            <p className="nota solo-foto"><Camera size={14} /> Se publica solo la foto, sin calorías: queda el registro. Sirve si ya cargás todo con Apple Salud.</p>
          )}
          {conIA && foto && items.length > 0 && !deFoto && !reconociendo && (
            <button type="button" className="boton-texto reconocer-foto" onClick={() => reconocer(foto, true)}>
              <Sparkles size={15} /> Reconocer los alimentos de la foto
            </button>
          )}

          {tipo !== "resumen" && otrosIntegrantes.length > 0 && (!original || !original.grupo_comida || original.grupo_comida === original.id) && (
            <details className="comida-grupal" open={Boolean(original?.grupo_comida) || undefined}>
              <summary className="comida-grupal-titulo">
                <Users size={15} /> Comida grupal
                {companeros.length > 0 && <small> · {companeros.length} {companeros.length === 1 ? "persona" : "personas"}</small>}
              </summary>
              <div className="comida-grupal-lista" role="group" aria-label="Sumar integrantes a la comida">
                {otrosIntegrantes.map((p) => {
                  const estado = estadoCompanero(p.id);
                  const elegido = companeros.includes(p.id);
                  return (
                    <button key={p.id} type="button" className={elegido || estado ? "persona-chip activo" : "persona-chip"} aria-pressed={elegido || Boolean(estado)} disabled={Boolean(estado)} onClick={() => alternarCompanero(p.id)}>
                      <Avatar perfil={p} tam={24} />
                      <span>{p.nombre}</span>
                      {estado && <small>{estado}</small>}
                    </button>
                  );
                })}
              </div>
              {companeros.length > 0 && <p className="nota">Les llega una solicitud. Cuando la acepten, la comida se suma a su día y cada uno puede ajustar su porción.</p>}
            </details>
          )}

          {eligeGrupos && (
            <div className="publicar-en" role="group" aria-label="En qué grupos se publica">
              <span>Publicar en</span>
              <div className="chips-grupos">
                {misGrupos.map((g) => (
                  <button key={g.id} type="button" className={gruposElegidos.includes(g.id) ? "chip-grupo activo" : "chip-grupo"} aria-pressed={gruposElegidos.includes(g.id)} onClick={() => alternarGrupo(g.id)}>
                    <Users size={14} /> {g.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          {variosGrupos && !eligeGrupos && !original && (
            <p className="nota publicar-nota">
              Se publica en {yo.publicar_en === "actual" ? grupo.nombre : misGrupos.map((g) => g.nombre).join(" y ")}. Lo cambiás en Ajustes → Grupos.
            </p>
          )}
          <details className="mas-opciones">
            <summary>Más opciones</summary>
            <div className="mas-opciones-cuerpo">
              {/* Importar el día entero (antes estaba en el Resumen): captura o texto de MyFitnessPal con todas las comidas. */}
              {!original && !carga.postre && onImportarDia && (
                <button type="button" className="boton-chico importar-dia" onClick={() => onImportarDia(carga.fecha || fechaLocal())}>
                  <ClipboardPaste size={15} /> Importar el día entero
                </button>
              )}
              {/* Ya pesada pero todavía sin comer: se guarda planeada (SQL 062). */}
              {columnaPlaneada && !original && !futura && !carga.postre && !vistaFoto && tipo !== "resumen" && (
                <label className="interruptor planear-comida">
                  <input type="checkbox" checked={planear} onChange={(e) => setPlanear(e.target.checked)} />
                  <span>Todavía no la comí<small>Queda guardada sin foto y sin aviso. Cuando la comas, le sumás la foto.</small></span>
                </label>
              )}
              <button className={ajuste ? "boton-chico activo" : "boton-chico"} onClick={() => setAjuste(ajuste ? null : { kcal: Math.round(calculado.kcal), p: Math.round(calculado.p), c: Math.round(calculado.c), g: Math.round(calculado.g) })}>
                {ajuste ? "Volver al cálculo" : "Ajustar totales"}
              </button>
              {ajuste && (
                <div className="ajuste-macros">
                  {CAMPOS.map(([k, nombre]) => (
                    <label key={k}>
                      <span>{nombre}</span>
                      <input type="number" min="0" inputMode="decimal" value={ajuste[k]} onChange={(e) => setAjuste({ ...ajuste, [k]: e.target.value })} />
                    </label>
                  ))}
                </div>
              )}
              {extras.disponible && (
                <label className="interruptor">
                  <input type="checkbox" checked={privada} onChange={(e) => setPrivada(e.target.checked)} />
                  <span>Solo para mí, no la ve el grupo</span>
                </label>
              )}
              {original && (
                <button className={confirmarBorrado ? "boton-texto peligro" : "boton-texto"} onClick={borrar} onBlur={() => setConfirmarBorrado(false)} disabled={guardando}>
                  <Trash2 size={15} /> {confirmarBorrado ? "¿Seguro? Tocá de nuevo" : "Borrar comida"}
                </button>
              )}
            </div>
          </details>

          <div className="pie-publicar">
            {error && <p className="error" role="alert">{error}</p>}
            <AnimatePresence>
              {faltan && (
                <motion.div className="confirmar-publicar" role="alertdialog" aria-label="Faltan datos" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
                  <p>Te falta {faltan.length > 1 ? `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}` : faltan[0]}. ¿Publicás igual?</p>
                  <div>
                    <button className="boton boton-secundario" onClick={() => setFaltan(null)}>Completar</button>
                    <button className="boton" onClick={() => publicar(comiendo)} disabled={guardando}>Publicar igual</button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="pie-fila">
              <div className="pie-total">
                <strong><Numero valor={Math.round(total.kcal)} /> kcal</strong>
                <span>P {Math.round(total.p)} · C {Math.round(total.c)} · G {Math.round(total.g)}</span>
              </div>
              {yaPlaneada && !futura ? (
                <div className="pie-botones">
                  <button className="boton boton-secundario" onClick={() => publicar(false)} disabled={guardando} aria-label="Guardar cambios">Guardar</button>
                  <button className="boton" onClick={() => publicar(true)} disabled={guardando}>{guardando ? "Guardando…" : "Ya la comí"}</button>
                </div>
              ) : (
                <button className="boton" onClick={() => publicar(false)} disabled={guardando} aria-label={original ? "Guardar cambios" : planeadaNueva ? "Guardar comida planeada" : "Publicar comida"}>
                  {guardando ? "Guardando…" : original || planeadaNueva ? "Guardar" : "Publicar"}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function FilaItem({ item, onCambiar, onQuitar, onCorregir = null }) {
  const m = macrosDeItem(item);
  // Valores físicamente imposibles (macros que pesan más que el alimento, calorías sin macros): solo se avisa.
  const aviso = problemasDe(item).find((x) => x.grave);
  return (
    <motion.div className={onCorregir ? "fila-item con-corregir" : "fila-item"} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
      <div className="fila-datos">
        <strong>{item.nombre}{etiquetaEstado(item) && <EtiquetaEstado texto={etiquetaEstado(item)} />}</strong>
        <span>{item.medida && !item.por100 ? `${item.medida} · ` : ""}{Math.round(m.kcal)} kcal · P {Math.round(m.p)} · C {Math.round(m.c)} · G {Math.round(m.g)}{item.estimado ? " · estimado" : ""}{item.ia === "sugerencia" ? " · sugerido por la IA" : item.ia === "voz" ? " · por tu descripción" : item.ia === "armado" ? " · calculado con IA" : item.ia === "correccion" ? " · corregido con IA" : item.ia ? " · por la foto" : ""}</span>
        {aviso && <small className="fila-aviso">Revisar: {aviso.texto}</small>}
      </div>
      {onCorregir && <button type="button" className="boton-icono chico corregir" onClick={onCorregir} aria-label={`Corregir ${item.nombre}`}><PenLine size={16} /></button>}
      <button className="boton-icono chico" onClick={onQuitar} aria-label={`Quitar ${item.nombre}`}><Trash2 size={16} /></button>
      {item.por100 && (
        <div className="medida">
          <div className="gramos">
            <button onClick={() => onCambiar(conCantidad(item, restar(item)))} aria-label="Restar"><Minus size={17} /></button>
            <CampoCantidad item={item} onCambiar={onCambiar} />
            <button onClick={() => onCambiar(conCantidad(item, sumar(item)))} aria-label="Sumar"><Plus size={17} /></button>
          </div>
          {item.porPorcion ? (
            <span className="medida-porcion" aria-label={`Medida de ${item.nombre}`}>{item.unidad.nombre}<small>sin peso conocido</small></span>
          ) : (
            <select value={item.unidad.nombre} onChange={(e) => onCambiar(conUnidad(item, unidadesDe(item).find((u) => u.nombre === e.target.value)))} aria-label={`Medida de ${item.nombre}`}>
              {unidadesDe(item).map((u) => <option key={u.nombre} value={u.nombre}>{textoMedida(u)}</option>)}
            </select>
          )}
        </div>
      )}
    </motion.div>
  );
}

// La foto salió mal leída: se escribe qué está mal o qué falta y la IA corrige la lista (sin mandar la foto de nuevo).
function CorregirConIA({ items, propios, onCorregida }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [error, setError] = useState("");
  const [antes, setAntes] = useState(null);

  async function corregir(e) {
    e.preventDefault();
    const pedido = texto.trim();
    if (pedido.length < 3 || corrigiendo) return;
    setCorrigiendo(true);
    setError("");
    try {
      const r = await corregirComida(pedido, items.filter(corregible));
      if (!r.esComida || !r.alimentos.length) return setError("No entendimos la corrección. Escribila de otra forma o usá el lápiz del alimento.");
      setAntes(items);
      onCorregida(aplicarCorreccion(items, r.alimentos, propios));
      setTexto("");
      setAbierto(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setCorrigiendo(false);
    }
  }

  if (!abierto) {
    return (
      <div className="corregir-ia-cerrado">
        <button type="button" className="boton-texto" onClick={() => setAbierto(true)}><Sparkles size={15} /> ¿Algo está mal o falta?</button>
        {antes && <button type="button" className="boton-texto" onClick={() => { onCorregida(antes); setAntes(null); }}><Undo2 size={14} /> Deshacer corrección</button>}
      </div>
    );
  }
  return (
    <form className="tarjeta-interna corregir-ia" onSubmit={corregir}>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={400} autoFocus placeholder="Ej: no es pollo, es atún. Faltan las arvejas. El arroz eran 100 g." aria-label="Qué está mal o falta" />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="corregir-ia-botones">
        <button type="button" className="boton boton-secundario" onClick={() => setAbierto(false)} disabled={corrigiendo}>Cancelar</button>
        <button className="boton" disabled={corrigiendo || texto.trim().length < 3}>{corrigiendo ? "Corrigiendo…" : "Corregir con IA"}</button>
      </div>
    </form>
  );
}

// La cantidad se escribe como texto: así entra "0,5" con coma sin que el campo se la coma a mitad de camino.
function CampoCantidad({ item, onCambiar }) {
  const [texto, setTexto] = useState(() => mostrarCantidad(item.cantidad));
  const [editando, setEditando] = useState(false);
  // Si cambia desde afuera (los botones + y - o la medida), se muestra el valor nuevo.
  useEffect(() => {
    if (!editando || Math.abs((leerCantidad(texto) ?? -1) - item.cantidad) > 0.0001) setTexto(mostrarCantidad(item.cantidad));
  }, [item.cantidad]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={texto}
      onFocus={(e) => { setEditando(true); e.target.select(); }}
      onBlur={() => { setEditando(false); setTexto(mostrarCantidad(item.cantidad)); }}
      onChange={(e) => {
        setTexto(e.target.value);
        const valor = leerCantidad(e.target.value);
        if (valor !== null) onCambiar(conCantidad(item, valor));
      }}
      aria-label={`Cantidad de ${item.nombre}`}
    />
  );
}

// "Crudo" o "Cocido" al lado del nombre: lo crudo pesa distinto que lo cocido.
function EtiquetaEstado({ texto }) {
  return <span className={`etiqueta-estado ${texto === "Crudo" ? "crudo" : "cocido"}`}>{texto}</span>;
}

// Medida y calorías de un alimento ya cargado, para mostrarlo en listas.
function resumenAlimento(alimento) {
  const item = alimento.por100 ? prepararItem(alimento) : alimento;
  const m = macrosDeItem(item);
  const medida = item.por100 ? (item.unidad?.g === 1 ? `${Math.round(item.gramos)} g` : `${mostrarCantidad(item.cantidad)} ${item.unidad?.nombre}`) : item.medida;
  return { medida, kcal: Math.round(m.kcal) };
}

export function FilaHistorial({ uso, onElegir, delGrupo }) {
  const { alimento, veces, ultima } = uso;
  const { medida: medidaBase, kcal } = resumenAlimento(alimento);
  const sinPeso = !alimento.por100 || alimento.porPorcion;
  const medida = sinPeso ? ["importado, sin peso", medidaBase].filter(Boolean).join(" · ") : medidaBase;
  const usos = delGrupo
    ? `${veces} ${veces === 1 ? "vez" : "veces"} en el grupo`
    : `${veces === 1 ? "1 vez" : `${veces} veces`}${ultima ? ` · ${haceTanto(ultima)}` : ""}`;
  return (
    <li>
      <button onClick={() => onElegir(alimento)}>
        <span className="resultado-datos">
          <strong>{alimento.nombre}{alimento.marca ? <small className="resultado-marca"> · {alimento.marca}</small> : null}</strong>
          <span>{etiquetaEstado(alimento) && <EtiquetaEstado texto={etiquetaEstado(alimento)} />}{medida ? `${medida} · ` : ""}{kcal} kcal</span>
          <span className="resultado-usos">{usos}</span>
        </span>
        <span className="resultado-mas" aria-hidden="true"><Plus size={18} /></span>
      </button>
    </li>
  );
}

function FilaResultado({ alimento, onElegir, uso }) {
  const inicial = prepararItem(alimento);
  const kcal = Math.round((alimento.por100.kcal * inicial.gramos) / 100);
  const medida = inicial.unidad.g === 1 ? `${inicial.cantidad} g` : `${mostrarCantidad(inicial.cantidad)} ${inicial.unidad.nombre}`;
  return (
    <li>
      <button onClick={() => onElegir(alimento)}>
        <span className="resultado-datos">
          <strong>{alimento.nombre}</strong>
          <span>{etiquetaEstado(alimento) && <EtiquetaEstado texto={etiquetaEstado(alimento)} />}{alimento.marca ? `${alimento.marca} · ` : ""}{medida} · {kcal} kcal</span>
          {(alimento.verificado || uso || alimento.usuarios >= 2 || alimento.cargadoPor) && (
            <span className="resultado-usos">
              {alimento.verificado && <span className="verificado"><BadgeCheck size={13} aria-hidden="true" /> Verificado</span>}
              {[
                alimento.verificado ? "" : null,
                uso ? `Lo cargaste ${uso.veces === 1 ? "1 vez" : `${uso.veces} veces`}` : null,
                alimento.cargadoPor ? `Importado por ${alimento.cargadoPor === "otro" ? "otro usuario" : alimento.cargadoPor}` : null,
                alimento.usuarios >= 2 ? `${alimento.usuarios} personas lo usan` : null,
              ].filter((x) => x !== null).join(" · ")}
            </span>
          )}
        </span>
        <span className="resultado-mas" aria-hidden="true"><Plus size={18} /></span>
      </button>
    </li>
  );
}

// El orden al buscar: tus recientes, los alimentos solos de la base, tus comidas anteriores, recetas y marcas.
export function Resultados({ texto, onElegir, propios, anteriores = null, onArmar = null }) {
  const { extras, perfiles } = useDatos();
  const recetas = useMemo(
    () => [
      ...buscarRecetas(extras.recetas || [], texto).map((r) => recetaComoAlimento(r)),
      ...buscarRecetas((extras.recetasGrupo || []).filter((r) => perfiles[r.usuario_id]), texto).map((r) => recetaComoAlimento(r, perfiles[r.usuario_id].nombre)),
    ],
    [extras.recetas, extras.recetasGrupo, perfiles, texto],
  );
  // Lo importado sin peso (no se puede ajustar en gramos) va al final de tus recientes.
  const tuyos = useMemo(() => {
    const lista = buscarEnHistorial(propios, texto);
    const sinPeso = (h) => !h.alimento.por100 || h.alimento.porPorcion;
    return [...lista.filter((h) => !sinPeso(h)), ...lista.filter(sinPeso)];
  }, [propios, texto]);
  const usados = useMemo(() => vecesPorAlimento(propios), [propios]);
  const usoDe = (a) => usados.get(claveAlimento(a)) || (a.marca ? null : usados.get(claveAlimento({ nombre: a.nombre })));
  // De la lista propia (comidas caseras), pocas: lo que más se busca son marcas.
  const locales = useMemo(() => buscarTipicos(texto).slice(0, 5), [texto]);
  // McDonald's de Argentina y de Brasil, con lo que publica cada país.
  const mcdonalds = useMemo(() => (texto.trim().length >= 2 ? buscarMcDonalds(texto).slice(0, 8) : []), [texto]);
  const [productos, setProductos] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [pedidos, setPedidos] = useState(false);
  const [falla, setFalla] = useState(false);
  const limpio = texto.trim();
  // Las marcas se buscan solas desde 3 letras (o 2 si la lista propia no trae nada).
  const automatico = limpio.length >= 3 || (locales.length === 0 && recetas.length === 0 && limpio.length >= 2);
  const conMarcas = pedidos || automatico;

  useEffect(() => {
    setProductos([]);
    setFalla(false);
    setPedidos(false);
  }, [limpio]);

  // El catálogo de la app (lo que cargó cualquiera): rápido, primero.
  useEffect(() => {
    if (limpio.length < 2) return setCatalogo([]);
    let activo = true;
    const espera = setTimeout(async () => {
      const r = await buscarCatalogo(limpio);
      if (activo) setCatalogo(r);
    }, 200);
    return () => { activo = false; clearTimeout(espera); };
  }, [limpio]);
  const claveProducto = (a) => (a.codigo || (String(a.id).startsWith("off-") ? String(a.id).slice(4) : "")) || `${a.nombre}|${a.marca}`.toLowerCase();
  const enCatalogo = new Set(catalogo.map(claveProducto));
  const marcas = [...catalogo, ...productos.filter((a) => !enCatalogo.has(claveProducto(a)))].slice(0, 20);

  useEffect(() => {
    if (!conMarcas || limpio.length < 2) return setBuscando(false);
    const control = new AbortController();
    setBuscando(true);
    const espera = setTimeout(async () => {
      try {
        const { resultados } = await buscarAlimentos(limpio, control.signal);
        // Vienen ordenados por coincidencia: todas las palabras, verificados y datos completos primero.
        setProductos((resultados || []).slice(0, 15));
      } catch (err) {
        if (err.name !== "AbortError") setFalla(true);
      } finally {
        if (!control.signal.aborted) setBuscando(false);
      }
    }, 400);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [conMarcas, limpio]);

  // Lo que no está en la base se arma acá: arriba si ya es un plato con varias palabras, si no al final.
  const largo = limpio.split(/\s+/).length >= 3;
  const armar = onArmar && limpio.length >= 3 && (
    <button type="button" className="calcular-ia" onClick={() => onArmar(limpio.slice(0, 80))}>
      <Sparkles size={19} aria-hidden="true" />
      <span><strong>Armar «{limpio.length > 40 ? `${limpio.slice(0, 40)}…` : limpio}»</strong><small>¿No está? Calculalo con IA o sumá sus ingredientes</small></span>
    </button>
  );

  return (
    <div className="buscador">
      {largo && armar}
      {tuyos.length > 0 && (
        <>
          <h3 className="titulo-lista">Recientes</h3>
          <ul className="resultados">
            {tuyos.map((h) => <FilaHistorial key={h.alimento.nombre} uso={h} onElegir={onElegir} />)}
          </ul>
        </>
      )}

      {locales.length > 0 && (
        <>
          <h3 className="titulo-lista">Alimentos</h3>
          <ul className="resultados">
            {locales.map((a) => <FilaResultado key={a.id} alimento={a} onElegir={onElegir} uso={usoDe(a)} />)}
          </ul>
        </>
      )}

      {mcdonalds.length > 0 && (
        <>
          <h3 className="titulo-lista">McDonald's</h3>
          <ul className="resultados">
            {mcdonalds.map((a) => <FilaResultado key={a.id} alimento={a} onElegir={onElegir} uso={usoDe(a)} />)}
          </ul>
        </>
      )}

      {anteriores}

      {recetas.length > 0 && (
        <>
          <h3 className="titulo-lista">{recetas.some((a) => a.marca !== "Tu receta") ? "Recetas" : "Tus recetas"}</h3>
          <ul className="resultados">
            {recetas.map((a) => <FilaResultado key={a.id} alimento={a} onElegir={onElegir} />)}
          </ul>
        </>
      )}

      {locales.length > 0 && !conMarcas && limpio.length >= 2 && (
        <button className="boton boton-secundario" onClick={() => setPedidos(true)}>Buscar en productos de supermercado</button>
      )}

      {buscando && (
        <p className="buscando">
          <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}><LoaderCircle size={17} /></motion.span>
          Buscando productos…
        </p>
      )}

      {marcas.length > 0 && (
        <>
          <h3 className="titulo-lista">Productos y marcas</h3>
          <ul className="resultados">
            {marcas.map((a) => <FilaResultado key={a.id} alimento={a} onElegir={onElegir} uso={usoDe(a)} />)}
          </ul>
        </>
      )}

      {falla && <p className="nota">No pudimos buscar productos. Probá de nuevo.</p>}
      {conMarcas && !buscando && !falla && !marcas.length && locales.length === 0 && mcdonalds.length === 0 && limpio.length >= 2 && (
        <p className="nota">{onArmar ? "Sin resultados. Probá con otra palabra o armalo con el botón." : "Sin resultados. Probá con otra palabra o cargalo a mano."}</p>
      )}
      {!largo && armar}
    </div>
  );
}

// Dictar la comida: el micrófono del celu pasa la voz a texto (gratis) y la IA lo arma en alimentos.
// Si el navegador no deja dictar, se escribe (o se usa el micrófono del teclado).
function PanelVoz({ propios, onListo, onBuscar }) {
  const Reconocedor = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const [texto, setTexto] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [aviso, setAviso] = useState("");
  const reconocedor = useRef(null);
  const ultimo = useRef("");
  useEffect(() => () => reconocedor.current?.abort?.(), []);

  async function cargar(frase = texto) {
    const limpia = frase.trim();
    if (!limpia || procesando) return;
    setProcesando(true);
    setAviso("");
    try {
      if (!ia.apagada) {
        try {
          const r = await reconocerTexto(limpia);
          if (r.esComida && r.alimentos.length) return onListo(itemsDeFoto(r.alimentos, propios, "voz"), r.titulo);
        } catch {
          // Sin IA o sin cupo: se arma con la lista propia.
        }
      }
      const { items: encontrados, sinEncontrar } = itemsDelDictado(limpia, propios);
      if (encontrados.length) return onListo(encontrados, "", sinEncontrar);
      setAviso("No encontramos esos alimentos. Buscalos a mano.");
      onBuscar(partesDelDictado(limpia)[0] || limpia);
    } finally {
      setProcesando(false);
    }
  }

  function escuchar() {
    if (escuchando) return reconocedor.current?.stop();
    const r = new Reconocedor();
    r.lang = "es-AR";
    r.interimResults = true;
    r.continuous = false;
    const antes = texto.trim() ? `${texto.trim()}, ` : "";
    r.onresult = (e) => {
      const dicho = antes + [...e.results].map((x) => x[0].transcript).join(" ");
      ultimo.current = dicho;
      setTexto(dicho);
    };
    r.onerror = (e) => setAviso(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Permití el micrófono para dictar, o usá el micrófono del teclado." : "No te escuchamos bien. Probá de nuevo.");
    // Al terminar de hablar, se carga solo.
    r.onend = () => {
      setEscuchando(false);
      if (ultimo.current.trim() && ultimo.current.trim() !== antes.trim()) cargar(ultimo.current);
    };
    reconocedor.current = r;
    ultimo.current = "";
    setAviso("");
    try {
      r.start();
      setEscuchando(true);
      vibrar(10);
    } catch {
      setAviso("No se pudo usar el micrófono. Escribilo o usá el micrófono del teclado.");
    }
  }

  return (
    <motion.div className="tarjeta-interna panel-voz" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
      {Reconocedor && (
        <button type="button" className={escuchando ? "boton-microfono escuchando" : "boton-microfono"} onClick={escuchar} disabled={procesando} aria-pressed={escuchando}>
          <span className="microfono-circulo" aria-hidden="true">
            {escuchando && <motion.i animate={{ scale: [1, 1.5], opacity: [0.6, 0] }} transition={{ repeat: Infinity, duration: 1.1 }} />}
            <Mic size={26} />
          </span>
          <span>
            <strong>{escuchando ? "Te escucho… tocá para terminar" : "Tocá y decí qué comiste"}</strong>
            <small>Ej: dos empanadas de carne, una ensalada y una coca zero</small>
          </span>
        </button>
      )}
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} placeholder={Reconocedor ? "Acá aparece lo que dijiste (lo podés corregir)" : "Escribí o dictá con el micrófono del teclado: dos empanadas, una ensalada…"} aria-label="Lo que comiste, en una frase" />
      {aviso && <p className="nota">{aviso}</p>}
      <button type="button" className="boton" onClick={() => cargar()} disabled={!texto.trim() || procesando}>
        {procesando ? "Armando la comida…" : "Cargar estos alimentos"}
      </button>
    </motion.div>
  );
}

export function CargaManual({ inicial, onAgregar }) {
  const [v, setV] = useState({ nombre: inicial?.nombre || "", marca: "", peso: "", kcal: inicial?.kcal ?? "", p: inicial?.p ?? "", c: inicial?.c ?? "", g: inicial?.g ?? "" });
  const [guardar, setGuardar] = useState(true);
  const peso = leerCantidad(v.peso) || 0;
  // Con nombre y peso se puede sumar al buscador (no lo que viene importado de otra app).
  const guardable = !inicial?.fuente && peso > 0 && v.nombre.trim().length >= 2;

  function agregar(e) {
    e.preventDefault();
    const totales = { kcal: Number(v.kcal) || 0, p: Number(v.p) || 0, c: Number(v.c) || 0, g: Number(v.g) || 0 };
    const nombre = v.nombre.trim() || "Comida";
    if (peso > 0) {
      // Con el peso: valores por 100 g, así la cantidad se ajusta en gramos.
      const por100 = Object.fromEntries(Object.entries(totales).map(([k, x]) => [k, Math.round(((x * 100) / peso) * 10) / 10]));
      if (guardable && guardar) guardarAMano({ nombre, marca: v.marca.trim(), por100 });
      return onAgregar({ nombre, ...(v.marca.trim() ? { marca: v.marca.trim() } : {}), fuente: "manual", por100, gramos: peso });
    }
    onAgregar({ nombre, fuente: inicial?.fuente || "manual", ...totales });
  }

  return (
    <form className="tarjeta-interna carga-manual" onSubmit={agregar}>
      {inicial?.aviso && <p className="nota">{inicial.aviso}</p>}
      <input value={v.nombre} onChange={(e) => setV({ ...v, nombre: e.target.value })} placeholder="Nombre (opcional)" aria-label="Nombre" />
      {!inicial?.fuente && (
        <div className="carga-manual-fila">
          <input value={v.marca} onChange={(e) => setV({ ...v, marca: e.target.value })} placeholder="Marca (opcional)" aria-label="Marca" maxLength={60} />
          <input value={v.peso} onChange={(e) => setV({ ...v, peso: e.target.value })} placeholder="Peso en g (opcional)" aria-label="Peso en gramos" inputMode="decimal" />
        </div>
      )}
      {peso > 0 && <small className="nota">Los valores de abajo son para {mostrarCantidad(peso)} g.</small>}
      <div className="ajuste-macros">
        {CAMPOS.map(([k, nombre]) => (
          <label key={k}>
            <span>{nombre}</span>
            <input type="number" min="0" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} required={k === "kcal"} />
          </label>
        ))}
      </div>
      {guardable && (
        <label className="interruptor">
          <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} />
          <span>Guardarlo en el buscador<small>Lo encontrás después y le sirve a los demás: les aparece importado por vos.</small></span>
        </label>
      )}
      <button className="boton" type="submit">Agregar</button>
    </form>
  );
}
