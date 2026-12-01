// El Wrapped en Safari (el motor del iPhone): el video entra en su lugar y no tapa la barra ni los botones de compartir.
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
  const r = (s) => document.querySelector(s).getBoundingClientRect();
  return { pantalla: r(".wrapped-pantalla"), lienzo: r(".wrapped canvas"), avance: r(".wrapped-avance"), acciones: r(".wrapped-acciones") };
});
assert.ok(caja.lienzo.bottom <= caja.pantalla.bottom + 1, "el video no se sale de su lugar");
assert.ok(caja.lienzo.bottom <= caja.avance.top, "la barra queda abajo del video");
assert.ok(caja.lienzo.bottom <= caja.acciones.top, "los botones de compartir quedan a la vista");
assert.ok(Math.abs(caja.lienzo.width / caja.lienzo.height - 9 / 16) < 0.02, "9:16");
await b.close();
assert.deepEqual(errores, []);
console.log("ok wrapped en safari");
