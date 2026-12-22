import { useMemo, useState } from "react";
import { AlertTriangle, Check, Download, RotateCcw, Wrench } from "lucide-react";
import { useDatos } from "../lib/datos.jsx";
import { supabase } from "../lib/supabase.js";
import { fechaLocal } from "../lib/fechas.js";
import { compartir } from "../lib/compartirArchivo.js";
import { auditar, corregirComida, estaVisto, guardarRespaldo, impactoDe, informeCSV, leerRespaldos, leerVistos, marcarVisto, quitarRespaldo } from "../lib/revisionAlimentos.js";

const numero = (n, d = 1) => (Number(n) || 0).toLocaleString("es-AR", { maximumFractionDigits: d });
const conSigno = (n) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${numero(Math.abs(n), 0)}`;
const VISIBLES = 25;

// Ajustes > Revisar mis alimentos. Las anomalías se avisan; los datos se cambian solo si lo aprobás, con respaldo.
export default function RevisarAlimentos({ avisar }) {
  const { usuario, comidas, comidasLogros, recargarHistoria } = useDatos();
  const todas = comidasLogros || null;
  const [vistos, setVistos] = useState(() => leerVistos(usuario.id));
  const [respaldos, setRespaldos] = useState(() => leerRespaldos(usuario.id));
  const [abierto, setAbierto] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [mostrar, setMostrar] = useState(VISIBLES);
  const hoy = fechaLocal();

  const grupos = useMemo(() => (todas ? auditar(todas, usuario.id) : []), [todas, usuario.id]);
  const pendientes = useMemo(() => grupos.filter((g) => !estaVisto(vistos, g)), [grupos, vistos]);
  const porId = useMemo(() => new Map((todas || comidas || []).map((c) => [c.id, c])), [todas, comidas]);
  const totalAlimentos = useMemo(() => {
    const claves = new Set();
    for (const c of todas || []) if (c.usuario_id === usuario.id) for (const a of c.alimentos || []) if (a?.nombre && a.fuente !== "foto") claves.add(`${a.nombre}|${a.marca || ""}`.toLowerCase());
    return claves.size;
  }, [todas, usuario.id]);

  if (!todas) {
    return (
      <section className="tarjeta ajuste">
        <h2>Revisar mis alimentos</h2>
        <p className="ajuste-texto">Cargando toda tu historia de comidas…</p>
      </section>
    );
  }

  async function bajarInforme() {
    const archivo = new File([informeCSV(grupos, porId, hoy)], `revision-alimentos-${hoy}.csv`, { type: "text/csv" });
    await compartir(archivo);
  }

  async function bajarCopia(g) {
    const ids = [...new Set(g.afectados.map((r) => r.comidaId))];
    const filas = ids.map((id) => porId.get(id)).filter(Boolean);
    const archivo = new File([JSON.stringify({ alimento: g.nombre, fecha: new Date().toISOString(), comidas: filas }, null, 1)], `respaldo-${hoy}.json`, { type: "application/json" });
    await compartir(archivo);
  }

  async function corregir(g) {
    setTrabajando(true);
    try {
      const porComida = new Map();
      for (const r of g.afectados) porComida.set(r.comidaId, [...(porComida.get(r.comidaId) || []), r.indice]);
      const cambios = [];
      for (const [id, indices] of porComida) {
        const comida = porId.get(id);
        const nueva = comida && corregirComida(comida, indices, g.propuesta, hoy);
        if (nueva) cambios.push({ comida, nueva });
      }
      if (!cambios.length) {
        avisar?.("No había nada para corregir");
        return;
      }
      // Primero el respaldo (las comidas tal como estaban); sin respaldo no se toca nada.
      const copia = cambios.map(({ comida }) => ({ id: comida.id, fecha: comida.fecha, alimentos: comida.alimentos, calorias: comida.calorias, proteinas: comida.proteinas, carbohidratos: comida.carbohidratos, grasas: comida.grasas }));
      if (!guardarRespaldo(usuario.id, g.nombre, copia)) throw new Error("No hay lugar en el celu para guardar el respaldo. No se cambió nada.");
      setRespaldos(leerRespaldos(usuario.id));
      let hechas = 0;
      for (const { comida, nueva } of cambios) {
        const { error } = await supabase.from("comidas").update(nueva).eq("id", comida.id).eq("usuario_id", usuario.id);
        if (error) throw new Error(hechas ? `Se corrigieron ${hechas} de ${cambios.length} comidas. Podés deshacer.` : "No se pudo guardar. No se cambió nada.");
        hechas += 1;
      }
      await recargarHistoria();
      setAbierto(null);
      avisar?.(`${g.nombre}: ${hechas} ${hechas === 1 ? "comida corregida" : "comidas corregidas"}`);
    } catch (err) {
      avisar?.(err.message);
    } finally {
      setTrabajando(false);
    }
  }

  async function deshacer(respaldo) {
    setTrabajando(true);
    try {
      for (const c of respaldo.comidas) {
        const { id, fecha: _f, ...campos } = c; // eslint-disable-line no-unused-vars
        const { error } = await supabase.from("comidas").update(campos).eq("id", id).eq("usuario_id", usuario.id);
        if (error) throw new Error("No se pudo deshacer. Probá de nuevo.");
      }
      quitarRespaldo(usuario.id, respaldo.fecha);
      setRespaldos(leerRespaldos(usuario.id));
      await recargarHistoria();
      avisar?.(`${respaldo.nombre}: quedó como estaba`);
    } catch (err) {
      avisar?.(err.message);
    } finally {
      setTrabajando(false);
    }
  }

  function estaBien(g) {
    marcarVisto(usuario.id, g);
    setVistos(leerVistos(usuario.id));
  }

  return (
    <section className="tarjeta ajuste revision">
      <h2>Revisar mis alimentos</h2>
      <p className="ajuste-texto">
        Revisé {totalAlimentos} {totalAlimentos === 1 ? "alimento" : "alimentos"} de todas tus comidas. {pendientes.length
          ? `${pendientes.length} ${pendientes.length === 1 ? "tiene valores" : "tienen valores"} que no cierran: primero los que más usás.`
          : "No encontré nada raro."}
      </p>
      <p className="nota">Solo se avisa: nada cambia hasta que lo apruebes, y antes de cambiar se guarda un respaldo para deshacer.</p>
      <div className="revision-acciones">
        <button type="button" className="boton boton-secundario" onClick={bajarInforme} disabled={!grupos.length}><Download size={17} /> Bajar informe (Excel)</button>
      </div>

      {respaldos.length > 0 && (
        <div className="revision-deshacer">
          {respaldos.slice(0, 3).map((r) => (
            <button key={r.fecha} type="button" className="boton-chico" onClick={() => deshacer(r)} disabled={trabajando}>
              <RotateCcw size={15} /> Deshacer {r.nombre} ({r.comidas.length} {r.comidas.length === 1 ? "comida" : "comidas"})
            </button>
          ))}
        </div>
      )}

      <ul className="revision-lista">
        {pendientes.slice(0, mostrar).map((g) => {
          const p = g.propuesta;
          const abiertoEste = abierto === g.clave;
          const imp = abiertoEste && p ? impactoDe(g, porId, hoy) : null;
          const actual = g.valores[0];
          return (
            <li key={g.clave} className={g.graves ? "revision-item grave" : "revision-item"}>
              <button type="button" className="revision-cabeza" onClick={() => setAbierto(abiertoEste ? null : g.clave)} aria-expanded={abiertoEste}>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  <strong>{g.nombre}{g.marca ? ` (${g.marca})` : ""}</strong>
                  <small>{g.afectados.length} de {g.usos} {g.usos === 1 ? "registro" : "registros"} · {g.origen}</small>
                </span>
              </button>
              {abiertoEste && (
                <div className="revision-detalle">
                  <ul className="revision-problemas">
                    {g.problemas.map((x) => <li key={x.id} className={x.grave ? "grave" : ""}>{x.texto}</li>)}
                  </ul>
                  <p className="revision-valores">
                    Ahora, cada {actual.base}: {numero(actual.kcal, 0)} kcal · P {numero(actual.p)} · C {numero(actual.c)} · G {numero(actual.g)}
                    {g.valores.length > 1 ? ` (y ${g.valores.length - 1} ${g.valores.length === 2 ? "versión distinta" : "versiones distintas"})` : ""}
                  </p>
                  {p ? (
                    <>
                      <p className="revision-valores">
                        Referencia: {p.nombre}{p.estado ? ` (${p.estado})` : ""}, cada 100 g: {numero(p.por100.kcal, 0)} kcal · P {numero(p.por100.p)} · C {numero(p.por100.c)} · G {numero(p.por100.g)}. Confianza {p.confianza}.
                      </p>
                      {imp?.registros > 0 && (
                        <p className="nota">
                          Corrige {imp.registros} {imp.registros === 1 ? "registro" : "registros"}: {conSigno(imp.kcal)} kcal · P {conSigno(imp.p)} g · C {conSigno(imp.c)} g · G {conSigno(imp.g)} g en total. Se mantiene el peso que comiste{g.afectados.some((r) => r.base === "porción") ? " (si no tenía peso, se calcula con sus calorías)" : ""}.
                        </p>
                      )}
                      <div className="revision-botones">
                        <button type="button" className="boton" onClick={() => corregir(g)} disabled={trabajando || !imp?.registros}><Wrench size={16} /> Usar la referencia</button>
                        <button type="button" className="boton-chico" onClick={() => bajarCopia(g)}><Download size={15} /> Bajar copia antes</button>
                        <button type="button" className="boton-chico" onClick={() => estaBien(g)}><Check size={15} /> Está bien así</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="nota">No hay una referencia segura para este alimento: revisalo con la etiqueta y corregilo desde la comida.</p>
                      <div className="revision-botones">
                        <button type="button" className="boton-chico" onClick={() => estaBien(g)}><Check size={15} /> Está bien así</button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {pendientes.length > mostrar && <button type="button" className="boton-chico" onClick={() => setMostrar((n) => n + VISIBLES)}>Ver más ({pendientes.length - mostrar})</button>}
    </section>
  );
}
