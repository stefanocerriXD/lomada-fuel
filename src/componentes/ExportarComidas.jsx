import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, FileSpreadsheet, FileText, Sparkles } from "lucide-react";
import { ia } from "../lib/api.js";
import { compartir } from "../lib/compartirArchivo.js";
import { calcularPlan } from "../lib/cuerpo.js";
import { useDatos, VENTANA_DIAS } from "../lib/datos.jsx";
import { comoCSV, comoTexto, juntar, mover, nombreArchivo, notaMicros, rango } from "../lib/exportar.js";
import { fechaLocal, haceDias } from "../lib/fechas.js";
import { buscarMicros, faltanMicros, leerMicros, MICROS, textoMicro } from "../lib/micros.js";
import { Hoja, vibrar } from "./Base.jsx";

const PERIODOS = [["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]];
const redondo = (n) => Math.round(n).toLocaleString("es-AR");

// Tus comidas de un día, una semana o un mes para la nutricionista (PDF), Excel o ChatGPT (texto).
export default function ExportarComidas({ abierta, fecha, onCerrar, avisar }) {
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Exportar comidas" ancha>
      {abierta && <Contenido inicial={fecha} avisar={avisar} />}
    </Hoja>
  );
}

function Contenido({ inicial, avisar }) {
  const { usuario, yo, comidas, comidasLogros, aguaLogros, extras, pesos, salud, whoop } = useDatos();
  const hoy = fechaLocal();
  const [tipo, setTipo] = useState("semana");
  const [fecha, setFecha] = useState(inicial && inicial <= hoy ? inicial : hoy);
  const [cuerpo, setCuerpo] = useState(true);
  const [tabla, setTabla] = useState(leerMicros);
  const [avance, setAvance] = useState(null); // { hechos, total } mientras calcula
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    // El generador de PDF se trae ahora: en iPhone el menú de compartir tiene que abrirse enseguida del toque.
    import("../lib/exportarPdf.js").catch(() => {});
    return () => { vivo.current = false; };
  }, []);

  const plan = useMemo(() => (salud ? calcularPlan(salud) : null), [salud]);
  const datos = useMemo(
    () => juntar({ tipo, fecha, usuarioId: usuario.id, comidas: comidasLogros || comidas, agua: aguaLogros.length ? aguaLogros : extras.agua, pesos, whoop: whoop.dias, perfil: yo, plan, salud, tabla }),
    [tipo, fecha, usuario.id, comidasLogros, comidas, aguaLogros, extras.agua, pesos, whoop.dias, yo, plan, salud, tabla],
  );
  const faltan = useMemo(() => faltanMicros(datos.alimentos, tabla), [datos.alimentos, tabla]);
  // Más atrás de lo que siempre está cargado, hace falta la historia completa (se carga sola al abrir la app).
  const incompleto = !comidasLogros && datos.desde < haceDias(VENTANA_DIAS);
  const ultimo = rango(tipo, fecha).hasta >= hoy;

  async function calcularMicros() {
    const total = faltan.length;
    setError("");
    setAvance({ hechos: 0, total });
    try {
      await buscarMicros(faltan, (nueva, hechos) => {
        if (!vivo.current) return;
        setTabla(nueva);
        setAvance({ hechos, total });
      });
      vibrar(12);
    } catch (err) {
      if (vivo.current) setError(err.message);
    } finally {
      if (vivo.current) setAvance(null);
    }
  }

  async function mandar(armar) {
    setOcupado(true);
    setError("");
    try {
      await compartir(await armar());
    } catch {
      if (vivo.current) setError("No pudimos armar el archivo. Probá de nuevo.");
    } finally {
      if (vivo.current) setOcupado(false);
    }
  }
  const pdf = () => mandar(async () => (await import("../lib/exportarPdf.js")).armarPDF(datos, { cuerpo }));
  const csv = () => mandar(async () => new File([comoCSV(datos)], nombreArchivo(datos, "csv"), { type: "text/csv" }));
  async function copiar() {
    const texto = comoTexto(datos, { cuerpo });
    try {
      await navigator.clipboard.writeText(texto);
      vibrar(10);
      avisar("Copiado: pegalo en ChatGPT o en un mensaje");
    } catch {
      mandar(async () => new File([texto], nombreArchivo(datos, "txt"), { type: "text/plain" }));
    }
  }

  const trabado = ocupado || avance !== null;
  return (
    <div className="carga exportar-comidas">
      <div className="armar-modos tres" role="group" aria-label="Período">
        {PERIODOS.map(([id, t]) => (
          <button key={id} type="button" className={tipo === id ? "activo" : ""} aria-pressed={tipo === id} onClick={() => setTipo(id)} disabled={trabado}>{t}</button>
        ))}
      </div>
      <div className="exportar-fecha">
        <button type="button" className="boton-icono" onClick={() => setFecha(mover(tipo, fecha, -1))} disabled={trabado} aria-label="Período anterior"><ChevronLeft size={20} /></button>
        <strong aria-live="polite">{datos.titulo}</strong>
        <button type="button" className="boton-icono" onClick={() => setFecha(mover(tipo, fecha, 1))} disabled={ultimo || trabado} aria-label="Período siguiente"><ChevronRight size={20} /></button>
      </div>

      {incompleto && <p className="nota">Todavía se está cargando tu historia: puede faltar lo más viejo.</p>}
      {!datos.dias.length ? (
        <p className="nota">No hay comidas cargadas en este período.</p>
      ) : (
        <>
          <div className="resumen-receta">
            <p><strong>{redondo(datos.promedio.kcal)} kcal</strong>{tipo === "dia" ? "" : " por día"} · P {redondo(datos.promedio.p)} · C {redondo(datos.promedio.c)} · G {redondo(datos.promedio.g)}</p>
            <p>{datos.diasConDatos} {datos.diasConDatos === 1 ? "día" : "días"} · {datos.dias.reduce((t, d) => t + d.comidas.length, 0)} comidas</p>
          </div>

          <h3 className="titulo-lista">Micronutrientes{tipo === "dia" ? "" : " por día"}</h3>
          {faltan.length > 0 && !ia.apagada && (
            <>
              <button type="button" className="boton boton-secundario" onClick={calcularMicros} disabled={trabado}>
                <Sparkles size={17} /> {avance ? `Calculando… ${avance.hechos} de ${avance.total}` : `Calcular con IA (${faltan.length} ${faltan.length === 1 ? "alimento" : "alimentos"})`}
              </button>
              <p className="nota">Cada alimento se calcula una sola vez. Si no, el archivo sale solo con lo que ya se sabe.</p>
            </>
          )}
          {datos.microsPromedio && (
            <>
              <ul className="lista-micros">
                {MICROS.filter((m) => datos.microsPromedio[m.id] != null).map((m) => {
                  const v = datos.microsPromedio[m.id];
                  return (
                    <li key={m.id}>
                      <span>{m.nombre}</span>
                      <strong>{textoMicro(v, m.unidad)}</strong>
                      <small>{m.ref ? `${Math.round((v * 100) / m.ref)}% ${m.tope ? "del tope" : "de la referencia"}` : ""}</small>
                    </li>
                  );
                })}
              </ul>
              <p className="nota">{notaMicros(datos)}</p>
            </>
          )}

          {salud && (
            <label className="interruptor">
              <input type="checkbox" checked={cuerpo} onChange={(e) => setCuerpo(e.target.checked)} />
              <span>Incluir peso, objetivo y descanso</span>
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="boton boton-grande" disabled={trabado} onClick={pdf}><FileText size={18} /> PDF para la nutricionista</button>
          <div className="exportar-otros">
            <button type="button" className="boton boton-secundario" disabled={trabado} onClick={copiar}><Copy size={17} /> Copiar para ChatGPT</button>
            <button type="button" className="boton boton-secundario" disabled={trabado} onClick={csv}><FileSpreadsheet size={17} /> Excel (CSV)</button>
          </div>
        </>
      )}
    </div>
  );
}
