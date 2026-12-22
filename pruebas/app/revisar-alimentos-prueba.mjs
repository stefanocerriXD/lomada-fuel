// Auditoría nutricional: controles físicos, escalado de porciones, alcohol, exportado (agua, días, cobertura)
// y Ajustes > Revisar mis alimentos (corregir con respaldo y deshacer).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); window.__alimentosMal = true; navigator.canShare = () => false; });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(3000);

// ---------- Lógica (sin pantalla) ----------
const r = await p.evaluate(async () => {
  const { problemasDe, revisar } = await import("/src/lib/validarAlimento.js");
  const { macrosDeItem, sumarItems } = await import("/src/lib/macros.js");
  const { prepararItem, conCantidad } = await import("/src/lib/unidades.js");
  const { buscarTragos } = await import("/src/data/tragos.js");
  const { alimentosTipicos } = await import("/src/data/alimentos-ar.js");
  const { auditar, corregirComida } = await import("/src/lib/revisionAlimentos.js");
  const { juntar, alcoholDe, comoTexto } = await import("/src/lib/exportar.js");
  const { haceDias } = await import("/src/lib/fechas.js");
  const ids = (a) => problemasDe(a).map((x) => x.id);

  // Casos del análisis.
  const casos = {
    cuadril: ids({ nombre: "Cuadril (Carne Vacuna)", gramos: 210, kcal: 275, p: 8.3, c: 0, g: 6.1 }),
    verduras: ids({ nombre: "Verduras Mixtas - V", gramos: 290, kcal: 81, p: 0, c: 2.9, g: 5.9 }),
    cacao: ids({ nombre: "Cacao amargo", marca: "Mayana", gramos: 5, kcal: 18, p: 1.8, c: 3.8, g: 0.3 }),
    figacitas: ids({ nombre: "Figacitas", marca: "Il Sole", por100: { kcal: 150, p: 3, c: 20, g: 6 }, gramos: 300 }),
    papa: ids({ nombre: "Papa hervida sin cáscara", por100: { kcal: 70, p: 0.4, c: 15.8, g: 0.1 }, gramos: 200 }),
    pan: ids({ nombre: "Pan flauta", por100: { kcal: 200, p: 6, c: 22.3, g: 12 }, gramos: 80 }),
    ojo: ids({ nombre: "Ojo de bife", por100: { kcal: 250, p: 24, c: 0, g: 13.3 }, gramos: 250 }),
    papines: ids({ nombre: "Papines", marca: "Coto", kcal: 120, p: 0, c: 0, g: 0 }),
    negativo: ids({ nombre: "Algo", por100: { kcal: 100, p: -2, c: 20, g: 2 }, gramos: 100 }),
    mas100: ids({ nombre: "Algo", por100: { kcal: 400, p: 120, c: 0, g: 0 }, gramos: 100 }),
    arandanos: revisar({ nombre: "Arándanos", por100: { kcal: 33, p: 0.4, c: 8, g: 0.2 }, gramos: 100 }).problemas.map((x) => x.id),
    pollo: ids({ nombre: "Pechuga de pollo", por100: { kcal: 165, p: 31, c: 0, g: 3.6 }, gramos: 150 }),
    lista: alimentosTipicos().filter((a) => problemasDe({ ...a, gramos: 100 }).length).map((a) => a.nombre),
  };

  // 100 g, 2 porciones de 50 g y 1 porción de 100 g: mismo resultado.
  const base = { nombre: "Arroz blanco", fuente: "tipico", por100: { kcal: 130, p: 2.7, c: 28, g: 0.3 } };
  const enGramos = macrosDeItem(prepararItem({ ...base, gramos: 100 }));
  const dosDe50 = macrosDeItem(conCantidad(prepararItem({ ...base, unidad: { nombre: "porción", g: 50 }, cantidad: 1 }), 2));
  const unaDe100 = macrosDeItem(prepararItem({ ...base, unidad: { nombre: "porción", g: 100 }, cantidad: 1 }));
  // Escalar no cambia la composición: el doble de cantidad, el doble de todo.
  const doble = macrosDeItem(prepararItem({ ...base, gramos: 200 }));
  const receta = sumarItems([prepararItem({ ...base, gramos: 150 }), prepararItem({ nombre: "Pollo", por100: { kcal: 165, p: 31, c: 0, g: 3.6 }, gramos: 120 })]);

  // Alcohol: ml × graduación × 0,789; 7 kcal por gramo.
  const jagger = buscarTragos("jagger con speed")[0];
  const jager = buscarTragos("jagermeister").find((t) => t.nombre === "Jägermeister");
  const alcoholVaso = alcoholDe({ nombre: "Jagger con speed", gramos: 250, por100: jagger.por100 });
  const gin = alcoholDe({ nombre: "Gin", alcohol: 18.9 });

  // Revisión: agrupa, cuenta registros y corrige moviendo solo la diferencia.
  const yo = "yo";
  const papa = (gramos) => ({ nombre: "Papa hervida sin cáscara", fuente: "importado", gramos, por100: { kcal: 70, p: 0.4, c: 15.8, g: 0.1 } });
  const comidas = [
    { id: "a", usuario_id: yo, tipo: "almuerzo", fecha: "2026-12-07", calorias: 500, proteinas: 30, carbohidratos: 50, grasas: 10, alimentos: [papa(200), { nombre: "Pollo a la plancha", fuente: "tipico", gramos: 150, por100: { kcal: 165, p: 31, c: 0, g: 3.6 } }] },
    { id: "b", usuario_id: yo, tipo: "cena", fecha: "2026-12-08", calorias: 70, proteinas: 0.4, carbohidratos: 15.8, grasas: 0.1, alimentos: [papa(100)] },
    { id: "c", usuario_id: yo, tipo: "merienda", fecha: "2026-12-08", calorias: 90, proteinas: 1, carbohidratos: 20, grasas: 0, alimentos: [{ nombre: "Arándanos", fuente: "usda", gramos: 100, por100: { kcal: 57, p: 0.7, c: 14.5, g: 0.3 } }, { nombre: "Arándanos", fuente: "importado", gramos: 100, por100: { kcal: 33, p: 0.4, c: 8, g: 0.2 } }] },
    { id: "d", usuario_id: "otro", tipo: "cena", fecha: "2026-12-08", calorias: 70, alimentos: [papa(100)] },
  ];
  const grupos = auditar(comidas, yo);
  const gPapa = grupos.find((g) => /papa/i.test(g.nombre));
  const gArandanos = grupos.find((g) => /ar.ndanos/i.test(g.nombre));
  const corregida = corregirComida(comidas[0], [0], gPapa.propuesta, "2026-12-22");

  // Exportado de una semana: días sin registro, agua cargada y repartida, alcohol y cobertura de cada nutriente.
  const hoy = haceDias(0);
  const ayer = haceDias(1);
  const semana = juntar({
    tipo: "semana",
    fecha: hoy,
    usuarioId: yo,
    comidas: [
      { id: "x1", usuario_id: yo, tipo: "almuerzo", fecha: hoy, calorias: 400, proteinas: 30, carbohidratos: 40, grasas: 10, alimentos: [{ nombre: "Pollo", gramos: 200, por100: { kcal: 165, p: 31, c: 0, g: 3.6 } }, { nombre: "Coca común", gramos: 200, por100: { kcal: 42, p: 0, c: 10.6, g: 0 } }] },
      { id: "x2", usuario_id: yo, tipo: "fiesta", fecha: ayer, calorias: 207, proteinas: 0, carbohidratos: 27, grasas: 0, alimentos: [{ nombre: "Jagger con speed", ml: 250, kcal: 207, p: 0, c: 27, g: 0, alcohol: 13.8 }] },
    ],
    agua: [{ usuario_id: yo, fecha: hoy, ml: 2000 }],
    tabla: { pollo: { fibra: 0, hierro: 1 } },
  });
  return {
    casos, enGramos, dosDe50, unaDe100, doble, receta,
    jagger: { nombre: jagger.nombre, ml: jagger.ml, ...jagger.por100 }, jager: jager.por100, alcoholVaso, gin,
    grupos: grupos.map((g) => ({ nombre: g.nombre, usos: g.usos, afectados: g.afectados.length, problemas: g.problemas.map((x) => x.id), propuesta: g.propuesta?.nombre, confianza: g.propuesta?.confianza })),
    gPapa: { afectados: gPapa.afectados.length }, gArandanos: gArandanos && { afectados: gArandanos.afectados.map((x) => x.kcal) },
    corregida,
    semana: { diasPeriodo: semana.diasPeriodo, sin: semana.diasSinComidas.length, agua: semana.agua, alcohol: semana.alcohol, cobertura: semana.coberturaMicros, texto: comoTexto(semana) },
  };
});

