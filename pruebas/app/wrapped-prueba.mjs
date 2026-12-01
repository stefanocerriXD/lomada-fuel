import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright-core";

// Las cuentas del mes (sin navegador).
const { armarWrapped, mesAnterior, wrappedListo, nombreMes } = await import("../../src/lib/wrapped.js");
assert.equal(mesAnterior("2026-12-02"), "2026-11");
assert.equal(mesAnterior("2027-01-03"), "2026-12");
assert.equal(nombreMes("2026-11"), "noviembre");
assert.ok(wrappedListo("2026-12-05") && !wrappedListo("2026-12-06"));
const comida = (id, fecha, extra = {}) => ({ id, usuario_id: "u1", tipo: "almuerzo", fecha, calorias: 600, proteinas: 30, carbohidratos: 60, grasas: 20, alimentos: [], ...extra });
const w = armarWrapped({
  mes: "2026-11",
  usuarioId: "u1",
  comidas: [
    comida("a", "2026-11-01", { foto_path: "x", alimentos: [{ nombre: "Pollo" }, { nombre: "Arroz" }] }),
    comida("b", "2026-11-02", { foto_path: "y", fotos_extra: ["y2"], alimentos: [{ nombre: "pollo" }] }),
    comida("c", "2026-11-03", { alimentos: [{ nombre: "Pollo" }, { nombre: "Importado" }] }),
    comida("d", "2026-11-10", { tipo: "fiesta", alimentos: [{ nombre: "Fernet" }, { nombre: "Fernet" }] }),
    comida("e", "2026-10-31", { foto_path: "z" }),
    comida("f", "2026-11-04", { usuario_id: "u2", foto_path: "w" }),
  ],
  puntajes: [
    { comida_id: "a", usuario_id: "u2", estrellas: 4, creado_en: "2026-11-01T20:00:00Z" },
    { comida_id: "b", usuario_id: "u2", estrellas: 5, creado_en: "2026-11-02T20:00:00Z" },
    { comida_id: "b", usuario_id: "u3", estrellas: 5, creado_en: "2026-11-02T21:00:00Z" },
    { comida_id: "f", usuario_id: "u1", estrellas: 3, creado_en: "2026-11-04T21:00:00Z" },
    { comida_id: "c", usuario_id: "u2", estrellas: 5, creado_en: "2026-11-03T21:00:00Z" },
  ],
  medallas: [{ usuario_id: "u1", codigo: "chef_semana:2026-11-02" }, { usuario_id: "u1", codigo: "chef_semana:2026-10-26" }],
  agua: [{ usuario_id: "u1", fecha: "2026-11-01", ml: 2500 }, { usuario_id: "u1", fecha: "2026-11-02", ml: 1000 }],
  registros: [{ fecha: "2026-11-01", codigo: "gym" }, { fecha: "2026-11-01", codigo: "creatina" }, { fecha: "2026-11-05", codigo: "gym" }],
});
assert.equal(w.comidas, 3, "sin la fiesta, sin otro mes, sin otro usuario");
assert.equal(w.fotos, 3);
assert.equal(w.dias, 4);
assert.equal(w.racha, 3);
assert.equal(w.diasDelMes, 30);
assert.deepEqual(w.masComido[0], { nombre: "Pollo", veces: 3 });
assert.equal(w.mejores.length, 2, "la comida sin foto no cuenta (no se vota)");
assert.equal(w.mejores[0].comida.id, "b");
assert.equal(w.votosRecibidos, 3);
assert.equal(w.diste, 1);
assert.equal(w.semanasChef, 1);
assert.equal(w.noches, 1);
assert.equal(w.vasos, 2);
assert.equal(w.litros, 3.5);
assert.equal(w.diasGym, 2);
assert.deepEqual(w.macrosDia, { p: 30, c: 60, g: 20 }, "promedio de macros por día");

