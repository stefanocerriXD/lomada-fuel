// El postre existe solo en el almuerzo y la cena. Un yogur que fue postre de una cena vuelve como alimento común
// en el desayuno (desde Recientes o repitiendo una comida anterior), lo que se suma no queda "debajo del postre",
// y un desayuno que ya se guardó con esa marca no muestra fila de postre.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { conPostreAlFinal, postreDe } from "../../src/lib/macros.js";

// Las reglas, sin la app.
const flan = { nombre: "Flan", kcal: 180, postre: true };
const mila = { nombre: "Milanesa", kcal: 600 };
const pan = { nombre: "Pan", kcal: 100 };
assert.deepEqual(conPostreAlFinal([mila, flan, pan], "cena").map((a) => a.nombre), ["Milanesa", "Pan", "Flan"], "el postre va al final");
assert.ok(conPostreAlFinal([flan, pan], "desayuno").every((a) => !a.postre), "en el desayuno no hay postre");
assert.ok(conPostreAlFinal([flan], "merienda").every((a) => !a.postre), "en la merienda no hay postre");
assert.equal(postreDe({ tipo: "desayuno", alimentos: [flan] }), null);
assert.equal(postreDe({ tipo: "colacion", alimentos: [flan] }), null);
assert.equal(postreDe({ tipo: "cena", alimentos: [mila, flan] }).nombre, "Flan");

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => {
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  // 9:30: el + abre en Desayuno.
  const Real = Date; const meta = new Real(); meta.setHours(9, 30, 0, 0); const d = meta.getTime() - Real.now();
  class C extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + d])); } static now() { return Real.now() + d; } }
  window.Date = C;
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1500);

// El yogur fue postre de la cena de ayer; y el desayuno de hoy quedó guardado con el yogur marcado como postre (como pasaba).
await p.evaluate(() => {
  const yogur = { nombre: "Yogur con frutillas", kcal: 150, p: 6, c: 22, g: 4, postre: true };
  const cena = window.__db.comidas.find((x) => x.id === "c6");
  cena.alimentos = [{ nombre: "Asado", kcal: 900, p: 56, c: 0, g: 74 }, yogur];
  const desayuno = window.__db.comidas.find((x) => x.id === "c1");
  desayuno.alimentos = [{ nombre: "Tostadas con palta", kcal: 270, p: 6, c: 26, g: 15 }, { ...yogur }];
  for (const c of [cena, desayuno]) window.__canalDatos().emitir("comidas", { eventType: "UPDATE", new: c });
});
await p.waitForTimeout(800);

// Tu día: el desayuno no tiene fila de postre.
const tuDia = p.locator(".tu-dia");
await tuDia.scrollIntoViewIfNeeded();
await tuDia.locator(".amigo-cabecera").first().click();
await p.waitForTimeout(700);
assert.match(await tuDia.innerText(), /Tostadas con palta/);
assert.equal(await tuDia.locator(".es-postre").count(), 0, "un desayuno no muestra postre");

// Publica (sin foto pide confirmar) y devuelve la fila que se guardó.
async function publicar() {
  const antes = await p.evaluate(() => window.__llamadas.length);
  await p.getByRole("button", { name: /^Publicar/ }).last().click();
  const igual = p.getByRole("button", { name: "Publicar igual" });
  await igual.waitFor({ timeout: 4000 });
  await igual.click();
  await p.waitForTimeout(1500);
  return p.evaluate((antes) => window.__llamadas.slice(antes).filter((l) => l.tabla === "comidas" && l.op === "insert").pop()?.fila, antes);
}
const marcados = (fila) => (fila?.alimentos || []).filter((a) => a.postre).length;

// Subir desayuno: el yogur desde Recientes y después algo más.
await p.evaluate(() => window.scrollTo(0, 0));
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.waitForTimeout(600);
await p.locator(".historial li button", { hasText: "Yogur con frutillas" }).first().click();
await p.waitForTimeout(300);
await p.getByLabel("Buscar alimento o producto").fill("banana");
await p.waitForTimeout(800);
await p.locator(".resultado, [class*=resultado] button").first().click();
await p.waitForTimeout(400);
assert.equal(await p.locator(".separador-postre").count(), 0, "en el desayuno no aparece el separador de postre");
await p.screenshot({ path: "capturas/postre-desayuno-form.png" });
const primero = await publicar();
assert.ok(primero, "se guardó el desayuno");
assert.equal(primero.tipo, "desayuno");
assert.deepEqual(primero.alimentos.map((a) => a.nombre), ["Yogur con frutillas", "Banana"]);
assert.equal(marcados(primero), 0, "lo guardado no lleva marca de postre");
assert.ok(!primero.postre_nombre, "sin nombre de postre");

