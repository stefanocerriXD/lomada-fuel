// El resumen de la semana del bot en el chat, como podios: en cada categoría, el 2.º, el 1.º y el 3.º con su foto.
// El texto lo arma la base (SQL 075): título, "Entre todos: ...", y secciones con "1. Nombre, valor".
import { motion } from "motion/react";
import { CalendarCheck, Crown, Dumbbell, Flame, Star, Trophy } from "lucide-react";
import { useDatos } from "../lib/datos.jsx";
import { Avatar } from "./Base.jsx";

const sinEmojis = (texto) => texto.replace(/\p{Extended_Pictographic}️?\s*/gu, "");
const normal = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const PUESTO = /^([123])\. (.+?), (.+)$/;

const ICONOS = [
  [/puntuad|estrella/, Star],
  [/protein/, Dumbbell],
  [/comio|calori/, Flame],
  [/constancia/, CalendarCheck],
];
const iconoDe = (titulo) => ICONOS.find(([re]) => re.test(normal(titulo)))?.[1] || Trophy;

// Devuelve null si el texto no es un resumen con podios (los avisos viejos del bot se muestran como antes).
export function leerResumen(texto) {
  const lineas = sinEmojis(texto || "").split("\n").map((l) => l.trim());
  const titulo = lineas[0] || "";
  if (!/semana/i.test(titulo)) return null;
  const fechas = titulo.match(/\((\d{2}\/\d{2}) al (\d{2}\/\d{2})\)/);
  const grupo = lineas.find((l) => /^Entre todos/i.test(l)) || null;
  const secciones = [];
  let actual = null;
  for (const l of lineas.slice(1)) {
    if (!l || l === grupo) { actual = null; continue; }
    const p = l.match(PUESTO);
    if (p) {
      if (!actual) continue;
      const [, puesto, nombre, valor] = p;
      const partes = valor.match(/^(.*?) \((.*)\)$/);
      actual.puestos.push({ puesto: Number(puesto), nombre, valor: partes ? partes[1] : valor, detalle: partes ? partes[2] : "" });
    } else if (!actual) {
      actual = { titulo: l, puestos: [], notas: [] };
      secciones.push(actual);
    } else {
      actual.notas.push(l);
    }
  }
  if (!secciones.some((s) => s.puestos.length)) return null;
  return { desde: fechas?.[1] || "", hasta: fechas?.[2] || "", grupo, secciones };
}

const ORDEN = [2, 1, 3];

export default function PodioSemana({ resumen, id }) {
  const { perfiles, usuario } = useDatos();
  const perfilDe = (nombre) => Object.values(perfiles).find((p) => normal(p.nombre) === normal(nombre)) || { nombre, emoji: nombre.slice(0, 1) };
  return (
    <motion.article id={id} className="podio-semana" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
      <header className="podio-cabeza">
        <span className="podio-trofeo" aria-hidden="true"><Trophy size={20} /></span>
        <span>
          <small>Bot del grupo</small>
          <strong>Podios de la semana</strong>
        </span>
        {resumen.desde && <span className="podio-fechas">{resumen.desde} al {resumen.hasta}</span>}
      </header>
      {resumen.grupo && <p className="podio-grupo">{resumen.grupo}</p>}
      {resumen.secciones.map((s) => {
        const Icono = iconoDe(s.titulo);
        const estrellas = Icono === Star;
        return (
          <section key={s.titulo} className="podio-seccion">
            <h4><Icono size={15} aria-hidden="true" /> {s.titulo}</h4>
            {s.puestos.length ? (
              <ol className="podio-escalones">
                {ORDEN.map((n) => s.puestos.find((p) => p.puesto === n)).filter(Boolean).map((p) => {
                  const perfil = perfilDe(p.nombre);
                  const yo = perfil.id === usuario.id;
                  return (
                    <li key={p.puesto} className={`podio-lugar lugar-${p.puesto}${yo ? " yo" : ""}`} aria-label={`${p.puesto}.º ${p.nombre}, ${p.valor}${p.detalle ? ` (${p.detalle})` : ""}`}>
                      {p.puesto === 1 && <Crown className="podio-corona" size={16} aria-hidden="true" />}
                      <Avatar perfil={perfil} tam={p.puesto === 1 ? 46 : 38} />
                      <strong className="podio-nombre">{yo ? "Vos" : p.nombre}</strong>
                      <span className="podio-valor">{estrellas && <Star size={12} fill="currentColor" aria-hidden="true" />}{p.valor}</span>
                      {p.detalle && <small className="podio-detalle">{p.detalle}</small>}
                      <span className="podio-escalon" aria-hidden="true">{p.puesto}</span>
                    </li>
                  );
                })}
              </ol>
            ) : null}
            {s.notas.map((n) => <p key={n} className="podio-nada">{n}</p>)}
          </section>
        );
      })}
    </motion.article>
  );
}
