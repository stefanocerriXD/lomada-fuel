// En las historias, deslizar de costado pasa de comida (de Desayuno a Almuerzo), como en Instagram,
// y no cambia la solapa de la app (sigue en Resumen).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); }));
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { ok: true, enviadas: 0, resultados: [] } }));
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); localStorage.setItem("lomada-guia-historias-estrellas", "vista"); window.__segundosHistoria = 600; });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1500);

const activa = () => p.locator(".item-menu.activo").locator("visible=true").first().innerText();
// Un deslizamiento con el dedo, como en el celu (pointer y touch, que es lo que escuchan las historias y la app).
async function deslizar(xi, xf, y) {
  const visor = p.locator(".hdia-visor");
  const caja = await visor.boundingBox();
  await p.evaluate(([a, c, yy]) => {
    const el = document.elementFromPoint(a, yy);
    const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
    el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [t(a)], changedTouches: [t(a)] }));
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: a, clientY: yy, pointerId: 1, pointerType: "touch", isPrimary: true }));
    for (let i = 1; i <= 8; i += 1) {
      const x = a + ((c - a) * i) / 8;
      el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x, clientY: yy, pointerId: 1, pointerType: "touch", isPrimary: true }));
    }
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: c, clientY: yy, pointerId: 1, pointerType: "touch", isPrimary: true }));
    el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [t(c)] }));
  }, [xi, xf, y ?? caja.y + caja.height * 0.45]);
  await p.waitForTimeout(700);
}

await p.locator(".hdias").getByRole("button", { name: /^Desayuno/ }).click();
const visor = p.locator(".hdia-visor");
await visor.waitFor();
await p.waitForTimeout(600);
assert.match(await visor.locator(".hdia-cabecera").innerText(), /Desayuno/);
await deslizar(330, 60);
assert.match(await visor.locator(".hdia-cabecera").innerText(), /Almuerzo/, "pasa a la comida siguiente");
assert.equal(await activa(), "Resumen", "la app no cambia de solapa");
await deslizar(60, 330);
assert.match(await visor.locator(".hdia-cabecera").innerText(), /Desayuno/, "y vuelve");
assert.equal(await activa(), "Resumen");
await p.keyboard.press("Escape");
await visor.waitFor({ state: "detached" });

await b.close();
assert.deepEqual(errores, []);
console.log("deslizar en las historias: pasó");
