// El Wrapped del mes para Instagram: un video 9:16 que se dibuja y se graba en el celu (canvas + MediaRecorder),
// sin servicios de afuera. Si el celu no graba video, sale una imagen (el cuadro final).
import { cargarFoto, dibujarCubriendo, logoApp, redondeado } from "./imagenInstagram.js";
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

// Corta el texto en renglones, sin puntos suspensivos (todo completo).
function partir(ctx, str, ancho) {
  const palabras = String(str || "").split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (!actual || ctx.measureText(prueba).width <= ancho) actual = prueba;
    else {
      lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

// La letra más grande con la que el texto entra completo en `maximo` renglones (si no, la más chica, con los que hagan falta).
function ajustar(ctx, str, ancho, tamanos, maximo, peso = 800) {
  for (const tam of tamanos) {
    ctx.font = `${peso} ${tam}px Poppins, sans-serif`;
    const lineas = partir(ctx, str, ancho);
    if (lineas.length <= maximo && lineas.every((l) => ctx.measureText(l).width <= ancho)) return { tam, lineas };
  }
  const tam = tamanos[tamanos.length - 1];
  ctx.font = `${peso} ${tam}px Poppins, sans-serif`;
  return { tam, lineas: partir(ctx, str, ancho) };
}

// Los colores de cada marco de nivel (los mismos de la app) y su forma (las de puntas, como en el avatar).
const COLORES_MARCO = {
  cobre: ["#f0b27a", "#b5651d", "#7a3b12", "#e09a5a", "#9c5420", "#f0b27a"],
  bronce: ["#f3c08e", "#b8743d", "#6f3a17", "#d79a62", "#8a4f24", "#f3c08e"],
  plata: ["#8a939d", "#ffffff", "#aab2bb", "#f4f7fa", "#7d8691", "#8a939d"],
  oro: ["#a87400", "#f2c230", "#fff6c4", "#e8b100", "#fff1a6", "#b88400", "#a87400"],
  esmeralda: ["#0b7a43", "#7dffb3", "#0b6b3a", "#4be08f", "#0f9d58", "#b6ffd6", "#0b7a43"],
  zafiro: ["#0a2a8a", "#3f7fff", "#a8d4ff", "#2456d6", "#0a2a8a"],
  rubi: ["#7a0019", "#ff4d6d", "#a3001f", "#ff8fa3", "#7a0019", "#ff4d6d", "#7a0019"],
  fuego: ["#ffcf1a", "#ff8a00", "#ff4a12", "#c8102e", "#ff8a00", "#ffcf1a"],
  hielo: ["#ffffff", "#d6f7ff", "#6fd6ff", "#2a8ff0", "#d6f7ff", "#ffffff"],
  rayo: ["#ffc400", "#fff8c4", "#5b21b6", "#8b5cf6", "#38bdf8", "#ffc400"],
  neon: ["#ff3df2", "#7a5cff", "#3df2ff", "#ff3df2"],
  diamante: ["#7fe7ff", "#b48cff", "#ffffff", "#ff9ce6", "#b9fff3", "#7fe7ff"],
  galaxia: ["#1a1446", "#5b3fa0", "#2a6fdb", "#b48cff", "#1a1446"],
  magma: ["#ffe082", "#ff9800", "#e64a19", "#8e1b0e", "#ff9800", "#ffe082"],
  aurora: ["#00ffa3", "#00c3ff", "#a35bff", "#ff5bd1", "#00ffa3"],
  obsidiana: ["#07070b", "#3a2d5c", "#0b0b12", "#b69cff", "#0b0b12", "#5b3fa0", "#07070b"],
  legendario: ["#ff4d6d", "#ffb347", "#ffe94d", "#59f59a", "#4dc9ff", "#8f6bff", "#ff5ccd", "#ff4d6d"],
  tormenta: ["#16213a", "#4b6a9b", "#16213a", "#a9c6ff", "#16213a", "#7fa4e8", "#16213a"],
  mitico: ["#ff3d00", "#ffea00", "#ff3d00", "#d500f9", "#2979ff", "#00e5ff", "#ff3d00"],
  eclipse: ["#000000", "#1b1404", "#ffb300", "#fff4c2", "#ffb300", "#000000"],
  fenix: ["#ffb300", "#ff5722", "#e91e63", "#6a1b9a", "#ffb300"],
  titan: ["#3e4852", "#cfd8dc", "#56636f", "#ffd54f", "#56636f", "#e3e9ec", "#3e4852"],
  supernova: ["#ffffff", "#ff9ce6", "#7ad7ff", "#ffffff", "#ff9ce6", "#7ad7ff", "#ffffff"],
  nebulosa: ["#ff6ec7", "#7873f5", "#2dd4bf", "#22d3ee", "#ff6ec7"],
  olimpo: ["#fffdf5", "#f2d27a", "#ffffff", "#e0b84a", "#fffdf5"],
  inmortal: ["#fff6c4", "#f2b800", "#fff6c4", "#f2b800", "#fff6c4", "#f2b800", "#fff6c4"],
  lomada: ["#ffd21f", "#ff8a00", "#ff3d12", "#b3001b", "#ff8a00", "#ffd21f"],
};

// La foto de perfil con su marco de nivel (o un aro blanco fino si todavía no tiene marco).
function avatarConMarco(ctx, perfil, cx, cy, d) {
  const r = d / 2;
  const colores = perfil.marco ? COLORES_MARCO[perfil.marco] || [ACENTO, DORADO, ACENTO] : null;
  ctx.save();
  if (colores) {
    let relleno;
    if (ctx.createConicGradient) {
      relleno = ctx.createConicGradient(-Math.PI / 2, cx, cy);
      colores.forEach((c, i) => relleno.addColorStop(i / (colores.length - 1), c));
    } else {
      relleno = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      colores.forEach((c, i) => relleno.addColorStop(i / (colores.length - 1), c));
    }
    ctx.shadowColor = `${colores[1]}aa`;
    ctx.shadowBlur = 40;
    ctx.beginPath();
    const puntos = perfil.forma ? [...perfil.forma.matchAll(/([\d.]+)% ([\d.]+)%/g)].map((m) => [cx - r + (Number(m[1]) / 100) * d, cy - r + (Number(m[2]) / 100) * d]) : [];
    if (puntos.length > 2) {
      puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    } else ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = relleno;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fill();
  }
  ctx.restore();
  const hueco = colores ? (d * (perfil.hueco ?? 8.5)) / 100 : d * 0.035;
  const ri = r - hueco;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, ri, 0, Math.PI * 2);
  ctx.clip();
  if (perfil.img) dibujarCubriendo(ctx, perfil.img, cx - ri, cy - ri, ri * 2, ri * 2);
  else {
    ctx.fillStyle = perfil.color || ACENTO;
    ctx.fillRect(cx - ri, cy - ri, ri * 2, ri * 2);
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.round(ri)}px Poppins, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((perfil.nombre || "L").trim().charAt(0).toUpperCase(), cx, cy + ri * 0.06);
  }
  ctx.restore();
}

