// Las fotos de más de 30 días se achican solas (SQL 081): se usa la copia del celu si está (sin gastar datos),
// si no se baja una vez; se sube en la misma ruta y se anota. Si achicarla no ahorra, queda como estaba.
// Una vez por día, y sin el SQL no hace nada.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
await ctx.addInitScript(() => {
  localStorage.setItem("comidas-bienvenida", "vista");
  localStorage.setItem("lomada-guia-historias-estrellas", "vista");
});
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(2600);

// Sin el SQL 081 (la base no tiene la función): no hace nada y no rompe.
assert.equal(await p.evaluate(async () => (await import("/src/lib/achicarFotos.js")).achicarFotosViejas("u1")), 0);

const r = await p.evaluate(async () => {
  // Una foto pesada guardada en el celu, y otra chica que ya no se puede achicar más.
  const dibujar = async (ancho, alto, calidad, ruido) => {
    const c = document.createElement("canvas"); c.width = ancho; c.height = alto;
    const x = c.getContext("2d");
    x.fillStyle = "#6a8"; x.fillRect(0, 0, ancho, alto);
    if (ruido) for (let i = 0; i < 20000; i++) { x.fillStyle = `hsl(${(i * 37) % 360},60%,${30 + (i % 40)}%)`; x.fillRect((i * 97) % ancho, (i * 53) % alto, 6, 6); }
    return new Promise((ok) => c.toBlob(ok, "image/jpeg", calidad));
  };
  const pesada = await dibujar(1600, 1200, 0.95, true);
  const liviana = await dibujar(400, 300, 0.4, false);
  const cache = await caches.open("lomada-fotos-v1");
  await cache.put(`/foto-guardada/${encodeURIComponent("u1/pesada.jpg")}`, new Response(pesada, { headers: { "content-type": "image/jpeg" } }));
  await cache.put(`/foto-guardada/${encodeURIComponent("u1/liviana.jpg")}`, new Response(liviana, { headers: { "content-type": "image/jpeg" } }));
  window.__paraAchicar = [
    { ruta: "u1/pesada.jpg", peso: pesada.size },
    { ruta: "u1/liviana.jpg", peso: liviana.size },
    { ruta: "f1", peso: 400000 },
  ];
  window.__subidas = [];
  window.__bajadas = [];
  window.__achicadas = [];
  const { achicarFotosViejas } = await import("/src/lib/achicarFotos.js");
  const revisadas = await achicarFotosViejas("u1");
  window.__paraAchicar = [{ ruta: "u1/otra.jpg", peso: 500000 }];
  const otraVez = await achicarFotosViejas("u1");
  return { revisadas, otraVez, pesada: pesada.size, liviana: liviana.size, subidas: window.__subidas, bajadas: window.__bajadas, achicadas: window.__achicadas };
});
console.log(JSON.stringify(r));
assert.equal(r.revisadas, 3);
assert.equal(r.otraVez, 0, "una vez por día");
assert.deepEqual(r.bajadas, ["f1"], "solo se baja la que no estaba en el celu");
assert.deepEqual(r.subidas.map((s) => s.ruta).sort(), ["f1", "u1/pesada.jpg"], "la liviana no se sube");
assert.ok(r.subidas.every((s) => s.upsert && s.contentType === "image/jpeg"), "misma ruta, pisando la de antes");
const pesada = r.achicadas.find((a) => a.p_ruta === "u1/pesada.jpg");
assert.equal(pesada.p_antes, r.pesada);
assert.ok(pesada.p_despues < r.pesada * 0.85, `achicada: ${pesada.p_despues} de ${r.pesada}`);
assert.equal(r.subidas.find((s) => s.ruta === "u1/pesada.jpg").peso, pesada.p_despues);
const liviana = r.achicadas.find((a) => a.p_ruta === "u1/liviana.jpg");
assert.equal(liviana.p_despues, liviana.p_antes, "la que no se achica queda anotada igual (no se reintenta)");

// La app lo hace sola un rato después de abrir.
await p.evaluate(() => {
  localStorage.removeItem("lomada-achicar-fotos:u1");
});
await ctx.addInitScript(() => { window.__paraAchicar = [{ ruta: "f2", peso: 400000 }]; });
await p.reload();
await p.waitForFunction(() => (window.__achicadas || []).length > 0, null, { timeout: 40000 });
assert.equal(await p.evaluate(() => window.__achicadas[0].p_ruta), "f2");

// El panel del dueño muestra lo liberado y la cuenta contando que las fotos se achican.
await ctx.addInitScript(() => { window.__usoAchicadas = { achicadas_cantidad: 120, achicadas_antes: 60 * 1048576, achicadas_despues: 25 * 1048576 }; localStorage.setItem("lomada-actualizaciones-vistas", "zzz"); });
await p.reload();
await p.waitForTimeout(1500);
await p.getByRole("button", { name: "Ajustes", exact: true }).locator("visible=true").first().click();
await p.waitForTimeout(600);
await p.getByRole("button", { name: /Panel del dueño/ }).click();
await p.locator(".espacio-app").waitFor();
const panel = await p.locator(".espacio-app").innerText();
console.log(panel);
assert.match(panel, /120 achicadas, se liberaron 35 MB/);
assert.match(panel, /50, el 70, el 85 y el 95/);
// 244 MB libres; 95 MB por mes que terminan ocupando 25/60: unos 6 meses (sin achicar serían 3).
assert.match(panel, /unos 6 meses/);

assert.deepEqual(errores, []);
console.log("achicar fotos: pruebas pasadas");
await b.close();
