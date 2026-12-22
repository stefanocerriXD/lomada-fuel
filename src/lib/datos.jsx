import { cursorDe, guardarGrupo, guardarLogros, leerGrupo, leerLogros } from "./cacheLogros.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { esPlatoCinco, puntajesPorComida } from "./estrellas.js";
import { reaccion } from "./sonidos.js";
import { fotosGuardadas, recordarLinks } from "./fotosGuardadas.js";
import { supabase } from "./supabase.js";
import { accionWhoop, avisarGrupo } from "./api.js";
import { haceDias } from "./fechas.js";
import { cantidades, nivelesGuardados, nivelGeneral } from "./medallas.js";
import { configurarTotales } from "./macros.js";
import { castigoDe, conCalavera, marcaDeCaca } from "./multas.js";
import { PREFIJO_CHEF } from "./estrellas.js";
import { estadoDeFiesta } from "./fiestaEstado.js";
import { marcarActividad } from "./vivo.js";
import { ponerInsignia } from "./insignia.js";
import { EVENTO_TILDE } from "./registros.js";

const Contexto = createContext(null);
export const useDatos = () => useContext(Contexto);

// Las comidas de los últimos 21 días (lo que muestra la tira de días). Menos datos en cada descarga.
export const VENTANA_DIAS = 21;
const HISTORIAL_MAXIMO = 10000;
const RENOVAR_FOTOS_MS = 50 * 60 * 1000; // Los links firmados duran 1 hora.
const REINTENTO_MS = 3000;
const SIN_CONEXION_MS = 15000; // Si el canal se cae, se sigue actualizando por pedidos.
// Con el canal conectado todo llega solo: el respaldo es raro y liviano (antes, cada 2 minutos se bajaba todo).
const RESPALDO_MS = 15 * 60 * 1000;
// Si estuviste afuera más que esto, al volver se baja todo; si no, solo lo que cambia seguido.
const AUSENCIA_LARGA_MS = 30 * 60 * 1000;
const AUSENCIA_MS = 15000; // En el iPhone la conexión muere al pasar a segundo plano.
const PAGINA = 1000;

export const AVATAR_BASE = { color: "#E4572E", meta_calorias: 2000 };

// Supabase entrega hasta mil filas por pedido (aunque se pida un limit mayor): se piden de a mil hasta que no haya más.
// Con un orden fijo (la clave de la tabla), para que las páginas no se pisen ni se salteen filas.
async function traerTodo(armar) {
  const filas = [];
  for (;;) {
    const { data, error } = await armar().range(filas.length, filas.length + PAGINA - 1);
    if (error) throw error;
    filas.push(...data);
    if (data.length < PAGINA || filas.length >= HISTORIAL_MAXIMO) return filas;
  }
}

// Estrellas y reacciones: son miles y casi no cambian. Quedan en el celu y al abrir se bajan solo las de los últimos
// días (que reemplazan a las guardadas de esos días, así se ven las sacadas). Una vez por día se bajan todas.
const DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_RECIENTES = 3;
async function traerConCopia(clave, armar, completa) {
  const guardada = completa ? null : await leerGrupo(clave);
  const ahora = Date.now();
  if (guardada && ahora - guardada.completaEn < DIA_MS && ahora >= guardada.completaEn) {
    const corte = ahora - DIAS_RECIENTES * DIA_MS;
    const recientes = await traerTodo(() => armar().gte("creado_en", new Date(corte).toISOString()));
    const filas = [...guardada.filas.filter((f) => new Date(f.creado_en).getTime() < corte), ...recientes];
    guardarGrupo(clave, { filas, completaEn: guardada.completaEn });
    return filas;
  }
  const filas = await traerTodo(armar);
  // Sin fecha no se sabe cuáles son recientes: no se guarda.
  if (filas.every((f) => f.creado_en)) guardarGrupo(clave, { filas, completaEn: ahora });
  return filas;
}

// Las comidas del grupo se bajan enteras cada tres días; en el medio, solo lo que cambió.
const COMIDAS_COMPLETAS_MS = 3 * DIA_MS;
const MAXIMO_FALTANTES = 60;

const valorDe = (consulta, clave) => (consulta.error ? null : consulta.data?.find((a) => a.clave === clave)?.valor || null);

// Sin grupo cargado (la base todavía no tiene grupos) se comporta como la Lomada de siempre.
export const GRUPO_BASE = { id: null, nombre: "Lomada", conBocha: true };

const SIN_GRUPOS = [];
const nada = async () => false;