const c = r.casos;
assert.ok(c.cuadril.includes("atipico"), "cuadril con poca proteína");
assert.ok(c.cuadril.includes("atwater"), "cuadril: sus macros no explican las calorías");
assert.ok(c.verduras.includes("atipico"), "verduras casi sin carbos");
assert.ok(c.cacao.includes("peso"), "cacao: los macros pesan más que el alimento");
assert.ok(c.figacitas.includes("atipico"), "figacitas: una porción tomada como 100 g");
assert.ok(c.papa.includes("atipico"), "papa con 0,4 g de proteína");
assert.ok(c.pan.includes("atipico"), "pan flauta con 12 g de grasa y 22 de carbos");
assert.ok(c.ojo.includes("atwater"), "ojo de bife: 250 kcal que los macros no explican");
assert.ok(c.papines.includes("solo-kcal"), "papines solo con calorías");
assert.ok(c.negativo.includes("negativo"));
assert.ok(c.mas100.includes("mas100"));
assert.ok(c.arandanos.includes("referencia"), "arándanos con 33 kcal: lejos de la referencia");
assert.deepEqual(c.pollo, [], "lo normal no se marca");
assert.deepEqual(c.lista, [], "la lista de la app no tiene falsas alarmas");

// Escalado de porciones.
assert.deepEqual(r.dosDe50, r.enGramos, "2 porciones de 50 g = 100 g");
assert.deepEqual(r.unaDe100, r.enGramos, "1 porción de 100 g = 100 g");
for (const k of ["kcal", "p", "c", "g"]) assert.equal(Math.round(r.doble[k] * 1000), Math.round(r.enGramos[k] * 2000), `el doble de ${k}`);
assert.equal(Math.round(r.receta.kcal), Math.round(130 * 1.5 + 165 * 1.2), "receta: suma de sus ingredientes");

