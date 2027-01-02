/**
 * Lo que se ve en la pantalla única del internado: signos de los últimos días, días sin evolución y pendientes.
 * Los pendientes salen de lo que el médico ya escribió (estudios del ingreso y «Solicitar…» del plan) o se agregan a mano.
 * El programa nunca da uno por hecho: lo marca el médico.
 */
import type { Admission, Evolution, EvolutionVitals, InpatientTask } from '../types/hospital';
import { dmyToIso, parseDmy, todayStr } from './format';

const DAY = 86400000;
const t = (s?: string) => (s || '').trim();
const norm = (s: string) => t(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
const byTime = (l: Evolution[] = []) => [...l].sort((x, y) => (dmyToIso(x.date) + (x.time || '')).localeCompare(dmyToIso(y.date) + (y.time || '')));
const time = (dmy?: string) => parseDmy(dmy)?.getTime() ?? 0;

// ---------------------------------------------------------------
// Signos vitales por día
// ---------------------------------------------------------------
export const TREND_ROWS: [keyof EvolutionVitals, string][] = [['pa', 'PA'], ['pulse', 'Pulso'], ['fr', 'FR'], ['so2', 'SO2'], ['o2req', 'Req. O2'], ['temp', 'Temp'], ['hgt', 'HGT'], ['diuresis', 'Diuresis ml/h'], ['catarsis', 'Catarsis']];

export interface VitalsDay { key: string; date: string; vals: Partial<EvolutionVitals>; /** Fecha de la que se copiaron: la evolución nueva arrastra los signos del día anterior y nadie los cambió. */ copiedFrom?: string }

/** Ingreso y evoluciones en orden, con los signos de cada día. */
export function vitalsByDay(a: Admission): VitalsDay[] {
  const en = a.entry?.vitals;
  const out: VitalsDay[] = [{ key: 'entry', date: a.date, vals: en ? { pa: en.pa, pulse: en.pulse, fr: en.fr, so2: en.so2, temp: en.temp, hgt: en.hgt } : {} }];
  for (const e of byTime(a.evolutions)) {
    const prev = out[out.length - 1];
    const vals = e.vitals || {};
    const filled = TREND_ROWS.filter(([k]) => t(vals[k])).length;
    const same = filled >= 2 && TREND_ROWS.every(([k]) => t(vals[k]) === t(prev.vals[k]));
    out.push({ key: String(e.id), date: e.date, vals, copiedFrom: same ? prev.copiedFrom || prev.date : undefined });
  }
  return out;
}

// ---------------------------------------------------------------
// Días sin evolución
// ---------------------------------------------------------------
/** Días entre el ingreso y el alta (u hoy) que no tienen evolución. El día de ingreso lo cubre la historia de ingreso. */
export function missingDays(a: Admission, today = todayStr()): string[] {
  const start = time(a.date), end = time(a.status === 'discharged' && a.discharge?.date ? a.discharge.date : today);
  if (!start || !end) return [];
  const have = new Set((a.evolutions || []).map(e => todayStr(new Date(time(e.date)))));
  const out: string[] = [];
  // + 2 h: un cambio de horario de verano no debe saltearse el último día.
  for (let d = start + DAY; d <= end + DAY / 12; d += DAY) { const s = todayStr(new Date(d)); if (!have.has(s)) out.push(s); }
  return out;
}

// ---------------------------------------------------------------
// Pendientes
// ---------------------------------------------------------------
/** Un pendiente para mostrar. `auto`: leído de la historia, todavía sin guardar como tarea. */
export interface TaskRow extends InpatientTask { auto?: boolean }

const ASKS = /^(solicitar|solicito|solicita|pedir|pido|repetir|recuperar|pendientes?\b|interconsulta|aguardar|aguarda|esperar|control(ar)?\s+(de\s+)?(laborat|hemogr|cultiv|rx|radiogr|eco|tac|tomogr))/i;
const NOTHING = /^(no|ninguno?|ninguna|nada|sin (pendientes|estudios|solicitudes)|niega|-+|s\/d)$/i;
const pieces = (s: string, sep: RegExp) => s.split(sep).map(x => x.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, '').trim().replace(/\.$/, '')).filter(x => x.length > 2 && !NOTHING.test(x));

/** Lo que el médico ya dejó pedido en el ingreso y en el plan de cada día. */
function askedInNotes(a: Admission): TaskRow[] {
  const out: TaskRow[] = [];
  const add = (dayKey: string, date: string, from: string, texts: string[]) => {
    for (const text of texts) out.push({ id: `${dayKey}|${norm(text)}`, text, date, from, auto: true });
  };
  add('entry', a.date, 'Ingreso', [...pieces(a.entry?.pendingStudies || '', /\n|;/), ...pieces(a.entry?.plan || '', /\n|;|\.\s+/).filter(x => ASKS.test(x))]);
  for (const e of byTime(a.evolutions)) add(String(e.id), e.date, 'Plan', pieces(e.plan || '', /\n|;|\.\s+/).filter(x => ASKS.test(x)));
  return out;
}

/** Pendientes abiertos (el más viejo primero) y hechos (el último primero). */
export function inpatientTasks(a: Admission): { open: TaskRow[]; done: TaskRow[] } {
  const saved = new Map((a.tasks || []).map(x => [String(x.id), x]));
  const all: TaskRow[] = [...(a.tasks || []).filter(x => !x.deleted), ...askedInNotes(a).filter(x => !saved.has(String(x.id)))];
  const seen = new Set<string>();
  const open = all.filter(x => !x.doneOn).sort((x, y) => time(x.date) - time(y.date)).filter(x => { const k = norm(x.text); if (seen.has(k)) return false; seen.add(k); return true; });
  return { open, done: all.filter(x => x.doneOn).sort((x, y) => String(y.editedAt).localeCompare(String(x.editedAt))) };
}

/**
 * Guarda un cambio en un pendiente. No toca `editedAt` de la internación: así, marcar un pendiente en el celular
 * no pisa la evolución que se estaba escribiendo en la computadora (los pendientes se unen aparte, ver merge.ts).
 */
export function saveTask(a: Admission, row: TaskRow, change: Partial<InpatientTask> = {}): Admission {
  const { auto, ...task } = row;
  const next: InpatientTask = { ...task, ...change, editedAt: new Date().toISOString() };
  const list = a.tasks || [];
  return { ...a, tasks: list.some(x => x.id === next.id) ? list.map(x => (x.id === next.id ? next : x)) : [...list, next] };
}
