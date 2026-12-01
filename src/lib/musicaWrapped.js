// La música del Wrapped: un tema corto armado con el sintetizador del navegador (sin archivos ni derechos de autor).
// Pop bailable a 108 bpm: acordes (Fmaj7 · G6 · Em7 · Am7), bajo, arpegio con eco y batería.
// Arranca suave (el filtro se abre y sube un barrido), la batería entra en el segundo compás
// y termina en un acorde abierto (Cmaj9) que se apaga con el video.
const BPM = 108;
const NEGRA = 60 / BPM;
const COMPAS = NEGRA * 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const ACORDES = [
  { bajo: 41, notas: [53, 57, 60, 64] }, // Fmaj7
  { bajo: 43, notas: [55, 59, 62, 64] }, // G6
  { bajo: 40, notas: [52, 55, 59, 62] }, // Em7
  { bajo: 45, notas: [57, 60, 64, 67] }, // Am7
];
const FINAL = { bajo: 36, notas: [60, 64, 67, 71, 74] }; // Cmaj9
const ARPEGIO = [0, 2, 1, 3, 2, 1, 3, 2];
const BAJO = [0, 0, 12, 0, 0, 12, 0, 7];

function ruidoBlanco(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
  return buffer;
}

// La "sala": ruido que se apaga de a poco, en estéreo.
function sala(ctx, segundos = 2.4) {
  const largo = Math.floor(ctx.sampleRate * segundos);
  const buffer = ctx.createBuffer(2, largo, ctx.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const datos = buffer.getChannelData(canal);
    for (let i = 0; i < largo; i++) datos[i] = (Math.random() * 2 - 1) * (1 - i / largo) ** 3;
  }
  return buffer;
}

