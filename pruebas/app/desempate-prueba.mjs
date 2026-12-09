// Desempate del plato de la semana (SQL 078): si al cerrar la semana dos o más platos empatan en promedio,
// el lunes y el martes cada uno elige uno de los finalistas (el suyo no). Gana el más elegido.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { rankingSemana } from "../../src/lib/estrellas.js";

// ---------- Cuentas ----------
// Semana del lunes 9/11 al domingo 15/11. Tres platos con 5 estrellas de 2 votos cada uno; uno más abajo.
const perfiles = { u1: { id: "u1" }, u2: { id: "u2" }, u3: { id: "u3" } };
const plato = (id, u, fecha, creado = "12") => ({ id, usuario_id: u, tipo: "almuerzo", fecha, foto_path: `${id}.jpg`, creado_en: `${fecha}T${creado}:00:00Z` });
const comidas = [plato("a", "u1", "2026-11-10"), plato("b", "u2", "2026-11-11"), plato("c", "u3", "2026-11-12"), plato("d", "u2", "2026-11-13")];
const votos = (lista) => lista.map(([comida_id, usuario_id, estrellas]) => ({ comida_id, usuario_id, estrellas, creado_en: "2026-11-14T10:00:00Z" }));
const puntajes = votos([["a", "u2", 5], ["a", "u3", 5], ["b", "u1", 5], ["b", "u3", 5], ["c", "u1", 5], ["c", "u2", 5], ["c", "u1", 5], ["d", "u1", 4], ["d", "u3", 4]]);
// c tiene 3 votos de estrellas (para el último desempate).
const elige = (u, comida, hora = "10") => ({ usuario_id: u, comida_id: comida, creado_en: `2026-11-16T${hora}:00:00Z` });
const r = (extra) => rankingSemana({ comidas, puntajes, perfiles, fecha: "2026-11-12", yoId: "u1", ...extra });

// Sin la tabla (SQL 078 sin correr): como antes, gana el de más votos de estrellas.
assert.equal(r({ desempates: null, hoy: "2026-11-16" }).plato.comida.id, "c");
assert.equal(r({ desempates: null, hoy: "2026-11-16" }).desempate, null);

// Mientras corre la semana: empate, todavía sin plato.
let x = r({ desempates: [], hoy: "2026-11-15" });
assert.equal(x.desempate.estado, "en-curso");
assert.equal(x.plato, null);
assert.deepEqual(x.desempate.finalistas.map((f) => f.comida.id).sort(), ["a", "b", "c"], "el de 4 estrellas no es finalista");

// Lunes: abierto. u1 tiene un finalista propio, pero puede elegir entre los otros dos.
x = r({ desempates: [elige("u1", "b")], hoy: "2026-11-16" });
assert.equal(x.desempate.estado, "abierto");
assert.equal(x.desempate.miEleccion, "b");
assert.equal(x.desempate.puedoElegir, true);
assert.deepEqual([x.desempate.eligieron, x.desempate.pueden], [1, 3]);
assert.equal(x.plato, null, "mientras se vota no hay plato");

// Un voto por persona: si cambió, cuenta el último.
x = r({ desempates: [elige("u1", "b", "09"), elige("u1", "c", "11")], hoy: "2026-11-16" });
assert.equal(x.desempate.miEleccion, "c");
assert.equal(x.desempate.eligieron, 1);

// Eligieron todos: se cierra antes del martes y gana el más elegido.
x = r({ desempates: [elige("u1", "b"), elige("u2", "a"), elige("u3", "b")], hoy: "2026-11-16" });
assert.equal(x.desempate.estado, "cerrado");
assert.equal(x.plato.comida.id, "b");
assert.equal(x.plato.elegido, 2);

// El miércoles se cierra con los que votaron; si siguen empatados, el de más votos de estrellas.
x = r({ desempates: [elige("u1", "b"), elige("u2", "c")], hoy: "2026-11-18" });
assert.equal(x.desempate.estado, "cerrado");
assert.equal(x.plato.comida.id, "c", "1 a 1: gana el que tuvo más votos de estrellas");
x = r({ desempates: [elige("u1", "b"), elige("u2", "c")], hoy: "2026-11-17" });
assert.equal(x.desempate.estado, "abierto", "el martes todavía se vota");
x = r({ desempates: [], hoy: "2026-11-25" });
assert.equal(x.plato.comida.id, "c", "nadie votó: el de más votos de estrellas");

// Sin empate, no hay desempate.
x = rankingSemana({ comidas, puntajes: puntajes.filter((p) => p.comida_id !== "a" && p.comida_id !== "b"), perfiles, fecha: "2026-11-12", desempates: [], hoy: "2026-11-16" });
assert.equal(x.desempate, null);
assert.equal(x.plato.comida.id, "c");

