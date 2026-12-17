// Armar un alimento que no está en la base, corregir uno cargado y corregir toda la comida con IA.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const pedidos = [];
const ing = (nombre, gramos, kcal, p, c, g) => ({ nombre, gramos, unidades: null, por100: { kcal, p, c, g } });
let respuesta = null;
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.route(/\/api\/reconocer/, (r) => { pedidos.push(r.request().postDataJSON()); r.fulfill(respuesta); });
await ctx.addInitScript(() => localStorage.setItem("comidas-bienvenida", "vista"));
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(3500);
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
const buscador = p.getByLabel("Buscar alimento o producto");
const hoja = p.getByRole("dialog", { name: "Armar alimento" });
const corregir = p.getByRole("dialog", { name: "Corregir alimento" });
const filas = p.locator(".fila-item.con-corregir");

// 1) No está en la base: la IA da los ingredientes y queda UN alimento con la suma.
await buscador.fill("Ensalada de atun y arvejas");
const boton = p.getByRole("button", { name: /Armar «Ensalada de atun y arvejas»/ });
await boton.waitFor();
assert.equal(await p.locator(".buscador > *").first().getAttribute("class"), "calcular-ia");
await p.screenshot({ path: "capturas/armar-buscador.png" });
await boton.click();
await hoja.waitFor();
assert.equal(await hoja.getByLabel("Nombre del alimento").inputValue(), "Ensalada de atun y arvejas");
respuesta = { json: { esComida: true, titulo: "x", alimentos: [ing("Pescado raro en lata", 120, 100, 20, 0, 2), ing("Legumbre inventada", 80, 80, 5, 14, 0)] } };
await hoja.getByLabel("Aclaración para la IA").fill("sin aceite");
await hoja.getByRole("button", { name: "Calcular con IA" }).click();
await hoja.locator(".fila-item").nth(1).waitFor();
assert.equal(pedidos.at(-1).modo, "armar");
assert.equal(pedidos.at(-1).texto, "Ensalada de atun y arvejas");
assert.equal(pedidos.at(-1).aclaracion, "sin aceite");
assert.match(await hoja.locator(".resumen-receta").innerText(), /184 kcal · P 28 · C 11 · G 2 · 200 g/);
await p.waitForTimeout(500);
await p.screenshot({ path: "capturas/armar-ia.png" });
// Se corrigen los gramos de un ingrediente y se suma otro a mano.
await hoja.getByLabel("Cantidad de Legumbre inventada").fill("180");
await hoja.getByLabel("Buscar ingrediente").fill("huevo");
await hoja.locator(".resultados button", { hasText: "Huevo" }).first().click();
assert.equal(await hoja.locator(".fila-item").count(), 3);
await hoja.getByRole("button", { name: "Quitar Huevo" }).click();
await p.waitForTimeout(500);
assert.match(await hoja.locator(".resumen-receta").innerText(), /264 kcal .* 300 g/);
await hoja.getByRole("button", { name: "Agregar a la comida" }).click();
await hoja.waitFor({ state: "detached" });
assert.equal(await filas.count(), 1, "queda como un solo alimento");
assert.match(await filas.innerText(), /Ensalada de atun y arvejas[\s\S]*264 kcal · P 33 · C 25 · G 2 · calculado con IA/);
assert.equal(await buscador.inputValue(), "");

// 2) Solo con ingredientes, sin IA.
await buscador.fill("picada rara");
await p.getByRole("button", { name: /Armar «picada rara»/ }).click();
await hoja.getByLabel("Buscar ingrediente").fill("huevo");
await hoja.locator(".resultados button", { hasText: "Huevo" }).first().click();
const antes = pedidos.length;
await hoja.getByRole("button", { name: "Agregar a la comida" }).click();
await hoja.waitFor({ state: "detached" });
assert.equal(pedidos.length, antes, "no usa la IA");
assert.equal(await filas.count(), 2);

// 3) El lápiz reabre los ingredientes del armado.
await p.getByRole("button", { name: "Corregir Ensalada de atun y arvejas" }).click();
await corregir.waitFor();
assert.equal(await corregir.locator(".fila-item").count(), 2);
await corregir.getByRole("button", { name: "Quitar Legumbre inventada" }).click();
await corregir.getByRole("button", { name: "Guardar cambios" }).click();
await corregir.waitFor({ state: "detached" });
assert.match(await filas.first().innerText(), /120 kcal · P 24/);
assert.equal(await filas.count(), 2);

// 4) Macros a mano: cambian y el peso se mantiene.
await p.getByRole("button", { name: "Corregir picada rara" }).click();
await corregir.getByRole("button", { name: "Macros a mano" }).click();
await corregir.getByLabel("Calorías").fill("300");
await corregir.getByLabel("Proteínas (g)").fill("20,5");
await corregir.getByRole("button", { name: "Guardar cambios" }).click();
await corregir.waitFor({ state: "detached" });
assert.match(await filas.nth(1).innerText(), /300 kcal · P 2[01]/);

// 5) Cambiarlo por otro de la lista conserva los gramos.
await p.getByRole("button", { name: "Corregir picada rara" }).click();
await corregir.getByLabel("Nombre del alimento").fill("arroz blanco");
await p.screenshot({ path: "capturas/corregir-alimento.png" });
await corregir.locator(".cambiar-por button").first().click();
await corregir.waitFor({ state: "detached" });
assert.match(await filas.nth(1).innerText(), /Arroz blanco/);

// 6) "¿Algo está mal o falta?": la IA corrige toda la lista; lo que no cambió queda igual; y se deshace.
respuesta = { json: { esComida: true, titulo: "x", alimentos: [ing("Ensalada de atun y arvejas", 120, 99, 9, 9, 9), ing("Merluza imaginaria", 150, 90, 18, 0, 2)] } };
await p.getByRole("button", { name: "¿Algo está mal o falta?" }).click();
await p.getByLabel("Qué está mal o falta").fill("no es arroz, es merluza");
await p.getByRole("button", { name: "Corregir con IA" }).click();
await p.getByRole("button", { name: "Corregir Merluza imaginaria" }).waitFor();
await p.waitForTimeout(500);
assert.equal(pedidos.at(-1).modo, "corregir");
assert.equal(pedidos.at(-1).actuales.length, 2);
assert.equal(await filas.count(), 2);
assert.match(await filas.first().innerText(), /120 kcal · P 24/, "lo que no cambió conserva sus valores");
assert.match(await filas.nth(1).innerText(), /corregido con IA/);
await p.screenshot({ path: "capturas/corregir-comida.png" });
await p.getByRole("button", { name: "Deshacer corrección" }).click();
await p.waitForTimeout(500);
assert.match(await filas.nth(1).innerText(), /Arroz blanco/);

// 7) La IA falla: se avisa y lo cargado sigue.
respuesta = { status: 429, json: { error: "La IA está con muchos pedidos juntos. Probá de nuevo en un minuto." } };
await buscador.fill("guiso de la abuela rosa");
await p.getByRole("button", { name: /Armar «guiso/ }).click();
await hoja.getByRole("button", { name: "Calcular con IA" }).click();
assert.match(await hoja.locator(".error").innerText(), /Podés sumar los ingredientes abajo/);
assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sin scroll horizontal");
assert.deepEqual(errores, []);
await b.close();
console.log("armar: pruebas pasadas");
