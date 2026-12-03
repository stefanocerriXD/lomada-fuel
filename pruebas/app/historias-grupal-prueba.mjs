// Historias: las fotos de una misma comida (las extra) se ven como la misma comida (el postre se abre con "Ver postre"), y la comida grupal
// sale una vez, la de quien la subió, con "con Juan" al lado del nombre (la copia del invitado no se repite).
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { historiasDelDia } from "../../src/lib/historias.js";

// ---------- Cuentas ----------
const hoy = new Date().toLocaleDateString("en-CA");
const com = (id, u, extra = {}) => ({ id, usuario_id: u, tipo: "almuerzo", fecha: hoy, creado_en: `${hoy}T13:00:00Z`, calorias: 600, alimentos: [], foto_path: `${id}.jpg`, ...extra });
const del = [
  com("o", "u2", { grupo_comida: "o", fotos_extra: ["o2.jpg"], postre_foto: "op.jpg", postre_nombre: "Flan" }),
  com("k", "u3", { grupo_comida: "o", foto_path: "o.jpg", creado_en: `${hoy}T13:05:00Z` }),
  com("x", "u1", { creado_en: `${hoy}T12:00:00Z` }),
];
let almuerzo = historiasDelDia(del)[1];
assert.deepEqual(almuerzo.items.map((i) => i.clave), ["x:0", "o:0", "o:1"], "la copia de Juan no se repite y el postre no es otra historia");
const [, o0, o1] = almuerzo.items;
assert.deepEqual(o0.con, ["u3"], "con quién más la comió");
assert.deepEqual([o0.numero, o0.fotos, o1.numero, o1.fotos], [1, 2, 2, 2]);
assert.equal(almuerzo.personas, 3);
// Un invitado que todavía no aceptó también cuenta; uno que dijo que no, no.
almuerzo = historiasDelDia(del, [{ comida_id: "o", para_usuario: "u4", estado: "pendiente" }, { comida_id: "o", para_usuario: "u5", estado: "rechazada" }])[1];
assert.deepEqual(almuerzo.items[1].con, ["u3", "u4"]);
// Si la de quien la subió no está (otro grupo), la copia sí sale, con quien la subió.
almuerzo = historiasDelDia([del[1]])[1];
assert.deepEqual(almuerzo.items.map((i) => i.clave), ["k:0"]);
assert.deepEqual(almuerzo.items[0].con, [], "sin la original no se sabe más");

// ---------- En la app ----------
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
// Nahuel subió la pizza con dos fotos y postre, y la comió con Juan (a Juan le quedó la copia).
await p.evaluate(() => {
  const c = window.__db.comidas.find((x) => x.id === "c3");
  Object.assign(c, { grupo_comida: "c3", fotos_extra: ["f9"], postre_foto: "f8", postre_nombre: "Flan" });
  const copia = { ...c, id: "c3copia", usuario_id: "u3", fotos_extra: [], postre_foto: null, creado_en: new Date().toISOString() };
  window.__db.comidas.unshift(copia);
  window.__canalDatos().emitir("comidas", { eventType: "UPDATE", new: c });
  window.__canalDatos().emitir("comidas", { eventType: "INSERT", new: copia });
});
await p.waitForTimeout(1200);
await p.locator(".hdias").getByRole("button", { name: /^Almuerzo/ }).click();
const visor = p.locator(".hdia-visor");
await visor.waitFor();
await p.waitForTimeout(600);
// Juan (ensalada), Steve (milanesa) y Nahuel (pizza: 2 fotos; el postre no es otra historia). La copia de Juan no.
assert.equal(await visor.locator(".hdia-barras > span").count(), 4);
assert.equal(await visor.locator(".hdia-barras > span.otra-comida").count(), 2, "las de la pizza van pegadas");
const autor = () => visor.locator(".hdia-autor > span > strong").innerText();
const avanzar = async () => {
  const caja = await visor.locator(".hdia-tipo").last().boundingBox();
  await p.mouse.click(caja.x + caja.width * 0.8, caja.y + caja.height * 0.45);
  await p.waitForTimeout(450);
};
for (let n = 0; n < 4 && (await autor()) !== "Nahuel"; n += 1) await avanzar();
assert.equal(await autor(), "Nahuel");
assert.equal(await visor.locator(".hdia-con").innerText(), "con Juan");
assert.equal(await visor.locator(".hdia-postre").innerText(), "Foto 1 de 2");
// Las reacciones de la pizza, chiquitas.
assert.match(await visor.locator(".hdia-reacciones-zona .reacciones-resumen").innerText(), /🔥🐷[\s\S]*3$/u, "dos 🔥 y un 🐷");
// Se reacciona desde la historia, sin que avance mientras elegís.
await visor.getByRole("button", { name: "Reaccionar" }).click();
await p.waitForTimeout(1200);
assert.equal(await visor.locator(".hdia-autor > span > strong").innerText(), "Nahuel", "no avanza mientras elegís");
await visor.getByRole("button", { name: "Reaccionar con 🤤" }).click();
await p.waitForTimeout(400);
assert.ok(await p.evaluate(() => window.__db.reacciones.some((r) => r.comida_id === "c3" && r.usuario_id === "u1" && r.emoji === "🤤")), "quedó la reacción");
assert.match(await visor.locator(".hdia-reacciones-zona .reacciones-resumen").innerText(), /4$/);
await p.screenshot({ path: "capturas/historia-grupal.png" });
await avanzar();
assert.equal(await autor(), "Nahuel", "sigue la misma comida");
assert.equal(await visor.locator(".hdia-postre").innerText(), "Foto 2 de 2");
// El postre: un cartel "Ver postre" que lo abre (con su foto y su nombre), y la historia no avanza mientras.
await visor.getByRole("button", { name: "Ver postre" }).click();
const panelPostre = p.locator(".hdia-panel-postre");
await panelPostre.waitFor();
await p.waitForTimeout(500);
assert.match(await panelPostre.innerText(), /Postre[\s\S]*Flan/i);
assert.equal(await panelPostre.locator(".hdia-postre-foto img").count(), 1, "con la foto del postre");
await p.screenshot({ path: "capturas/historia-postre.png" });
await p.waitForTimeout(800);
assert.equal(await visor.locator(".hdia-postre").innerText(), "Foto 2 de 2", "no avanza con el postre abierto");
await panelPostre.getByRole("button", { name: "Cerrar postre" }).click();
await panelPostre.waitFor({ state: "detached" });
// Juan no aparece aparte con la misma pizza.
const autores = [];
await p.keyboard.press("Escape");
await visor.waitFor({ state: "detached" });
await p.locator(".hdias").getByRole("button", { name: /^Almuerzo/ }).click();
await visor.waitFor();
await p.waitForTimeout(500);
for (let n = 0; n < 4; n += 1) { autores.push(`${await autor()}|${await visor.locator(".hdia-titulo").innerText().catch(() => "")}`); await avanzar(); }
assert.ok(!autores.some((a) => a.startsWith("Juan|Pizza")), autores.join(" / "));

await b.close();
assert.deepEqual(errores, []);
console.log("historias: misma comida y comida grupal: pasaron");
