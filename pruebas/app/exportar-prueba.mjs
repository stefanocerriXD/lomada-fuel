// Exportar comidas: períodos, micronutrientes con IA (una vez por alimento), PDF, CSV y texto para ChatGPT.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const pedidos = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
const fila = { fibra: 2, azucares: 1, saturadas: 1, sodio: 300, potasio: 250, calcio: 40, hierro: 1.5, magnesio: 25, zinc: 1, vitamina_a: 50, vitamina_c: 10, vitamina_d: 0.5, vitamina_b12: 0.6, folato: 30 };
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.route(/\/api\/reconocer/, (r) => {
  const cuerpo = r.request().postDataJSON();
  pedidos.push(cuerpo);
  r.fulfill({ json: { micros: cuerpo.alimentos.map(() => fila) } });
});
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); window.__plan = true; navigator.canShare = () => false; });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(4000);
const tarjeta = p.getByRole("button", { name: /Exportar comidas/ });
await tarjeta.scrollIntoViewIfNeeded();
await tarjeta.click();
const hoja = p.getByRole("dialog", { name: "Exportar comidas" });
await hoja.getByRole("button", { name: "PDF para la nutricionista" }).waitFor();

// Períodos: el título cambia y no se puede pasar de hoy.
const titulo = hoja.locator(".exportar-fecha strong");
assert.match(await titulo.innerText(), /al .* de \d{4}/);
assert.ok(await hoja.getByRole("button", { name: "Período siguiente" }).isDisabled());
await hoja.getByRole("button", { name: "Día", exact: true }).click();
assert.match(await titulo.innerText(), /de \d{4}$/);
await hoja.getByRole("button", { name: "Período anterior" }).click();
assert.ok(await hoja.getByRole("button", { name: "Período siguiente" }).isEnabled());
await hoja.getByRole("button", { name: "Período siguiente" }).click();
await hoja.getByRole("button", { name: "Mes", exact: true }).click();

// Micronutrientes: un solo pedido; después quedan guardados y el botón se va.
const calcular = hoja.getByRole("button", { name: /Calcular con IA/ });
await calcular.click();
await calcular.waitFor({ state: "detached" });
assert.equal(pedidos.length, 1);
assert.equal(pedidos[0].modo, "micros");
assert.equal(new Set(pedidos[0].alimentos).size, pedidos[0].alimentos.length, "sin repetir alimentos");
assert.match(await hoja.locator(".lista-micros").innerText(), /Hierro[\s\S]*mg[\s\S]*% de la referencia/);
await hoja.locator(".titulo-lista").scrollIntoViewIfNeeded();
await p.waitForTimeout(500);
await p.screenshot({ path: "capturas/exportar.png" });
assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sin scroll horizontal");

async function bajar(nombre) {
  const [archivo] = await Promise.all([p.waitForEvent("download"), hoja.getByRole("button", { name: nombre }).click()]);
  const ruta = `capturas/${nombre.source ? "x" : nombre.replace(/\W+/g, "-")}${archivo.suggestedFilename().slice(-4)}`;
  await archivo.saveAs(ruta);
  return { nombre: archivo.suggestedFilename(), bytes: fs.readFileSync(ruta) };
}
const pdf = await bajar("PDF para la nutricionista");
assert.match(pdf.nombre, /^comidas-\d{4}-\d\d-01.*\.pdf$/);
assert.equal(pdf.bytes.subarray(0, 4).toString(), "%PDF");

const csv = await bajar("Excel (CSV)");
const texto = csv.bytes.toString("utf8");
assert.ok(texto.startsWith("﻿Fecha;Comida;Título;Alimento"));
const filas = texto.trim().split("\r\n");
assert.ok(filas.length > 2);
const columnas = filas[0].split(";").length;
assert.equal(columnas, 25);
assert.ok(filas.slice(1).every((f) => f.includes('"') || f.split(";").length === columnas), "todas las filas con las mismas columnas");

await hoja.getByRole("button", { name: "Copiar para ChatGPT" }).click();
await p.waitForTimeout(300);
const copiado = await p.evaluate(() => navigator.clipboard.readText());
assert.match(copiado, /^# Registro de comidas/);
assert.match(copiado, /Objetivo: bajar grasa/);
assert.match(copiado, /## Micronutrientes, promedio por día/);
assert.match(copiado, /Meta diaria: [\d.]+ kcal, P \d+ g/);
// Solo lo propio: nada de los demás del grupo.
fs.writeFileSync("capturas/exportar.txt", copiado);

// Sin peso ni objetivo, si no se quieren mandar.
await hoja.getByLabel("Incluir peso, objetivo y descanso").uncheck();
await hoja.getByRole("button", { name: "Copiar para ChatGPT" }).click();
await p.waitForTimeout(300);
const sinCuerpo = await p.evaluate(() => navigator.clipboard.readText());
assert.doesNotMatch(sinCuerpo, /Objetivo:|peso \d|178 cm|sueño/);

// Al volver a abrir, no se pide de nuevo lo que ya se calculó.
await p.keyboard.press("Escape");
await hoja.waitFor({ state: "detached" });
await tarjeta.click();
await hoja.getByRole("button", { name: "Mes", exact: true }).click();
await hoja.locator(".lista-micros").waitFor();
assert.equal(await calcular.count(), 0);
assert.equal(pedidos.length, 1);

assert.deepEqual(errores, []);
await b.close();
console.log("exportar: pruebas pasadas");
