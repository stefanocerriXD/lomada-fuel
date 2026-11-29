// Las historias de un día (Resumen): por comida, cada foto es una historia; la comida sin foto, una tarjeta.
// Van por hora de carga. No entran las planeadas, las privadas, el resumen del día ni la fiesta.
// Las fotos de una misma comida (las extra y el postre) van seguidas y se saben de la misma comida.
// La comida grupal sale una sola vez, la de quien la subió, con quiénes más la comieron.
import { TIPOS } from "./macros.js";
import { puntuable } from "./estrellas.js";

const conAlimentos = (c) => (c.alimentos || []).some((a) => a.fuente !== "foto" && !/^(importado|foto)$/i.test(a.nombre || ""));

// La copia de una comida grupal (la que le queda al invitado): tiene grupo_comida apuntando a otra.
const esCopia = (c) => Boolean(c.grupo_comida) && c.grupo_comida !== c.id;

// Si alguien salió esa noche, un círculo más al final: Fiesta (sus fotos o, sin fotos, sus vasos).
export const FIESTA = { id: "fiesta", texto: "Fiesta" };

export function historiasDelDia(delDia, invitaciones = []) {
  const ids = new Set(delDia.map((c) => c.id));
  // Con quién más se comió cada comida: las copias aceptadas y los invitados que no dijeron que no.
  const conQuien = (comida) => {
    const raiz = esCopia(comida) ? comida.grupo_comida : comida.id;
    const quienes = [
      ...delDia.filter((c) => c.id !== comida.id && (c.grupo_comida === raiz || c.id === raiz)).map((c) => c.usuario_id),
      ...invitaciones.filter((i) => i.comida_id === raiz && i.estado !== "rechazada").map((i) => i.para_usuario),
    ];
    return [...new Set(quienes)].filter((u) => u && u !== comida.usuario_id);
  };

  const grupos = TIPOS.map((tipo) => {
    const lista = delDia
      .filter((c) => c.tipo === tipo.id && puntuable(c) && (c.foto_path || c.postre_foto || Number(c.calorias) > 0 || conAlimentos(c)))
      // Si está la de quien la subió, la copia no se repite.
      .filter((c) => !(esCopia(c) && ids.has(c.grupo_comida)))
      .sort((a, b) => (a.creado_en < b.creado_en ? -1 : a.creado_en > b.creado_en ? 1 : 0));
    const items = lista.flatMap((comida) => {
      const fotos = [comida.foto_path, ...(comida.fotos_extra || [])].filter(Boolean);
      const rutas = [...fotos, comida.postre_foto].filter(Boolean);
      const con = conQuien(comida);
      return (rutas.length ? rutas : [null]).map((ruta, n) => ({
        clave: `${comida.id}:${n}`,
        comida,
        ruta,
        postre: Boolean(ruta) && ruta === comida.postre_foto,
        // Qué foto es dentro de su comida (sin contar el postre): "Foto 2 de 3".
        numero: n + 1,
        fotos: fotos.length,
        primera: n === 0,
        con,
      }));
    });
    const personas = new Set(lista.flatMap((c) => [c.usuario_id, ...conQuien(c)]));
    return { tipo, items, personas: personas.size };
  });

  const noches = delDia
    .filter((c) => c.tipo === "fiesta" && !c.privada && (c.foto_path || (c.alimentos || []).length))
    .sort((a, b) => (a.creado_en < b.creado_en ? -1 : a.creado_en > b.creado_en ? 1 : 0));
  if (noches.length) {
    const items = noches.flatMap((comida) => {
      const fotos = [comida.foto_path, ...(comida.fotos_extra || [])].filter(Boolean);
      const con = [...new Set(comida.salida_con || [])].filter((u) => u && u !== comida.usuario_id);
      return (fotos.length ? fotos : [null]).map((ruta, n) => ({ clave: `${comida.id}:${n}`, comida, ruta, postre: false, numero: n + 1, fotos: fotos.length, primera: n === 0, con }));
    });
    grupos.push({ tipo: FIESTA, items, personas: new Set(noches.map((c) => c.usuario_id)).size, fiesta: true });
  }
  return grupos;
}