// Todos los empatados del mismo: compite también el mejor plato de otro (el retador), y el dueño puede elegir.
// Desde la semana del 7/12 (las de antes quedan como estaban).
{
  const semana = (d) => [plato("x1", "u1", `${d}-08`, "10"), plato("x2", "u1", `${d}-09`), plato("y", "u2", `${d}-10`), plato("z", "u3", `${d}-11`)];
  const ps = votos([["x1", "u2", 5], ["x1", "u3", 5], ["x2", "u2", 5], ["x2", "u3", 5], ["y", "u1", 5], ["y", "u3", 4], ["z", "u1", 4], ["z", "u2", 4]]);
  const elige12 = (u, comida) => ({ usuario_id: u, comida_id: comida, creado_en: "2026-12-14T10:00:00Z" });
  const rr = (desempates, hoy, yoId = "u1") => rankingSemana({ comidas: semana("2026-12"), puntajes: ps, perfiles, fecha: "2026-12-09", desempates, hoy, yoId }).desempate;
  let d = rr([], "2026-12-14");
  assert.deepEqual(d.finalistas.map((f) => [f.comida.id, Boolean(f.retador)]), [["x1", false], ["x2", false], ["y", true]], "entra el mejor de otro");
  assert.equal(d.puedoElegir, true, "el dueño elige al retador");
  assert.equal(d.pueden, 3);
  assert.equal(rr([], "2026-12-16").ganador.comida.id, "x1", "nadie eligió: el de mejor promedio, no el retador");
  assert.equal(rr([elige12("u1", "y"), elige12("u2", "x2"), elige12("u3", "y")], "2026-12-14").ganador.comida.id, "y", "el retador puede ganar");
  // La semana del 30/11 (ya cerrada): sin retador, como estaba.
  const cs30 = [plato("x1", "u1", "2026-12-01", "10"), plato("x2", "u1", "2026-12-02"), plato("y", "u2", "2026-12-03"), plato("z", "u3", "2026-12-04")];
  d = rankingSemana({ comidas: cs30, puntajes: ps, perfiles, fecha: "2026-12-02", desempates: [], hoy: "2026-12-07", yoId: "u1" }).desempate;
  assert.deepEqual(d.finalistas.map((f) => f.comida.id), ["x1", "x2"], "semana anterior: sin retador");
  assert.equal(d.puedoElegir, false);
}
console.log("desempate: cuentas ok");

// ---------- En la app (lunes 16/11) ----------
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: "America/Argentina/Buenos_Aires" });
await ctx.route(/\/api\//, (r2) => r2.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
// El domingo: el asado (mío), la hamburguesa (Nahuel) y el sushi de Juan del sábado, los tres con 5 estrellas.
const puntajesApp = [["c6", "u2", 5], ["c6", "u3", 5], ["c10", "u1", 5], ["c10", "u3", 5], ["c20", "u1", 5], ["c20", "u2", 5]]
  .map(([comida_id, usuario_id, estrellas]) => ({ comida_id, usuario_id, estrellas, creado_en: "2026-11-15T22:00:00-03:00" }));
await ctx.addInitScript(({ puntajesApp }) => {
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  Object.assign(window, { __con068: true, __con078: true, __puntajes: puntajesApp, __desempates: [], __comidasExtra: [["c20", "u3", "cena", 2, 21, "Sushi", "f4"]] });
  const Real = Date;
  const corrimiento = new Real("2026-11-16T10:00:00-03:00").getTime() - Real.now();
  class Corrido extends Real {
    constructor(...a) { super(...(a.length ? a : [Real.now() + corrimiento])); }
    static now() { return Real.now() + corrimiento; }
  }
  window.Date = Corrido;
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel, .informe-cartel, .wrapped-cartel { display: none !important; }"; document.head.append(s); });
}, { puntajesApp });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(2500);

// En el Resumen, arriba: el cartel del desempate, con los tres finalistas.
const cartel = p.locator(".desempate-cartel");
await cartel.waitFor({ timeout: 8000 });
await cartel.scrollIntoViewIfNeeded();
const texto = await cartel.innerText();
assert.match(texto, /Desempate del plato de la semana[\s\S]*3 platos empataron con 5,0 estrellas[\s\S]*Elegí el que más te gustó/);
assert.equal(await cartel.locator(".desempate-finalistas li").count(), 3);
const finalista = (nombre) => cartel.locator(".desempate-finalistas li").filter({ hasText: nombre });
assert.match(await finalista("Asado con ensalada").innerText(), /Es tuyo/, "el propio no se elige");
assert.equal(await finalista("Asado con ensalada").getByRole("button", { name: "Elegir este" }).count(), 0);
await p.screenshot({ path: "capturas/desempate-cartel.png" });

// Elijo la hamburguesa y después cambio al sushi: queda un solo voto, el último.
await finalista("Hamburguesa completa").getByRole("button", { name: "Elegir este" }).click();
await p.waitForTimeout(500);
assert.match(await finalista("Hamburguesa completa").innerText(), /Elegido/);
assert.match(await cartel.innerText(), /Ya elegiste[\s\S]*1 de \d+ ya eligió/);
await finalista("Sushi").getByRole("button", { name: "Elegir este" }).click();
await p.waitForTimeout(600);
const guardados = await p.evaluate(() => window.__db.desempate_plato.filter((v) => v.usuario_id === "u1").map((v) => v.comida_id));
assert.deepEqual(guardados, ["c20"], "un voto por persona");
assert.match(await finalista("Sushi").innerText(), /Elegido/);
assert.doesNotMatch(await finalista("Hamburguesa completa").innerText(), /Elegido/);
await p.screenshot({ path: "capturas/desempate-elegido.png" });

// En la Semana (la pasada): el plato de la semana dice Desempate y se puede votar ahí también.
await p.getByRole("tab", { name: "Semana" }).first().click();
await p.waitForTimeout(500);
const estrellas = p.locator(".estrellas-semana");
await estrellas.getByRole("tab", { name: "La pasada" }).click();
await p.waitForTimeout(400);
await estrellas.scrollIntoViewIfNeeded();
assert.match(await estrellas.locator(".ganador.empate").innerText(), /Plato de la semana[\s\S]*Desempate[\s\S]*1 de \d+ ya eligió/i);
assert.equal(await estrellas.locator(".desempate-finalistas li").count(), 3);
await estrellas.screenshot({ path: "capturas/desempate-semana.png" });

await b.close();
assert.deepEqual(errores, []);
console.log("desempate: pasaron");
