// El video del Wrapped armado al toque, sin reproducirlo: cuadro por cuadro con el codificador del celu (WebCodecs)
// y la música renderizada aparte (OfflineAudioContext). Un mp4 listo en segundos.
// Donde no se puede (celus viejos), se arma mirándolo (reproducirWrapped en videoWrapped.js).
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { tocarMusicaWrapped } from "./musicaWrapped.js";
import { duracionBien, duracionDe } from "./videoGuardado.js";

const ANCHO = 720;
const ALTO = 1280;
const FPS = 30;
const ESCALA = ANCHO / 1080;
const MUESTREO = 44100;
// H.264: el que entienden todos (Instagram incluido). Del más simple al más completo.
const CODECS = ["avc1.42E01F", "avc1.42001F", "avc1.4D401F", "avc1.640028"];

async function configVideo() {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  for (const codec of CODECS) {
    const config = { codec, width: ANCHO, height: ALTO, bitrate: 4_000_000, framerate: FPS, avc: { format: "avc" } };
    try {
      const r = await VideoEncoder.isConfigSupported(config);
      if (r.supported) return config;
    } catch {
      // Sigue con el próximo.
    }
  }
  return null;
}

// ¿Este celu arma el video al toque?
export const puedeVideoRapido = async () => Boolean(await configVideo());

// La música, renderizada sin sonar y codificada en AAC. Si el celu no codifica audio, el video va sin música.
async function musicaCodificada(duracion) {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined" || typeof OfflineAudioContext === "undefined") return null;
  const config = { codec: "mp4a.40.2", sampleRate: MUESTREO, numberOfChannels: 2, bitrate: 128000 };
  try {
    if (!(await AudioEncoder.isConfigSupported(config)).supported) return null;
    const offline = new OfflineAudioContext(2, Math.ceil(MUESTREO * duracion), MUESTREO);
    tocarMusicaWrapped(offline, { duracion, salidas: [offline.destination] });
    const sonido = await offline.startRendering();
    const partes = [];
    let error = null;
    const codificador = new AudioEncoder({ output: (parte, meta) => partes.push([parte, meta]), error: (e) => { error = e; } });
    codificador.configure(config);
    const izq = sonido.getChannelData(0);
    const der = sonido.getChannelData(1);
    for (let i = 0; i < sonido.length; i += 1024) {
      const n = Math.min(1024, sonido.length - i);
      const datos = new Float32Array(n * 2);
      datos.set(izq.subarray(i, i + n), 0);
      datos.set(der.subarray(i, i + n), n);
      const audio = new AudioData({ format: "f32-planar", sampleRate: MUESTREO, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / MUESTREO) * 1e6), data: datos });
      codificador.encode(audio);
      audio.close();
      if (error) throw error;
    }
    await codificador.flush();
    codificador.close();
    if (error || !partes.length) return null;
    return partes;
  } catch {
    return null;
  }
}

const pausita = () => new Promise((ok) => setTimeout(ok, 0));

// Devuelve el archivo mp4 (o null si este celu no puede). `alAvanzar` recibe de 0 a 1.
// Antes de darlo por bueno se abre y se mira cuánto dura: si da cualquier cosa, se arma de nuevo sin la música
// y, si igual da mal, null (se arma mirándolo).
export async function armarVideoRapido(w, armado, opciones = {}) {
  const duracion = armado.duracion + 0.5;
  for (const conMusica of [true, false]) {
    const archivo = await armarUnaVez(w, armado, { ...opciones, conMusica });
    if (!archivo) return null;
    const dura = await duracionDe(archivo);
    // Sin poder abrirlo para medirlo (raro), se da por bueno: el codificador puso los tiempos a mano.
    if (dura === null || duracionBien(dura, duracion)) return archivo;
  }
  return null;
}

async function armarUnaVez(w, armado, { alAvanzar, cancelar, conMusica = true } = {}) {
  const video = await configVideo();
  if (!video) return null;
  const duracion = armado.duracion + 0.5;
  const musica = conMusica ? await musicaCodificada(duracion) : null;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: ANCHO, height: ALTO, frameRate: FPS },
    ...(musica ? { audio: { codec: "aac", numberOfChannels: 2, sampleRate: MUESTREO } } : {}),
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });
  let error = null;
  const codificador = new VideoEncoder({ output: (parte, meta) => muxer.addVideoChunk(parte, meta), error: (e) => { error = e; } });
  codificador.configure(video);
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO;
  lienzo.height = ALTO;
  const ctx = lienzo.getContext("2d");
  const cuadros = Math.ceil(duracion * FPS);
  for (let i = 0; i < cuadros; i++) {
    if (error) throw error;
    if (cancelar?.aborted) {
      codificador.close();
      return null;
    }
    ctx.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
    armado.dibujar(ctx, Math.min(i / FPS, armado.duracion));
    const cuadro = new VideoFrame(lienzo, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    codificador.encode(cuadro, { keyFrame: i % (FPS * 2) === 0 });
    cuadro.close();
    // Que no se amontonen cuadros sin codificar, y que la app siga respondiendo.
    while (codificador.encodeQueueSize > 6) await new Promise((ok) => setTimeout(ok, 4));
    if (i % 10 === 0) {
      alAvanzar?.(i / cuadros);
      await pausita();
    }
  }
  await codificador.flush();
  codificador.close();
  if (error) throw error;
  (musica || []).forEach(([parte, meta]) => muxer.addAudioChunk(parte, meta));
  muxer.finalize();
  alAvanzar?.(1);
  return new File([muxer.target.buffer], `lomada-${w.nombre}-${w.mes.slice(0, 4)}.mp4`, { type: "video/mp4" });
}
