// Si alguien salió esa noche, las historias suman un círculo más: Fiesta (fotos o, sin fotos, los vasos), con su aro.
// Y los platos de 5 estrellas brillan en las fotos.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { historiasDelDia } from "../../src/lib/historias.js";

const hoy = new Date().toLocaleDateString("en-CA");
const del = [
  { id: "a", usuario_id: "u1", tipo: "almuerzo", fecha: hoy, creado_en: `${hoy}T13:00:00Z`, calorias: 500, foto_path: "a.jpg", alimentos: [] },
  { id: "f1", usuario_id: "u2", tipo: "fiesta", fecha: hoy, creado_en: `${hoy}T23:00:00Z`, calorias: 380, foto_path: null, salida_con: ["u1"], alimentos: [{ nombre: "Fernet con coca" }, { nombre: "Fernet con coca" }] },
  { id: "f2", usuario_id: "u3", tipo: "fiesta", fecha: hoy, creado_en: `${hoy}T23:30:00Z`, calorias: 450, foto_path: "f2.jpg", fotos_extra: ["f2b.jpg"], alimentos: [{ nombre: "Gin tonic" }] },
  { id: "f3", usuario_id: "u4", tipo: "fiesta", fecha: hoy, creado_en: `${hoy}T23:40:00Z`, calorias: 0, privada: true, alimentos: [{ nombre: "Agua" }] },
];
const g = historiasDelDia(del);
assert.deepEqual(g.map((x) => x.tipo.id), ["desayuno", "almuerzo", "merienda", "cena", "colacion", "fiesta"]);
assert.deepEqual(g[5].items.map((i) => i.clave), ["f1:0", "f2:0", "f2:1"], "sin fotos, una tarjeta; con fotos, una por foto; la privada no");
assert.deepEqual(g[5].items[0].con, ["u1"], "con quién salió");
assert.equal(historiasDelDia(del.slice(0, 1)).length, 5, "sin fiesta, no hay círculo");

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); }));
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { ok: true, enviadas: 0, resultados: [] } }));
await ctx.addInitScript(() => {
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  Object.assign(window, { __salida: true, __segundosHistoria: 600, __con068: true, __puntajes: [{ comida_id: "c3", usuario_id: "u1", estrellas: 5 }, { comida_id: "c3", usuario_id: "u3", estrellas: 5 }, { comida_id: "c5", usuario_id: "u1", estrellas: 4 }] });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1500);

// 1) El círculo de la fiesta, al final.
const fila = p.locator(".hdias");
assert.equal(await fila.locator(".hdia").count(), 6);
assert.deepEqual((await fila.locator(".hdia-nombre").allInnerTexts()).at(-1), "Fiesta");
assert.match(await fila.locator(".hdia").last().getAttribute("class"), /fiesta/);
await fila.screenshot({ path: "capturas/historias-fiesta.png" });
await fila.getByRole("button", { name: /^Fiesta/ }).click();
const visor = p.locator(".hdia-visor");
await visor.waitFor();
await p.waitForTimeout(600);
assert.match(await visor.innerText(), /Fiesta/);
assert.equal(await visor.locator(".estrellas").count(), 0, "en la fiesta no se puntúa");
await p.screenshot({ path: "capturas/historia-fiesta.png" });
await p.keyboard.press("Escape");
await visor.waitFor({ state: "detached" });

// 2) La pizza de Nahuel tiene 5 estrellas: brilla en su historia y en Imágenes. La ensalada (4) no.
await fila.getByRole("button", { name: /^Almuerzo/ }).click();
await visor.waitFor();
for (let n = 0; n < 4 && (await visor.locator(".hdia-autor > span > strong").innerText()) !== "Nahuel"; n += 1) {
  const caja = await visor.locator(".hdia-tipo").last().boundingBox();
  await p.mouse.click(caja.x + caja.width * 0.8, caja.y + caja.height * 0.45);
  await p.waitForTimeout(450);
}
assert.equal(await visor.locator(".hdia-medio.plato-cinco").count(), 1, "la historia brilla");
await p.keyboard.press("Escape");
await visor.waitFor({ state: "detached" });
await p.getByRole("button", { name: "Grupo", exact: true }).locator("visible=true").first().click();
await p.getByRole("tab", { name: "El día" }).click(); await p.getByRole("button", { name: "Ver todas las fotos" }).click();
await p.waitForTimeout(500);
await p.getByRole("button", { name: /^Almuerzo/ }).click();
await p.waitForTimeout(800);
assert.equal(await p.locator(".comida.plato-cinco", { hasText: "Pizza de muzzarella" }).count(), 1);
assert.equal(await p.locator(".comida.plato-cinco", { hasText: "Ensalada con pollo" }).count(), 0);

await b.close();
assert.deepEqual(errores, []);
console.log("historia de la fiesta y platos de 5 estrellas: pasaron");