// En la app: el 1 de diciembre aparece el cartel con noviembre; se ve, se graba y se comparte.
const b = await chromium.launch({ channel: "chrome", headless: true });
const errores = [];
async function abrir(fecha, flags = {}, ruta = "/") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: "America/Argentina/Buenos_Aires" });
  await ctx.route(/\/api\//, (r) => r.fulfill({ json: { disponible: false, conectado: false, resultados: [] } }));
  await ctx.addInitScript(({ destino, flags }) => {
    localStorage.setItem("comidas-bienvenida", "vista");
    localStorage.setItem("lomada-guia-historias-estrellas", "vista");
    Object.assign(window, flags);
    const Real = Date;
    const corrimiento = new Real(destino).getTime() - Real.now();
    class Corrido extends Real {
      constructor(...a) { super(...(a.length ? a : [Real.now() + corrimiento])); }
      static now() { return Real.now() + corrimiento; }
    }
    window.Date = Corrido;
  }, { destino: fecha, flags });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errores.push(e.message));
  await p.goto(`http://localhost:5199${ruta}`);
  await p.waitForTimeout(1500);
  return { ctx, p };
}

// Mientras el video se graba, las esperas de Playwright se traban: se espera mirando cada 200 ms.
async function esperar(locator, segundos = 10) {
  for (let n = 0; n < segundos * 5; n++) {
    if (await locator.count()) return;
    await new Promise((ok) => setTimeout(ok, 200));
  }
  throw new Error(`no apareció: ${locator}`);
}

