// La foto en formato historia: se saca con la cámara de la app a pantalla completa (lo que se ve es lo que se
// guarda, sin recortar nada) y en la historia llena la pantalla, sin margen.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
// La cámara de mentira de Chrome (una imagen que se mueve) y el permiso ya dado.
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const errores = [];
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, permissions: ["camera"] });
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
const forma = ([w, h]) => w / h;

// Sacar la foto: la cámara ocupa toda la pantalla.
await p.getByRole("button", { name: "Foto de la comida", exact: true }).click();
const camara = p.getByRole("dialog", { name: "Sacar la foto en formato historia" });
await camara.waitFor();
const vista = await camara.locator("video").boundingBox();
assert.deepEqual([vista.width, vista.height], [390, 844], "pantalla completa");
const disparo = camara.getByRole("button", { name: "Sacar la foto" });
await assert.doesNotReject(() => p.waitForFunction(() => !document.querySelector(".camara-disparo").disabled, null, { timeout: 8000 }));
await p.waitForTimeout(500);
await p.screenshot({ path: "capturas/camara-historia.png" });
await disparo.click();
await camara.getByRole("img", { name: "La foto que sacaste" }).waitFor();
// Repetir y volver a sacarla.
await camara.getByRole("button", { name: "Repetir" }).click();
await p.waitForFunction(() => document.querySelector(".camara-disparo") && !document.querySelector(".camara-disparo").disabled, null, { timeout: 8000 });
await disparo.click();
await camara.getByRole("button", { name: "Usar foto" }).click();
await camara.waitFor({ state: "detached" });
const principal = await medir('img[alt="Foto de la comida"]');
assert.ok(Math.abs(forma(principal) - 390 / 844) < 0.01, `con la forma de la pantalla: ${principal}`);
assert.ok(principal[0] * principal[1] <= 1_500_000, `no pesa más que una foto común: ${principal}`);
// La cámara se apagó al cerrar.
assert.equal(await p.evaluate(() => document.querySelector("video")), null);

// Una foto más de la comida, también en vertical.
await p.getByRole("button", { name: "Sumar otra foto de esta comida" }).click();
await camara.waitFor();
await p.waitForFunction(() => !document.querySelector(".camara-disparo").disabled, null, { timeout: 8000 });
await disparo.click();
await camara.getByRole("button", { name: "Usar foto" }).click();
await camara.waitFor({ state: "detached" });
assert.ok(Math.abs(forma(await medir('img[alt="Otra foto de la comida"]')) - 390 / 844) < 0.01);
// Desde la cámara también se puede elegir de la galería (la foto va entera, sin recortar).
await p.getByRole("button", { name: "Sacar de nuevo la foto de la comida" }).click();
await camara.waitFor();
await camara.getByLabel("Elegir de la galería").setInputFiles("archivos/foto-original.jpg");
await camara.waitFor({ state: "detached" });
await p.waitForTimeout(500);
assert.deepEqual(await medir('img[alt="Foto de la comida"]'), [960, 1280], "la de la galería, entera");
await p.screenshot({ path: "capturas/historia-carga.png" });
await p.getByLabel("Nota de la comida").fill("Asado vertical");
await p.getByRole("button", { name: "Publicar comida" }).click();
await p.waitForTimeout(1500);
assert.ok(await p.evaluate(() => window.__db.comidas.find((c) => c.descripcion === "Asado vertical")?.foto_path), "se publicó");

// En la historia: la vertical llena la pantalla; una 3:4 o una cuadrada se ven enteras, como siempre.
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
assert.equal(await encaje(832, 1800), "cover", "la sacada con la cámara");
assert.equal(await encaje(900, 1600), "cover", "una 9:16");
await p.screenshot({ path: "capturas/historia-llena.png" });
await p.keyboard.press("Escape");
await ctx.close();

// Sin permiso para la cámara: lo explica y deja elegir de la galería.
const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx2.route(/\/api\//, (r) => r.fulfill({ status: 503, json: { error: "sin ia" } }));
await ctx2.addInitScript(() => {
  localStorage.setItem("comidas-bienvenida", "vista");
  navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
});
const p2 = await ctx2.newPage();
p2.on("pageerror", (e) => errores.push(e.message));
await p2.goto("http://localhost:5199");
await p2.waitForTimeout(1200);
await p2.locator(".boton-subir").click();
await p2.getByRole("button", { name: "Foto de la comida", exact: true }).click();
assert.match(await p2.getByRole("alert").innerText(), /permiso/);
await p2.getByLabel("Elegir de la galería").setInputFiles("archivos/foto-original.jpg");
await p2.locator('img[alt="Foto de la comida"]').waitFor();
assert.deepEqual(errores, []);
await b.close();
console.log("historia vertical: pruebas pasadas");