// Porcentajes enteros que suman 100 (al que más le falta redondear se le suma lo que sobra).
function repartirCien(valores) {
  const total = valores.reduce((t, v) => t + v, 0);
  if (!total) return valores.map(() => 0);
  const exactos = valores.map((v) => (v / total) * 100);
  const base = exactos.map(Math.floor);
  let resto = 100 - base.reduce((t, v) => t + v, 0);
  exactos.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => { if (resto > 0) { base[i] += 1; resto -= 1; } });
  return base;
}

// La torta de los macros: se dibuja girando (`avance` de 0 a 1) y los porcentajes aparecen adentro.
function tortaMacros(ctx, macros, porcentajes, cx, cy, r, avance, alfaTextos) {
  if (avance <= 0) return;
  const total = porcentajes.reduce((t, v) => t + v, 0) || 1;
  const fin = -Math.PI / 2 + Math.PI * 2 * avance;
  let angulo = -Math.PI / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fill();
  ctx.restore();
  const centros = [];
  macros.forEach(([, , color], i) => {
    const barrido = (porcentajes[i] / total) * Math.PI * 2;
    const desdeAng = angulo;
    const hastaAng = Math.min(angulo + barrido, fin);
    if (hastaAng > desdeAng) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, desdeAng, hastaAng);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      // Separación entre porciones, del color del fondo.
      ctx.strokeStyle = "#120a06";
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    centros.push([desdeAng + barrido / 2, porcentajes[i]]);
    angulo += barrido;
  });
  if (alfaTextos <= 0) return;
  centros.forEach(([medio, porcentaje]) => {
    if (porcentaje < 4) return;
    const x = cx + Math.cos(medio) * r * 0.62;
    const y = cy + Math.sin(medio) * r * 0.62;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 12;
    texto(ctx, `${porcentaje}%`, x, y + 22, { tam: porcentaje < 12 ? 44 : 62, peso: 800, alinear: "center", alfa: alfaTextos });
    ctx.restore();
  });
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
          const nombre = ajustar(ctx, nombrePlato(p.comida), W - 620, [40, 34, 30], 3, 700);
          nombre.lineas.forEach((l, n) => texto(ctx, l, 510, y + 180 + n * nombre.tam * 1.2, { tam: nombre.tam, peso: 700 }));
          estrellas(ctx, p.promedio, 625, y + 330, 24);
          texto(ctx, decimal(p.promedio), 790, y + 345, { tam: 36, peso: 800, color: DORADO });
          ctx.restore();
        });
      },
    });
  }

  if (w.masComido.length) {
    escenas.push({
      dura: 3.4,
      dibujar(ctx, t) {
        fondo(ctx, t + 9, 1);
        texto(ctx, "LO QUE MÁS COMÍ", 110, 420, { tam: 44, peso: 800, color: ACENTO, alfa: desde(t, 0.05) });
        // Los nombres completos, todos con la misma letra: la más grande con la que entran todos en la pantalla.
        const medida = (tam) => {
          const items = w.masComido.map((m) => ajustar(ctx, m.nombre, W - 220, [tam], 3));
          const alto = items.reduce((t, it) => t + tam + (it.lineas.length - 1) * tam * 1.08 + 170, 0);
          return { tam, items, alto };
        };
        const tamanos = [96, 84, 74, 66, 58, 52];
        const elegido = tamanos.map(medida).find((m) => m.alto <= 1160 && m.items.every((it) => it.lineas.length <= 3)) || medida(52);
        let y = 520;
        w.masComido.forEach((m, i) => {
          const a = desde(t, 0.3 + i * 0.3);
          const { tam } = elegido;
          const { lineas } = elegido.items[i];
          lineas.forEach((l, n) => texto(ctx, l, 110, y + tam + n * tam * 1.08, { tam, peso: 800, alfa: a, sube: 40 }));
          y += tam + (lineas.length - 1) * tam * 1.08;
          texto(ctx, `${m.veces} ${m.veces === 1 ? "vez" : "veces"}`, 114, y + 60, { tam: 40, peso: 600, color: "rgba(255,255,255,0.7)", alfa: a, sube: 40 });
          y += 60 + 110;
        });
        pie(ctx, desde(t, 0.6));
      },
    });
  }

  if (w.promedio) {
    const macros = [["Proteínas", w.macrosDia?.p || 0, "#5b93ec", 4], ["Carbos", w.macrosDia?.c || 0, "#e0a72a", 4], ["Grasas", w.macrosDia?.g || 0, "#dc6bb6", 9]];
    const porcentajes = repartirCien(macros.map((m) => m[1] * m[3]));
    escenas.push({
      dura: 4.8,
      dibujar(ctx, t) {
        fondo(ctx, t + 11);
        texto(ctx, "MI PROMEDIO POR DÍA", W / 2, 330, { tam: 44, peso: 800, color: ACENTO, alinear: "center", alfa: desde(t, 0.05) });
        const a = desde(t, 0.25);
        texto(ctx, miles(w.promedio * desde(t, 0.25, 1.2)), W / 2, 520, { tam: 170, peso: 800, color: DORADO, alinear: "center", alfa: a, sube: 40 });
        texto(ctx, "kcal por día", W / 2, 590, { tam: 42, peso: 600, color: CREMA, alinear: "center", alfa: a, sube: 40 });
        tortaMacros(ctx, macros, porcentajes, W / 2, 1000, 300, desde(t, 0.8, 1.3), desde(t, 1.6));
        // Abajo: cada macro con sus gramos por día.
        macros.forEach(([nombre, gramos, color], i) => {
          const b = desde(t, 1.8 + i * 0.2);
          const x = 200 + i * 340;
          ctx.save();
          ctx.globalAlpha = b;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x - 70, 1418, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          texto(ctx, nombre, x - 46, 1430, { tam: 36, peso: 700, alfa: b });
          texto(ctx, `${miles(gramos)} g`, x - 82, 1510, { tam: 62, peso: 800, alfa: b, sube: 20 });
        });
        texto(ctx, "por día", W / 2, 1600, { tam: 34, peso: 600, color: "rgba(255,255,255,0.6)", alinear: "center", alfa: desde(t, 2.4) });
        pie(ctx, desde(t, 0.6));
      },
    });
  }

  // Cierre: tu foto de perfil con el marco de tu nivel, el mosaico de fotos, el mes y los números.
  // Es también la imagen cuando no hay video.
  escenas.push({
    dura: 3.6,
    dibujar(ctx, t) {
      fondo(ctx, t + 15);
      const perfil = imgs.perfil;
      const dAvatar = 250;
      const altoPerfil = perfil ? dAvatar + 150 : 0;
      const mosaico = imgs.mosaico.slice(0, 6);
      // Con pocas fotos van más grandes; todo el bloque queda centrado en la pantalla.
      const lado = mosaico.length === 1 ? 460 : mosaico.length === 2 || mosaico.length === 4 ? 360 : 260;
      const espacio = 22;
      const columnas = mosaico.length === 4 ? 2 : Math.min(3, Math.max(1, mosaico.length));
      const filasMosaico = Math.ceil(mosaico.length / columnas) || 0;
      const x0 = (W - (columnas * lado + (columnas - 1) * espacio)) / 2;
      const tam = Math.min(140, 1300 / Math.max(5, mes.length));
      const altoMosaico = mosaico.length ? filasMosaico * (lado + espacio) + 100 : 0;
      const comi = w.masComido[0] ? ajustar(ctx, `Lo que más comí: ${w.masComido[0].nombre}`, W - 180, [36, 32], 2, 600) : null;
      const altoRanking = w.ranking ? 120 : 0;
      // Todo el bloque centrado entre arriba y el logo de abajo.
      const contenido = altoPerfil + altoMosaico + tam + 100 + altoRanking + (comi ? 200 + (comi.lineas.length - 1) * comi.tam * 1.2 + 12 : 120);
      const arriba = Math.max(100, 100 + (H - 290 - contenido) / 2);

      if (perfil) {
        const a = desde(t, 0.05, 0.7);
        ctx.save();
        ctx.globalAlpha = a;
        const cy = arriba + dAvatar / 2;
        ctx.translate(W / 2, cy);
        ctx.scale(0.6 + a * 0.4, 0.6 + a * 0.4);
        ctx.translate(-W / 2, -cy);
        avatarConMarco(ctx, perfil, W / 2, cy, dAvatar);
        ctx.restore();
        const nombre = ajustar(ctx, perfil.nombre || "", W - 160, [56, 46, 38], 1);
        texto(ctx, nombre.lineas[0] || "", W / 2, arriba + dAvatar + 70, { tam: nombre.tam, peso: 800, alinear: "center", alfa: desde(t, 0.3), sube: 20 });
        const nivel = [perfil.nivel ? `Nivel ${perfil.nivel}` : "", perfil.nombreMarco ? `Marco ${perfil.nombreMarco}` : ""].filter(Boolean).join(" · ");
        if (nivel) texto(ctx, nivel, W / 2, arriba + dAvatar + 118, { tam: 32, peso: 700, color: DORADO, alinear: "center", alfa: desde(t, 0.4), sube: 20 });
      }

      const arribaMosaico = arriba + altoPerfil;
      mosaico.forEach((img, i) => {
        const a = desde(t, 0.2 + i * 0.08, 0.5);
        const x = x0 + (i % columnas) * (lado + espacio);
        const y = arribaMosaico + Math.floor(i / columnas) * (lado + espacio);
        ctx.save();
        ctx.globalAlpha = a;
        fotoRedonda(ctx, img, x, y + (1 - a) * 40, lado, lado, 34, 1 + (1 - a) * 0.2);
        ctx.restore();
      });
      const base = arribaMosaico + (altoMosaico || 60);
      texto(ctx, "MI", W / 2, base, { tam: 44, peso: 700, color: CREMA, alinear: "center", alfa: desde(t, 0.5) });
      texto(ctx, mes, W / 2, base + tam + 6, { tam, peso: 800, color: ACENTO, alinear: "center", alfa: desde(t, 0.6), sube: 30 });
      const datos = [
        [miles(w.comidas), w.comidas === 1 ? "comida" : "comidas"],
        [miles(w.fotos), w.fotos === 1 ? "foto" : "fotos"],
        [`${w.dias}/${w.diasDelMes}`, "días"],
        w.mejores[0] ? [decimal(w.mejores[0].promedio), "mejor plato"] : w.promedio ? [miles(w.promedio), "kcal por día"] : [miles(w.racha), "de racha"],
      ];
      const yDatos = base + tam + 100;
      datos.forEach(([valor, rotulo], i) => {
        const a = desde(t, 0.8 + i * 0.12);
        const x = 90 + i * 225 + 112;
        texto(ctx, valor, x, yDatos + 60, { tam: 62, peso: 800, alinear: "center", alfa: a, sube: 20 });
        texto(ctx, rotulo, x, yDatos + 108, { tam: 30, peso: 600, color: "rgba(255,255,255,0.7)", alinear: "center", alfa: a, sube: 20 });
      });
      // Tu puesto en las estrellas del grupo en el mes, en una pastilla dorada.
      if (w.ranking) {
        const a = desde(t, 1.2);
        const r = w.ranking;
        const textoPuesto = r.puesto === 1 ? `#1 en estrellas del grupo` : `#${r.puesto} de ${r.total} en estrellas del grupo`;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = "800 38px Poppins, sans-serif";
        const ancho = ctx.measureText(textoPuesto).width + 150 + ctx.measureText(decimal(r.promedio)).width;
        const x0 = (W - ancho) / 2;
        const y0 = yDatos + 168 + (1 - a) * 20;
        ctx.fillStyle = r.puesto === 1 ? "rgba(255,201,77,0.22)" : "rgba(255,255,255,0.1)";
        redondeado(ctx, x0, y0, ancho, 84, 42);
        ctx.fill();
        ctx.strokeStyle = DORADO;
        ctx.lineWidth = 3;
        ctx.stroke();
        estrella(ctx, x0 + 50, y0 + 42, 22, DORADO);
        ctx.fillStyle = "#fff";
        ctx.textBaseline = "middle";
        ctx.fillText(textoPuesto, x0 + 88, y0 + 44);
        ctx.fillStyle = DORADO;
        ctx.fillText(decimal(r.promedio), x0 + 88 + ctx.measureText(textoPuesto).width + 26, y0 + 44);
        ctx.restore();
      }
      if (comi) {
        comi.lineas.forEach((l, n) => texto(ctx, l, W / 2, yDatos + 200 + altoRanking + n * comi.tam * 1.2, { tam: comi.tam, peso: 600, color: CREMA, alinear: "center", alfa: desde(t, 1.3) }));
      }
      pie(ctx, desde(t, 1.1));
    },
  });

  return escenas;
}