// Repetir el desayuno anterior (que tenía el yogur marcado): tampoco hay postre.
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.waitForTimeout(600);
await p.getByRole("button", { name: /^Repetir Tostadas con palta/ }).first().click();
await p.waitForTimeout(400);
assert.equal(await p.locator(".separador-postre").count(), 0, "repitiendo un desayuno tampoco hay postre");
const segundo = await publicar();
assert.ok(segundo, "se guardó el segundo desayuno");
assert.ok(segundo.alimentos.some((a) => a.nombre === "Yogur con frutillas"));
assert.equal(marcados(segundo), 0, "repetido tampoco lleva marca de postre");

// Repetir la cena de ayer (el yogur fue su postre): ahora el yogur es un alimento más.
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.getByRole("radio", { name: /Cena/ }).click();
await p.waitForTimeout(600);
await p.getByRole("button", { name: /^Repetir Asado con ensalada/ }).first().click();
await p.waitForTimeout(400);
assert.equal(await p.locator(".separador-postre").count(), 0, "repitiendo una cena, lo que fue postre ya no lo es");
const tercero = await publicar();
assert.equal(tercero.tipo, "cena");
assert.ok(tercero.alimentos.some((a) => a.nombre === "Yogur con frutillas"));
assert.equal(marcados(tercero), 0, "la cena repetida no lleva postre");

// Una merienda planeada que quedó guardada con el yogur marcado como postre (como pasaba antes del arreglo).
await p.evaluate(() => {
  const hoy = new Date();
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  const merienda = { id: "m-plan", usuario_id: "u1", tipo: "merienda", fecha, planeada: true, foto_path: null, descripcion: "Yogur con frutillas, Banana", calorias: 257, proteinas: 7, carbohidratos: 49, grasas: 4, macros_editados: false, creado_en: new Date().toISOString(),
    alimentos: [{ nombre: "Yogur con frutillas", kcal: 150, p: 6, c: 22, g: 4, postre: true }, { nombre: "Banana", kcal: 107, p: 1, c: 27, g: 0, postre: true }] };
  window.__db.comidas.push(merienda);
  window.__canalDatos().emitir("comidas", { eventType: "INSERT", new: merienda });
});
await p.waitForTimeout(900);
await p.evaluate(() => window.scrollTo(0, 0));
const planeadas = p.locator(".planeadas");
await planeadas.waitFor({ timeout: 5000 });
assert.doesNotMatch(await planeadas.innerText(), /postre/i, "la planeada no dice postre");
await tuDia.scrollIntoViewIfNeeded();
await p.waitForTimeout(400);
assert.equal(await tuDia.locator(".es-postre").count(), 0, "la merienda planeada no tiene fila de postre");
assert.match(await tuDia.innerText(), /Yogur con frutillas, Banana/);
// Abierta para editar: sin separador de postre; al guardarla se limpia la marca.
await planeadas.getByRole("button", { name: /Abrir Yogur con frutillas, Banana/ }).click();
await p.getByRole("heading", { name: "Editar comida" }).waitFor();
await p.waitForTimeout(500);
assert.equal(await p.locator(".separador-postre").count(), 0, "editando la merienda no aparece Postre");
await p.screenshot({ path: "capturas/postre-merienda-planeada.png" });
const antesEditar = await p.evaluate(() => window.__llamadas.length);
await p.getByRole("button", { name: "Guardar cambios" }).last().click();
await p.waitForTimeout(1500);
const editada = await p.evaluate((antes) => window.__llamadas.slice(antes).filter((l) => l.tabla === "comidas" && l.op === "update").pop()?.fila, antesEditar);
assert.ok(editada, "se guardó la merienda");
assert.equal(marcados(editada), 0, "al guardarla queda sin marca de postre");

await b.close();
assert.deepEqual(errores, []);
console.log("ok el postre solo en almuerzo y cena");
