// El Wrapped del mes para Instagram: un video 9:16 que se dibuja y se graba en el celu (canvas + MediaRecorder),
// sin servicios de afuera. Si el celu no graba video, sale una imagen (el cuadro final).
import { cargarFoto, dibujarCubriendo, logoApp, redondeado, renglones } from "./imagenInstagram.js";
import { tipoInfo } from "./macros.js";

const W = 1080;
const H = 1920;
const ACENTO = "#e8582a";
const DORADO = "#ffc94d";
const CREMA = "#fff4e8";
const miles = (n) => Math.round(n).toLocaleString("es-AR");
const decimal = (n) => (Math.round(n * 10) / 10).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nombrePlato = (c) => c.descripcion || tipoInfo(c.tipo).texto;
const mayus = (t) => t.toLocaleUpperCase("es-AR");

// Curvas: entra rápido y frena; y un valor entre 0 y 1 a partir de un momento.
const frenar = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const desde = (t, inicio, dura = 0.6) => frenar((t - inicio) / dura);

// ---------- Dibujo ----------
function texto(ctx, str, x, y, { tam = 40, peso = 700, color = "#fff", alinear = "left", alfa = 1, sube = 0 } = {}) {
  if (alfa <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alfa;
  ctx.font = `${peso} ${tam}px Poppins, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = alinear;
  ctx.fillText(str, x, y + (1 - alfa) * sube);
  ctx.restore();
}

function estrella(ctx, cx, cy, r, relleno) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radio = i % 2 ? r * 0.45 : r;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx[i ? "lineTo" : "moveTo"](cx + Math.cos(ang) * radio, cy + Math.sin(ang) * radio);
  }
  ctx.closePath();
  ctx.fillStyle = relleno;
  ctx.fill();
}

function estrellas(ctx, promedio, cx, cy, r, alfa = 1) {
  ctx.save();
  ctx.globalAlpha *= alfa;
  const paso = r * 2.3;
  const x0 = cx - paso * 2;
  for (let i = 0; i < 5; i++) {
    const lleno = Math.min(1, Math.max(0, promedio - i));
    const x = x0 + i * paso;
    estrella(ctx, x, cy, r, "rgba(255,255,255,0.22)");
    if (lleno > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - r, cy - r, r * 2 * lleno, r * 2);
      ctx.clip();
      estrella(ctx, x, cy, r, DORADO);
      ctx.restore();
    }
  }
  ctx.restore();
}

// Fondo oscuro con dos manchas de color que se mueven despacio.
function fondo(ctx, t, tono = 0) {
  ctx.fillStyle = "#120a06";
  ctx.fillRect(0, 0, W, H);
  const manchas = [
    [W * (0.82 + Math.sin(t * 0.5 + tono) * 0.08), H * (0.12 + Math.cos(t * 0.4) * 0.04), 900, tono ? "rgba(91,147,236,0.45)" : "rgba(232,88,42,0.55)"],
    [W * (0.15 + Math.cos(t * 0.35 + tono) * 0.1), H * (0.86 + Math.sin(t * 0.3) * 0.04), 1000, tono ? "rgba(232,88,42,0.35)" : "rgba(220,107,182,0.32)"],
  ];
  for (const [x, y, r, color] of manchas) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(18,10,6,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

function pie(ctx, alfa = 1) {
  ctx.save();
  ctx.globalAlpha *= alfa;
  logoApp(ctx, W / 2 - 150, H - 150, 56);
  ctx.font = "800 30px Poppins, sans-serif";
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText("LOMADA FUEL", W / 2 - 80, H - 121);
  ctx.textBaseline = "alphabetic";
  ctx.restore();
}

function fotoRedonda(ctx, img, x, y, w, h, r, zoom = 1) {
  ctx.save();
  redondeado(ctx, x, y, w, h, r);
  ctx.clip();
  if (img) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.translate(cx, cy);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    dibujarCubriendo(ctx, img, x, y, w, h);
  } else {
    ctx.fillStyle = "#2a1a10";
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

// ---------- Escenas ----------
function armarEscenas(w, imgs) {
  const mes = mayus(w.nombre);
  const escenas = [];

  escenas.push({
    dura: 2.8,
    dibujar(ctx, t) {
      fondo(ctx, t);
      const s = desde(t, 0.05, 0.8);
      ctx.save();
      ctx.translate(W / 2, 640);
      ctx.scale(0.5 + s * 0.5, 0.5 + s * 0.5);
      ctx.rotate((1 - s) * -0.4);
      ctx.globalAlpha = s;
      logoApp(ctx, -110, -110, 220);
      ctx.restore();
      texto(ctx, "ASÍ FUE MI", W / 2, 920, { tam: 52, peso: 700, color: CREMA, alinear: "center", alfa: desde(t, 0.4), sube: 40 });
      const tam = Math.min(190, 1500 / Math.max(5, mes.length));
      texto(ctx, mes, W / 2, 920 + tam + 20, { tam, peso: 800, color: ACENTO, alinear: "center", alfa: desde(t, 0.6), sube: 60 });
      texto(ctx, `en Lomada Fuel · ${w.mes.slice(0, 4)}`, W / 2, 1220, { tam: 40, peso: 600, color: "rgba(255,255,255,0.75)", alinear: "center", alfa: desde(t, 0.9), sube: 30 });
    },
  });

  const filas = [
    [w.comidas, w.comidas === 1 ? "comida cargada" : "comidas cargadas"],
    [w.fotos, w.fotos === 1 ? "foto" : "fotos"],
    [w.dias, `de ${w.diasDelMes} días con algo cargado`],
    w.racha > 1 && [w.racha, "días seguidos de racha"],
  ].filter(Boolean);
  escenas.push({
    dura: 3.2,
    dibujar(ctx, t) {
      fondo(ctx, t + 3, 1);
      texto(ctx, `MI ${mes} EN NÚMEROS`, 110, 380, { tam: 40, peso: 800, color: ACENTO, alfa: desde(t, 0.05) });
      filas.forEach(([valor, rotulo], i) => {
        const inicio = 0.25 + i * 0.32;
        const a = desde(t, inicio);
        const y = 600 + i * 300;
        texto(ctx, miles(valor * desde(t, inicio, 1.1)), 110, y, { tam: 170, peso: 800, alfa: a, sube: 50 });
        texto(ctx, rotulo, 116, y + 70, { tam: 42, peso: 600, color: "rgba(255,255,255,0.78)", alfa: a, sube: 50 });
      });
      pie(ctx, desde(t, 0.6));
    },
  });

  if (w.mejores.length) {
    escenas.push({
      dura: 3.2,
      dibujar(ctx, t) {
        fondo(ctx, t + 6);
        texto(ctx, w.mejores.length > 1 ? "MIS MEJORES PLATOS" : "MI MEJOR PLATO", W / 2, 300, { tam: 64, peso: 800, alinear: "center", alfa: desde(t, 0.05), sube: 30 });
        w.mejores.forEach((p, i) => {
          const a = desde(t, 0.3 + i * 0.3, 0.7);
          const y = 400 + i * 440;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate((1 - a) * 160, 0);
          ctx.fillStyle = "rgba(255,255,255,0.08)";
          redondeado(ctx, 90, y, W - 180, 400, 44);
          ctx.fill();
          fotoRedonda(ctx, imgs.mejores[i], 110, y + 20, 360, 360, 32);
          texto(ctx, `#${i + 1}`, 510, y + 110, { tam: 80, peso: 800, color: i ? CREMA : DORADO });
          ctx.font = "700 40px Poppins, sans-serif";
          renglones(ctx, nombrePlato(p.comida), W - 620, 2).forEach((l, n) => texto(ctx, l, 510, y + 180 + n * 50, { tam: 40, peso: 700 }));
          estrellas(ctx, p.promedio, 625, y + 330, 24);
          texto(ctx, decimal(p.promedio), 790, y + 345, { tam: 36, peso: 800, color: DORADO });
          ctx.restore();
        });
      },
    });
  }

  if (w.masComido.length) {
    escenas.push({
      dura: 3.2,
      dibujar(ctx, t) {
        fondo(ctx, t + 9, 1);
        texto(ctx, "LO QUE MÁS COMÍ", 110, 420, { tam: 44, peso: 800, color: ACENTO, alfa: desde(t, 0.05) });
        w.masComido.forEach((m, i) => {
          const a = desde(t, 0.3 + i * 0.3);
          const y = 600 + i * 230;
          ctx.font = "800 84px Poppins, sans-serif";
          const nombre = renglones(ctx, m.nombre, W - 220, 1)[0];
          texto(ctx, nombre, 110, y, { tam: 84, peso: 800, alfa: a, sube: 40 });
          texto(ctx, `${m.veces} ${m.veces === 1 ? "vez" : "veces"}`, 114, y + 66, { tam: 40, peso: 600, color: "rgba(255,255,255,0.7)", alfa: a, sube: 40 });
        });
        if (w.promedio) {
          const a = desde(t, 1.3);
          texto(ctx, "Y un promedio de", 110, 1420, { tam: 40, peso: 600, color: CREMA, alfa: a });
          texto(ctx, `${miles(w.promedio * desde(t, 1.3, 1))} kcal`, 110, 1540, { tam: 110, peso: 800, color: DORADO, alfa: a, sube: 30 });
          texto(ctx, "por día", 114, 1600, { tam: 40, peso: 600, color: CREMA, alfa: a });
        }
        pie(ctx, desde(t, 0.6));
      },
    });
  }

  const extras = [
    w.semanasChef > 0 && [w.semanasChef, w.semanasChef === 1 ? "semana de chef" : "semanas de chef"],
    w.votosRecibidos > 0 && [w.votosRecibidos, w.votosRecibidos === 1 ? "estrella recibida" : "votos a mis platos"],
    w.diasGym > 0 && [w.diasGym, w.diasGym === 1 ? "día de gym" : "días de gym"],
    w.litros > 0 && [w.litros, "litros de agua", true],
    w.noches > 0 && [w.noches, w.noches === 1 ? "noche de fiesta" : "noches de fiesta"],
    w.diste > 0 && [w.diste, "platos que puntué"],
  ].filter(Boolean).slice(0, 4);
  if (extras.length >= 2) {
    escenas.push({
      dura: 2.8,
      dibujar(ctx, t) {
        fondo(ctx, t + 12);
        texto(ctx, "Y ADEMÁS", W / 2, 440, { tam: 64, peso: 800, alinear: "center", alfa: desde(t, 0.05), sube: 30 });
        extras.forEach(([valor, rotulo, conComa], i) => {
          const a = desde(t, 0.25 + i * 0.22, 0.6);
          const x = 90 + (i % 2) * 460;
          const y = 560 + Math.floor(i / 2) * 470;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(0, (1 - a) * 60);
          ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.09)" : "rgba(232,88,42,0.3)";
          redondeado(ctx, x, y, 440, 420, 44);
          ctx.fill();
          const v = valor * desde(t, 0.25 + i * 0.22, 1);
          texto(ctx, conComa ? decimal(v) : miles(v), x + 220, y + 220, { tam: 130, peso: 800, alinear: "center" });
          ctx.font = "600 36px Poppins, sans-serif";
          renglones(ctx, rotulo, 380, 2).forEach((l, n) => texto(ctx, l, x + 220, y + 300 + n * 44, { tam: 36, peso: 600, color: CREMA, alinear: "center" }));
          ctx.restore();
        });
        pie(ctx, desde(t, 0.6));
      },
    });
  }

  // Cierre: el mosaico de fotos, el mes y los números. Es también la imagen cuando no hay video.
  escenas.push({
    dura: 3.4,
    dibujar(ctx, t) {
      fondo(ctx, t + 15);
      const mosaico = imgs.mosaico.slice(0, 6);
      // Con pocas fotos van más grandes; todo el bloque queda centrado en la pantalla.
      const lado = mosaico.length === 1 ? 560 : mosaico.length === 2 || mosaico.length === 4 ? 420 : 300;
      const espacio = 24;
      const columnas = mosaico.length === 4 ? 2 : Math.min(3, Math.max(1, mosaico.length));
      const filasMosaico = Math.ceil(mosaico.length / columnas) || 0;
      const x0 = (W - (columnas * lado + (columnas - 1) * espacio)) / 2;
      const tam = Math.min(150, 1300 / Math.max(5, mes.length));
      const altoMosaico = mosaico.length ? filasMosaico * (lado + espacio) + 110 : 0;
      const arriba = Math.max(160, (H - 260 - (altoMosaico + tam + 6 + 110 + 240)) / 2);
      mosaico.forEach((img, i) => {
        const a = desde(t, 0.05 + i * 0.08, 0.5);
        const x = x0 + (i % columnas) * (lado + espacio);
        const y = arriba + Math.floor(i / columnas) * (lado + espacio);
        ctx.save();
        ctx.globalAlpha = a;
        fotoRedonda(ctx, img, x, y + (1 - a) * 40, lado, lado, 36, 1 + (1 - a) * 0.2);
        ctx.restore();
      });
      const base = arriba + (altoMosaico || 60);
      texto(ctx, "MI", W / 2, base, { tam: 46, peso: 700, color: CREMA, alinear: "center", alfa: desde(t, 0.5) });
      texto(ctx, mes, W / 2, base + tam + 6, { tam, peso: 800, color: ACENTO, alinear: "center", alfa: desde(t, 0.6), sube: 30 });
      const datos = [
        [miles(w.comidas), w.comidas === 1 ? "comida" : "comidas"],
        [miles(w.fotos), w.fotos === 1 ? "foto" : "fotos"],
        [`${w.dias}/${w.diasDelMes}`, "días"],
        w.mejores[0] ? [decimal(w.mejores[0].promedio), "mejor plato"] : w.promedio ? [miles(w.promedio), "kcal por día"] : [miles(w.racha), "de racha"],
      ];
      const yDatos = base + tam + 110;
      datos.forEach(([valor, rotulo], i) => {
        const a = desde(t, 0.8 + i * 0.12);
        const x = 90 + i * 225 + 112;
        texto(ctx, valor, x, yDatos + 70, { tam: 62, peso: 800, alinear: "center", alfa: a, sube: 20 });
        texto(ctx, rotulo, x, yDatos + 120, { tam: 30, peso: 600, color: "rgba(255,255,255,0.7)", alinear: "center", alfa: a, sube: 20 });
      });
      if (w.masComido[0]) {
        texto(ctx, `Lo que más comí: ${w.masComido[0].nombre}`, W / 2, yDatos + 230, { tam: 36, peso: 600, color: CREMA, alinear: "center", alfa: desde(t, 1.3) });
      }
      pie(ctx, desde(t, 1.1));
    },
  });

  return escenas;
}

