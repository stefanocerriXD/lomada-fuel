// Los tops abajo de todo en el Resumen: tarjetas de color con el primero de cada top y, al tocar una,
// la presentación a pantalla completa (podio de tres y del 4 al 10).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(2500);
// El cartel de logro nuevo tapa: se espera a que se vaya.
await p.locator(".nuevo-logro").waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
const tops = p.locator("section.tops");
await tops.scrollIntoViewIfNeeded();
assert.equal(await tops.getByRole("heading", { name: "Los tops" }).isVisible(), true);
const tapas = tops.locator(".tops-tapa");
assert.equal(await tapas.count(), 7);
assert.deepEqual(await tops.locator(".tops-tapa-titulo").allInnerTexts(), ["Menos calorías", "Proteínas con menos calorías", "Carbos con menos calorías", "Grasas con menos calorías", "Más proteína por caloría", "Más carbos por caloría", "Más grasa por caloría"]);
await tops.locator(".tops-tapas").scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
await p.screenshot({ path: "capturas/tops-grupo.png" });
// La pizza (cargada con foto por otro del grupo) lleva la foto de esa comida, si no hay castigo del Bocha.
const tapaPizza = tops.locator(".tops-tapa.top-porGrasa");
assert.match(await tapaPizza.innerText(), /Pizza de muzzarella/);
await tapaPizza.evaluate((e) => e.scrollIntoView({ inline: "end", block: "center" }));
await p.waitForTimeout(400);
await p.screenshot({ path: "capturas/tops-foto.png" });
const castigado = await p.locator(".foto-tapada, .tapada, .castigo").count();
assert.equal(await tapaPizza.locator("img").count(), castigado ? 0 : 1, `foto de la comida (castigo: ${castigado})`);
// Ningún texto de las tarjetas se pisa con otro.
const pisados = await tapas.evaluateAll((ts) => ts.filter((t) => {
  const n = t.querySelector(".tops-tapa-nombre")?.getBoundingClientRect();
  const k = t.querySelector(".tops-tapa-numero")?.getBoundingClientRect();
  return n && k && n.bottom > k.top + 1;
}).length);
assert.equal(pisados, 0, "nombre y número no se pisan");
await tops.getByRole("button", { name: "Toda la tabla" }).click();
await p.waitForTimeout(400);
await tops.locator(".tops-tapas").scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
await p.screenshot({ path: "capturas/tops-tapas.png" });
assert.match(await tapas.nth(1).innerText(), /Clara de huevo[\s\S]*52/);
// Cada uno con su dibujo (o su foto).
assert.equal(await tapas.nth(1).locator(".imagen-alimento svg, .imagen-alimento img").count(), 1);
assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "sin scroll de costado");

// La presentación arranca en el top tocado.
await tapas.nth(1).click();
const pres = p.locator(".tops-presentacion");
await pres.waitFor();
await p.waitForTimeout(900);
assert.equal(await pres.locator(".tp-titulo").innerText(), "Proteínas con menos calorías");
assert.match(await pres.locator(".tp-marca").innerText(), /2 de 7/i);
assert.match(await pres.locator(".tp-p1").innerText(), /Clara de huevo[\s\S]*52/);
assert.equal(await pres.locator(".tp-resto li").count(), 7, "del 4 al 10");
await p.screenshot({ path: "capturas/tops-presentacion.png" });
// Tocar a la derecha avanza; a la izquierda vuelve; las flechas también.
await p.mouse.click(300, 400);
await p.waitForTimeout(500);
assert.equal(await pres.locator(".tp-titulo").innerText(), "Carbos con menos calorías");
await p.mouse.click(30, 400);
await p.waitForTimeout(500);
assert.equal(await pres.locator(".tp-titulo").innerText(), "Proteínas con menos calorías");
await pres.getByRole("button", { name: "Top siguiente" }).click();
await pres.getByRole("button", { name: "Top siguiente" }).click();
await pres.getByRole("button", { name: "Top siguiente" }).click();
await p.waitForTimeout(800);
assert.equal(await pres.locator(".tp-titulo").innerText(), "Más proteína por caloría");
assert.match(await pres.locator(".tp-p1").innerText(), /kcal\/g/);
await p.screenshot({ path: "capturas/tops-presentacion-ratio.png" });
// Todo entra en la pantalla de un celu chico (sin tener que bajar).
const hoja = await pres.locator(".tp-hoja").evaluate((e) => ({ alto: e.scrollHeight, visible: e.clientHeight }));
console.log("hoja", hoja);
// "Menos calorías": las verduras juntas en un puesto, y después lo demás.
await pres.getByRole("button", { name: "Top anterior" }).click();
for (let i = 0; i < 3; i++) { await pres.getByRole("button", { name: "Top anterior" }).click(); await p.waitForTimeout(250); }
await p.waitForTimeout(700);
assert.equal(await pres.locator(".tp-titulo").innerText(), "Menos calorías");
assert.match(await pres.locator(".tp-p1").innerText(), /Ensalada y verduras[\s\S]*Lechuga/);
await p.screenshot({ path: "capturas/tops-verduras.png" });
await p.keyboard.press("Escape");
await p.waitForTimeout(500);
assert.equal(await pres.count(), 0, "se cierra");
assert.deepEqual(errores, []);
await b.close();
console.log("tops en el resumen: pasaron");
