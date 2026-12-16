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
// Tu puesto en las estrellas del grupo en el mes: promedio de lo recibido en platos con foto, solo del grupo y del mes.
const { puestoEstrellasMes } = await import("../../src/lib/wrapped.js");
const delGrupo = [
  comida("g1", "2026-11-05", { foto_path: "a" }),
  { ...comida("g2", "2026-11-06", { foto_path: "b" }), usuario_id: "u2" },
  { ...comida("g3", "2026-11-07", { foto_path: "c" }), usuario_id: "u3" },
  { ...comida("g4", "2026-11-08"), usuario_id: "u3" },
  { ...comida("g5", "2026-10-30", { foto_path: "d" }), usuario_id: "u2" },
];
const votos = [["g1", 4], ["g1", 5], ["g2", 5], ["g3", 3], ["g4", 5], ["g5", 1]].map(([comida_id, estrellas], i) => ({ comida_id, estrellas, usuario_id: `v${i}` }));
assert.deepEqual(puestoEstrellasMes({ mes: "2026-11", usuarioId: "u1", comidas: delGrupo, puntajes: votos, miembros: ["u1", "u2", "u3"] }), { puesto: 2, total: 3, promedio: 4.5, votos: 2 });
assert.equal(puestoEstrellasMes({ mes: "2026-11", usuarioId: "u1", comidas: delGrupo, puntajes: votos, miembros: ["u1"] }), null, "solo no hay puesto");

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
    if (flags.__sinCodificador) delete window.VideoEncoder;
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
await p.evaluate(() => { navigator.canShare = () => false; });
const cartel = p.getByRole("button", { name: "Ver tu resumen de noviembre" });
await cartel.waitFor({ timeout: 8000 });
// Compartir al instante: el video se arma solo en segundo plano (sin mirarlo) y queda listo para Instagram.
await p.locator(".cartel-wrapped-acciones button", { hasText: "Compartir" }).click();
const opciones = p.getByRole("dialog", { name: "Compartir tu noviembre" });
await opciones.waitFor();
const compartirIg = opciones.getByRole("button", { name: "Compartir en Instagram" });
for (let n = 0; n < 360 && !(await compartirIg.isEnabled().catch(() => false)); n++) await p.waitForTimeout(250);
assert.equal(await compartirIg.isEnabled(), true, "el video quedó listo sin mirarlo");
const [bajada] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), compartirIg.click()]);
assert.equal(bajada.suggestedFilename(), "lomada-noviembre-2026.mp4");
// Un mp4 con video H.264 y la música en AAC (lo que Instagram toma).
const bytes = fs.readFileSync(await bajada.path()).toString("latin1");
assert.ok(bytes.includes("avc1") && bytes.includes("mp4a"), "video y música");
const [guardado] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), opciones.getByRole("button", { name: "Guardar video" }).click()]);
assert.equal(guardado.suggestedFilename(), "lomada-noviembre-2026.mp4");
await p.keyboard.press("Escape");
await opciones.waitFor({ state: "detached" });

// Ver: solo para mirar, a pantalla completa (sin botones de compartir).
await cartel.click();
const dialogo = p.getByRole("dialog", { name: "Tu resumen de noviembre" });
await esperar(dialogo);
assert.equal(await dialogo.getByRole("button", { name: /Compartir|Guardar/ }).count(), 0);
assert.equal(await p.evaluate(() => document.documentElement.classList.contains("wrapped-abierto")), true, "abierto: fondo oscuro detrás");
// La música se silencia y se vuelve a prender con el parlante de arriba.
await dialogo.getByRole("button", { name: "Silenciar la música" }).click();
assert.equal(await dialogo.getByRole("button", { name: "Escuchar la música" }).getAttribute("aria-pressed"), "true");
await dialogo.getByRole("button", { name: "Escuchar la música" }).click();
// Manteniendo el dedo se frena: dice "En pausa" y la barra no avanza; al soltar sigue.
const avance = () => p.evaluate(() => Number((document.querySelector(".wrapped-avance i")?.style.transform.match(/scaleX\(([\d.e-]+)\)/) || [0, 0])[1]));
for (let n = 0; n < 40 && (await avance()) < 0.05; n++) await p.waitForTimeout(100);
const caja = await dialogo.locator(".wrapped-pantalla canvas").boundingBox();
assert.ok(caja.height > 600, `el video ocupa casi toda la pantalla (${Math.round(caja.height)} px)`);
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
const contarClaros = () => p.evaluate(() => {
  const c = document.querySelector(".wrapped canvas");
  const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let claros = 0;
  for (let i = 0; i < px.length; i += 16) if (px[i] + px[i + 1] + px[i + 2] > 300) claros++;
  return claros;
});
// Entre una pantalla y otra el lienzo queda casi negro un instante: se mira varias veces.
let dibujado = await contarClaros();
for (let n = 0; n < 25 && dibujado <= 500; n++) { await p.waitForTimeout(200); dibujado = await contarClaros(); }
assert.ok(dibujado > 500, `el lienzo tiene algo dibujado (${dibujado})`);
await dialogo.getByRole("button", { name: "Cerrar el resumen del mes" }).click();
// Al cerrar, la app vuelve a su fondo en el acto (no queda oscura mientras se va).
assert.equal(await p.evaluate(() => document.documentElement.classList.contains("wrapped-abierto")), false);
await dialogo.waitFor({ state: "detached" });
// Cerrar el cartel lo saca hasta el mes que viene.
await p.getByRole("button", { name: "Cerrar el cartel del resumen del mes" }).click();
await cartel.waitFor({ state: "detached" });
await p.reload();
await p.waitForTimeout(1500);
assert.equal(await cartel.count(), 0);
await ctx.close();

// Un celu que no arma el video solo (sin el codificador): se arma mirándolo y al terminar aparecen las sinRapido.
({ ctx, p } = await abrir("2026-12-01T21:00:00-03:00", { __con068: true, __puntajes: puntajes, __wrappedVelocidad: 8, __sinCodificador: true }));
await p.evaluate(() => { navigator.canShare = () => false; });
const sinRapido = p.getByRole("dialog", { name: "Compartir tu noviembre" });
await p.locator(".cartel-wrapped-acciones button", { hasText: "Compartir" }).click();
await esperar(sinRapido.getByRole("button", { name: "Armar mi video" }));
await sinRapido.getByRole("button", { name: "Armar mi video" }).click();
await esperar(p.getByRole("dialog", { name: "Tu resumen de noviembre" }));
await esperar(sinRapido.getByRole("button", { name: "Compartir en Instagram" }), 40);
const [mirado] = await Promise.all([p.waitForEvent("download", { timeout: 8000 }), sinRapido.getByRole("button", { name: "Compartir en Instagram" }).click()]);
// Si la grabación salió con la duración rota (como la de Chrome o Safari a veces), no se ofrece: va la imagen.
assert.match(mirado.suggestedFilename(), /^lomada-noviembre-2026\.(mp4|webm|jpg)$/);
if (!mirado.suggestedFilename().endsWith(".jpg")) assert.ok(/mp4a|Opus|A_OPUS/.test(fs.readFileSync(await mirado.path()).toString("latin1")), "el video tiene sonido");
else assert.equal(await sinRapido.getByRole("button", { name: "Guardar imagen" }).count(), 1);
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
