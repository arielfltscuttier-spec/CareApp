/**
 * "Foto con el celular": la PC muestra un código QR con la dirección de Vitafolio y el paciente
 * (#foto=<id>, después del # para que no viaje a ningún servidor). El celular lo abre, saca la foto,
 * la guarda en la ficha y la sube al Drive del médico; la PC la ve en unos segundos.
 */
const SS_KEY = 'careapp_photo_for';

// Se lee apenas carga la app (antes del ingreso con Google, que puede recargar la página).
try {
  const m = /(?:^#|&)foto=([^&]+)/.exec(window.location.hash || '');
  if (m) {
    sessionStorage.setItem(SS_KEY, decodeURIComponent(m[1]));
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
} catch { /* ignorar */ }

export function photoTarget(): string | null {
  try { return sessionStorage.getItem(SS_KEY); } catch { return null; }
}
export function setPhotoTarget(id: string | null) {
  try { if (id) sessionStorage.setItem(SS_KEY, id); else sessionStorage.removeItem(SS_KEY); } catch { /* ignorar */ }
}
export function photoLink(patientId: string): string {
  return `${window.location.origin}/#foto=${encodeURIComponent(patientId)}`;
}
/** Pide a la app revisar Drive cada 3 segundos durante un rato (mientras la PC espera la foto). */
export function fastSync(ms = 180000) {
  window.dispatchEvent(new CustomEvent('careapp:fast-sync', { detail: ms }));
}
