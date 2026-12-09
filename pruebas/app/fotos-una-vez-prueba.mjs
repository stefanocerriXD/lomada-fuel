// Cada foto se baja de Supabase UNA sola vez (lo que más gasta del plan gratis). Con el service worker (public/sw.js)
// la foto se baja y se guarda en el celu en el mismo paso; antes, en Safari (WebKit), mostrarla y guardarla eran dos
// descargas. Se prueba con el sw.js y el fotosGuardadas.js de verdad, en Chrome y en WebKit (el motor del iPhone),
// contra un servidor que hace de Storage (con su cache de una hora y CORS abierto) y cuenta los pedidos.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { chromium, webkit } from "playwright-core";

const raiz = new URL("../../", import.meta.url);
const sw = fs.readFileSync(new URL("public/sw.js", raiz), "utf8");
const guardadas = fs.readFileSync(new URL("src/lib/fotosGuardadas.js", raiz), "utf8");
const jpg = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");

let pedidos = [];
const storage = http.createServer((req, res) => {
  pedidos.push(req.url);
  res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "max-age=3600", "access-control-allow-origin": "*", "content-length": jpg.length });
  res.end(jpg);
}).listen(5311);
const pagina = http.createServer((req, res) => {
  const tipo = (t) => ({ "content-type": t, "cache-control": "no-store" });
  if (req.url === "/sw.js") { res.writeHead(200, tipo("text/javascript")); return res.end(sw); }
  if (req.url === "/fotosGuardadas.js") { res.writeHead(200, tipo("text/javascript")); return res.end(guardadas); }
  res.writeHead(200, tipo("text/html"));
  res.end("<!doctype html><body></body>");
}).listen(5312);

const firmada = (ruta, token) => `http://localhost:5311/storage/v1/object/sign/fotos/${ruta}?token=${token}`;
const desdeStorage = (ruta) => pedidos.filter((u) => u.includes(`/fotos/${ruta}`)).length;

for (const [nombre, motor, opciones] of [["chrome", chromium, { channel: "chrome" }], ["webkit", webkit, {}]]) {
  pedidos = [];
  const b = await motor.launch({ headless: true, ...opciones });
  const p = await b.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  await p.goto("http://localhost:5312/");
  // Como la app: registra el service worker y espera a que tome el control.
  const controlado = await p.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((ok) => { navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }); setTimeout(ok, 3000); });
    return Boolean(navigator.serviceWorker.controller);
  });
  assert.ok(controlado, `${nombre}: el service worker toma el control`);

  // Se muestra una foto (con el aviso de "load" que la guarda, como en la app).
  const mostrar = (url, ruta) => p.evaluate(async ({ url, ruta }) => {
    const { recordarLinks } = await import("/fotosGuardadas.js");
    recordarLinks([{ ruta, url }]);
    await new Promise((ok, mal) => { const i = new Image(); i.onload = ok; i.onerror = () => mal(new Error("no cargó")); i.src = url; document.body.append(i); });
    await new Promise((ok) => setTimeout(ok, 1500));
  }, { url, ruta });
  await mostrar(firmada("u1/a.jpg", "uno"), "u1/a.jpg");
  assert.equal(desdeStorage("u1/a.jpg"), 1, `${nombre}: mostrarla y guardarla es una sola descarga (${pedidos})`);
  const enElCelu = await p.evaluate(async () => Boolean(await (await caches.open("lomada-fotos-v1")).match(`/foto-guardada/${encodeURIComponent("u1/a.jpg")}`)));
  assert.ok(enElCelu, `${nombre}: quedó guardada en el celu`);

  // La misma foto con otro link firmado (cada hora cambia): sale del celu, sin bajarla de nuevo.
  await mostrar(firmada("u1/a.jpg", "dos"), "u1/a.jpg");
  assert.equal(desdeStorage("u1/a.jpg"), 1, `${nombre}: con link nuevo sale del celu`);
  // Lo que guardó el service worker lo encuentra la app (fotosGuardadas) como link local.
  const local = await p.evaluate(async () => (await import("/fotosGuardadas.js")).fotosGuardadas(["u1/a.jpg"]).then((r) => r["u1/a.jpg"] || ""));
  assert.match(local, /^blob:/, `${nombre}: la app la abre desde el celu`);
  // Otra foto distinta: una descarga.
  await mostrar(firmada("u2/b.jpg", "uno"), "u2/b.jpg");
  assert.equal(desdeStorage("u2/b.jpg"), 1);
  assert.deepEqual(errores, []);
  console.log(`${nombre}: ok (${pedidos.length} descargas para 2 fotos vistas 3 veces)`);
  await b.close();
}
storage.close();
pagina.close();
console.log("fotos-una-vez: pasaron");
