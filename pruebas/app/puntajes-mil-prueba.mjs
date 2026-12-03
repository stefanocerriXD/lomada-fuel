// Más de mil estrellas en el grupo: Supabase entrega hasta mil filas por pedido, así que la app las pide de a mil.
// Antes llegaban solo las primeras mil y lo que votabas después desaparecía al recargar (y había que volver a votar).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); }));
await ctx.route(/\/api\//, (rr) => rr.fulfill({ json: { ok: true, enviadas: 0, resultados: [] } }));
// 1500 votos viejos de otros (u3, en comidas de otras semanas) y, al final, el mío al almuerzo de Nahuel de hoy.
const viejos = Array.from({ length: 1500 }, (_, i) => ({ comida_id: `vieja${String(i).padStart(4, "0")}`, usuario_id: "u3", estrellas: 4, creado_en: "2026-11-01T12:00:00Z" }));
const puntajes = [...viejos, { comida_id: "c3", usuario_id: "u1", estrellas: 4, creado_en: new Date().toISOString() }];
await ctx.addInitScript((f) => { localStorage.setItem("comidas-bienvenida", "vista"); localStorage.setItem("lomada-guia-historias-estrellas", "vista"); Object.assign(window, f); }, { __segundosHistoria: 600, __con068: true, __puntajes: puntajes });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1500);

// Se pidieron de a mil (dos pedidos para 1501) y llegaron todas.
const pedidos = await p.evaluate(() => window.__llamadas.filter((l) => l.tabla === "puntajes_comida" && l.op === "select").length);
assert.ok(pedidos >= 2, `de a mil: ${pedidos} pedidos`);

// En la historia de Nahuel se ven mis 4 estrellas (antes aparecía sin votar).
const visor = p.locator(".hdia-visor");
await p.locator(".hdias").getByRole("button", { name: /^Almuerzo/ }).click();
await visor.waitFor();
const autor = async () => { await p.waitForFunction(() => document.querySelectorAll(".hdia-tipo").length === 1); return visor.locator(".hdia-autor > span > strong").innerText(); };
for (let n = 0; n < 4 && (await autor()) !== "Nahuel"; n++) {
  const caja = await visor.locator(".hdia-tipo").last().boundingBox();
  await p.mouse.click(caja.x + caja.width * 0.8, caja.y + caja.height * 0.45);
  await p.waitForTimeout(300);
}
assert.equal(await autor(), "Nahuel");
assert.equal(await visor.locator(".estrella.llena").count(), 4, "mi voto llegó aunque es el 1501");
assert.equal(await visor.getByRole("radio", { name: "4 estrellas" }).getAttribute("aria-checked"), "true");

await b.close();
assert.deepEqual(errores, []);
console.log("puntajes-mil: pasaron");
