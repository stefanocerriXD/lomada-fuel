// La cámara para sacar la foto en formato historia: ocupa toda la pantalla y lo que se ve es lo que se guarda.
// Así no hay que recortar una foto cuadrada (se perdían los costados): la foto sale vertical de entrada.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Image as ImageIcon, RefreshCcw, RotateCcw, X } from "lucide-react";
import { vibrar } from "./Base.jsx";

// Pesa parecido a una foto común de la app (1280 x 960, ~1,2 millones de puntos).
const PUNTOS_MAXIMOS = 1_500_000;

// `varias`: desde la galería se pueden elegir varias (para sumar fotos a la comida).
export default function CamaraHistoria({ onCerrar, onListo, onGaleria, varias = false }) {
  const video = useRef(null);
  const [frente, setFrente] = useState(false);
  const [lista, setLista] = useState(false);
  const [error, setError] = useState("");
  const [foto, setFoto] = useState(null); // { blob, url }

  // La cámara prendida solo mientras se está por sacar la foto (al verla, se apaga).
  useEffect(() => {
    if (foto) return undefined;
    let vivo = true;
    let flujo = null;
    setLista(false);
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Este celu no deja usar la cámara desde la app. Elegí la foto de la galería.");
      return undefined;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: frente ? "user" : "environment", width: { ideal: 3840 }, height: { ideal: 2160 } } })
      .then((s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop());
        flujo = s;
        video.current.srcObject = s;
        return video.current.play().catch(() => {});
      })
      .catch(() => vivo && setError("No se pudo abrir la cámara. Fijate que la app tenga permiso para usarla, o elegí la foto de la galería."));
    return () => {
      vivo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [frente, foto]);

  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  // Se guarda lo que se ve en pantalla: el centro del video, con la forma de la pantalla.
  function sacar() {
    const v = video.current;
    const w = v?.videoWidth;
    const h = v?.videoHeight;
    if (!w || !h) return;
    const pantalla = v.clientWidth / v.clientHeight;
    const ancho = w / h > pantalla ? h * pantalla : w;
    const alto = w / h > pantalla ? h : w / pantalla;
    const escala = Math.min(1, Math.sqrt(PUNTOS_MAXIMOS / (ancho * alto)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(ancho * escala);
    canvas.height = Math.floor(alto * escala);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    // La de adelante, como en el espejo (como se ve al sacarla).
    if (frente) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, (w - ancho) / 2, (h - alto) / 2, ancho, alto, 0, 0, canvas.width, canvas.height);
    vibrar(12);
    canvas.toBlob((blob) => {
      if (blob) setFoto({ blob, url: URL.createObjectURL(blob) });
      else setError("No se pudo sacar la foto. Probá de nuevo.");
    }, "image/jpeg", 0.86);
  }

  function galeria(e) {
    const archivos = [...e.target.files];
    e.target.value = "";
    if (archivos.length) onGaleria(archivos);
  }

  return createPortal(
    <div className="camara-historia" role="dialog" aria-modal="true" aria-label="Sacar la foto en formato historia">
      {foto ? (
        <img className="camara-vista" src={foto.url} alt="La foto que sacaste" />
      ) : (
        <video ref={video} className={frente ? "camara-vista espejo" : "camara-vista"} playsInline muted autoPlay onLoadedData={() => setLista(true)} aria-label="Lo que ve la cámara" />
      )}
      {error && <p className="camara-error" role="alert">{error}</p>}

      <div className="camara-arriba">
        <button type="button" className="camara-boton" onClick={onCerrar} aria-label="Cerrar la cámara"><X size={24} /></button>
        {!foto && !error && (
          <button type="button" className="camara-boton" onClick={() => setFrente((f) => !f)} aria-label="Dar vuelta la cámara"><RefreshCcw size={22} /></button>
        )}
      </div>

      <div className="camara-abajo">
        {foto ? (
          <>
            <button type="button" className="camara-accion" onClick={() => setFoto(null)}><RotateCcw size={18} aria-hidden="true" /> Repetir</button>
            <button type="button" className="camara-accion principal" onClick={() => onListo(foto.blob)}><Check size={18} aria-hidden="true" /> Usar foto</button>
          </>
        ) : (
          <>
            <label className="camara-boton" aria-label="Elegir de la galería">
              <input type="file" accept="image/*" multiple={varias} onChange={galeria} />
              <ImageIcon size={22} aria-hidden="true" />
            </label>
            <button type="button" className="camara-disparo" onClick={sacar} disabled={!lista} aria-label="Sacar la foto" />
            <span className="camara-hueco" aria-hidden="true" />
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