// Junta las escenas en una línea de tiempo: cada una entra con un fundido corto sobre la anterior.
export async function prepararWrapped(w, urls) {
  await Promise.all(["600", "700", "800"].map((p) => document.fonts?.load?.(`${p} 40px Poppins`)).filter(Boolean)).catch(() => {});
  const cargar = (lista) => Promise.all(lista.map((u) => (u ? cargarFoto(u) : null)));
  const [mejores, mosaico] = await Promise.all([cargar(urls.mejores || []), cargar(urls.mosaico || [])]);
  const imgs = { mejores, mosaico: mosaico.filter(Boolean) };
  const escenas = armarEscenas(w, imgs);
  const duracion = escenas.reduce((t, e) => t + e.dura, 0);
  const FUNDIDO = 0.35;
  function dibujar(ctx, t) {
    let inicio = 0;
    for (let i = 0; i < escenas.length; i++) {
      const e = escenas[i];
      const ultima = i === escenas.length - 1;
      if (t < inicio + e.dura || ultima) {
        const local = Math.min(t - inicio, e.dura);
        e.dibujar(ctx, local);
        // La que sigue asoma en el último tramo.
        if (!ultima && local > e.dura - FUNDIDO) {
          ctx.save();
          ctx.globalAlpha = (local - (e.dura - FUNDIDO)) / FUNDIDO;
          escenas[i + 1].dibujar(ctx, 0);
          ctx.restore();
        }
        return;
      }
      inicio += e.dura;
    }
  }
  return { duracion, dibujar, escenas: escenas.length };
}

