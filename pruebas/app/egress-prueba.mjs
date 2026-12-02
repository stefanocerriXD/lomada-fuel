// Menos egress (SQL 077): al volver a la app no se bajan todas las comidas del grupo de nuevo, solo las que
// cambiaron (más la lista de ids, para sacar las borradas). Lo nuevo, lo editado y lo borrado se ve igual.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => {
  window.__con077 = true;
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(2600);

// Lo que hay en la app (la lista de comidas del grupo), sin depender de qué pantalla se ve.
const texto = () => p.evaluate(() => JSON.stringify(window.__comidasApp?.() || []));
await p.getByRole("button", { name: "Grupo", exact: true }).locator("visible=true").first().click();
if (await p.locator(".grupo-barra-fotos").count()) await p.locator(".grupo-barra-fotos .boton-texto").click();
await p.getByRole("tab", { name: "El día" }).click();
await p.locator(".lista-amigos").waitFor();
await p.waitForTimeout(400);
// Cada amigo, desplegado (sus comidas del día a la vista).
async function pantalla() {
  const cerradas = p.locator(".lista-amigos .amigo-cabecera[aria-expanded=false]");
  for (let n = await cerradas.count(); n > 0; n--) {
    await cerradas.first().click();
    await p.waitForTimeout(150);
  }
  await p.waitForTimeout(300);
  return p.locator(".lista-amigos").innerText();
}
assert.match(await pantalla(), /Pizza de muzzarella/);

// Mientras la app estaba en segundo plano (sin canal): Juan sube una comida, Nahuel borra la suya y Juan edita su desayuno.
await p.evaluate(() => {
  // Las comidas de ejemplo tienen horarios de hoy más tarde (13 h, 21 h): lo nuevo va después de todas.
  const ahora = new Date(Date.now() + 2 * 86400000).toISOString();
  const hoy = new Date();
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  window.__db.comidas.unshift({ id: "nueva-juan", usuario_id: "u3", tipo: "merienda", fecha, foto_path: null, descripcion: "Tostado de jamón y queso", calorias: 380, proteinas: 18, carbohidratos: 34, grasas: 16, macros_editados: false, alimentos: [], creado_en: ahora, actualizado_en: ahora });
  window.__db.comidas = window.__db.comidas.filter((c) => c.id !== "c3");
  Object.assign(window.__db.comidas.find((c) => c.id === "c4"), { descripcion: "Yogur con granola y miel", actualizado_en: ahora });
  window.__llamadas = [];
});

// Vuelve a la app (un rato después).
await p.evaluate(() => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
});
await p.waitForTimeout(300);
await p.evaluate(() => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
});
await p.waitForTimeout(1800);

const llamadas = await p.evaluate(() => window.__llamadas.filter((l) => l.tabla === "comidas" && l.op === "select").map((l) => ({ columnas: l.columnas, desde: l.desde })));
console.log("pedidos de comidas al volver:", JSON.stringify(llamadas));
assert.ok(llamadas.length > 0, "al volver se pregunta qué cambió");
const completas = llamadas.filter((l) => (l.columnas || "*") === "*" && !(l.desde || []).includes("actualizado_en"));
assert.equal(completas.length, 0, "no se bajan todas las comidas de nuevo");
assert.ok(llamadas.some((l) => l.columnas === "id"), "solo los ids, para ver qué se borró");
assert.ok(llamadas.some((l) => (l.desde || []).includes("actualizado_en")), "y lo que cambió");

await p.waitForTimeout(300);
const despues = await pantalla();
assert.match(despues, /Tostado de jamón y queso/, "la comida nueva aparece");
assert.match(despues, /Yogur con granola y miel/, "la editada se ve editada");
assert.doesNotMatch(despues, /Pizza de muzzarella/, "la borrada desaparece");

// Guardar una comida tampoco baja todo de nuevo.
await p.evaluate(() => { window.__llamadas = []; });
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.getByLabel("Buscar alimento o producto").fill("banana");
await p.waitForTimeout(800);
await p.locator(".resultado, [class*=resultado] button").first().click();
await p.waitForTimeout(300);
await p.getByRole("button", { name: /^Publicar/ }).last().click();
await p.getByRole("button", { name: "Publicar igual" }).click();
await p.waitForTimeout(1800);
const alGuardar = await p.evaluate(() => window.__llamadas.filter((l) => l.tabla === "comidas" && l.op === "select").map((l) => ({ columnas: l.columnas, desde: l.desde })));
assert.equal(alGuardar.filter((l) => (l.columnas || "*") === "*" && !(l.desde || []).includes("actualizado_en")).length, 0, "guardar no baja todas las comidas");

// La historia propia (logros) queda en el celu: al volver a abrir la app, solo lo que cambió.
await p.evaluate(() => { window.__llamadas = []; });
await p.reload();
await p.waitForTimeout(3200);
const alAbrir = await p.evaluate(() => window.__llamadas.filter((l) => l.tabla === "comidas" && l.op === "select").map((l) => ({ columnas: l.columnas, desde: l.desde })));
console.log("pedidos de comidas al abrir:", JSON.stringify(alAbrir));
// Al abrir se baja la ventana del grupo una vez (eso sí completo); la historia propia, solo los cambios.
assert.equal(alAbrir.filter((l) => (l.columnas || "*") === "*" && !(l.desde || []).length).length, 0, "la historia propia no se baja entera");

await b.close();
assert.deepEqual(errores, []);
console.log("ok menos egress");