function imagenConPermiso(url) {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const corte = setTimeout(() => ok(null), 10000);
    img.onload = () => { clearTimeout(corte); ok(img); };
    img.onerror = () => { clearTimeout(corte); ok(null); };
    img.src = url;
  });
}

// Junta las escenas en una línea de tiempo: cada una entra con un fundido corto sobre la anterior.
export async function prepararWrapped(w, urls) {
  await Promise.all(["600", "700", "800"].map((p) => document.fonts?.load?.(`${p} 40px Poppins`)).filter(Boolean)).catch(() => {});
  // Si una foto no baja como archivo, se carga como imagen (con permiso para dibujarla); las que fallan se avisan.
  const faltan = [];
  const una = async (u) => {
    if (!u) return null;
    const img = (await cargarFoto(u)) || (await imagenConPermiso(u));
    if (!img) faltan.push(u);
    return img;
  };
  const cargar = (lista) => Promise.all(lista.map(una));
  const [mejores, mosaico, fotoPerfil] = await Promise.all([cargar(urls.mejores || []), cargar(urls.mosaico || []), una(urls.perfil?.foto)]);
  const imgs = { mejores, mosaico: mosaico.filter(Boolean), perfil: urls.perfil ? { ...urls.perfil, img: fotoPerfil } : null };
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
  return { duracion, dibujar, escenas: escenas.length, faltan };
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
  return new Promise((resolver, rechazar) => {
    // Una sola respuesta (el control de abajo puede llegar antes que el grabador).
    let respondida = false;
    const ok = (v) => { if (!respondida) { respondida = true; resolver(v); } };
    const mal = (e) => { if (!respondida) { respondida = true; rechazar(e); } };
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
    // Sin cortar en pedacitos (con pedacitos Safari arma un mp4 con la duración rota).
    grabador?.start();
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
          musica?.seguir(t);
        }
      }
      if (previo !== null && !pausado) t += ((ahora - previo) / 1000) * velocidad;
      previo = ahora;
      pintar(Math.min(t, armado.duracion));
      alAvanzar?.(Math.min(1, t / total));
      if (t >= total) {
        terminarMusica();
        if (grabador) {
          setTimeout(() => grabador.state !== "inactive" && grabador.stop(), 120);
          // Si el celu no termina de armar el video, se sigue sin él (queda la imagen).
          setTimeout(() => ok(null), 6000);
        } else ok(null);
        return;
      }
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
  });
}
