/** Mensajes al administrador de Vitafolio: consultas, mejoras y quejas (servidor: feedback-core.mjs). */
import { getAccessToken, hasValidToken } from './googleAuth';

export type FeedbackKind = 'mejora' | 'queja' | 'consulta';
export type FeedbackStatus = 'nuevo' | 'visto' | 'en-curso' | 'hecho';

export interface FeedbackMessage {
  id: string;
  email: string;
  kind: FeedbackKind;
  text: string;
  at: string;
  status: FeedbackStatus;
  name?: string;
  specialty?: string;
  device?: string;
  reply?: string;
  repliedAt?: string;
}

export interface Mailbox { enabled: boolean; admin: boolean; contact?: string; messages: FeedbackMessage[] }

const CLOSED: Mailbox = { enabled: false, admin: false, messages: [] };
const LS_SEEN = 'careapp_feedback_seen';
const LS_DRAFT = 'careapp_feedback_draft';

async function call<T>(path: string, interactive: boolean, body?: unknown): Promise<T> {
  const token = await getAccessToken(interactive);
  const res = await fetch(`/api/feedback${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const isJson = (res.headers.get('Content-Type') || '').includes('json');
  if (res.status === 404 && !isJson || res.ok && !isJson) return CLOSED as T; // versión de PC o desarrollo: sin buzón
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data as T;
}

export const loadMine = (interactive = false) => call<Mailbox>('', interactive);
export const loadAll = () => call<Mailbox>('?all=1', true);

export async function sendFeedback(m: { kind: FeedbackKind; text: string; name?: string; specialty?: string }): Promise<FeedbackMessage> {
  const w = window.innerWidth;
  const device = w < 640 ? 'celular' : w < 1100 ? 'tablet' : 'PC';
  const r = await call<{ message?: FeedbackMessage }>('', true, { ...m, device });
  if (!r.message) throw new Error('El buzón todavía no está encendido.');
  return r.message;
}

export async function updateFeedback(id: string, patch: { status?: FeedbackStatus; reply?: string }): Promise<FeedbackMessage> {
  const r = await call<{ message?: FeedbackMessage }>('', true, { id, ...patch });
  if (!r.message) throw new Error('El buzón todavía no está encendido.');
  return r.message;
}

// Lo escrito y no mandado se guarda: en iPhone, reconectar Google recarga la página.
export const readDraft = (): { kind?: FeedbackKind; text: string } => {
  try { const d = JSON.parse(localStorage.getItem(LS_DRAFT) || 'null'); return d && typeof d.text === 'string' ? d : { text: '' }; } catch { return { text: '' }; }
};
export const saveDraft = (d: { kind: FeedbackKind; text: string }) => {
  try { if (d.text) localStorage.setItem(LS_DRAFT, JSON.stringify(d)); else localStorage.removeItem(LS_DRAFT); } catch { /* sin almacenamiento */ }
};

const readSeen = () => { try { return localStorage.getItem(LS_SEEN) || ''; } catch { return ''; } };
/** Respuestas que el médico todavía no vio en este equipo. */
export const unseenReplies = (list: FeedbackMessage[]) => list.filter(m => m.reply && (m.repliedAt || '') > readSeen()).length;
export const markRepliesSeen = (list: FeedbackMessage[]) => {
  const last = list.reduce((a, m) => ((m.repliedAt || '') > a ? m.repliedAt! : a), readSeen());
  try { if (last) localStorage.setItem(LS_SEEN, last); } catch { /* sin almacenamiento */ }
};

const LS_CHECK = 'careapp_feedback_check';
interface LastCheck { email: string; at: number; admin: boolean; count: number }

/**
 * Al abrir la app: ¿soy administrador?, ¿cuántos avisos hay? null = no se pudo preguntar.
 * Cloudflare gratis permite pocas listas por día: el médico pregunta cada 6 horas y el administrador cada 10 minutos.
 */
export async function checkMailbox(email: string): Promise<{ admin: boolean; count: number } | null> {
  let last: LastCheck | null = null;
  try { last = JSON.parse(localStorage.getItem(LS_CHECK) || 'null'); } catch { /* se pregunta de nuevo */ }
  if (last && last.email !== email) last = null;
  const known = last && { admin: last.admin, count: last.count };
  if (last && Date.now() - last.at < (last.admin ? 10 : 360) * 60_000) return known;
  if (!hasValidToken()) return known;
  try {
    const mine = await loadMine();
    const now = mine.admin
      ? { admin: true, count: (await loadAll()).messages.filter(m => m.status === 'nuevo').length }
      : { admin: false, count: unseenReplies(mine.messages) };
    rememberCheck(email, now);
    return now;
  } catch { return known; }
}
export function rememberCheck(email: string, v: { admin: boolean; count: number }) {
  try { localStorage.setItem(LS_CHECK, JSON.stringify({ email, at: Date.now(), ...v })); } catch { /* sin almacenamiento */ }
}
