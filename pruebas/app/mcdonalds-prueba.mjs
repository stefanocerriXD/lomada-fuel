// McDonald's de Argentina y de Brasil en el buscador: cada país con sus valores; Argentina con peso (se pasa a
// gramos), Brasil por unidad; ningún producto dispara avisos de valores imposibles.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(2000);

// ---------- Lógica ----------
const r = await p.evaluate(async () => {
  const { productosMcDonalds, buscarMcDonalds } = await import("/src/data/mcdonalds.js");
  const { problemasDe } = await import("/src/lib/validarAlimento.js");
  const { prepararItem, conCantidad } = await import("/src/lib/unidades.js");
  const { macrosDeItem } = await import("/src/lib/macros.js");
  const todos = productosMcDonalds();
  const kcal = (a) => Math.round(macrosDeItem(a).kcal);
  const ar = todos.find((a) => a.marca === "McDonald's Argentina" && a.nombre === "Hamburguesa");
  const br = todos.find((a) => a.marca === "McDonald's Brasil" && a.nombre === "Big Mac BLT");
  const itemAr = prepararItem(ar);
  const itemBr = prepararItem(br);
  return {
    total: todos.length,
    paises: [...new Set(todos.map((a) => a.marca))],
    graves: todos.map((a) => [a.nombre, a.marca, problemasDe(prepararItem(a)).filter((x) => x.grave).map((x) => x.texto)]).filter(([, , x]) => x.length),
    idsRepetidos: todos.length - new Set(todos.map((a) => a.id)).size,
    sinMacros: todos.filter((a) => [a.por100.kcal, a.por100.p, a.por100.c, a.por100.g].some((x) => x == null)).map((a) => a.nombre),
    ar: { unidad: itemAr.unidad, kcal: kcal(itemAr), dos: kcal(conCantidad(itemAr, 2)), p: Math.round(macrosDeItem(itemAr).p), porPorcion: Boolean(itemAr.porPorcion) },
    br: { unidad: itemBr.unidad.nombre, kcal: kcal(itemBr), media: kcal(conCantidad(itemBr, 0.5)), p: macrosDeItem(itemBr).p, porPorcion: itemBr.porPorcion, sat: itemBr.por100.sat },
    buscar: {
      bigmac: buscarMcDonalds("big mac").map((a) => a.nombre),
      mc: buscarMcDonalds("mc donalds").length,
      mcd: buscarMcDonalds("mcdonald's").length,
      hamburguesa: buscarMcDonalds("hamburguesa").map((a) => a.marca)[0],
      nada: buscarMcDonalds("milanesa").length,
      papas: buscarMcDonalds("papas").map((a) => a.marca),
      cono: buscarMcDonalds("cono").some((a) => a.nombre.startsWith("Casquinha")),
      cuarto: buscarMcDonalds("cuarto de libra")[0]?.nombre,
    },
  };
});
console.log(JSON.stringify(r, null, 1).slice(0, 1500));
assert.ok(r.total >= 2);
assert.deepEqual(r.graves, [], "ningún producto con valores imposibles");
assert.equal(r.idsRepetidos, 0);
assert.deepEqual(r.sinMacros, []);
assert.deepEqual(r.ar.unidad, { nombre: "unidad", g: 96.53 });
assert.equal(r.ar.kcal, 243, "una hamburguesa = lo publicado");
assert.equal(r.ar.dos, 486);
assert.equal(r.ar.p, 12);
assert.equal(r.ar.porPorcion, false, "Argentina tiene peso");
assert.equal(r.br.unidad, "unidad");
assert.equal(r.br.kcal, 543);
assert.equal(r.br.media, 272);
assert.equal(r.br.p, 29);
assert.equal(r.br.porPorcion, true, "Brasil va por unidad");
assert.equal(r.br.sat, 11.2);
assert.ok(r.buscar.bigmac.includes("Big Mac BLT"));
assert.equal(r.buscar.mc, r.total, "mc donalds trae todo");
assert.equal(r.buscar.mcd, r.total);
assert.equal(r.buscar.hamburguesa, "McDonald's Argentina");
assert.equal(r.buscar.nada, 0);
assert.ok(r.buscar.papas.includes("McDonald's Argentina") && r.buscar.papas.includes("McDonald's Brasil"), "papas trae las de los dos");
assert.ok(r.buscar.cono, "cono encuentra la casquinha");
assert.equal(r.buscar.cuarto, "Cuarto de Libra con Queso");

// ---------- En la pantalla ----------
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.getByLabel("Buscar alimento o producto").fill("big mac");
await p.waitForTimeout(800);
const buscador = (await p.locator(".buscador").innerText()).replace(/\s+/g, " ");
console.log("buscador:", buscador.slice(0, 300));
assert.match(buscador, /McDonald.s/);
assert.doesNotMatch(buscador, /Sin resultados/);
assert.match(buscador, /Big Mac BLT McDonald's Brasil · 1 unidad · 543 kcal/);
await p.screenshot({ path: "capturas/mcdonalds-buscador.png" });
await p.getByRole("button", { name: /Big Mac BLT/ }).first().click();
await p.waitForTimeout(600);
const fila = await p.locator(".fila-item").first().innerText();
console.log("fila:", fila.replace(/\n/g, " · "));
assert.match(fila, /Big Mac BLT/);
assert.match(fila, /543/);
assert.doesNotMatch(fila, /Revisar:/);
assert.equal(Number((await p.locator(".pie-total strong").innerText()).replace(/\D/g, "")), 543);
await p.screenshot({ path: "capturas/mcdonalds-elegido.png" });

assert.deepEqual(errores, []);
await b.close();
console.log("mcdonalds: pruebas pasadas");
