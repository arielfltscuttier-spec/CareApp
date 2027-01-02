/**
 * ¿Se muestra la página de presentación? Solo a quien llega por primera vez desde el navegador.
 * Quien ya usa la app, la app instalada, la vuelta de Google y los enlaces (#foto, #llego…) entran directo.
 */
import { savedEmail, takeRedirectResult } from './googleAuth';
import { photoTarget } from './phonePhoto';
import { arrivedIntake, arrivedReview } from './intakeInbox';

const LS_KNOWN = 'careapp_conocido'; // este equipo ya pasó por la presentación o ya entró alguna vez

export function markKnown() {
  try { localStorage.setItem(LS_KNOWN, '1'); } catch { /* sin almacenamiento */ }
}

export interface IntroState { hash: string; known: boolean; email: string; installed: boolean; pending: boolean }

export function introNeeded(s: IntroState): boolean {
  if (/^#conocer$/.test(s.hash)) return true; // enlace para compartir: siempre la muestra
  return !(s.hash.length > 1 || s.known || s.email || s.installed || s.pending);
}

export function shouldShowIntro(hash: string): boolean {
  let known = false;
  let installed = false;
  try { known = localStorage.getItem(LS_KNOWN) === '1'; } catch { /* ignorar */ }
  try { installed = window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as any).standalone); } catch { /* ignorar */ }
  const email = savedEmail();
  if (email && !known) markKnown();
  return introNeeded({ hash, known, email, installed, pending: Boolean(photoTarget() || arrivedIntake() || arrivedReview()) });
}
