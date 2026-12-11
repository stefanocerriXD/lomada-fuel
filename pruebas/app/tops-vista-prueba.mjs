// Los tops cada 100 g, abajo de todo en el Resumen: dicen quién va primero y se despliegan.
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
await p.waitForTimeout(1800);
const tops = p.locator("section.tops");
await tops.scrollIntoViewIfNeeded();
assert.equal(await tops.getByRole("heading", { name: "Los tops cada 100 g" }).isVisible(), true);
const titulos = await tops.locator(".top-titulo").allInnerTexts();
assert.deepEqual(titulos, ["Menos calorías", "Proteínas con menos calorías", "Carbos con menos calorías", "Grasas con menos calorías", "Más proteína por caloría", "Más carbos por caloría", "Más grasa por caloría"]);
console.log((await tops.locator(".top-primero").allInnerTexts()).join("\n"));
assert.equal(await tops.locator(".top-lista").first().isVisible(), false, "plegados de entrada");
await p.screenshot({ path: "capturas/tops-grupo.png", fullPage: false });

// Toda la tabla: 10 en cada uno, y al tocar se despliega.
await tops.getByRole("button", { name: "Toda la tabla" }).click();
await p.waitForTimeout(300);
assert.match(await tops.locator(".tops-aclaracion").innerText(), /Todos los alimentos/);
const prote = tops.locator(".top", { hasText: "Proteínas con menos calorías" });
assert.match(await prote.locator(".top-primero").innerText(), /Clara de huevo · 52 kcal/);
await prote.locator("summary").click();
await p.waitForTimeout(300);
assert.equal(await prote.locator(".top-lista li").count(), 10);
assert.match(await prote.locator(".top-lista li").first().innerText(), /1\s*Clara de huevo\s*11 g prote · 1 g carbos · 0 g grasa\s*52 kcal/);
const ratio = tops.locator(".top", { hasText: "Más proteína por caloría" });
await ratio.locator("summary").click();
await p.waitForTimeout(300);
assert.match(await ratio.locator(".top-lista li").first().innerText(), /kcal\/g/);
await prote.scrollIntoViewIfNeeded();
await p.screenshot({ path: "capturas/tops-abierto.png" });
// Nada se sale de la pantalla.
assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "sin scroll de costado");

// Vos: solo lo tuyo.
await tops.getByRole("button", { name: "Vos", exact: true }).click();
await p.waitForTimeout(300);
assert.match(await tops.locator(".tops-aclaracion").innerText(), /cargaste/);
assert.deepEqual(errores, []);
await b.close();
console.log("tops en el resumen: pasaron");