// El formato de video que graba este celu: mp4 primero (Instagram lo toma siempre), si no webm.
// Con sonido, primero los que dicen que graban el audio.
export function formatoVideo(conAudio = false) {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null;
  const tipos = [
    ...(conAudio ? ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2"] : ["video/mp4;codecs=avc1.42E01E"]),
    "video/mp4",
    ...(conAudio ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus"] : ["video/webm;codecs=vp9", "video/webm;codecs=vp8"]),
    "video/webm",
  ];
  for (const tipo of tipos) {
    try {
      if (MediaRecorder.isTypeSupported(tipo)) return tipo;
    } catch {
      // Sigue con el próximo.
    }
  }
  return null;
}

const nombreArchivo = (w, ext) => `lomada-${w.nombre}-${w.mes.slice(0, 4)}.${ext}`;

// La imagen fija (el cuadro final), en 1080 x 1920.
export async function imagenWrapped(w, armado) {
  const lienzo = document.createElement("canvas");
  lienzo.width = W;
  lienzo.height = H;
  armado.dibujar(lienzo.getContext("2d"), armado.duracion);
  const blob = await new Promise((ok) => lienzo.toBlob(ok, "image/jpeg", 0.92));
  return new File([blob], nombreArchivo(w, "jpg"), { type: "image/jpeg" });
}

// Pasa el Wrapped en el lienzo que se ve en pantalla (720 x 1280) y, si el celu puede, lo graba (con la música).
// `pausa.current` en true lo frena (y frena la grabación y la música); `cancelar` es un AbortSignal.
// Termina con el archivo del video, o null si no se grabó.
export function reproducirWrapped(w, armado, lienzo, { grabar = true, audio = null, musica = null, pausa = null, alAvanzar, cancelar, velocidad = 1 } = {}) {
  const ctx = lienzo.getContext("2d");
  const escala = lienzo.width / W;
  const pintar = (t) => {
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    armado.dibujar(ctx, t);
  };
  return new Promise((ok, mal) => {
    let grabador = null;
    let tipo = null;
    const partes = [];
    if (grabar) {
      const conAudio = Boolean(audio?.getAudioTracks().length);
      const video = lienzo.captureStream(30);
      // Si con el sonido no se puede, se graba sin sonido.
      for (const intento of conAudio ? [true, false] : [false]) {
        tipo = formatoVideo(intento);
        if (!tipo) continue;
        try {
          const pistas = [...video.getVideoTracks(), ...(intento ? audio.getAudioTracks() : [])];
          grabador = new MediaRecorder(new MediaStream(pistas), { mimeType: tipo, videoBitsPerSecond: 5_000_000 });
          break;
        } catch {
          grabador = null;
        }
      }
      if (!grabador) video.getTracks().forEach((p) => p.stop());
    }
    let cuadro;
    let cortado = false;
    const terminarMusica = () => musica?.parar();
    if (grabador) {
      grabador.ondataavailable = (e) => e.data?.size && partes.push(e.data);
      grabador.onerror = () => mal(new Error("grabador"));
      grabador.onstop = () => {
        grabador.stream.getTracks().forEach((p) => { if (p.kind === "video") p.stop(); });
        if (cortado) return mal(new DOMException("cortado", "AbortError"));
        const base = tipo.split(";")[0];
        const blob = new Blob(partes, { type: base });
        if (!blob.size) return mal(new Error("vacío"));
        ok(new File([blob], nombreArchivo(w, base === "video/mp4" ? "mp4" : "webm"), { type: base }));
      };
    }
    cancelar?.addEventListener("abort", () => {
      cortado = true;
      cancelAnimationFrame(cuadro);
      terminarMusica();
      if (grabador && grabador.state !== "inactive") grabador.stop();
      else if (!grabador) mal(new DOMException("cortado", "AbortError"));
    });
    pintar(0);
    grabador?.start(250);
    // Medio segundo quieto en el final para que no corte de golpe.
    const total = armado.duracion + 0.5;
    let t = 0;
    let previo = null;
    let pausado = false;
    const paso = (ahora) => {
      if (cortado) return;
      const quiere = Boolean(pausa?.current);
      if (quiere !== pausado) {
        pausado = quiere;
        if (pausado) {
          if (grabador?.state === "recording" && grabador.pause) grabador.pause();
          musica?.pausar();
        } else {
          if (grabador?.state === "paused" && grabador.resume) grabador.resume();
          musica?.seguir();
        }
      }
      if (previo !== null && !pausado) t += ((ahora - previo) / 1000) * velocidad;
      previo = ahora;
      pintar(Math.min(t, armado.duracion));
      alAvanzar?.(Math.min(1, t / total));
      if (t >= total) {
        terminarMusica();
        if (grabador) setTimeout(() => grabador.state !== "inactive" && grabador.stop(), 120);
        else ok(null);
        return;
      }
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
  });
}
