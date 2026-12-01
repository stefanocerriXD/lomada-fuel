import { useCallback, useEffect, useMemo, useState } from "react";
import { IconoCorona, IconoGol, IconoResaca, IconoTrago } from "../componentes/IconosFiesta.jsx";
import { abrirFestejo } from "../lib/fiestaEstado.js";
import { AnimatePresence } from "motion/react";
import { Award, Camera, Flag, Pencil, Pin, Sparkles, Star, UtensilsCrossed } from "lucide-react";
import { abrirWrapped } from "../componentes/CartelWrapped.jsx";
import { BotonBloquear, denunciar } from "../componentes/Denunciar.jsx";
import { supabase } from "../lib/supabase.js";
import { useDatos } from "../lib/datos.jsx";
import { promedioTexto, puntajesPorComida } from "../lib/estrellas.js";
import { esDeAppleSalud } from "../lib/importar.js";
import { nombreDia } from "../lib/fechas.js";
import { tipoInfo } from "../lib/macros.js";
import { cantidades, LOGROS, nivelGeneral, nivelesGuardados } from "../lib/medallas.js";
import { comidasFavoritas, estadisticas, porDia } from "../lib/perfil.js";
import { Indicador, Avatar, Hoja, Vacio, vibrar } from "../componentes/Base.jsx";
import DetalleLogro from "../componentes/DetalleLogro.jsx";
import IconoComida from "../componentes/IconoComida.jsx";
import NivelGeneral from "../componentes/NivelGeneral.jsx";
import { inicioSemana } from "../lib/multas.js";
import TarjetaLogro from "../componentes/TarjetaLogro.jsx";
import Visor from "../componentes/Visor.jsx";
import { useFotoPerfil, VerFotoPerfil } from "../componentes/FotoPerfil.jsx";

const ETAPAS = { definir: "En definición", bulk: "En bulk", mantener: "Manteniendo" };
// Fotos (como un feed), Mejores (los platos por estrellas, del mejor al peor), Logros y Días.
const SECCIONES = [["fotos", "Fotos"], ["mejores", "Mejores"], ["logros", "Logros"], ["dias", "Días"]];
// De otra persona no se ve su plan, su peso ni su agua: esos logros muestran solo el nivel.
const SOLO_PROPIOS = new Set(["proteina", "agua", "peso", "reto", "gym", "creatina", "futbol", "running", "padel", "caminata"]);
const numero = (v) => Math.round(v).toLocaleString("es-AR");

export default function Perfil({ onEditar, onEditarComida, avisar }) {
  const { perfiles, perfilId, abrirPerfil } = useDatos();
  const perfil = perfiles[perfilId];
  const cerrar = useCallback(() => abrirPerfil(null), [abrirPerfil]);
  return (
    <Hoja abierta={!!perfil} onCerrar={cerrar} titulo={perfil?.nombre || "Perfil"} ancha>
      {perfil && <Contenido key={perfil.id} perfil={perfil} onEditar={onEditar} onEditarComida={onEditarComida} avisar={avisar} />}
    </Hoja>
  );
}

// Hasta 3 fotos fijadas arriba de todo en la galería del perfil (SQL 065).
const MAX_FIJADAS = 3;

