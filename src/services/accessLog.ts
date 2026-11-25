/**
 * Registro de accesos: quién abrió, cargó, imprimió o exportó datos de pacientes, y cuándo.
 * Se guarda por mes ('log:aaaa-mm') en el equipo y se sincroniza con el Drive del médico como el resto.
 * No se puede borrar desde la app.
 */
import { appendToRecord, getAllRecords } from './localStore';
import { emitLocalChange, isLogKey } from './dbService';

export type Role = 'medico' | 'secretaria';
export interface Actor { id: string; name: string; role: Role }

export interface LogEntry {
  id: string;
  at: string;          // ISO
  userId: string;
  user: string;
  role: Role;
  device: string;      // PC / celular / tableta + navegador
  action: string;      // "Abrió la ficha", "Guardó consulta"…
  patientId?: string;
  patient?: string;
  detail?: string;
}

const SS_ACTOR = 'careapp_actor';
let actor: Actor = { id: 'medico', name: 'Médico', role: 'medico' };
try { const s = sessionStorage.getItem(SS_ACTOR); if (s) actor = JSON.parse(s); } catch { /* ignorar */ }

export const currentActor = () => actor;
export function setActor(a: Actor) {
  actor = a;
  try { sessionStorage.setItem(SS_ACTOR, JSON.stringify(a)); } catch { /* ignorar */ }
  window.dispatchEvent(new CustomEvent('careapp:actor', { detail: a }));
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const kind = /iPad|Tablet/i.test(ua) ? 'Tableta' : /Mobi|Android|iPhone/i.test(ua) ? 'Celular' : 'PC';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return `${kind} · ${br}`;
}

let buffer: LogEntry[] = [];
let timer: number | undefined;
const last = new Map<string, number>();

async function flush() {
  timer = undefined;
  const items = buffer;
  buffer = [];
  const byMonth = new Map<string, LogEntry[]>();
  for (const e of items) {
    const k = `log:${e.at.slice(0, 7)}`;
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k)!.push(e);
  }
  try {
    for (const [k, list] of byMonth) await appendToRecord(k, list);
    emitLocalChange();
  } catch {
    buffer = [...items, ...buffer]; // se reintenta en el próximo
  }
}

/** Anota una acción. Repetir la misma acción sobre el mismo paciente en menos de 2 minutos no se repite. */
export function logAccess(action: string, opts: { patientId?: string; patient?: string; detail?: string } = {}) {
  const key = `${actor.id}|${action}|${opts.patientId || ''}|${opts.detail || ''}`;
  const now = Date.now();
  if ((last.get(key) || 0) > now - 120000) return;
  last.set(key, now);
  buffer.push({
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date(now).toISOString(),
    userId: actor.id, user: actor.name, role: actor.role, device: deviceLabel(),
    action, ...opts,
  });
  if (timer === undefined) timer = window.setTimeout(() => void flush(), 1500);
}

/** Todo el registro guardado en el equipo (incluye lo que llegó de otros equipos), del más nuevo al más viejo. */
export async function readLog(): Promise<LogEntry[]> {
  if (buffer.length) await flush();
  const rows = (await getAllRecords()).filter(r => isLogKey(r.key) && Array.isArray(r.data));
  const seen = new Set<string>();
  const out: LogEntry[] = [];
  for (const r of rows) for (const e of r.data as LogEntry[]) if (e && !seen.has(e.id)) { seen.add(e.id); out.push(e); }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** Agrega al registro de este equipo movimientos que vienen de otro lado (la secretaria), sin repetir. */
export async function importLog(entries: LogEntry[]): Promise<number> {
  if (!entries.length) return 0;
  const have = new Set((await readLog()).map(e => e.id));
  const fresh = entries.filter(e => e && e.id && !have.has(e.id));
  const byMonth = new Map<string, LogEntry[]>();
  for (const e of fresh) { const k = `log:${e.at.slice(0, 7)}`; if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k)!.push(e); }
  for (const [k, list] of byMonth) await appendToRecord(k, list);
  if (fresh.length) emitLocalChange();
  return fresh.length;
}

window.addEventListener('pagehide', () => { if (buffer.length) void flush(); });
