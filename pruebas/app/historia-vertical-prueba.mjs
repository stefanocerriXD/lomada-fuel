// La foto en formato historia (9:16): se encuadra al subirla y en la historia llena la pantalla, sin margen.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.route(/\/api\//, (r) => r.fulfill({ status: 503, json: { error: "sin ia" } }));
await ctx.addInitScript(() => { localStorage.setItem("comidas-bienvenida", "vista"); window.__segundosHistoria = 600; });
const p = await ctx.newPage();
p.on("pageerror", (e) => errores.push(e.message));
await p.goto("http://localhost:5199");
await p.waitForTimeout(1200);
await p.locator(".boton-subir").click();
await p.getByRole("heading", { name: "Subir comida" }).waitFor();
await p.waitForTimeout(400);
const medir = (sel) => p.locator(sel).evaluate(async (i) => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
const principal = 'img[alt="Foto de la comida"]';

await p.getByLabel("Foto de la comida").setInputFiles("archivos/foto-original.jpg");
const formato = p.getByRole("group", { name: "Formato de la foto" });
await formato.waitFor();
assert.deepEqual(await medir(principal), [960, 1280], "de entrada, la foto como siempre");
assert.equal(await formato.getByRole("button", { name: "Original" }).getAttribute("aria-pressed"), "true");

// Historia: se encuadra (moviéndola) y queda en 9:16.
const usarHistoria = async () => {
  await p.getByRole("button", { name: "Usar esta foto" }).click();
  await p.locator(".recorte").waitFor({ state: "detached" });
};
await formato.getByRole("button", { name: "Historia" }).click();
await p.locator(".recorte img").waitFor();
await p.waitForTimeout(500);
const caja = await p.locator(".recorte").boundingBox();
assert.ok(Math.abs(caja.width / caja.height - 9 / 16) < 0.01, "el marco es vertical");
await p.mouse.move(caja.x + 100, caja.y + 100);
await p.mouse.down();
await p.mouse.move(caja.x + 130, caja.y + 100, { steps: 4 });
await p.mouse.up();
await p.screenshot({ path: "capturas/historia-encuadre.png" });
await usarHistoria();
assert.deepEqual(await medir(principal), [900, 1600]);
assert.equal(await formato.getByRole("button", { name: "Historia" }).getAttribute("aria-pressed"), "true");
await p.waitForTimeout(400);
await p.screenshot({ path: "capturas/historia-carga.png" });

// Se puede volver a la original, y poner de nuevo en vertical.
await formato.getByRole("button", { name: "Original" }).click();
await p.waitForTimeout(200);
assert.deepEqual(await medir(principal), [960, 1280]);
await formato.getByRole("button", { name: "Historia" }).click();
await p.locator(".recorte img").waitFor();
await usarHistoria();
assert.deepEqual(await medir(principal), [900, 1600]);

// Las otras fotos de la comida, tocándolas.
await p.getByLabel("Sumar otra foto de esta comida").setInputFiles("archivos/foto-original.jpg");
await p.getByRole("button", { name: "Poner esta foto en formato historia" }).click();
await p.locator(".recorte img").waitFor();
await usarHistoria();
assert.deepEqual(await medir('img[alt="Otra foto de la comida"]'), [900, 1600]);
await p.getByLabel("Nota de la comida").fill("Asado vertical");
await p.getByRole("button", { name: "Publicar comida" }).click();
await p.waitForTimeout(1500);
assert.ok(await p.evaluate(() => window.__db.comidas.find((c) => c.descripcion === "Asado vertical")?.foto_path), "se publicó");

// En la historia: la 9:16 llena la pantalla; una 3:4 se ve entera, como siempre.
const dibujo = (w, h) => p.evaluate(([w, h]) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#b5651d"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.fillRect(w / 3, h / 3, w / 3, h / 3); return c.toDataURL("image/jpeg"); }, [w, h]);
await p.locator(".hdias").getByRole("button", { name: /^Almuerzo/ }).click();
const foto = p.locator(".hdia-visor .hdia-foto");
for (let n = 0; n < 3 && !(await foto.count()); n++) { await p.touchscreen.tap(340, 400); await p.waitForTimeout(500); }
await foto.waitFor();
const encaje = async (w, h) => {
  const src = await dibujo(w, h);
  await foto.evaluate(async (i, s) => { i.src = s; await i.decode(); }, src);
  await p.waitForTimeout(300);
  return foto.evaluate((i) => getComputedStyle(i).objectFit);
};
assert.equal(await encaje(960, 1280), "contain");
assert.equal(await encaje(1000, 1000), "contain");
assert.equal(await encaje(900, 1600), "cover");
await p.screenshot({ path: "capturas/historia-llena.png" });
assert.deepEqual(errores, []);
await b.close();
console.log("historia vertical: pruebas pasadas");