export function DatosProvider({ usuario, grupo = GRUPO_BASE, misGrupos = SIN_GRUPOS, cambiarGrupo = nada, recargarGrupos = nada, children }) {
  const [perfiles, setPerfiles] = useState({});
  const [comidas, setComidas] = useState([]);
  const [fotos, setFotos] = useState({});
  const [estado, setEstado] = useState({ listo: false, error: "" });
  const [whoop, setWhoop] = useState({ disponible: false, conectado: false, dias: {} });
  // undefined: la tabla todavía no existe. null: existe, pero la persona no cargó su plan.
  const [salud, setSalud] = useState(undefined);
  const [pesos, setPesos] = useState([]);
  const [reacciones, setReacciones] = useState([]);
  // Estrellas a los platos (SQL 068). Sin la tabla, null: no se muestra para puntuar.
  const [puntajes, setPuntajes] = useState(null);
  // Los votos del desempate del plato de la semana (SQL 078). Sin la tabla, null: se define como antes.
  const [desempates, setDesempates] = useState(null);
  // A quién bloqueé (SQL 070): no veo sus comidas ni sus mensajes. null: la base todavía no tiene la tabla.
  const [bloqueados, setBloqueados] = useState(null);
  const [perfilId, abrirPerfil] = useState(null);
  const [respuesta, responder] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [mensajesListos, setMensajesListos] = useState(false);
  const [historial, setHistorial] = useState(null);
  const [registrosLogros, setRegistrosLogros] = useState([]);
  const firmas = useRef({});
  const perfilesRef = useRef(perfiles);
  perfilesRef.current = perfiles;
  const [extras, setExtras] = useState({ disponible: false, favoritas: [], agua: [], desafios: [], medallas: [] });

  // Los perfiles también quedan en el celu: al abrir la app se muestran enseguida, sin esperar a la red.
  const clavePerfiles = `perfiles:${usuario.id}:${grupo.id || "lomada"}`;
  const perfilesDeLaRed = useRef(false);
  const cargarPerfiles = useCallback(async () => {
    const { data, error } = await supabase.from("perfiles").select("*");
    if (error) throw error;
    perfilesDeLaRed.current = true;
    const mapa = Object.fromEntries(data.map((p) => [p.id, { ...AVATAR_BASE, ...p }]));
    configurarTotales(mapa);
    setPerfiles(mapa);
    guardarGrupo(clavePerfiles, { filas: data });
    return mapa;
  }, [clavePerfiles]);

  const firmarRutas = useCallback(async (todas, { forzar = false } = {}) => {
    // Solo se firma lo nuevo o lo vencido: firmar de nuevo cambia el link y la foto parpadea.
    // Con `forzar` (una foto que no bajó) se pide un link nuevo sí o sí.
    const ahora = Date.now();
    const rutas = [...new Set(todas.filter(Boolean))].filter((r) => forzar || !(ahora - firmas.current[r] < RENOVAR_FOTOS_MS));
    if (!rutas.length) return {};
    // Las que ya están guardadas en el celu abren al instante y no se piden de nuevo.
    const locales = forzar ? {} : await fotosGuardadas(rutas);
    Object.keys(locales).forEach((r) => { firmas.current[r] = Infinity; });
    const faltan = rutas.filter((r) => !locales[r]);
    const { data } = faltan.length ? await supabase.storage.from("fotos").createSignedUrls(faltan, 3600) : { data: [] };
    // Se suman a las que ya están: el perfil y los días viejos traen fotos fuera de la ventana.
    const nuevas = (data || []).filter((u) => u.signedUrl);
    nuevas.forEach((u) => { firmas.current[u.path] = ahora; });
    setFotos((prev) => ({ ...prev, ...locales, ...Object.fromEntries(nuevas.map((u) => [u.path, u.signedUrl])) }));
    // Se guardan en el celu recién cuando se ven (antes se bajaban todas las del grupo, aunque nadie las mirara).
    recordarLinks(nuevas.map((u) => ({ ruta: u.path, url: u.signedUrl })));
    // Los links nuevos, para quien los necesita ya (sin esperar a que se actualice la pantalla).
    return { ...locales, ...Object.fromEntries(nuevas.map((u) => [u.path, u.signedUrl])) };
  }, []);

  const firmarFotos = useCallback((lista) => firmarRutas(lista.flatMap((c) => [c.foto_path, ...(c.fotos_extra || []), c.postre_foto])), [firmarRutas]);

  // Hasta cuándo ya se bajaron las comidas (la última "actualizado_en" vista, SQL 077). Con eso, al volver a la app
  // o después de guardar se baja solo lo que cambió (y la lista de ids, para saber qué se borró), no todo de nuevo.
  const cursorComidas = useRef(null);
  const comidasRef = useRef([]);
  const avanzarCursor = (filas) => {
    const max = filas.reduce((m, c) => (c.actualizado_en && c.actualizado_en > m ? c.actualizado_en : m), "");
    if (max && (!cursorComidas.current || max > cursorComidas.current)) cursorComidas.current = max;
  };
  const claveCopia = `${usuario.id}:${grupo.id || "lomada"}`;
  const completaEn = useRef(0);
  const ocultas = useRef(new Set()); // Las que la base entrega pero no se muestran: no se piden de nuevo.
  const guardarCopiaComidas = () => {
    if (cursorComidas.current) guardarGrupo(`comidas:${claveCopia}`, { filas: comidasRef.current, cursor: cursorComidas.current, completaEn: completaEn.current });
  };
  const cargarComidas = useCallback(async ({ completa = false, alAbrir = false } = {}) => {
    const desde = haceDias(VENTANA_DIAS);
    // Al abrir la app se parte de lo que quedó guardado en el celu.
    if (alAbrir && !cursorComidas.current) {
      const copia = await leerGrupo(`comidas:${claveCopia}`);
      const edad = Date.now() - (copia?.completaEn || 0);
      if (copia?.cursor && edad >= 0 && edad < COMIDAS_COMPLETAS_MS) {
        comidasRef.current = copia.filas;
        cursorComidas.current = copia.cursor;
        completaEn.current = copia.completaEn;
      }
    }
    // Las planeadas de los demás no se ven hasta que las comen (SQL 062).
    const visible = (c) => !c.planeada || c.usuario_id === usuario.id;
    if (!completa && cursorComidas.current) {
      // Un minuto de margen: lo guardado justo mientras se bajaba no se pierde.
      const margen = new Date(new Date(cursorComidas.current).getTime() - 60000).toISOString();
      const [ids, cambios] = await Promise.all([
        supabase.from("comidas").select("id").gte("fecha", desde).order("creado_en", { ascending: false }).limit(800),
        supabase.from("comidas").select("*").gte("actualizado_en", margen).gte("fecha", desde).limit(800),
      ]);
      if (!ids.error && !cambios.error) {
        const siguen = new Set(ids.data.map((c) => c.id));
        const porId = new Map(comidasRef.current.filter((c) => siguen.has(c.id)).map((c) => [c.id, c]));
        const sumar = (c) => {
          if (visible(c)) porId.set(c.id, c);
          else {
            porId.delete(c.id);
            ocultas.current.add(c.id);
          }
        };
        cambios.data.forEach(sumar);
        // Las que están en la base y acá no, aunque no hayan cambiado (por ejemplo, las de alguien que recién entró al grupo).
        const faltan = ids.data.map((c) => c.id).filter((id) => !porId.has(id) && !ocultas.current.has(id));
        const otras = faltan.length && faltan.length <= MAXIMO_FALTANTES ? await supabase.from("comidas").select("*").in("id", faltan) : { data: [] };
        if (otras.error || faltan.length > MAXIMO_FALTANTES) return cargarComidas({ completa: true });
        otras.data.forEach(sumar);
        const lista = [...porId.values()].sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
        comidasRef.current = lista;
        setComidas(lista);
        avanzarCursor(cambios.data);
        guardarCopiaComidas();
        firmarFotos(alAbrir ? lista : [...cambios.data, ...otras.data].filter(visible)).catch(() => {});
        return lista;
      }
      // Si falla (o falta el SQL 077), se baja todo como antes.
    }
    const { data, error } = await supabase
      .from("comidas")
      .select("*")
      .gte("fecha", desde)
      .order("creado_en", { ascending: false })
      .limit(800);
    if (error) throw error;
    const visibles = data.filter(visible);
    comidasRef.current = visibles;
    setComidas(visibles);
    // Sin la columna (falta el SQL 077) no hay cursor y se sigue bajando todo.
    cursorComidas.current = null;
    avanzarCursor(data);
    completaEn.current = Date.now();
    guardarCopiaComidas();
    // Las fotos se preparan atrás: no frenan la entrada a la app.
    firmarFotos(visibles).catch(() => {});
    return visibles;
  }, [firmarFotos, usuario.id, claveCopia]); // eslint-disable-line react-hooks/exhaustive-deps

  // Una comida que llega por el canal (de la base, o directo de quien la publica) entra al instante, sin volver a
  // bajar todas: se firma su foto y se suma (o se actualiza) en la lista. Las planeadas de otros no se ven.
  const ponerComida = useCallback(async (fila) => {
    if (!fila?.id || !fila.usuario_id) return;
    if ((fila.planeada || fila.privada) && fila.usuario_id !== usuario.id) {
      setComidas((prev) => {
        const lista = prev.filter((c) => c.id !== fila.id);
        comidasRef.current = lista;
        return lista;
      });
      return;
    }
    if (fila.fecha && fila.fecha < haceDias(VENTANA_DIAS)) return;
    await firmarFotos([fila]).catch(() => {});
    setComidas((prev) => {
      const i = prev.findIndex((c) => c.id === fila.id);
      let lista;
      if (i >= 0) {
        lista = [...prev];
        lista[i] = { ...prev[i], ...fila };
      } else lista = [fila, ...prev].sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1));
      comidasRef.current = lista;
      return lista;
    });
  }, [firmarFotos, usuario.id]);
  const quitarComida = useCallback((id) => setComidas((prev) => {
    const lista = prev.filter((c) => c.id !== id);
    comidasRef.current = lista;
    return lista;
  }), []);

  const traerComidasDe = useCallback(
    (id) => traerTodo(() => supabase.from("comidas").select("*").eq("usuario_id", id).order("fecha", { ascending: false }).order("id")),
    [],
  );

  const cargarHistorial = useCallback(async (id) => {
    const data = (await traerComidasDe(id)).filter((c) => !c.planeada || c.usuario_id === usuario.id);
    await firmarFotos(data);
    return data;
  }, [firmarFotos, traerComidasDe, usuario.id]);

  // Tu historia: la guardada en el celu más lo que cambió desde entonces (y sin lo que se borró).
  // Sin nada guardado, o sin el SQL 077, se baja toda.
  const historiaPropia = useCallback(async ({ completa = false } = {}) => {
    const guardada = completa ? null : await leerLogros(usuario.id);
    if (guardada) {
      try {
        const margen = new Date(new Date(guardada.cursor).getTime() - 60000).toISOString();
        const [ids, cambios] = await Promise.all([
          traerTodo(() => supabase.from("comidas").select("id").eq("usuario_id", usuario.id).order("id")),
          traerTodo(() => supabase.from("comidas").select("*").eq("usuario_id", usuario.id).gte("actualizado_en", margen).order("id")),
        ]);
        const siguen = new Set(ids.map((c) => c.id));
        const porId = new Map(guardada.filas.filter((c) => siguen.has(c.id)).map((c) => [c.id, c]));
        cambios.forEach((c) => porId.set(c.id, c));
        const filas = [...porId.values()].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? -1 : 1));
        guardarLogros(usuario.id, filas, cursorDe(filas) || guardada.cursor);
        return filas;
      } catch {
        // Se baja todo.
      }
    }
    const filas = await traerComidasDe(usuario.id);
    const cursor = cursorDe(filas);
    if (cursor) guardarLogros(usuario.id, filas, cursor);
    return filas;
  }, [traerComidasDe, usuario.id]);

  // Los logros cuentan toda la historia, no solo los últimos días.
  const cargarLogros = useCallback(async ({ completa = false } = {}) => {
    const [propias, agua] = await Promise.all([
      historiaPropia({ completa }),
      traerTodo(() => supabase.from("agua").select("*").eq("usuario_id", usuario.id).order("fecha")),
    ]);
    setHistorial({ comidas: propias, agua });
    // Gym y creatina (privados). Sin el SQL 043 queda vacío.
    try {
      setRegistrosLogros(await traerTodo(() => supabase.from("registros_diarios").select("fecha, codigo").eq("usuario_id", usuario.id).order("fecha")));
    } catch {
      setRegistrosLogros([]);
    }
  }, [historiaPropia, usuario.id]);

  useEffect(() => {
    const tilde = (e) => {
      const { fecha, codigo, puso } = e.detail || {};
      setRegistrosLogros((prev) => {
        const sin = prev.filter((r) => !(r.fecha === fecha && r.codigo === codigo));
        return puso ? [...sin, { fecha, codigo }] : sin;
      });
    };
    window.addEventListener(EVENTO_TILDE, tilde);
    return () => window.removeEventListener(EVENTO_TILDE, tilde);
  }, []);

  const cargarMensajes = useCallback(async () => {
    const { data, error } = await supabase.from("mensajes").select("*").order("creado_en", { ascending: false }).limit(200);
    if (error) throw error;
    await firmarRutas(data.map((m) => m.adjunto_path));
    setMensajes(data.reverse());
    setMensajesListos(true);
  }, [firmarRutas]);

  // Reacciones a mensajes y hasta dónde leyó cada uno. Si las tablas no existen todavía, quedan vacías.
  const [reaccionesMensajes, setReaccionesMensajes] = useState([]);
  const [lecturas, setLecturas] = useState([]);
  const [lecturasListas, setLecturasListas] = useState(false);
  const cargarSocial = useCallback(async ({ completa = false } = {}) => {
    const [r, l] = await Promise.all([
      traerConCopia(`reacciones_mensajes:${claveCopia}`, () => supabase.from("reacciones_mensajes").select("*").order("mensaje_id").order("usuario_id").order("emoji"), completa).then((data) => ({ data }), (error) => ({ error })),
      supabase.from("lecturas").select("*"),
    ]);
    if (!r.error) setReaccionesMensajes(r.data);
    if (!l.error) setLecturas(l.data);
    setLecturasListas(true);
  }, [claveCopia]);

  // Mensajes de los demás después de lo último que leíste. Quien nunca abrió el chat arranca en cero.
  const miLectura = lecturas.find((l) => l.usuario_id === usuario.id)?.hasta;
  const sinLeer = useMemo(() => {
    if (!mensajesListos || !lecturasListas || !miLectura) return 0;
    return mensajes.filter((m) => m.usuario_id && m.usuario_id !== usuario.id && !m.pendiente && m.creado_en > miLectura).length;
  }, [mensajes, mensajesListos, lecturasListas, miLectura, usuario.id]);
  useEffect(() => {
    if (mensajesListos && lecturasListas) ponerInsignia(sinLeer);
  }, [sinLeer, mensajesListos, lecturasListas]);

  // Comidas grupales: las invitaciones que mandaste o te llegaron, y las comidas a las que te sumaron.
  const [invitaciones, setInvitaciones] = useState([]);
  const [comidasInvitadas, setComidasInvitadas] = useState({});
  const cargarInvitaciones = useCallback(async () => {
    const { data, error } = await supabase.from("invitaciones_comida").select("*").order("creado_en", { ascending: false }).limit(200);
    if (error) return;
    setInvitaciones(data);
    const ids = [...new Set(data.filter((i) => i.estado === "pendiente" && i.para_usuario === usuario.id).map((i) => i.comida_id))];
    if (!ids.length) return setComidasInvitadas({});
    const { data: lista } = await supabase.from("comidas").select("*").in("id", ids);
    await firmarFotos(lista || []);
    setComidasInvitadas(Object.fromEntries((lista || []).map((c) => [c.id, c])));
  }, [usuario.id, firmarFotos]);

  // El chat en vivo va por un canal directo entre teléfonos (broadcast): llega al instante.
  // Los cambios de la base siguen llegando por su lado como respaldo.
  const chatRef = useRef(null);
  const emitirChat = useCallback((evento, datos) => {
    chatRef.current?.send({ type: "broadcast", event: evento, payload: datos })?.catch?.(() => {});
  }, []);

  const ponerReaccion = useCallback(({ mensaje_id, usuario_id, emoji, activa }) => {
    const clave = (r) => r.mensaje_id === mensaje_id && r.usuario_id === usuario_id && r.emoji === emoji;
    setReaccionesMensajes((prev) => {
      const tiene = prev.some(clave);
      if (activa === tiene) return prev;
      return activa ? [...prev, { mensaje_id, usuario_id, emoji }] : prev.filter((r) => !clave(r));
    });
  }, []);

  const reaccionesRef = useRef(reaccionesMensajes);
  reaccionesRef.current = reaccionesMensajes;
  const alternarReaccionMensaje = useCallback(async (mensajeId, emoji) => {
    const fila = { mensaje_id: mensajeId, usuario_id: usuario.id, emoji };
    const tenia = reaccionesRef.current.some((r) => r.mensaje_id === mensajeId && r.usuario_id === usuario.id && r.emoji === emoji);
    if (!tenia) reaccion();
    ponerReaccion({ ...fila, activa: !tenia });
    emitirChat("reaccion", { ...fila, activa: !tenia });
    const consulta = supabase.from("reacciones_mensajes");
    const { error } = await (tenia
      ? consulta.delete().eq("mensaje_id", mensajeId).eq("usuario_id", usuario.id).eq("emoji", emoji)
      : consulta.insert(fila));
    if (error) cargarSocial().catch(() => {});
    // Al que le reaccionaron le llega un aviso (solo a él).
    else if (!tenia) avisarGrupo("reaccion_mensaje", mensajeId, emoji);
  }, [usuario.id, cargarSocial, ponerReaccion, emitirChat]);

  const ponerLectura = useCallback(({ usuario_id, hasta }) => {
    setLecturas((prev) => {
      const actual = prev.find((l) => l.usuario_id === usuario_id);
      if (actual && actual.hasta >= hasta) return prev;
      return [...prev.filter((l) => l.usuario_id !== usuario_id), { usuario_id, hasta }];
    });
  }, []);

  const marcarLeido = useCallback(async (hasta) => {
    ponerLectura({ usuario_id: usuario.id, hasta });
    emitirChat("leido", { usuario_id: usuario.id, hasta });
    await supabase.from("lecturas").upsert({ usuario_id: usuario.id, hasta }, { onConflict: "usuario_id" });
  }, [usuario.id, ponerLectura, emitirChat]);

  // Si ya estaba (por ejemplo, el mensaje que se mostró antes de que lo confirme la base), se reemplaza.
  const agregarMensaje = useCallback((nuevo) => {
    setMensajes((prev) => {
      const i = prev.findIndex((m) => m.id === nuevo.id);
      if (i < 0) return [...prev, nuevo].sort((a, b) => (a.creado_en < b.creado_en ? -1 : a.creado_en > b.creado_en ? 1 : 0));
      if (!prev[i].pendiente) return prev;
      const copia = [...prev];
      copia[i] = { ...nuevo, pendiente: false };
      return copia;
    });
  }, []);

  const quitarMensaje = useCallback((id) => setMensajes((prev) => prev.filter((m) => m.id !== id)), []);

  // Un mensaje eliminado queda en su lugar, vacío, como "Mensaje eliminado".
  const marcarEliminado = useCallback((id) => {
    setMensajes((prev) => prev.map((m) => (m.id === id
      ? { ...m, texto: "", adjunto_path: null, sticker: null, receta_id: null, respuesta_comida: null, respuesta_mensaje: null, eliminado_en: m.eliminado_en || new Date().toISOString() }
      : m)));
    setReaccionesMensajes((prev) => prev.filter((r) => r.mensaje_id !== id));
  }, []);

  // Solo los propios y hasta 4 horas después (lo controla la base). La foto o el audio se borran también.
  const eliminarMensaje = useCallback(async (id) => {
    const { data: adjunto, error } = await supabase.rpc("eliminar_mensaje", { p_id: id });
    if (error) throw error;
    marcarEliminado(id);
    emitirChat("eliminado", { id });
    if (adjunto) supabase.storage.from("fotos").remove([adjunto]).catch(() => {});
  }, [marcarEliminado, emitirChat]);

  // Compartir una receta deja el mensaje escrito en el chat: se manda recién al tocar Enviar.
  const [recetaAlChat, mandarRecetaAlChat] = useState(null);

  // Escribiendo, grabando o mandando una foto: se avisa al cambiar y cada tanto mientras dura.
  const actividadPropia = useRef({ que: null, cuando: 0 });
  const avisarActividad = useCallback((que) => {
    const ahora = Date.now();
    const previa = actividadPropia.current;
    if (previa.que === que && (!que || ahora - previa.cuando < 2500)) return;
    actividadPropia.current = { que, cuando: ahora };
    emitirChat("actividad", { usuario_id: usuario.id, que });
  }, [usuario.id, emitirChat]);

  const cargarDia = useCallback(async (fecha) => {
    const { data, error } = await supabase.from("comidas").select("*").eq("fecha", fecha).limit(200);
    if (error) throw error;
    const visibles = data.filter((c) => !c.planeada || c.usuario_id === usuario.id);
    await firmarFotos(visibles);
    return visibles;
  }, [firmarFotos, usuario.id]);

  const cargarComida = useCallback(async (id) => {
    const { data, error } = await supabase.from("comidas").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    if (data) await firmarFotos([data]);
    return data;
  }, [firmarFotos]);

  const cargarSalud = useCallback(async () => {
    const [cuerpo, historial] = await Promise.all([
      supabase.from("perfiles_salud").select("*").eq("usuario_id", usuario.id).maybeSingle(),
      supabase.from("pesos").select("*").eq("usuario_id", usuario.id).order("fecha", { ascending: true }).limit(180),
    ]);
    if (cuerpo.error) return setSalud(undefined);
    setSalud(cuerpo.data);
    setPesos(historial.data || []);
  }, [usuario.id]);

  const cargarReacciones = useCallback(async ({ completa = false } = {}) => {
    const { data, error } = await traerConCopia(`reacciones:${claveCopia}`, () => supabase.from("reacciones").select("*").order("comida_id").order("usuario_id").order("emoji"), completa).then((data) => ({ data }), (error) => ({ error }));
    if (!error) setReacciones(data);
  }, [claveCopia]);

  const cargarBloqueos = useCallback(async () => {
    const { data, error } = await supabase.from("bloqueos").select("bloqueado_id");
    setBloqueados(error ? null : data.map((b) => b.bloqueado_id));
  }, []);
  const bloquear = useCallback(async (id) => {
    const { error } = await supabase.from("bloqueos").insert({ usuario_id: usuario.id, bloqueado_id: id });
    if (error && !/duplicate|23505/.test(`${error.code} ${error.message}`)) throw error;
    setBloqueados((prev) => [...new Set([...(prev || []), id])]);
  }, [usuario.id]);
  const desbloquear = useCallback(async (id) => {
    const { error } = await supabase.from("bloqueos").delete().eq("usuario_id", usuario.id).eq("bloqueado_id", id);
    if (error) throw error;
    setBloqueados((prev) => (prev || []).filter((x) => x !== id));
  }, [usuario.id]);

  const cargarPuntajes = useCallback(async ({ completa = false } = {}) => {
    // Los del desempate son pocos: solo los de las últimas semanas.
    const desde = new Date(Date.now() - 21 * 86400000).toISOString();
    const [estrellas, votos] = await Promise.all([
      // Todas, de a mil: con un solo pedido llegaban solo mil y las estrellas nuevas desaparecían al recargar.
      traerConCopia(`puntajes:${claveCopia}`, () => supabase.from("puntajes_comida").select("comida_id, usuario_id, estrellas, creado_en").order("comida_id").order("usuario_id"), completa).then((data) => ({ data }), (error) => ({ error })),
      supabase.from("desempate_plato").select("comida_id, usuario_id, creado_en").gte("creado_en", desde).limit(2000),
    ]);
    setPuntajes(estrellas.error ? null : estrellas.data);
    setDesempates(votos.error ? null : votos.data);
  }, [claveCopia]);

  // Elegir un finalista del desempate: se saca lo que habías elegido entre los otros (un voto por persona).
  const elegirDesempate = useCallback(
    async (comidaId, finalistas) => {
      const otros = finalistas.filter((id) => id !== comidaId);
      setDesempates((prev) => [
        ...(prev || []).filter((v) => !(v.usuario_id === usuario.id && finalistas.includes(v.comida_id))),
        { comida_id: comidaId, usuario_id: usuario.id, creado_en: new Date().toISOString() },
      ]);
      const tabla = () => supabase.from("desempate_plato");
      const sacar = otros.length ? await tabla().delete().eq("usuario_id", usuario.id).in("comida_id", otros) : { error: null };
      const { error } = sacar.error ? sacar : await tabla().upsert({ comida_id: comidaId, usuario_id: usuario.id }, { onConflict: "comida_id,usuario_id" });
      if (error) {
        cargarPuntajes().catch(() => {});
        return false;
      }
      return true;
    },
    [usuario.id, cargarPuntajes],
  );

  // Poner estrellas (o cambiarlas). Tocar las mismas que ya pusiste las saca.
  // Lo que había se lee en el momento (de la referencia), no adentro de la actualización, que React corre después.
  const puntajesRef = useRef(puntajes);
  puntajesRef.current = puntajes;
  const puntuar = useCallback(
    async (comidaId, estrellas) => {
      const antes = (puntajesRef.current || []).find((p) => p.comida_id === comidaId && p.usuario_id === usuario.id)?.estrellas || 0;
      setPuntajes((prev) => {
        const lista = prev || [];
        const sin = lista.filter((p) => !(p.comida_id === comidaId && p.usuario_id === usuario.id));
        return antes === estrellas ? sin : [...sin, { comida_id: comidaId, usuario_id: usuario.id, estrellas, creado_en: new Date().toISOString() }];
      });
      const consulta = supabase.from("puntajes_comida");
      const { error } = antes === estrellas
        ? await consulta.delete().eq("comida_id", comidaId).eq("usuario_id", usuario.id)
        : await consulta.upsert({ comida_id: comidaId, usuario_id: usuario.id, estrellas }, { onConflict: "comida_id,usuario_id" });
      if (error) {
        cargarPuntajes().catch(() => {});
        return false;
      }
      return antes === estrellas ? 0 : estrellas;
    },
    [usuario.id, cargarPuntajes],
  );

  const alternarReaccion = useCallback(
    async (comidaId, emoji) => {
      const clave = (r) => r.comida_id === comidaId && r.usuario_id === usuario.id && r.emoji === emoji;
      const fila = { comida_id: comidaId, usuario_id: usuario.id, emoji };
      let tenia = false;
      setReacciones((prev) => {
        tenia = prev.some(clave);
        return tenia ? prev.filter((r) => !clave(r)) : [...prev, fila];
      });
      const consulta = supabase.from("reacciones");
      const { error } = await (tenia
        ? consulta.delete().eq("comida_id", comidaId).eq("usuario_id", usuario.id).eq("emoji", emoji)
        : consulta.insert(fila));
      if (error) cargarReacciones();
      // Al que le reaccionaron la foto le llega un aviso (solo a él).
      else if (!tenia) avisarGrupo("reaccion", comidaId, emoji);
    },
    [usuario.id, cargarReacciones],
  );

  const cargarExtras = useCallback(async () => {
    const desde = haceDias(VENTANA_DIAS);
    const [desafios, favoritas, agua, medallas, recetas, multas, bochaEvo, ajustes, admin] = await Promise.all([
      supabase.from("desafios").select("*").gte("fin", haceDias(VENTANA_DIAS)).order("inicio", { ascending: false }),
      supabase.from("favoritas").select("*").eq("usuario_id", usuario.id).order("creado_en", { ascending: false }),
      supabase.from("agua").select("*").gte("fecha", desde),
      supabase.from("medallas").select("*"),
      // Las propias y las que el resto del grupo compartió.
      supabase.from("recetas_propias").select("*").order("nombre"),
      supabase.from("multas").select("*").gte("fecha", haceDias(14)),
      supabase.from("bocha_evo").select("*").gte("semana", haceDias(14)),
      supabase.from("ajustes_grupo").select("*"),
      supabase.from("administradores").select("usuario_id").eq("usuario_id", usuario.id).maybeSingle(),
    ]);
    // SQL 072: el Bocha de cada grupo (sin imagen, el dibujo). Sin ese SQL, las imágenes de antes.
    const bochaGrupo = await supabase.rpc("imagenes_bocha").then((r) => r, () => ({ error: true }));
    const porGrupo = !bochaGrupo.error && Boolean(bochaGrupo.data);
    const imagenesBocha = porGrupo
      ? { dia: bochaGrupo.data.dia || null, evo: bochaGrupo.data.evo || null, porGrupo: true }
      : { dia: valorDe(ajustes, "bocha"), evo: valorDe(ajustes, "bocha_evo") };
    if (desafios.error) return; // Las tablas todavía no existen.
    setExtras({
      disponible: true,
      desafios: desafios.data,
      favoritas: favoritas.data || [],
      agua: agua.data || [],
      medallas: medallas.data || [],
      // Si la tabla todavía no existe, no hay recetas.
      recetas: recetas.error ? [] : (recetas.data || []).filter((r) => r.usuario_id === usuario.id),
      recetasGrupo: recetas.error ? [] : (recetas.data || []).filter((r) => r.usuario_id !== usuario.id),
      // La caca: si las tablas todavía no existen, no aparece nada.
      multasActivas: !multas.error && !bochaEvo.error,
      multas: multas.error ? [] : multas.data || [],
      bochaEvo: bochaEvo.error ? [] : bochaEvo.data || [],
      imagenesBocha,
      admin: !admin.error && Boolean(admin.data),
      // Quién cambia las imágenes del Bocha: quien administra el grupo (antes, los admins de la app).
      puedeBocha: porGrupo ? Boolean(bochaGrupo.data.puede) : !admin.error && Boolean(admin.data),
    });
    firmarRutas([imagenesBocha.dia, imagenesBocha.evo, ...(recetas.data || []).flatMap((r) => r.fotos || [])]).catch(() => {});
  }, [usuario.id, firmarRutas]);

  const cambiarAgua = useCallback(
    async (fecha, ml) => {
      const valor = Math.max(0, Math.min(ml, 15000));
      const fila = { usuario_id: usuario.id, fecha, ml: valor };
      setExtras((prev) => ({
        ...prev,
        agua: [...prev.agua.filter((a) => !(a.usuario_id === usuario.id && a.fecha === fecha)), fila],
      }));
      const { error } = await supabase.from("agua").upsert(fila, { onConflict: "usuario_id,fecha" });
      if (error) cargarExtras();
    },
    [usuario.id, cargarExtras],
  );

  const cargarWhoop = useCallback(
    async (forzar = false) => {
      const estado = await accionWhoop("sincronizar", forzar);
      let dias = {};
      if (estado.conectado) {
        const { data } = await supabase.from("whoop_dias").select("*").eq("usuario_id", usuario.id).gte("fecha", haceDias(VENTANA_DIAS));
        dias = Object.fromEntries((data || []).map((d) => [d.fecha, d]));
      }
      setWhoop({ ...estado, dias });
      return estado;
    },
    [usuario.id],
  );

  // WHOOP es un extra: si falla, el resto de la app sigue igual.
  useEffect(() => {
    cargarWhoop().catch(() => {});
  }, [cargarWhoop]);

  // Lo que se ve enseguida (plan, reacciones, estrellas, bloqueos, logros del grupo) va apenas se entra; lo pesado
  // (toda tu historia para tus logros) un segundo después, para no competir con la primera pantalla.
  useEffect(() => {
    if (!estado.listo) return undefined;
    cargarSalud().catch(() => {});
    cargarReacciones().catch(() => {});
    cargarPuntajes().catch(() => {});
    cargarBloqueos().catch(() => {});
    cargarExtras().catch(() => {});
    const despues = setTimeout(() => {
      // El bot publica una sola vez por semana, sin importar cuántas veces se llame.
      supabase.rpc("publicar_resumen_semanal").then(() => {}, () => {});
      cargarLogros().catch(() => {});
    }, 1200);
    return () => clearTimeout(despues);
  }, [estado.listo, cargarSalud, cargarReacciones, cargarPuntajes, cargarBloqueos, cargarExtras, cargarLogros]);

  useEffect(() => {
    let activo = true;
    let conCopia = false;
    (async () => {
      // Lo que quedó en el celu de la última vez (perfiles y comidas del grupo) se muestra ya, sin esperar a la red;
      // lo nuevo llega atrás y lo reemplaza. Sin copia (primera vez, o se cerró sesión), se espera como siempre.
      const [copiaPerfiles, copiaComidas] = await Promise.all([leerGrupo(clavePerfiles), leerGrupo(`comidas:${claveCopia}`)]);
      if (activo && copiaPerfiles?.filas.some((p) => p.id === usuario.id) && copiaComidas?.filas.length) {
        if (!perfilesDeLaRed.current) {
          const mapa = Object.fromEntries(copiaPerfiles.filas.map((p) => [p.id, { ...AVATAR_BASE, ...p }]));
          configurarTotales(mapa);
          setPerfiles(mapa);
        }
        setComidas((actuales) => (actuales.length ? actuales : copiaComidas.filas));
        conCopia = true;
        setEstado({ listo: true, error: "" });
        // Primero las fotos de arriba (las más nuevas), después el resto.
        firmarFotos(copiaComidas.filas.slice(0, 12)).then(() => firmarFotos(copiaComidas.filas.slice(12))).catch(() => {});
      }
      try {
        const nombre = usuario.user_metadata?.nombre || usuario.email.split("@")[0];
        // Tiene que existir antes de cualquier comida o mensaje, que dependen del perfil.
        const [{ error }, perfilesCargados] = await Promise.all([
          supabase.from("perfiles").upsert({ id: usuario.id, nombre }, { onConflict: "id", ignoreDuplicates: true }),
          cargarPerfiles().then((mapa) => Boolean(mapa?.[usuario.id]), () => false),
          cargarComidas({ alAbrir: true }),
        ]);
        if (error) throw error;
        // Si recién se creó el perfil (primera vez), se vuelven a traer los perfiles para que esté el propio.
        if (!perfilesCargados) await cargarPerfiles();
        if (activo) setEstado({ listo: true, error: "" });
      } catch (err) {
        // Si ya se ve lo guardado (por ejemplo, sin señal), se sigue con eso.
        if (activo && !conCopia) setEstado({ listo: true, error: err.message || "No se pudieron cargar los datos" });
      }
    })();

    return () => {
      activo = false;
    };
  }, [usuario.id, cargarPerfiles, cargarComidas]); // El objeto usuario cambia en cada renovación de sesión.

  // Trae lo que pudo haber pasado mientras no se escuchaba.
  const ultimoRefresco = useRef(0);
  const refrescar = useCallback(async (forzar = false, completa = false) => {
    if (!forzar && Date.now() - ultimoRefresco.current < 2000) return;
    ultimoRefresco.current = Date.now();
    await Promise.allSettled([cargarPerfiles(), cargarComidas({ completa }), cargarMensajes(), cargarReacciones({ completa }), cargarPuntajes({ completa }), cargarExtras(), cargarSocial({ completa }), cargarInvitaciones()]);
  }, [cargarPerfiles, cargarComidas, cargarMensajes, cargarReacciones, cargarPuntajes, cargarExtras, cargarSocial, cargarInvitaciones]);

  // Lo que cambia seguido (comidas, mensajes, reacciones, invitaciones, vistos): para volver rápido sin bajar todo.
  const refrescarLiviano = useCallback(async () => {
    if (Date.now() - ultimoRefresco.current < 2000) return;
    ultimoRefresco.current = Date.now();
    await Promise.allSettled([cargarComidas(), cargarMensajes(), cargarReacciones(), cargarSocial(), cargarInvitaciones()]);
  }, [cargarComidas, cargarMensajes, cargarReacciones, cargarSocial, cargarInvitaciones]);

  // Deslizar hacia abajo: trae todo de nuevo, también los logros y lo de cada pantalla.
  // Después de corregir comidas viejas: baja solo lo que cambió (la historia guardada se completa con eso).
  const recargarHistoria = useCallback(async () => {
    await Promise.allSettled([cargarComidas(), cargarLogros()]);
  }, [cargarComidas, cargarLogros]);

  const actualizarTodo = useCallback(async () => {
    await Promise.allSettled([refrescar(true, true), cargarLogros({ completa: true })]);
    window.dispatchEvent(new Event("lomada:registros"));
  }, [refrescar, cargarLogros]);

  const canalRef = useRef(null);
  // Cuánto estuvo la app en segundo plano antes de reconectar (para saber cuánto bajar).
  const ausenciaAlReconectar = useRef(0);
  const estadoCanal = useRef("");
  const reintento = useRef(null);
  const yaConecto = useRef(false);
  const tiempos = useRef({});

  const conectar = useCallback(() => {
    clearTimeout(reintento.current);
    const anterior = canalRef.current;
    canalRef.current = null;
    if (anterior) supabase.removeChannel(anterior);

    const tandas = tiempos.current;
    const enTanda = (clave, tarea, espera = 250) => {
      clearTimeout(tandas[clave]);
      tandas[clave] = setTimeout(() => tarea().catch(() => {}), espera);
    };
    const tabla = (canal, nombre, alCambiar) => canal.on("postgres_changes", { event: "*", schema: "public", table: nombre }, alCambiar);

    let canal = supabase.channel(`grupo-${Date.now()}`);
    // La comida entra apenas llega; un rato después se baja la lista entera para que quede todo igual que en la base.
    canal = tabla(canal, "comidas", ({ eventType, new: nueva, old: vieja }) => {
      if (eventType === "DELETE" && vieja?.id) quitarComida(vieja.id);
      else if (nueva?.id) ponerComida(nueva);
      if (!nueva?.id && !vieja?.id) enTanda("comidas", () => cargarComidas());
    });
    // Reacciones, agua, medallas y vistos llegan con la fila que cambió: se aplica esa sola. Antes, cada vaso de agua
    // o cada "leído" de cualquiera hacía bajar listas enteras en todos los celus abiertos.
    canal = tabla(canal, "reacciones", ({ eventType, new: nueva, old: vieja }) => {
      const fila = eventType === "DELETE" ? vieja : nueva;
      if (!fila?.comida_id || !fila?.usuario_id || !fila?.emoji) return enTanda("reacciones", cargarReacciones);
      const es = (r) => r.comida_id === fila.comida_id && r.usuario_id === fila.usuario_id && r.emoji === fila.emoji;
      setReacciones((prev) => (eventType === "DELETE" ? prev.filter((r) => !es(r)) : prev.some(es) ? prev : [...prev, fila]));
    });
    // Las estrellas llegan de a una (no se vuelve a bajar toda la lista por cada estrella: menos tráfico).
    canal = tabla(canal, "puntajes_comida", ({ eventType, new: nueva, old: vieja }) => {
      const fila = eventType === "DELETE" ? vieja : nueva;
      if (!fila?.comida_id || !fila?.usuario_id) return enTanda("puntajes", cargarPuntajes);
      setPuntajes((prev) => {
        const sin = (prev || []).filter((p) => !(p.comida_id === fila.comida_id && p.usuario_id === fila.usuario_id));
        return eventType === "DELETE" ? sin : [...sin, { comida_id: fila.comida_id, usuario_id: fila.usuario_id, estrellas: fila.estrellas, creado_en: fila.creado_en }];
      });
    });
    canal = tabla(canal, "perfiles", () => enTanda("perfiles", cargarPerfiles));
    canal = tabla(canal, "agua", ({ eventType, new: nueva, old: vieja }) => {
      const fila = eventType === "DELETE" ? vieja : nueva;
      if (!fila?.usuario_id || !fila?.fecha) return enTanda("extras", cargarExtras);
      const aplicar = async () => setExtras((prev) => {
        const sin = (prev.agua || []).filter((a) => !(a.usuario_id === fila.usuario_id && a.fecha === fila.fecha));
        return { ...prev, agua: eventType === "DELETE" || fila.fecha < haceDias(VENTANA_DIAS) ? sin : [...sin, fila] };
      });
      // La propia ya se ve al tocar: el eco espera, para que sumar varios vasos seguidos no salte para atrás.
      enTanda(`agua:${fila.usuario_id}:${fila.fecha}`, aplicar, fila.usuario_id === usuario.id ? 1500 : 0);
    });
    canal = tabla(canal, "medallas", ({ eventType, new: nueva }) => {
      if (eventType !== "INSERT" || !nueva?.usuario_id || !nueva?.codigo) return enTanda("extras", cargarExtras);
      setExtras((prev) => ((prev.medallas || []).some((m) => m.usuario_id === nueva.usuario_id && m.codigo === nueva.codigo) ? prev : { ...prev, medallas: [...(prev.medallas || []), nueva] }));
    });
    for (const nombre of ["desafios", "multas", "bocha_evo", "ajustes_grupo"]) canal = tabla(canal, nombre, () => enTanda("extras", cargarExtras));
    canal = tabla(canal, "reacciones_mensajes", ({ eventType, new: nueva, old: vieja }) => {
      const fila = eventType === "DELETE" ? vieja : nueva;
      if (!fila?.mensaje_id || !fila?.usuario_id || !fila?.emoji) return enTanda("social", cargarSocial);
      ponerReaccion({ ...fila, activa: eventType !== "DELETE" });
    });
    canal = tabla(canal, "lecturas", ({ eventType, new: nueva }) => {
      if (eventType === "DELETE" || !nueva?.usuario_id || !nueva?.hasta) return enTanda("social", cargarSocial);
      ponerLectura(nueva);
    });
    canal = tabla(canal, "invitaciones_comida", () => enTanda("invitaciones", cargarInvitaciones));
    canal = tabla(canal, "mensajes", ({ eventType, new: nuevo }) => {
      if (eventType !== "INSERT") return enTanda("mensajes", cargarMensajes);
      if (nuevo.adjunto_path) firmarRutas([nuevo.adjunto_path]).catch(() => {});
      agregarMensaje(nuevo);
      if (nuevo.usuario_id && !perfilesRef.current[nuevo.usuario_id]) cargarPerfiles().catch(() => {});
    });

    // Canal directo del chat: mensajes, reacciones, vistos y quién está escribiendo.
    const chatAnterior = chatRef.current;
    chatRef.current = null;
    if (chatAnterior) supabase.removeChannel(chatAnterior);
    const chat = supabase.channel(`chat-vivo-${grupo.id || "lomada"}`, { config: { broadcast: { self: false, ack: false } } });
    chat.on("broadcast", { event: "mensaje" }, ({ payload }) => {
      if (!payload?.id) return;
      marcarActividad(payload.usuario_id, null);
      if (payload.adjunto_path) firmarRutas([payload.adjunto_path]).catch(() => {});
      agregarMensaje(payload);
    });
    chat.on("broadcast", { event: "reaccion" }, ({ payload }) => payload && ponerReaccion(payload));
    // Quien publica una comida la manda también directo al grupo: aparece antes de que avise la base.
    chat.on("broadcast", { event: "comida" }, ({ payload }) => {
      if (!payload?.id || (Array.isArray(payload.grupos) && grupo.id && !payload.grupos.includes(grupo.id))) return;
      ponerComida(payload);
    });
    chat.on("broadcast", { event: "comida_quitada" }, ({ payload }) => payload?.id && quitarComida(payload.id));
    chat.on("broadcast", { event: "eliminado" }, ({ payload }) => payload?.id && marcarEliminado(payload.id));
    chat.on("broadcast", { event: "leido" }, ({ payload }) => payload && ponerLectura(payload));
    chat.on("broadcast", { event: "actividad" }, ({ payload }) => payload?.usuario_id && marcarActividad(payload.usuario_id, payload.que));
    chat.subscribe();
    chatRef.current = chat;

    canalRef.current = canal;
    canal.subscribe((estado) => {
      if (canalRef.current !== canal) return;
      estadoCanal.current = estado;
      if (estado === "SUBSCRIBED") {
        // Lo que pasó mientras se conectaba no llegó por el canal.
        if (yaConecto.current) {
          if (ausenciaAlReconectar.current > AUSENCIA_LARGA_MS) refrescar(true);
          else refrescarLiviano();
        }
        ausenciaAlReconectar.current = 0;
        yaConecto.current = true;
      } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(estado)) {
        clearTimeout(reintento.current);
        reintento.current = setTimeout(conectar, REINTENTO_MS);
      }
    });
  }, [agregarMensaje, ponerComida, quitarComida, cargarComidas, cargarExtras, cargarInvitaciones, cargarMensajes, cargarPerfiles, cargarReacciones, cargarPuntajes, cargarSocial, firmarRutas, refrescar, refrescarLiviano, ponerReaccion, ponerLectura, marcarEliminado, grupo.id]);

  useEffect(() => {
    cargarMensajes().catch(() => setMensajesListos(true));
    cargarSocial().catch(() => {});
    cargarInvitaciones().catch(() => {});
    conectar();

    let ocultaDesde = document.visibilityState === "hidden" ? Date.now() : null;
    const volver = async () => {
      if (document.visibilityState !== "visible") return;
      const ausencia = ocultaDesde ? Date.now() - ocultaDesde : 0;
      ocultaDesde = null;
      // Renueva la sesión antes de pedir nada: puede haber vencido en segundo plano.
      await supabase.auth.getSession().catch(() => {});
      if (ausencia > AUSENCIA_MS || estadoCanal.current !== "SUBSCRIBED") {
        // Se reconecta, y al conectar se baja lo que pasó mientras tanto (liviano o todo, según cuánto tiempo fue).
        ausenciaAlReconectar.current = Math.max(ausenciaAlReconectar.current, ausencia);
        conectar();
      } else if (ausencia > 0) {
        refrescarLiviano();
      }
    };
    const alCambiar = () => {
      if (document.visibilityState === "hidden") ocultaDesde = Date.now();
      else volver();
    };
    document.addEventListener("visibilitychange", alCambiar);
    window.addEventListener("focus", volver);
    window.addEventListener("pageshow", volver);
    window.addEventListener("online", volver);

    const sinCanal = setInterval(() => {
      if (document.visibilityState === "visible" && estadoCanal.current !== "SUBSCRIBED") refrescar();
    }, SIN_CONEXION_MS);
    const respaldo = setInterval(() => {
      if (document.visibilityState === "visible") refrescarLiviano();
    }, RESPALDO_MS);

    const tandas = tiempos.current;
    return () => {
      document.removeEventListener("visibilitychange", alCambiar);
      window.removeEventListener("focus", volver);
      window.removeEventListener("pageshow", volver);
      window.removeEventListener("online", volver);
      clearInterval(sinCanal);
      clearInterval(respaldo);
      clearTimeout(reintento.current);
      Object.values(tandas).forEach(clearTimeout);
      const canal = canalRef.current;
      canalRef.current = null;
      if (canal) supabase.removeChannel(canal);
      const chat = chatRef.current;
      chatRef.current = null;
      if (chat) supabase.removeChannel(chat);
    };
  }, [cargarMensajes, cargarSocial, conectar, refrescar, refrescarLiviano]);

  // Quién está escribiendo o publicando ahora. No se guarda en la base: vive solo mientras la app está abierta.
  const [presentes, setPresentes] = useState({});
  const presencia = useRef(null);
  const estadoPropio = useRef({ escribiendo: false, publicando: false });
  useEffect(() => {
    const canal = supabase.channel(`presencia-${grupo.id || "grupo"}`, { config: { presence: { key: usuario.id } } });
    canal.on("presence", { event: "sync" }, () => {
      const mapa = {};
      for (const [id, lista] of Object.entries(canal.presenceState())) {
        if (id === usuario.id || !lista.length) continue;
        const ultimo = lista[lista.length - 1];
        mapa[id] = { escribiendo: Boolean(ultimo.escribiendo), publicando: Boolean(ultimo.publicando) };
      }
      setPresentes(mapa);
    });
    canal.subscribe((estado) => {
      if (estado === "SUBSCRIBED") canal.track(estadoPropio.current);
    });
    presencia.current = canal;
    return () => {
      presencia.current = null;
      supabase.removeChannel(canal);
    };
  }, [usuario.id, grupo.id]);

  const avisarEstado = useCallback((parcial) => {
    const nuevo = { ...estadoPropio.current, ...parcial };
    if (nuevo.escribiendo === estadoPropio.current.escribiendo && nuevo.publicando === estadoPropio.current.publicando) return;
    estadoPropio.current = nuevo;
    presencia.current?.track(nuevo)?.catch?.(() => {});
  }, []);

  // Lo reciente manda: incluye lo que se acaba de cargar, editar o borrar.
  const comidasLogros = useMemo(() => {
    if (!historial) return null;
    const recientes = new Set(comidas.map((c) => c.id));
    return [...comidas, ...historial.comidas.filter((c) => !recientes.has(c.id) && c.fecha < haceDias(VENTANA_DIAS))];
  }, [comidas, historial]);

  const aguaLogros = useMemo(() => {
    if (!historial) return [];
    const recientes = extras.agua.filter((a) => a.usuario_id === usuario.id);
    return [...recientes, ...historial.agua.filter((a) => !recientes.some((r) => r.fecha === a.fecha))];
  }, [extras.agua, historial, usuario.id]);

  const progreso = useMemo(() => {
    if (!comidasLogros) return null;
    const mias = extras.medallas.filter((m) => m.usuario_id === usuario.id);
    const victorias = mias.filter((m) => m.codigo.startsWith("victoria:")).length;
    const semanasChef = mias.filter((m) => m.codigo.startsWith(PREFIJO_CHEF)).length;
    return cantidades({ usuarioId: usuario.id, comidas: comidasLogros, agua: aguaLogros, reacciones, perfiles, salud: salud || null, pesos, victorias, registros: registrosLogros, puntajes: puntajes || [], semanasChef });
  }, [aguaLogros, comidasLogros, extras.medallas, perfiles, pesos, reacciones, puntajes, salud, usuario.id, registrosLogros]);

  // El modo fiesta depende de la hora (se va a las 20 del día siguiente): se vuelve a mirar cada 5 minutos.
  const [reloj, setReloj] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setReloj((n) => n + 1), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  // La caca de cada uno se ve al lado del nombre en toda la app.
  // Cada perfil lleva su nivel general (el avatar se pone más lindo al subir) y, si le toca, la caca.
  const perfilesConCaca = useMemo(() => {
    const medallas = extras.medallas || [];
    return Object.fromEntries(Object.entries(perfiles).map(([id, p]) => [id, {
      ...p,
      nivel: nivelGeneral(nivelesGuardados(medallas.filter((m) => m.usuario_id === id).map((m) => m.codigo))).nivel,
      // Modo fiesta esta noche, o resaca (y gol) al otro día.
      fiesta: estadoDeFiesta(id, comidas),
      ...(extras.multasActivas ? {
        caca: marcaDeCaca({ usuarioId: id, multas: extras.multas, bochaEvo: extras.bochaEvo }),
        calavera: conCalavera({ usuarioId: id, multas: extras.multas, comidas }),
      } : {}),
    }]));
  }, [perfiles, extras, comidas, reloj]); // eslint-disable-line react-hooks/exhaustive-deps
  // Las fotos de perfil (SQL 066): se firman al cargar los perfiles y se renuevan con el reloj de 5 minutos.
  useEffect(() => {
    firmarRutas(Object.values(perfiles).map((p) => p.foto_path)).catch(() => {});
  }, [perfiles, reloj, firmarRutas]);
  // Solo cambia cuando cambia alguna foto de perfil (no con cada foto de comida que se firma): si no, todo lo que
  // depende de los perfiles (como la entrega de logros) se volvería a correr sin motivo.
  const urlsDePerfil = Object.values(perfilesConCaca).map((p) => (p.foto_path && fotos[p.foto_path]) || "").join("|");
  const perfilesConFoto = useMemo(() => {
    if (!urlsDePerfil.replace(/\|/g, "")) return perfilesConCaca;
    return Object.fromEntries(Object.entries(perfilesConCaca).map(([id, p]) => [id, p.foto_path && fotos[p.foto_path] ? { ...p, foto: fotos[p.foto_path] } : p]));
  }, [perfilesConCaca, urlsDePerfil]); // eslint-disable-line react-hooks/exhaustive-deps
  const castigo = useMemo(() => {
    const base = extras.multasActivas ? castigoDe({ usuarioId: usuario.id, multas: extras.multas, bochaEvo: extras.bochaEvo, comidas }) : { marca: null, evo: false, calavera: false, diario: false, activo: false };
    if (grupo.conBocha) return { ...base, soloTexto: base.diario };
    // Sin Bocha es tipo BeReal: las fotos de los demás borrosas y sin reaccionar hasta subir la tuya. El chat sigue igual.
    return { ...base, marca: base.marca && "dia", evo: false, activo: base.diario, soloTexto: false };
  }, [extras, comidas, usuario.id, grupo.conBocha]);

  // Los platos de 5 estrellas (brillan en las fotos).
  const platosCinco = useMemo(() => {
    const porComida = puntajesPorComida(puntajes || []);
    return new Set([...porComida].filter(([, d]) => esPlatoCinco(d)).map(([id]) => id));
  }, [puntajes]);

  // Lo de quien bloqueaste no se ve: ni sus comidas ni sus mensajes.
  const comidasVisibles = useMemo(() => (bloqueados?.length ? comidas.filter((c) => !bloqueados.includes(c.usuario_id)) : comidas), [comidas, bloqueados]);
  const mensajesVisibles = useMemo(() => (bloqueados?.length ? mensajes.filter((m) => !bloqueados.includes(m.usuario_id)) : mensajes), [mensajes, bloqueados]);

  const valor = useMemo(
    () => ({
      usuario,
      grupo,
      misGrupos,
      cambiarGrupo,
      recargarGrupos,
      yo: perfilesConFoto[usuario.id] || { ...AVATAR_BASE, id: usuario.id, nombre: "" },
      perfiles: perfilesConFoto,
      castigo,
      imagenesBocha: extras.imagenesBocha || {},
      comidas: comidasVisibles,
      fotos,
      estado,
      cargarComidas,
      cargarHistorial,
      cargarComida,
      respuesta,
      responder,
      recetaAlChat,
      mandarRecetaAlChat,
      eliminarMensaje,
      mensajes: mensajesVisibles,
      mensajesListos,
      presentes,
      avisarEstado,
      reaccionesMensajes,
      alternarReaccionMensaje,
      lecturas,
      lecturasListas,
      sinLeer,
      marcarLeido,
      invitaciones,
      comidasInvitadas,
      cargarInvitaciones,
      firmarRutas,
      agregarMensaje,
      quitarMensaje,
      emitirChat,
      avisarActividad,
      comidasLogros,
      aguaLogros,
      progreso,
      registrosLogros,
      actualizarTodo,
      recargarHistoria,
      cargarDia,
      perfilId,
      abrirPerfil,
      cargarPerfiles,
      whoop,
      cargarWhoop,
      salud,
      pesos,
      cargarSalud,
      reacciones,
      alternarReaccion,
      puntajes,
      puntuar,
      desempates,
      elegirDesempate,
      platosCinco,
      bloqueados,
      bloquear,
      desbloquear,
      extras,
      cargarExtras,
      cambiarAgua,
    }),
    [usuario, grupo, misGrupos, cambiarGrupo, recargarGrupos, perfilesConFoto, castigo, comidasVisibles, fotos, estado, cargarComidas, cargarHistorial, cargarComida, respuesta, recetaAlChat, eliminarMensaje, cargarDia, perfilId, mensajesVisibles, mensajesListos, presentes, avisarEstado, reaccionesMensajes, alternarReaccionMensaje, lecturas, lecturasListas, sinLeer, marcarLeido, invitaciones, comidasInvitadas, cargarInvitaciones, firmarRutas, agregarMensaje, quitarMensaje, emitirChat, avisarActividad, comidasLogros, aguaLogros, registrosLogros, progreso, actualizarTodo, recargarHistoria, cargarPerfiles, whoop, cargarWhoop, salud, pesos, cargarSalud, reacciones, alternarReaccion, puntajes, puntuar, desempates, elegirDesempate, platosCinco, bloqueados, bloquear, desbloquear, extras, cargarExtras, cambiarAgua],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