const puntajes = [{ comida_id: "c6", usuario_id: "u2", estrellas: 5 }, { comida_id: "c6", usuario_id: "u3", estrellas: 4 }];
// A 3x: rápido, pero con tiempo para probar la pausa antes de que termine.
let { ctx, p } = await abrir("2026-12-01T21:00:00-03:00", { __con068: true, __puntajes: puntajes, __wrappedVelocidad: 3 });
const cartel = p.getByRole("button", { name: "Ver tu resumen de noviembre" });
await cartel.waitFor({ timeout: 8000 });
// Compartir desde el cartel, sin haberlo visto: ofrece armar el video (se arma mientras se mira).
await p.locator(".cartel-wrapped-acciones button", { hasText: "Compartir" }).click();
const opciones = p.getByRole("dialog", { name: "Compartir tu noviembre" });
await opciones.waitFor();
await opciones.getByRole("button", { name: "Armar mi video" }).click();
await opciones.waitFor({ state: "detached" });
const dialogo = p.getByRole("dialog", { name: "Tu resumen de noviembre" });
await esperar(dialogo);
// La música se silencia y se vuelve a prender con el parlante de arriba.
await dialogo.getByRole("button", { name: "Silenciar la música" }).click();
assert.equal(await dialogo.getByRole("button", { name: "Escuchar la música" }).getAttribute("aria-pressed"), "true");
await dialogo.getByRole("button", { name: "Escuchar la música" }).click();
// Manteniendo el dedo se frena: dice "En pausa" y la barra no avanza; al soltar sigue.
const avance = () => p.evaluate(() => Number((document.querySelector(".wrapped-avance i")?.style.transform.match(/scaleX\(([\d.e-]+)\)/) || [0, 0])[1]));
for (let n = 0; n < 40 && (await avance()) < 0.05; n++) await p.waitForTimeout(100);
const caja = await dialogo.locator(".wrapped-pantalla canvas").boundingBox();
await p.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
await p.mouse.down();
await p.waitForTimeout(500);
assert.equal(await dialogo.getByText("En pausa").count(), 1);
const frenado = await avance();
await p.waitForTimeout(700);
assert.equal(await avance(), frenado, "en pausa no avanza");
await p.mouse.up();
for (let n = 0; n < 30 && (await avance()) <= frenado; n++) await p.waitForTimeout(100);
assert.equal(await dialogo.getByText("En pausa").count(), 0);
assert.ok((await avance()) > frenado, "al soltar sigue");
// Mientras graba, el lienzo se dibuja a cada cuadro: se espera mirando cada medio segundo.
// La barra de compartir está desde el principio: mientras graba, el botón dice "Preparando el video" y no se puede tocar.
const compartirIg = dialogo.getByRole("button", { name: "Compartir en Instagram" });
assert.equal(await compartirIg.count(), 1);
for (let n = 0; n < 60 && !(await compartirIg.isEnabled()); n++) await p.waitForTimeout(500);
assert.equal(await dialogo.getByRole("button", { name: "Guardar video" }).isEnabled(), true);
const datos = await p.evaluate(() => {
  const c = document.querySelector(".wrapped canvas");
  const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let claros = 0;
  for (let i = 0; i < px.length; i += 400) if (px[i] + px[i + 1] + px[i + 2] > 300) claros++;
  return { claros };
});
assert.ok(datos.claros > 20, "el lienzo tiene algo dibujado");
// El video sale como archivo; compartir sin menú del celu lo descarga.
await p.evaluate(() => { navigator.canShare = () => false; });
const [bajada] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), dialogo.getByRole("button", { name: "Compartir en Instagram" }).click()]);
assert.match(bajada.suggestedFilename(), /^lomada-noviembre-2026\.(mp4|webm)$/);
// El video trae la música (pista de audio AAC u Opus adentro del archivo).
const bytes = fs.readFileSync(await bajada.path()).toString("latin1");
assert.ok(/mp4a|Opus|A_OPUS/.test(bytes), "el video tiene sonido");
// Guardar video lo baja (en iPhone abre el menú, que trae "Guardar video").
const [guardado] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), dialogo.getByRole("button", { name: "Guardar video" }).click()]);
assert.match(guardado.suggestedFilename(), /^lomada-noviembre-2026\.(mp4|webm)$/);
const [imagen] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), dialogo.getByRole("button", { name: "Imagen" }).click()]);
assert.equal(imagen.suggestedFilename(), "lomada-noviembre-2026.jpg");
await p.screenshot({ path: "capturas/wrapped.png" });
assert.equal(await p.evaluate(() => document.documentElement.classList.contains("wrapped-abierto")), true, "abierto: fondo oscuro detrás");
await dialogo.getByRole("button", { name: "Cerrar el resumen del mes" }).click();
// Al cerrar, la app vuelve a su fondo en el acto (no queda oscura mientras se va).
assert.equal(await p.evaluate(() => document.documentElement.classList.contains("wrapped-abierto")), false);
await dialogo.waitFor({ state: "detached" });
// Cerrar el cartel lo saca hasta el mes que viene.
// Ya visto, el video queda guardado: Compartir en el cartel lo comparte al toque (sin volver a pasarlo).
await p.locator(".cartel-wrapped-acciones button", { hasText: "Compartir" }).click();
await opciones.getByRole("button", { name: "Compartir en Instagram" }).waitFor({ timeout: 5000 });
const [delCartel] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), opciones.getByRole("button", { name: "Compartir en Instagram" }).click()]);
assert.match(delCartel.suggestedFilename(), /^lomada-noviembre-2026\.(mp4|webm)$/);
await p.keyboard.press("Escape");
await opciones.waitFor({ state: "detached" });
// Y al abrirlo de nuevo, el video guardado ya se comparte desde el primer segundo.
await cartel.click();
await esperar(dialogo);
assert.equal(await dialogo.getByRole("button", { name: "Compartir en Instagram" }).isEnabled(), true);
await dialogo.getByRole("button", { name: "Cerrar el resumen del mes" }).click();
await dialogo.waitFor({ state: "detached" });
await p.getByRole("button", { name: "Cerrar el cartel del resumen del mes" }).click();
await cartel.waitFor({ state: "detached" });
await p.reload();
await p.waitForTimeout(1500);
assert.equal(await cartel.count(), 0);
await ctx.close();

// El día 10 no hay cartel, pero desde el perfil se ve el mes que va corriendo.
({ ctx, p } = await abrir("2026-12-10T21:00:00-03:00", { __wrappedVelocidad: 8 }));
assert.equal(await p.getByRole("button", { name: /Ver tu resumen de/ }).count(), 0);
await p.getByRole("button", { name: "Perfil", exact: true }).first().click();
await p.getByRole("button", { name: "Tu mes" }).click();
await p.getByRole("dialog", { name: "Tu resumen de diciembre" }).waitFor({ timeout: 8000 });
await ctx.close();

// Desde el aviso del mes (?vista=wrapped) se abre solo, con el mes anterior.
({ ctx, p } = await abrir("2026-12-02T10:00:00-03:00", { __wrappedVelocidad: 8 }, "/?vista=wrapped"));
await p.getByRole("dialog", { name: "Tu resumen de noviembre" }).waitFor({ timeout: 8000 });
await ctx.close();

await b.close();
assert.deepEqual(errores, []);
console.log("ok wrapped");