export function Contenido({ perfil, onEditar, onEditarComida, avisar, seccionInicial = "fotos", logrosCompletos = null, progreso: progresoPropio = null }) {
  // En tu solapa de Perfil hay una pestaña más: Progreso.
  const secciones = progresoPropio ? [...SECCIONES, ["progreso", "Progreso"]] : SECCIONES;
  const { usuario, comidas, fotos, extras, cargarHistorial, perfiles, progreso, reacciones, castigo, bloqueados, platosCinco, puntajes } = useDatos();
  // Las estrellas de cada plato, para mostrarlas chiquitas sobre su foto.
  const estrellasPorComida = useMemo(() => puntajesPorComida(puntajes || []), [puntajes]);
  const [abierto, setAbierto] = useState(null);
  const [listaCargada, setLista] = useState(null);
  const bloqueado = (bloqueados || []).includes(perfil.id);
  const lista = bloqueado && listaCargada ? [] : listaCargada;
  const [error, setError] = useState(false);
  const [seccion, setSeccion] = useState(seccionInicial);
  const [visor, setVisor] = useState(null);
  const propio = perfil.id === usuario.id;

  useEffect(() => {
    let activo = true;
    // Se vuelve a pedir cada vez que cambian las comidas: lo editado o borrado se ve al instante.
    cargarHistorial(perfil.id).then(
      (d) => {
        if (!activo) return;
        setLista(d);
        setError(false);
      },
      () => activo && setError(true),
    );
    return () => { activo = false; };
  }, [perfil.id, cargarHistorial, comidas]);

  const stats = useMemo(() => estadisticas(lista || []), [lista]);
  const dias = useMemo(() => porDia(lista || []), [lista]);
  const favoritas = useMemo(() => comidasFavoritas(lista || []), [lista]);
  // Las fijadas primero (la última que fijaste, arriba de todo); después, las demás como venían.
  const conFoto = useMemo(() => {
    const todas = (lista || []).filter((c) => c.foto_path && fotos[c.foto_path]);
    const fijadas = todas.filter((c) => c.fijada_en).sort((a, b) => (a.fijada_en < b.fijada_en ? 1 : -1));
    return [...fijadas, ...todas.filter((c) => !c.fijada_en)];
  }, [lista, fotos]);
  const mejores = useMemo(() => (lista || [])
    .filter((c) => estrellasPorComida.get(c.id)?.votos > 0)
    .map((c) => ({ comida: c, ...estrellasPorComida.get(c.id) }))
    .sort((a, b) => b.promedio - a.promedio || b.votos - a.votos || (a.comida.creado_en < b.comida.creado_en ? 1 : -1)), [lista, estrellasPorComida]);
  const sePuedeFijar = propio && (lista || []).some((c) => "fijada_en" in c);
  const cantidadFijadas = conFoto.filter((c) => c.fijada_en).length;

  async function alternarFijada(c) {
    if (!c.fijada_en && cantidadFijadas >= MAX_FIJADAS) return avisar?.(`Podés fijar hasta ${MAX_FIJADAS} fotos. Soltá una para fijar otra.`);
    const fijada_en = c.fijada_en ? null : new Date().toISOString();
    const { error: err } = await supabase.from("comidas").update({ fijada_en }).eq("id", c.id);
    if (err) return avisar?.(/demasiadas_fijadas/.test(err.message || "") ? `Podés fijar hasta ${MAX_FIJADAS} fotos.` : "No se pudo fijar la foto");
    vibrar(10);
    setLista((prev) => prev.map((x) => (x.id === c.id ? { ...x, fijada_en } : x)));
    avisar?.(fijada_en ? "Foto fijada arriba de tu perfil" : "Foto soltada");
  }
  const niveles = useMemo(() => nivelesGuardados(extras.medallas.filter((m) => m.usuario_id === perfil.id).map((m) => m.codigo)), [extras.medallas, perfil.id]);
  const nivel = useMemo(() => nivelGeneral(niveles).nivel, [niveles]);
  const avance = useMemo(() => {
    if (propio) return progreso;
    return lista ? cantidades({ usuarioId: perfil.id, comidas: lista, agua: [], reacciones, perfiles, salud: null, pesos: [] }) : null;
  }, [lista, perfil.id, perfiles, progreso, propio, reacciones]);
  const logros = useMemo(() => LOGROS.filter((l) => niveles[l.codigo]).map((l) => ({
    logro: l,
    nivel: niveles[l.codigo],
    ...(avance && (propio || !SOLO_PROPIOS.has(l.codigo)) ? { cantidad: avance[l.codigo] || 0 } : {}),
  })), [avance, niveles, propio]);

  const [verFoto, setVerFoto] = useState(false);
  const cambiarFoto = useFotoPerfil(avisar);
  const cacasSemana = (extras.multas || []).filter((m) => m.usuario_id === perfil.id && m.fecha >= inicioSemana()).length;
  const abrirFoto = (comida) => setVisor({ lista: conFoto, inicio: Math.max(conFoto.findIndex((c) => c.id === comida.id), 0) });

  return (
    <div className={castigo.calavera && !propio ? "perfil fotos-ocultas" : "perfil"}>
      {propio && cambiarFoto.elementos}
      <VerFotoPerfil
        perfil={perfil}
        abierta={verFoto}
        propio={propio}
        onCerrar={() => setVerFoto(false)}
        onCambiar={() => { setVerFoto(false); cambiarFoto.elegir(); }}
        onQuitar={() => { setVerFoto(false); cambiarFoto.quitar(); }}
      />
      {/* Como en Instagram: arriba el nombre (y Editar perfil), la foto con sus datos, y abajo kcal por día, logros y nivel. */}
      <div className="perfil-ig">
        <div className="perfil-ig-cabeza">
          <span className="perfil-ig-nombre">
            <strong>{perfil.nombre}</strong>
            {perfil.usuario && <small className="perfil-usuario">@{perfil.usuario}</small>}
            {/* La etapa (SQL 073): sale del objetivo del plan. */}
            {ETAPAS[perfil.etapa] && <small className="perfil-etapa">{ETAPAS[perfil.etapa]}</small>}
          </span>
          {propio && (
            <span className="perfil-ig-acciones">
              <button className="boton-chico perfil-mes" onClick={() => { vibrar(8); abrirWrapped(); }}><Sparkles size={14} /> Tu mes</button>
              <button className="boton-chico perfil-editar" onClick={onEditar}><Pencil size={14} /> Editar perfil</button>
            </span>
          )}
        </div>
        <div className="perfil-ig-fila">
          {perfil.foto || propio ? (
            <button type="button" className="perfil-avatar" onClick={() => { setVerFoto(true); vibrar(5); }} aria-label={perfil.foto ? `Ver foto de perfil de ${perfil.nombre}` : "Poner foto de perfil"}>
              <Avatar perfil={perfil} tam={84} />
              {propio && <span className="perfil-avatar-camara" aria-hidden="true"><Camera size={13} /></span>}
            </button>
          ) : <Avatar perfil={perfil} tam={84} />}
          <div className="perfil-ig-datos">
          {perfil.bio && <p className="perfil-bio">{perfil.bio}</p>}
          <small>Meta: {numero(perfil.meta_calorias)} kcal por día</small>
          {perfil.fiesta && (
            <button type="button" className={`sello-multas sello-fiesta ${perfil.fiesta.modo}${perfil.fiesta.gol && perfil.fiesta.modo === "resaca" ? " gol" : ""}`} onClick={() => abrirFestejo(perfil.id)}>
              {perfil.fiesta.modo === "fiesta"
                ? <><IconoTrago tam={15} /> En modo fiesta · {perfil.fiesta.vasos} {perfil.fiesta.vasos === 1 ? "vaso" : "vasos"}</>
                : perfil.fiesta.gol ? <><IconoCorona tam={15} /><IconoGol tam={15} /> Hizo gol anoche</> : <><IconoResaca tam={15} /> Resaca: salió anoche</>}
            </button>
          )}
          {perfil.calavera && <span className="sello-multas calavera">💀 Dos semanas sin subir fotos</span>}
          {perfil.caca === "evo" && <span className="sello-multas evo">BOCHA EVO esta semana</span>}
          {cacasSemana > 0 && <span className="sello-multas">{"💩".repeat(Math.min(cacasSemana, 7))} esta semana</span>}
          </div>
        </div>
        <ul className="perfil-ig-numeros">
          <li><strong>{lista ? numero(stats.kcal) : "–"}</strong><small>kcal por día</small></li>
          <li><strong>{logros.length}</strong><small>Logros</small></li>
          <li><strong>{nivel}</strong><small>Nivel</small></li>
        </ul>
        {!propio && bloqueados !== null && (
          <div className="perfil-moderacion">
            {bloqueado && <p className="nota">Bloqueaste a {perfil.nombre}: no ves sus comidas ni sus mensajes.</p>}
            <BotonBloquear perfil={perfil} avisar={avisar} className="boton-chico" />
            <button type="button" className="boton-chico" onClick={() => denunciar({ tipo: "perfil", usuarioId: perfil.id, contenido: [perfil.nombre, perfil.bio].filter(Boolean).join(" · "), fotoPath: perfil.foto_path || null })}>
              <Flag size={14} /> Denunciar
            </button>
          </div>
        )}
      </div>


      {error && <p className="error" role="alert">No pudimos traer el historial. Probá de nuevo.</p>}


      <div className={`selector ${["", "", "", "tres", "cuatro", "cinco"][secciones.length] || ""}`} role="tablist" aria-label="Sección del perfil">
        {secciones.map(([id, texto]) => (
          <button key={id} role="tab" aria-selected={seccion === id} className={seccion === id ? "activo" : ""} onClick={() => { setSeccion(id); vibrar(5); }}>
            <span>{texto}</span>
          </button>
        ))}
        <Indicador indice={secciones.findIndex(([id]) => id === seccion)} total={secciones.length} />
      </div>

      {lista === null && !error && <p className="nota">Cargando historial…</p>}

      {lista && seccion === "dias" && (
        dias.length ? (
          <ul className="perfil-dias">
            {dias.map((d) => (
              <li key={d.fecha}>
                <details className="tarjeta perfil-dia">
                  <summary>
                    <span className="perfil-dia-fecha">{nombreDia(d.fecha)}</span>
                    <strong>{numero(d.total.kcal)} kcal</strong>
                    <small>P {numero(d.total.p)} · C {numero(d.total.c)} · G {numero(d.total.g)}</small>
                  </summary>
                  <ul className="perfil-comidas">
                    {d.lista.filter((c) => !esDeAppleSalud(c)).map((c) => (
                      <li key={c.id}>
                        {c.foto_path && fotos[c.foto_path] ? (
                          <button className="perfil-miniatura" onClick={() => abrirFoto(c)} aria-label={`Ver foto: ${c.descripcion || tipoInfo(c.tipo).texto}`}>
                            <img src={fotos[c.foto_path]} alt="" loading="lazy" />
                          </button>
                        ) : (
                          <span className="perfil-miniatura sin-foto"><IconoComida tipo={c.tipo} size={19} /></span>
                        )}
                        <span className="perfil-comida-datos">
                          <strong>{c.descripcion || tipoInfo(c.tipo).texto}</strong>
                          <small>{c.planeada ? "Planeada · " : ""}{tipoInfo(c.tipo).texto} · {numero(c.calorias || 0)} kcal · P {numero(c.proteinas || 0)} · C {numero(c.carbohidratos || 0)} · G {numero(c.grasas || 0)}</small>
                        </span>
                        {propio && <button className="boton-icono chico" onClick={() => onEditarComida(c)} aria-label={`Editar ${c.descripcion || tipoInfo(c.tipo).texto}`}><Pencil size={15} /></button>}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        ) : <Vacio icono={UtensilsCrossed} titulo="Todavía no hay comidas" />
      )}

      {lista && seccion === "fotos" && (
        conFoto.length ? (
          <ul className="galeria">
            {conFoto.map((c, i) => (
              <li key={c.id} className={[c.fijada_en && "fijada", platosCinco?.has(c.id) && "plato-cinco"].filter(Boolean).join(" ") || undefined}>
                <button onClick={() => setVisor({ lista: conFoto, inicio: i })} aria-label={`Ver foto: ${c.descripcion || tipoInfo(c.tipo).texto}${c.fijada_en ? " (fijada)" : ""}`}>
                  <img src={fotos[c.foto_path]} alt="" loading="lazy" />
                </button>
                {/* En la grilla solo la marquita de las fijadas; se fijan y se sueltan abriendo la foto. */}
                {c.fijada_en && <span className="fijar activo" aria-hidden="true"><Pin size={14} fill="currentColor" /></span>}
              </li>
            ))}
          </ul>
        ) : <Vacio icono={Camera} titulo="Todavía no hay fotos" />
      )}

      {lista && seccion === "mejores" && (
        mejores.length ? (
          <ol className="perfil-mejores">
            {mejores.map(({ comida: c, promedio, votos }, i) => (
              <li key={c.id} className={platosCinco?.has(c.id) ? "plato-cinco" : undefined}>
                <span className="perfil-mejores-lugar">{i + 1}</span>
                {c.foto_path && fotos[c.foto_path] ? (
                  <button className="perfil-miniatura" onClick={() => abrirFoto(c)} aria-label={`Ver foto: ${c.descripcion || tipoInfo(c.tipo).texto}`}>
                    <img src={fotos[c.foto_path]} alt="" loading="lazy" />
                  </button>
                ) : (
                  <span className="perfil-miniatura sin-foto"><IconoComida tipo={c.tipo} size={19} /></span>
                )}
                <span className="perfil-comida-datos">
                  <strong>{c.descripcion || tipoInfo(c.tipo).texto}</strong>
                  <small>{tipoInfo(c.tipo).texto} · {nombreDia(c.fecha)} · {votos} {votos === 1 ? "voto" : "votos"}</small>
                </span>
                <span className="perfil-mejores-estrellas"><Star size={14} fill="currentColor" aria-hidden="true" /> {promedioTexto(promedio)}</span>
              </li>
            ))}
          </ol>
        ) : <Vacio icono={Star} titulo="Todavía no hay platos puntuados" texto="Cuando el grupo le ponga estrellas a sus platos, acá aparecen del mejor al peor." />
      )}

      {/* En tu solapa de Perfil, Logros muestra todos los logros (con lo que te falta) y tu camino de niveles. */}
      {lista && seccion === "logros" && logrosCompletos}
      {seccion === "progreso" && progresoPropio}
      {lista && seccion === "logros" && !logrosCompletos && (
        <>
          <div className="tarjeta nivel-propio"><NivelGeneral niveles={niveles} perfil={perfil} /></div>
          <section>
            <h3 className="perfil-subtitulo">Comidas favoritas</h3>
            {favoritas.length ? (
              <ol className="perfil-favoritas">
                {favoritas.map((f, i) => (
                  <li key={f.nombre}>
                    <span className="ranking-lugar">{i + 1}</span>
                    <strong>{f.nombre}</strong>
                    <small>{f.veces} {f.veces === 1 ? "vez" : "veces"}</small>
                  </li>
                ))}
              </ol>
            ) : <p className="nota">Todavía no repitió ninguna comida.</p>}
          </section>
          <section>
            <h3 className="perfil-subtitulo">Logros</h3>
            {logros.length ? (
              <ul className="medallas">
                {logros.map(({ logro, nivel, cantidad }) => <TarjetaLogro key={logro.codigo} logro={logro} nivel={nivel} cantidad={cantidad} onAbrir={setAbierto} />)}
              </ul>
            ) : <Vacio icono={Award} titulo="Todavía sin logros" />}
          </section>
        </>
      )}

      <DetalleLogro abierto={abierto} onCerrar={() => setAbierto(null)} />
      <AnimatePresence>
        {visor && (
          <Visor
            lista={visor.lista}
            inicio={visor.inicio}
            onCerrar={() => setVisor(null)}
            // Tus fotos se fijan (o se sueltan) desde la foto abierta.
            onFijar={sePuedeFijar ? (c) => alternarFijada((lista || []).find((x) => x.id === c.id) || c) : undefined}
            esFijada={(c) => Boolean((lista || []).find((x) => x.id === c.id)?.fijada_en)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

