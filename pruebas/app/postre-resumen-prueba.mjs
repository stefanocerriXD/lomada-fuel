// El postre en el día de cada uno: una fila más (marcada "Postre") con sus kcal; la comida muestra lo suyo sin él.
// Y en Instagram: la imagen de la comida lleva el postre, la del postre dice que es el postre, y el día lo suma.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => {
  window.__columnasPostre = "c2";
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
  document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".nuevo-logro, .subida-nivel { display: none !important; }"; document.head.append(s); });
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1800);

// Tu día (abajo de todo en el Resumen): se abre la tarjeta propia.
const tuDia = p.locator(".tu-dia");
await tuDia.scrollIntoViewIfNeeded();
await tuDia.locator(".amigo-cabecera").first().click();
const postre = tuDia.locator(".es-postre");
await postre.waitFor({ timeout: 5000 });
assert.match(await postre.innerText(), /Postre Flan con dulce de leche\nCon almuerzo/i, "sin alimentos del postre: dice con qué comida va");

// Con los alimentos del postre cargados, cada fila con lo suyo.
await p.evaluate(() => {
  const c = window.__db.comidas.find((x) => x.id === "c2");
  c.alimentos = [{ nombre: "Milanesa con puré", kcal: 600, p: 38, c: 40, g: 30 }, { nombre: "Flan", kcal: 180, p: 4, c: 22, g: 6, postre: true }];
  c.calorias = 780; c.proteinas = 42; c.carbohidratos = 62; c.grasas = 36;
  window.__canalDatos().emitir("comidas", { eventType: "UPDATE", new: c });
});
await p.waitForTimeout(800);
const fila = postre.locator("xpath=preceding-sibling::div[1]");
assert.match(await fila.innerText(), /Milanesa con puré[\s\S]*600 kcal · P 38 · C 40 · G 30/);
assert.match(await postre.innerText(), /180 kcal · P 4 · C 22 · G 6/);
await tuDia.screenshot({ path: "capturas/postre-tu-dia.png" });

// En las historias: el total, y cuánto es la comida y cuánto el postre (en la pastilla y en el detalle).
await p.evaluate(() => window.scrollTo(0, 0));
await p.locator(".hdias").getByRole("button", { name: /^Almuerzo/ }).click();
const visor = p.locator(".hdia-visor");
await visor.waitFor();
await p.waitForTimeout(600);
const pastilla = visor.locator(".hdia-kcal").last();
// Se avanza (tocando a la derecha) hasta el almuerzo propio.
for (let n = 0; n < 8 && !/780/.test(await pastilla.innerText()); n++) {
  const caja = await visor.locator(".hdia-tipo").last().boundingBox();
  await p.mouse.click(caja.x + caja.width * 0.85, caja.y + caja.height * 0.4);
  await p.waitForTimeout(500);
}
assert.match(await pastilla.innerText(), /780\s*kcal en total[\s\S]*Comida 600 · Postre 180/);
await pastilla.click();
const panelHistoria = p.locator(".hdia-panel");
await panelHistoria.waitFor();
await p.waitForTimeout(500);
const desglose = await panelHistoria.locator(".hdia-panel-desglose").innerText();
assert.match(desglose, /Comida\s*600 kcal\s*P 38 · C 40 · G 30/);
assert.match(desglose, /Postre · Flan con dulce de leche\s*180 kcal\s*P 4 · C 22 · G 6/);
await p.screenshot({ path: "capturas/postre-historia-detalle.png" });
await panelHistoria.getByRole("button", { name: "Cerrar detalle" }).click();
await panelHistoria.waitFor({ state: "detached" });
// "Ver postre": su nombre y sus macros.
await visor.getByRole("button", { name: "Ver postre" }).click();
const panelPostre = p.locator(".hdia-panel-postre");
await panelPostre.waitFor();
await p.waitForTimeout(500);
assert.match(await panelPostre.innerText(), /Flan con dulce de leche[\s\S]*180\s*kcal[\s\S]*P 4 · C 22 · G 6/);
await p.screenshot({ path: "capturas/postre-historia-ver.png" });
await panelPostre.getByRole("button", { name: "Cerrar postre" }).click();
await p.keyboard.press("Escape");
await p.waitForTimeout(400);
await p.keyboard.press("Escape");
await p.waitForTimeout(600);
if (await visor.count()) { await visor.getByRole("button", { name: "Cerrar historias" }).click(); await p.waitForTimeout(500); }

