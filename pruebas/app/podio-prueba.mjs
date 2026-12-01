// El resumen de la semana del bot se ve como podios con la foto de cada uno; los avisos viejos, como texto.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); }));
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => { window.__podio = true; localStorage.setItem("comidas-bienvenida", "vista"); localStorage.setItem("lomada-guia-historias-estrellas", "vista"); });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199/?vista=chat");
await p.waitForTimeout(1500);

const podio = p.locator(".podio-semana");
await podio.waitFor({ timeout: 8000 });
await podio.scrollIntoViewIfNeeded();
assert.match(await podio.locator(".podio-cabeza").innerText(), /Podios de la semana[\s\S]*23\/11 al 29\/11/);
const secciones = await podio.locator(".podio-seccion h4").allInnerTexts();
assert.deepEqual(secciones.map((t) => t.trim()), ["Mejores puntuados", "Proteína", "Más comió"]);
// En cada podio: el 2.º a la izquierda, el 1.º al medio (con corona) y el 3.º a la derecha.
const primero = podio.locator(".podio-seccion").first().locator(".podio-lugar");
assert.deepEqual(await primero.evaluateAll((ls) => ls.map((l) => l.getAttribute("aria-label"))), ["2.º Steve, 4,5 (4 votos)", "1.º Juan, 4,8 (6 votos)", "3.º Nahuel, 3,9 (1 voto)"]);
assert.equal(await primero.nth(1).locator(".podio-corona").count(), 1);
// Steve es el que mira: dice "Vos".
assert.equal((await primero.nth(0).locator(".podio-nombre").innerText()).trim(), "Vos");
// Con dos puestos, quedan dos escalones.
assert.equal(await podio.locator(".podio-seccion").nth(2).locator(".podio-lugar").count(), 2);
// El aviso viejo del bot (otro formato) sigue como texto.
assert.equal(await p.locator(".burbuja-bot", { hasText: "Premios de la semana" }).count(), 1);
await podio.screenshot({ path: "capturas/podio.png" });

await b.close();
assert.deepEqual(errores, []);
console.log("ok podio");
