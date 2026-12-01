// El Wrapped en Safari (el motor del iPhone): el video a pantalla completa (de borde a borde), entero y en 9:16.
// En Chrome se acomodaba solo; en Safari se salía de la caja (la barra naranja quedaba encima del video).
import assert from "node:assert/strict";
import { webkit } from "playwright-core";

let b;
try {
  b = await webkit.launch({ headless: true });
} catch {
  console.log("sin WebKit instalado (npx playwright-core install webkit): se saltea");
  process.exit(0);
}
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: "America/Argentina/Buenos_Aires" });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false } }));
await ctx.addInitScript(() => {
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  Object.assign(window, { __con068: true, __puntajes: [{ comida_id: "c6", usuario_id: "u2", estrellas: 5 }] });
  const Real = Date;
  const corr = new Real("2026-12-01T21:00:00-03:00").getTime() - Real.now();
  class C extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + corr])); } static now() { return Real.now() + corr; } }
  window.Date = C;
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199/");
await p.locator(".cartel-wrapped-acciones button", { hasText: "Ver" }).click();
await p.getByRole("dialog", { name: "Tu resumen de noviembre" }).waitFor({ timeout: 8000 });
await p.waitForTimeout(2500);
const caja = await p.evaluate(() => {
  const r = document.querySelector(".wrapped canvas").getBoundingClientRect();
  return { arriba: r.top, abajo: r.bottom, ancho: r.width, alto: r.height, pantallaAncho: innerWidth, pantallaAlto: innerHeight };
});
// Pantalla completa: de borde a borde (a lo ancho o a lo alto), entero y sin salirse.
assert.ok(caja.ancho >= caja.pantallaAncho - 1 || caja.alto >= caja.pantallaAlto - 1, `de borde a borde (${Math.round(caja.ancho)} x ${Math.round(caja.alto)})`);
assert.ok(caja.arriba >= -1 && caja.abajo <= caja.pantallaAlto + 1, "entero, sin salirse de la pantalla");
assert.ok(Math.abs(caja.ancho / caja.alto - 9 / 16) < 0.02, "9:16");
await p.screenshot({ path: "capturas/wrapped-safari.png" });
await b.close();
assert.deepEqual(errores, []);
console.log("ok wrapped en safari");
