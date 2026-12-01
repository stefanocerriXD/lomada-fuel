// Compartir o guardar un archivo (video o imagen) desde el celu: el menú del sistema trae Instagram,
// WhatsApp y "Guardar video/imagen". Sin menú (compu), se baja.
export const puedeCompartir = (archivo) => {
  try {
    return Boolean(navigator.canShare?.({ files: [archivo] }));
  } catch {
    return false;
  }
};

export function descargar(archivo) {
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = archivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Devuelve true si se compartió.
export async function compartir(archivo) {
  if (!archivo) return false;
  if (!puedeCompartir(archivo)) {
    descargar(archivo);
    return false;
  }
  try {
    await navigator.share({ files: [archivo] });
    return true;
  } catch (e) {
    if (e?.name !== "AbortError") descargar(archivo);
    return false;
  }
}

// En iPhone una descarga abre una vista previa: para que vaya a Fotos se usa el menú, que trae "Guardar video".
export const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export function guardar(archivo) {
  if (!archivo) return;
  if (esIphone() && puedeCompartir(archivo)) return compartir(archivo);
  descargar(archivo);
}
