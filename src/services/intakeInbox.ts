/**
 * Ficha previa que llegó por WhatsApp: el médico toca el enlace (#llego=…) y CareApp la guarda
 * aquí hasta que termina de entrar (Google puede recargar la página), después la muestra para revisar.
 */
const SS_KEY = 'careapp_intake_arrived';

function capture(): boolean {
  try {
    const m = /(?:^#|&)llego=([A-Za-z0-9_-]+)/.exec(window.location.hash || '');
    if (!m) return false;
    sessionStorage.setItem(SS_KEY, m[1]);
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return true;
  } catch { return false; }
}
capture();
// Con la app ya abierta (por ejemplo, instalada en Android), el enlace solo cambia lo que va después de #.
window.addEventListener('hashchange', () => { if (capture()) window.dispatchEvent(new CustomEvent('careapp:intake-arrived')); });

export function arrivedIntake(): string | null {
  try { return sessionStorage.getItem(SS_KEY); } catch { return null; }
}
export function clearArrivedIntake() {
  try { sessionStorage.removeItem(SS_KEY); } catch { /* ignorar */ }
}
