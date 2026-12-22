// El PDF para la nutricionista. Se baja solo cuando se abre la pantalla de exportar.
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { cantidadDe, fechaLarga, lineasPeriodo, lineasPersona, nombreArchivo, notaMicros, textoDiferencia } from "./exportar.js";
import { MICROS, textoMicro } from "./micros.js";

const VERDE = [29, 107, 56];
const CLARO = [238, 243, 234];
const GRIS = [100, 100, 100];
const entero = (n) => Math.round(Number(n) || 0).toLocaleString("es-AR");
const decimal = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 1 });
// La letra del PDF solo trae caracteres latinos: los emojis de los títulos se sacan.
const limpio = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[^\n\x20-\xFF]/g, "").trim();
const aLaDerecha = (desde, hasta) => Object.fromEntries(Array.from({ length: hasta - desde + 1 }, (_, i) => [desde + i, { halign: "right" }]));

export function armarPDF(d, { cuerpo = true } = {}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const M = 14;
  let y = 18;

  const lugar = (mm) => {
    if (y + mm <= alto - 16) return;
    doc.addPage();
    y = 18;
  };
  const texto = (t, { tam = 10, negrita = false, color = [30, 30, 30], despues = 1.5 } = {}) => {
    const estilo = () => doc.setFont("helvetica", negrita ? "bold" : "normal").setFontSize(tam).setTextColor(...color);
    estilo();
    for (const linea of doc.splitTextToSize(limpio(t), ancho - M * 2)) {
      lugar(tam * 0.45);
      estilo();
      doc.text(linea, M, y);
      y += tam * 0.45;
    }
    y += despues;
  };
  const tabla = (opciones) => {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, top: 16, bottom: 16 },
      theme: "grid",
      rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 1.6, lineColor: [215, 222, 210], lineWidth: 0.15, textColor: [30, 30, 30] },
      headStyles: { fillColor: VERDE, textColor: 255, fontStyle: "bold" },
      ...opciones,
    });
    y = doc.lastAutoTable.finalY + 7;
  };

  texto("Registro de comidas", { tam: 18, negrita: true, color: VERDE, despues: 1 });
  texto([d.nombre, d.titulo].filter(Boolean).join(" · "), { tam: 12, negrita: true, despues: 2 });
  lineasPersona(d, cuerpo).forEach((l) => texto(l, { despues: 0.8 }));
  lineasPeriodo(d).forEach((l) => texto(limpio(l), { despues: 0.8 }));
  y += 4;

  const p = d.promedio;
  const kcalMacros = p.p * 4 + p.c * 4 + p.g * 9 || 1;
  const parte = (g, x) => `${Math.round((g * x * 100) / kcalMacros)}%`;
  texto(d.tipo === "dia" ? "Total del día" : `Promedio por día (${d.diasConDatos} ${d.diasConDatos === 1 ? "día" : "días"} con comidas)`, { tam: 12, negrita: true });
  tabla({
    head: [["", "Calorías", "Proteínas", "Carbohidratos", "Grasas"].map((t, n) => ({ content: t, styles: { halign: n ? "right" : "left" } }))],
    body: [
      ["Comido", `${entero(p.kcal)} kcal`, `${entero(p.p)} g`, `${entero(p.c)} g`, `${entero(p.g)} g`],
      ["Parte de las calorías", "", parte(p.p, 4), parte(p.c, 4), parte(p.g, 9)],
      ...(d.meta.kcal ? [["Meta", `${entero(d.meta.kcal)} kcal`, ...["p", "c", "g"].map((k) => (d.meta[k] != null ? `${entero(d.meta[k])} g` : "-"))]] : []),
    ],
    columnStyles: aLaDerecha(1, 4),
  });

  if (d.microsPromedio) {
    lugar(40);
    texto(d.tipo === "dia" ? "Micronutrientes del día" : "Micronutrientes, promedio por día", { tam: 12, negrita: true });
    tabla({
      head: [["Nutriente", "Consumo", "Referencia", "De la referencia", "Dato para"].map((t, n) => ({ content: t, styles: { halign: n ? "right" : "left" } }))],
      body: MICROS.filter((m) => d.microsPromedio[m.id] != null).map((m) => {
        const v = d.microsPromedio[m.id];
        // Si el dato falta en parte de lo comido, el total es parcial: no se compara con la referencia como si fuera completo.
        const cobertura = d.coberturaMicros?.[m.id];
        const parcial = cobertura != null && cobertura < 0.8;
        return [
          m.nombre,
          `${textoMicro(v, m.unidad)}${parcial ? " (parcial)" : ""}`,
          m.ref ? `${m.tope ? "hasta" : "al menos"} ${textoMicro(m.ref, m.unidad)}` : "-",
          m.ref && !parcial ? `${Math.round((v * 100) / m.ref)}%` : "-",
          cobertura != null ? `${Math.round(cobertura * 100)}% de las kcal` : "-",
        ].map(limpio);
      }),
      columnStyles: aLaDerecha(1, 4),
    });
    y -= 2;
    texto(`${notaMicros(d)} Referencia general para adultos.`, { tam: 8, color: GRIS, despues: 6 });
  }

  if (d.dias.length > 1) {
    lugar(30);
    const conAgua = d.dias.some((x) => x.agua);
    const conAlcohol = d.dias.some((x) => x.alcohol > 0);
    const conPeso = cuerpo && d.dias.some((x) => x.peso);
    const titulos = ["Día", "kcal", "P (g)", "C (g)", "G (g)", ...(conAgua ? ["Agua (l)"] : []), ...(conAlcohol ? ["Alcohol (g)"] : []), ...(conPeso ? ["Peso (kg)"] : [])];
    texto("Día por día", { tam: 12, negrita: true });
    tabla({
      head: [titulos.map((t, n) => ({ content: t, styles: { halign: n ? "right" : "left" } }))],
      body: d.dias.map((x) => [
        limpio(fechaLarga(x.fecha).replace(/ de \d{4}$/, "")),
        entero(x.total.kcal), entero(x.total.p), entero(x.total.c), entero(x.total.g),
        ...(conAgua ? [x.agua ? decimal(x.agua / 1000) : "-"] : []),
        ...(conAlcohol ? [x.alcohol > 0 ? decimal(x.alcohol) : "-"] : []),
        ...(conPeso ? [x.peso ? decimal(x.peso) : "-"] : []),
      ]),
      columnStyles: aLaDerecha(1, 7),
    });
  }

  lugar(40);
  texto("Detalle de las comidas", { tam: 14, negrita: true, color: VERDE, despues: 3 });
  for (const dia of d.dias) {
    const filas = [];
    for (const c of dia.comidas) {
      const titulo = { fontStyle: "bold", fillColor: CLARO };
      filas.push([
        { content: limpio(`${c.tipo}${c.nombre ? `: ${c.nombre}` : ""}`), colSpan: 2, styles: titulo },
        ...[c.kcal, c.p, c.c, c.g].map((v) => ({ content: entero(v), styles: { ...titulo, halign: "right" } })),
      ]);
      for (const a of c.alimentos) {
        const detalle = [a.marca, a.ingredientes.join(", ")].filter(Boolean).join(": ");
        const marcas = [a.estimado && "estimado", a.alcoholG > 0 && `alcohol ${decimal(a.alcoholG)} g`].filter(Boolean).join(", ");
        filas.push([limpio(`${a.nombre}${detalle ? ` (${detalle})` : ""}${marcas ? ` [${marcas}]` : ""}`), limpio(cantidadDe(a)), entero(a.kcal), entero(a.p), entero(a.c), entero(a.g)]);
        if (a.revisar.length) filas.push([{ content: limpio(`Revisar: ${a.revisar.join("; ")}`), colSpan: 6, styles: { fontSize: 7, textColor: [176, 70, 30] } }]);
      }
      const micros = MICROS.filter((m) => c.micros[m.id] != null).map((m) => `${m.nombre} ${textoMicro(c.micros[m.id], m.unidad)}`);
      if (micros.length) filas.push([{ content: limpio(micros.join(" · ")), colSpan: 6, styles: { fontSize: 7, textColor: GRIS } }]);
    }
    lugar(28);
    const notas = [dia.conTotalAparte && `El total del día incluye el de ${dia.conTotalAparte}.`, dia.diferencia && textoDiferencia(dia.diferencia)].filter(Boolean);
    texto(`${fechaLarga(dia.fecha)}: ${entero(dia.total.kcal)} kcal`, { tam: 11, negrita: true, despues: notas.length ? 0.5 : 1.5 });
    notas.forEach((n) => texto(limpio(n), { tam: 8, color: GRIS }));
    if (!filas.length) { y += 3; continue; }
    const numero = (cellWidth) => ({ halign: "right", cellWidth });
    tabla({
      head: [["Alimento", "Cantidad", ...["kcal", "P", "C", "G"].map((t) => ({ content: t, styles: { halign: "right" } }))]],
      body: filas,
      columnStyles: { 1: { cellWidth: 42 }, 2: numero(15), 3: numero(12), 4: numero(12), 5: numero(12) },
    });
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i).setFont("helvetica", "normal").setFontSize(8).setTextColor(130, 130, 130);
    doc.text("Lomada Fuel", M, alto - 8);
    doc.text(`${i} de ${paginas}`, ancho - M, alto - 8, { align: "right" });
  }
  return new File([doc.output("blob")], nombreArchivo(d, "pdf"), { type: "application/pdf" });
}
