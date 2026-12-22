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
// Calorías que no salen de los macros: cada día dice de dónde viene la diferencia.
const diferencias = await p.evaluate(async () => {
  const { explicarDiferencia, textoDiferencia } = await import("/src/lib/exportar.js");
  const al = (nombre, kcal, p, c, g) => ({ nombre, kcal, p, c, g });
  const dia = (alimentos, total) => ({ total, conTotalAparte: null, comidas: [{ tipo: "Cena", nombre: "Cena", ...total, alimentos }] });
  const x = explicarDiferencia(dia([al("Fernet con cola", 170, 0, 18, 0), al("Pizza", 800, 30, 90, 35), al("Alfajor", 250, 3, 35, 9)], { kcal: 1220, p: 33, c: 143, g: 44 }));
  return {
    kcal: x.kcal,
    texto: textoDiferencia(x),
    cierra: explicarDiferencia(dia([al("Pollo", 330, 62, 0, 7.2)], { kcal: 313, p: 62, c: 0, g: 7.2 })),
    solo: textoDiferencia(explicarDiferencia({ total: { kcal: 400, p: 0, c: 0, g: 0 }, conTotalAparte: null, comidas: [{ tipo: "Almuerzo", nombre: "Tarta", kcal: 400, p: 0, c: 0, g: 0, alimentos: [] }] })),
    // Con los gramos de alcohol cargados, al alcohol va solo lo suyo (gramos x 7) y el resto queda como diferencia.
    conGramos: textoDiferencia(explicarDiferencia(dia([{ ...al("Gin tonic", 260, 0, 20, 0), alcoholG: 22 }, al("Pizza", 800, 30, 90, 35)], { kcal: 1060, p: 30, c: 110, g: 35 }))),
  };
});
assert.equal(Math.round(diferencias.kcal), 1220 - (33 * 4 + 143 * 4 + 44 * 9));
// Sin los gramos de alcohol, no se le atribuye nada seguro: queda como estimado.
assert.match(diferencias.texto, /Probablemente alcohol, sin los gramos cargados \(estimado\): \+98 kcal \(Fernet con cola\)/);
assert.match(diferencias.conGramos, /Alcohol \(7 kcal por gramo, no es un macro\): \+154 kcal \(Gin tonic\)/);
assert.match(diferencias.conGramos, /etiqueta.*\+26 kcal \(Gin tonic\)/);
assert.match(diferencias.texto, /etiqueta.*Alfajor/);
assert.equal(diferencias.cierra, null, "si cierra, nada");
assert.match(diferencias.solo, /Cargado solo con calorías: \+400 kcal \(Tarta\)/);
console.log(diferencias.texto);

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
await hoja.locator(".lista-micros", { hasText: "Hierro" }).waitFor({ timeout: 5000 });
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
assert.equal(columnas, 28, "con alcohol, origen y revisar");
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
