/**
 * "Cerrar sesión y limpiar este equipo": borra de este navegador los pacientes, los archivos adjuntos,
 * las claves de IA y la sesión. No toca el Google Drive del médico ni sus otros equipos.
 *
 * El borrado se hace al volver a abrir la página, antes de que arranque la app: así ningún guardado
 * o sincronización en curso puede volver a escribir datos después de borrarlos.
 */
import { getAllRecords } from './localStore';
import { filesNotUploaded } from './attachments';

const LS_WIPE = 'careapp_limpiar_equipo';
const DATABASES = ['careapp', 'careapp-files'];
const KEEP = ['careapp.lang', 'careapp.currency'];

export interface PendingHere { records: number; files: number; drafts: number }

/** Lo que está solo en este equipo y se perdería al limpiar. */
export async function pendingHere(): Promise<PendingHere> {
  const records = (await getAllRecords()).filter(r => r.dirty).length;
  const files = await filesNotUploaded();
  const drafts = Object.keys(localStorage).filter(k => /^(medigestion_draft_|careapp_aes_draft_)/.test(k)).length;
  return { records, files, drafts };
}

export function requestWipe() {
  localStorage.setItem(LS_WIPE, '1');
  window.location.replace(window.location.origin + '/');
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.deleteDatabase(name);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
    // Otra pestaña abierta: se le avisa que cierre y el borrado sigue solo cuando lo hace.
    setTimeout(() => reject(new Error('Hay otra pestaña de Vitafolio abierta.')), 6000);
  });
}

/** Se llama antes de mostrar la app. Devuelve true si limpió (la página se vuelve a cargar). */
export async function wipeIfRequested(): Promise<boolean> {
  let asked = false;
  try { asked = localStorage.getItem(LS_WIPE) === '1'; } catch { /* sin almacenamiento */ }
  if (!asked) return false;
  try {
    for (const name of DATABASES) await deleteDb(name);
  } catch {
    // La marca queda: al recargar se intenta de nuevo. Nunca se muestra la app a medio limpiar.
    document.getElementById('root')!.textContent = '';
    window.alert('No se pudo limpiar este equipo. Cierre las otras pestañas de Vitafolio y toque Aceptar.');
    window.location.reload();
    return true;
  }
  const keep = KEEP.map(k => [k, localStorage.getItem(k)] as const);
  localStorage.clear();
  sessionStorage.clear();
  for (const [k, v] of keep) if (v !== null) localStorage.setItem(k, v);
  window.location.reload();
  return true;
}