// Tocando la foto del postre se abre en el postre.
await postre.getByRole("button", { name: /Ver foto del postre/ }).click();
await p.locator(".visor-postre").waitFor({ timeout: 4000 });
// Compartir esa foto: la imagen es la del postre.
await p.getByRole("button", { name: "Compartir en Instagram" }).click();
const img = p.locator(".compartir-ig-vista img");
await img.waitFor({ timeout: 8000 });
async function bajar(nombre) {
  const datos = await img.evaluate(async (el) => { const r = await fetch(el.src); const a = new Uint8Array(await r.arrayBuffer()); let s = ""; a.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); });
  fs.writeFileSync(`capturas/${nombre}`, Buffer.from(datos, "base64"));
}
await bajar("ig-postre-solo.jpg");
await p.keyboard.press("Escape");
await p.waitForTimeout(400);
await p.keyboard.press("Escape");
await p.waitForTimeout(600);

// La imagen de la comida (la primera foto) lleva el postre chiquito.
await tuDia.locator(".dia-por-comida-fila:not(.es-postre)", { hasText: "Milanesa con puré" }).getByRole("button", { name: /Ver foto/ }).click();
await p.getByRole("button", { name: "Compartir en Instagram" }).click();
await img.waitFor({ timeout: 8000 });
await p.waitForTimeout(500);
await bajar("ig-comida-con-postre.jpg");
await p.keyboard.press("Escape");
await p.waitForTimeout(400);
await p.keyboard.press("Escape");
await p.waitForTimeout(600);

// El día entero: el postre entra como una foto más.
await p.evaluate(() => window.scrollTo(0, 0));
await p.getByRole("button", { name: "Compartir mi día" }).click();
await img.waitFor({ timeout: 8000 });
await p.waitForTimeout(500);
await bajar("ig-dia-con-postre.jpg");
// Las otras dos plantillas: en el ticket el postre va en su renglón (con su foto).
const cambiaImagen = async (antes) => { for (let n = 0; n < 40 && (await img.getAttribute("src")) === antes; n++) await p.waitForTimeout(150); await p.waitForTimeout(300); };
for (const [plantilla, archivo] of [["Ticket", "ig-dia-postre-ticket.jpg"], ["Collage", "ig-dia-postre-collage.jpg"], ["Grilla", null]]) {
  const antes = await img.getAttribute("src");
  await p.getByRole("radio", { name: plantilla }).click();
  await cambiaImagen(antes);
  if (archivo) await bajar(archivo);
}
// Un postre sin foto: igual aparece ("+ Postre: ..." en la grilla y el collage, su renglón en el ticket).
await p.keyboard.press("Escape");
await p.waitForTimeout(500);
await p.evaluate(() => {
  const c = window.__db.comidas.find((x) => x.id === "c2");
  c.postre_foto = null;
  window.__canalDatos().emitir("comidas", { eventType: "UPDATE", new: c });
});
await p.waitForTimeout(800);
await p.getByRole("button", { name: "Compartir mi día" }).click();
await img.waitFor({ timeout: 8000 });
await p.waitForTimeout(700);
await bajar("ig-dia-postre-sin-foto.jpg");
const antes = await img.getAttribute("src");
await p.getByRole("radio", { name: "Ticket" }).click();
await cambiaImagen(antes);
await bajar("ig-dia-postre-sin-foto-ticket.jpg");

await b.close();
assert.deepEqual(errores, []);
console.log("ok postre en el resumen");
