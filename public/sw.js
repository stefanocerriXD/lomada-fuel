// Recibe notificaciones y guarda las fotos. No guarda páginas en caché, así la app siempre abre actualizada.
// Lo que va al chat suma uno al número del ícono; al abrir la app se pone el número exacto.

// Sin páginas guardadas, la versión nueva puede tomar el control enseguida.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

// Fotos (lo que más gasta de Supabase): cada una se baja UNA vez y queda guardada en el celu en el mismo paso.
// Antes la pantalla la mostraba y después la app la volvía a pedir para guardarla: en el iPhone eso era bajarla dos
// veces. Si ya está guardada, sale del celu aunque el link firmado sea otro. Mismo lugar que src/lib/fotosGuardadas.js.
const FOTOS = "lomada-fotos-v1";
const claveFoto = (ruta) => `/foto-guardada/${encodeURIComponent(ruta)}`;
const esFoto = (ruta) => /\.(jpe?g|png|gif|webp|heic)$/i.test(ruta);
const enCurso = new Map();

async function foto(url, ruta, pedido) {
  let cache = null;
  try {
    cache = await caches.open(FOTOS);
    if (enCurso.has(ruta)) await enCurso.get(ruta);
    const guardada = await cache.match(claveFoto(ruta));
    if (guardada) return guardada;
  } catch {
    // Sin lugar para guardar: se baja como siempre.
  }
  let resp;
  try {
    resp = await fetch(url, { mode: "cors", credentials: "omit" });
  } catch {
    return fetch(pedido);
  }
  if (cache && resp.ok && (resp.headers.get("content-type") || "").startsWith("image/")) {
    const guardando = cache.put(claveFoto(ruta), resp.clone()).catch(() => {}).finally(() => enCurso.delete(ruta));
    enCurso.set(ruta, guardando);
  }
  return resp;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  const partes = url.pathname.match(/\/storage\/v1\/object\/sign\/fotos\/(.+)$/);
  if (!partes) return;
  let ruta;
  try {
    ruta = decodeURIComponent(partes[1]);
  } catch {
    return;
  }
  if (!esFoto(ruta)) return;
  const respuesta = foto(url.href, ruta, pedido);
  evento.respondWith(respuesta);
  evento.waitUntil(respuesta.then(() => enCurso.get(ruta)).catch(() => {}));
});
async function sumarInsignia() {
  try {
    const cache = await caches.open("lomada-insignia");
    const guardado = await cache.match("/insignia");
    const n = (Number(guardado ? await guardado.text() : 0) || 0) + 1;
    await cache.put("/insignia", new Response(String(n)));
    await self.navigator.setAppBadge?.(n);
  } catch {
    // Sin soporte de número en el ícono.
  }
}

self.addEventListener("push", (evento) => {
  const datos = evento.data ? evento.data.json() : {};
  evento.waitUntil(
    Promise.all([
      self.registration.showNotification(datos.titulo || "Lomada Fuel", {
        body: datos.cuerpo || "",
        icon: "/disco-192.png",
        badge: "/disco-192.png",
        data: { vista: datos.vista || "chat" },
      }),
      (datos.vista || "chat") === "chat" ? sumarInsignia() : null,
    ]),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const url = `/?vista=${encodeURIComponent(evento.notification.data?.vista || "chat")}`;
  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => "focus" in v);
      if (!abierta) return self.clients.openWindow(url);
      abierta.navigate?.(url);
      return abierta.focus();
    }),
  );
});