// Toca el tema y lo termina a los `duracion` segundos. `salidas`: a dónde va (parlante, grabación).
// `desde`: en qué segundo del tema arranca (al seguir después de frenar el video, la música sigue en su lugar).
export function tocarMusicaWrapped(ctx, { duracion, salidas, desde = 0 }) {
  const ahora = ctx.currentTime + 0.06;
  const t0 = ahora - desde;
  const fin = t0 + duracion;
  // Lo que ya pasó no se toca (si no, sonaría todo junto de golpe).
  const yaPaso = (t) => t < ahora - 0.005;

  const maestro = ctx.createGain();
  maestro.gain.setValueAtTime(0.0001, ahora);
  maestro.gain.exponentialRampToValueAtTime(0.8, ahora + (desde > 0 ? 0.15 : 0.8));
  maestro.gain.setValueAtTime(0.8, Math.max(ahora + 0.2, fin - 1.6));
  maestro.gain.linearRampToValueAtTime(0.0001, Math.max(ahora + 0.25, fin));
  salidas.forEach((s) => maestro.connect(s));

  const compresor = ctx.createDynamicsCompressor();
  compresor.threshold.value = -16;
  compresor.knee.value = 12;
  compresor.ratio.value = 3;
  compresor.attack.value = 0.005;
  compresor.release.value = 0.2;
  compresor.connect(maestro);

  const reverb = ctx.createConvolver();
  reverb.buffer = sala(ctx);
  const vueltaReverb = ctx.createGain();
  vueltaReverb.gain.value = 0.3;
  reverb.connect(vueltaReverb).connect(compresor);

  // El "bombeo": acordes y bajo bajan un poco en cada bombo (como en la música de baile).
  const bomba = ctx.createGain();
  bomba.connect(compresor);

  // El eco del arpegio (corchea con puntillo).
  const eco = ctx.createDelay(2);
  eco.delayTime.value = NEGRA * 0.75;
  const realimentacion = ctx.createGain();
  realimentacion.gain.value = 0.32;
  const filtroEco = ctx.createBiquadFilter();
  filtroEco.type = "lowpass";
  filtroEco.frequency.value = 2800;
  eco.connect(filtroEco).connect(realimentacion).connect(eco);
  const salidaEco = ctx.createGain();
  salidaEco.gain.value = 0.38;
  filtroEco.connect(salidaEco).connect(compresor);

  const ruido = ruidoBlanco(ctx);
  const fuentes = [];
  const osc = (tipo, frecuencia, desde, hasta) => {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(frecuencia, desde);
    o.start(desde);
    o.stop(hasta);
    fuentes.push(o);
    return o;
  };
  const sonidoRuido = (desde, hasta) => {
    const f = ctx.createBufferSource();
    f.buffer = ruido;
    f.loop = true;
    f.start(desde);
    f.stop(hasta);
    fuentes.push(f);
    return f;
  };
  const envolvente = (desde, ataque, pico, dura, salida) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, desde);
    g.gain.exponentialRampToValueAtTime(pico, desde + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, desde + dura);
    g.connect(salida);
    return g;
  };

  // Acordes: dos sierras desafinadas por nota, con filtro.
  function acordes(desde, dura, notas, intro) {
    if (desde + dura <= ahora) return;
    if (desde < ahora) {
      dura = desde + dura - ahora;
      desde = ahora;
      intro = false;
    }
    const filtro = ctx.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.Q.value = 0.8;
    if (intro) {
      filtro.frequency.setValueAtTime(320, desde);
      filtro.frequency.exponentialRampToValueAtTime(2200, desde + dura);
    } else filtro.frequency.value = 2000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, desde);
    g.gain.exponentialRampToValueAtTime(1, desde + (intro ? 0.9 : 0.05));
    g.gain.setValueAtTime(1, desde + dura - 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, desde + dura + 0.35);
    filtro.connect(g);
    g.connect(bomba);
    const envio = ctx.createGain();
    envio.gain.value = 0.5;
    g.connect(envio).connect(reverb);
    for (const n of notas) {
      for (const desafino of [-8, 8]) {
        const o = osc("sawtooth", hz(n), desde, desde + dura + 0.4);
        o.detune.value = desafino;
        const v = ctx.createGain();
        v.gain.value = 0.034;
        o.connect(v).connect(filtro);
      }
    }
  }

  function bajo(desde, raiz) {
    BAJO.forEach((salto, i) => {
      const t = desde + i * (NEGRA / 2);
      if (yaPaso(t)) return;
      const g = envolvente(t, 0.01, 0.34, 0.24, bomba);
      const filtro = ctx.createBiquadFilter();
      filtro.type = "lowpass";
      filtro.frequency.value = 900;
      filtro.connect(g);
      osc("sine", hz(raiz + salto), t, t + 0.3).connect(filtro);
      const capa = ctx.createGain();
      capa.gain.value = 0.3;
      osc("triangle", hz(raiz + salto + 12), t, t + 0.3).connect(capa).connect(filtro);
    });
  }

  function arpegio(desde, notas, volumen = 0.085) {
    ARPEGIO.forEach((indice, i) => {
      const t = desde + i * (NEGRA / 2);
      if (yaPaso(t)) return;
      const g = envolvente(t, 0.006, volumen, 0.2, compresor);
      g.connect(eco);
      osc("triangle", hz(notas[indice % notas.length] + 12), t, t + 0.25).connect(g);
    });
  }

  function bombo(t) {
    if (yaPaso(t)) return;
    const o = osc("sine", 160, t, t + 0.4);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    o.connect(envolvente(t, 0.003, 0.95, 0.34, compresor));
  }

  function aplauso(t) {
    if (yaPaso(t)) return;
    const filtro = ctx.createBiquadFilter();
    filtro.type = "bandpass";
    filtro.frequency.value = 1400;
    filtro.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.011, 0.022].forEach((d) => {
      g.gain.setValueAtTime(0.5, t + d);
      g.gain.exponentialRampToValueAtTime(0.08, t + d + 0.009);
    });
    g.gain.setValueAtTime(0.4, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    sonidoRuido(t, t + 0.25).connect(filtro).connect(g);
    g.connect(compresor);
    const envio = ctx.createGain();
    envio.gain.value = 0.35;
    g.connect(envio).connect(reverb);
  }

  function platillo(t, volumen, dura) {
    if (yaPaso(t)) return;
    const filtro = ctx.createBiquadFilter();
    filtro.type = "highpass";
    filtro.frequency.value = 7500;
    sonidoRuido(t, t + dura + 0.05).connect(filtro).connect(envolvente(t, 0.002, volumen, dura, compresor));
  }

  // Un barrido de ruido que sube antes de que entre la batería.
  function barrido(desde, dura) {
    if (yaPaso(desde)) return;
    const filtro = ctx.createBiquadFilter();
    filtro.type = "bandpass";
    filtro.Q.value = 1.4;
    filtro.frequency.setValueAtTime(400, desde);
    filtro.frequency.exponentialRampToValueAtTime(7000, desde + dura);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, desde);
    g.gain.exponentialRampToValueAtTime(0.14, desde + dura);
    g.gain.exponentialRampToValueAtTime(0.0001, desde + dura + 0.05);
    sonidoRuido(desde, desde + dura + 0.1).connect(filtro).connect(g).connect(compresor);
  }

  // Compases completos y, al final, el acorde abierto que suena hasta que termina el video.
  const compases = Math.max(2, Math.floor((duracion - 1.8) / COMPAS));
  // El bombeo, solo de acá en adelante.
  const bombear = (valor, t, rampa = false) => {
    if (yaPaso(t)) return;
    if (rampa) bomba.gain.linearRampToValueAtTime(valor, t);
    else bomba.gain.setValueAtTime(valor, t);
  };
  for (let b = 0; b < compases; b++) {
    const tb = t0 + b * COMPAS;
    if (tb + COMPAS + 0.4 < ahora) continue;
    const acorde = ACORDES[b % ACORDES.length];
    const intro = b === 0;
    acordes(tb, COMPAS, acorde.notas, intro);
    arpegio(tb, acorde.notas, intro ? 0.05 : 0.085);
    if (intro) {
      barrido(tb + COMPAS / 2, COMPAS / 2);
      bombear(1, tb);
      continue;
    }
    bajo(tb, acorde.bajo);
    if (b === 1) platillo(tb, 0.16, 1.4);
    for (let negra = 0; negra < 4; negra++) {
      const t = tb + negra * NEGRA;
      bombo(t);
      if (!yaPaso(t)) {
        bombear(0.42, t);
        bombear(1, t + NEGRA * 0.55, true);
      }
      if (negra % 2 === 1) aplauso(t);
    }
    for (let semi = 0; semi < 16; semi++) {
      const t = tb + semi * (NEGRA / 4);
      platillo(t, semi % 4 === 2 ? 0.13 : 0.035, semi % 4 === 2 ? 0.09 : 0.04);
    }
    // Redoble en el último tiempo antes del final.
    if (b === compases - 1) for (let r = 0; r < 4; r++) aplauso(tb + 3 * NEGRA + r * (NEGRA / 4));
  }
  const tFinal = t0 + compases * COMPAS;
  bombear(1, Math.max(tFinal, ahora));
  bombo(tFinal);
  platillo(tFinal, 0.18, 1.8);
  acordes(tFinal, Math.max(0.6, fin - tFinal), FINAL.notas, false);
  const notasFinal = FINAL.notas;
  notasFinal.forEach((n, i) => {
    const t = tFinal + i * (NEGRA / 2);
    if (t >= fin - 0.2 || yaPaso(t)) return;
    const g = envolvente(t, 0.006, 0.08, 0.6, compresor);
    g.connect(eco);
    osc("triangle", hz(n + 12), t, t + 0.7).connect(g);
  });
  const inicioBajo = Math.max(tFinal, ahora);
  if (fin - inicioBajo > 0.2) {
    const bajoFinal = envolvente(inicioBajo, 0.01, 0.32, fin - inicioBajo, compresor);
    osc("sine", hz(FINAL.bajo + 12), inicioBajo, fin + 0.1).connect(bajoFinal);
  }

  let parado = false;
  return {
    parar() {
      if (parado) return;
      parado = true;
      // Baja en un instante (sin "click") y después se apagan todas las notas que quedaban.
      const ya = ctx.currentTime;
      maestro.gain.cancelScheduledValues(ya);
      maestro.gain.setTargetAtTime(0.0001, ya, 0.03);
      setTimeout(() => {
        fuentes.forEach((f) => { try { f.stop(); } catch { /* ya terminó */ } });
        maestro.disconnect();
      }, 600);
    },
  };
}