// Alcohol.
assert.equal(r.jagger.nombre, "Jagger con speed");
assert.equal(r.jager.alcohol, 27.6, "Jägermeister 35%: 100 × 0,35 × 0,789");
assert.equal(Math.round(r.alcoholVaso * 10) / 10, 13.8, "250 ml con 50 ml de Jäger: 13,8 g de alcohol");
assert.equal(r.gin, 18.9, "los gramos del vaso del modo fiesta");

// Revisión.
const papa = r.grupos.find((g) => /papa/i.test(g.nombre));
assert.equal(papa.usos, 2, "solo lo propio: el de otro no cuenta");
assert.equal(papa.afectados, 2);
assert.equal(papa.propuesta, "Papa hervida");
assert.equal(papa.confianza, "alta", "es la misma papa hervida");
const arandanos = r.grupos.find((g) => /ar.ndanos/i.test(g.nombre));
assert.ok(arandanos.problemas.includes("duplicado"), "arándanos con dos valores distintos");
assert.deepEqual(r.gArandanos.afectados, [33], "solo el que se aleja de la referencia");
assert.ok(!r.grupos.some((g) => /pollo/i.test(g.nombre)), "el pollo bien cargado no aparece");
// Papa 200 g: de 140 kcal a 174; el total de la comida se mueve solo por esa diferencia.
assert.equal(r.corregida.calorias, 500 + 34);
assert.equal(r.corregida.proteinas, 30 + 3);
assert.equal(r.corregida.alimentos[0].gramos, 200, "mismo peso");
assert.deepEqual(r.corregida.alimentos[0].por100, { kcal: 87, p: 1.9, c: 20, g: 0.1 });
assert.equal(r.corregida.alimentos[0].revisado.antes.kcal, 140, "queda anotado cómo estaba");
assert.equal(r.corregida.alimentos[1].nombre, "Pollo a la plancha", "lo demás no se toca");

