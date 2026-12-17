// Abrir rápido: la segunda vez la app entra con lo que quedó en el celu (grupo, perfiles y comidas) sin esperar
// a la red; lo nuevo llega atrás y lo reemplaza. La primera vez (sin copia) espera como siempre.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => {
  window.__con077 = true;
  localStorage.setItem("mock-grupo", "lomada");
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  // Cada consulta tarda 4 segundos.
  window.__redLenta = 4000;
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
const barra = () => p.getByRole("button", { name: "Grupo", exact: true }).locator("visible=true").first();
// Lo que se ve del grupo hoy, con cada amigo desplegado.
async function delGrupo() {
  await barra().click();
  if (await p.locator(".grupo-barra-fotos").count()) await p.locator(".grupo-barra-fotos .boton-texto").click();
  await p.getByRole("tab", { name: "El día" }).click();
  await p.locator(".lista-amigos").waitFor();
  const cerradas = p.locator(".lista-amigos .amigo-cabecera[aria-expanded=false]");
  for (let n = await cerradas.count(); n > 0; n--) { await cerradas.first().click(); await p.waitForTimeout(100); }
  return p.locator(".lista-amigos").innerText();
}

// Primera vez: sin copia, hay que esperar a la red.
let inicio = Date.now();
await p.goto("http://localhost:5199");
await barra().waitFor({ timeout: 30000 });
const primera = Date.now() - inicio;
await p.waitForTimeout(9000); // Que termine de guardar la copia.
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("lomada-grupo-guardado") || "null"));
assert.ok(guardado?.grupo?.id, "el grupo queda guardado");

// Segunda vez: entra enseguida, con las comidas de la copia.
inicio = Date.now();
await p.reload();
await barra().waitFor({ timeout: 30000 });
const segunda = Date.now() - inicio;
console.log(`primera ${primera} ms, segunda ${segunda} ms`);
assert.ok(primera > 7000, `la primera espera a la red (${primera} ms)`);
assert.ok(segunda < 5000 && segunda < primera / 2, `la segunda no espera a la red (${segunda} ms)`);
assert.match(await delGrupo(), /Pizza de muzzarella/, "ya se ven las comidas guardadas");

// Lo nuevo llega atrás y aparece.
// (La base simulada se arma de nuevo en cada carga: la comida nueva se suma apenas existe.)
await ctx.addInitScript(() => {
  const sumar = setInterval(() => {
    if (!window.__db?.comidas) return;
    clearInterval(sumar);
    const ahora = new Date(Date.now() + 60000).toISOString();
    const hoy = new Date().toLocaleDateString("en-CA");
    window.__db.comidas.unshift({ id: "nueva-lenta", usuario_id: "u3", tipo: "merienda", fecha: hoy, foto_path: null, descripcion: "Tostado de la red lenta", calorias: 380, proteinas: 18, carbohidratos: 34, grasas: 16, macros_editados: false, alimentos: [], creado_en: ahora, actualizado_en: ahora });
  }, 1);
});
await p.reload();
await barra().waitFor({ timeout: 30000 });
assert.doesNotMatch(await delGrupo(), /Tostado de la red lenta/, "al entrar se ve la copia");
await p.waitForTimeout(9000);
assert.match(await delGrupo(), /Tostado de la red lenta/, "lo nuevo llega atrás");

// Al cerrar sesión no queda el grupo guardado.
await p.evaluate(() => { window.__redLenta = 0; });
await p.evaluate(() => window.__auth().disparar("SIGNED_OUT"));
await p.waitForTimeout(800);
assert.equal(await p.evaluate(() => localStorage.getItem("lomada-grupo-guardado")), null);

assert.deepEqual(errores, []);
console.log("abrir rápido: pruebas pasadas");
await b.close();