// Exportado.
assert.ok(r.semana.diasPeriodo >= 1);
assert.equal(r.semana.agua.diasConRegistro, 1);
assert.equal(r.semana.agua.promedioRegistrados, 2000);
assert.equal(Math.round(r.semana.agua.promedioPeriodo), Math.round(2000 / r.semana.diasPeriodo), "repartido en todo el período");
assert.equal(r.semana.alcohol.gramos, 13.8);
assert.equal(r.semana.alcohol.dias, 1);
assert.ok(r.semana.cobertura.hierro < 0.95, "hierro: falta en la Coca, es parcial");
assert.match(r.semana.texto, /Agua: cargada 1 de \d+ días/);
assert.match(r.semana.texto, /Alcohol puro: 13,8 g \(97 kcal\)/);
assert.match(r.semana.texto, /Hierro: .*\[parcial: dato para el \d+% de las calorías\]/);
if (r.semana.diasPeriodo > 2) assert.match(r.semana.texto, /sin registros: .*no cuentan en los promedios/);

// ---------- Pantalla: Ajustes > Revisar mis alimentos ----------
await p.getByRole("button", { name: "Ajustes", exact: true }).locator("visible=true").first().click();
await p.getByRole("button", { name: /Revisar mis alimentos/ }).first().click();
await p.getByText(/tienen valores que no cierran|tiene valores que no cierran/).waitFor();
const item = p.locator(".revision-item", { hasText: "Papa hervida sin cáscara" });
await item.locator(".revision-cabeza").click();
await item.getByText(/Referencia: Papa hervida/).waitFor();
assert.match(await item.innerText(), /2 de 2 registros/);
assert.match(await item.innerText(), /Corrige 2 registros/);
const antes = await p.evaluate(() => window.__db.comidas.filter((x) => ["c8", "c9"].includes(x.id)).map((x) => ({ id: x.id, calorias: x.calorias, alimentos: JSON.stringify(x.alimentos) })));
await item.getByRole("button", { name: "Usar la referencia" }).click();
await p.waitForFunction(() => window.__db.comidas.find((x) => x.id === "c8").alimentos[0].revisado);
const despues = await p.evaluate(() => window.__db.comidas.filter((x) => ["c8", "c9"].includes(x.id)).map((x) => ({ id: x.id, calorias: x.calorias, p100: x.alimentos[0].por100.kcal })));
assert.deepEqual(despues.map((x) => x.p100), [87, 87], "las dos comidas con la referencia");
assert.equal(despues.find((x) => x.id === "c8").calorias, antes.find((x) => x.id === "c8").calorias + 34, "el total se mueve solo por la diferencia");
const updates = await p.evaluate(() => window.__llamadas.filter((l) => l.tabla === "comidas" && l.op === "update").length);
assert.equal(updates, 2, "una actualización por comida");
// Deshacer: vuelve exactamente a como estaba.
await p.getByRole("button", { name: /Deshacer Papa hervida sin cáscara/ }).click();
await p.waitForFunction(() => !window.__db.comidas.find((x) => x.id === "c8").alimentos[0].revisado);
const vuelta = await p.evaluate(() => window.__db.comidas.filter((x) => ["c8", "c9"].includes(x.id)).map((x) => ({ id: x.id, calorias: x.calorias, alimentos: JSON.stringify(x.alimentos) })));
assert.deepEqual(vuelta, antes, "deshacer deja todo como estaba");
// Sin referencia segura: solo se avisa.
const cacao = p.locator(".revision-item", { hasText: "Cacao amargo" });
await cacao.locator(".revision-cabeza").click();
assert.match(await cacao.innerText(), /los macros pesan más que el alimento/);
await cacao.getByRole("button", { name: "Está bien así" }).click();
await p.waitForTimeout(300);
assert.equal(await p.locator(".revision-item", { hasText: "Cacao amargo" }).count(), 0, "lo marcado como bien no vuelve");
await p.screenshot({ path: "capturas/revisar-alimentos.png", fullPage: true });

await b.close();
assert.deepEqual(errores, []);
console.log("revisar alimentos: todas las pruebas pasaron");
