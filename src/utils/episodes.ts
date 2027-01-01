import { isPt } from '../i18n';
import type { ConsultationRecord, ClinicalDiagnosis, Medication, StructuredAntecedent } from '../types/clinical';
import type { PastHistoryRow } from '../types/hospital';
import { BASE_CIE10 } from '../data/catalogs';
import { isChronicCode, isStanding, statusByHand } from '../data/problemStatus';
import { parseDmy } from './format';

const strip = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Clave para decidir si dos diagnósticos son el mismo: el código CIE-10 (3 caracteres) o, si no hay, el nombre. */
export const dxKey = (d: ClinicalDiagnosis): string => {
  const c = (d.code || '').trim().toUpperCase();
  return c ? c.slice(0, 3) : strip(d.name);
};

/** Días de tratamiento de una receta (el mayor de sus medicamentos). null si no se pudo leer. */
export function treatmentDays(meds: Medication[] = []): number | null {
  let best: number | null = null;
  meds.forEach(m => {
    const t = strip(m.duration);
    if (!t) return;
    const nums = (t.match(/\d+/g) || []).map(Number);
    if (!nums.length) return;
    const n = Math.max(...nums);
    const mult = /mes/.test(t) ? 30 : /semana|sem\b/.test(t) ? 7 : 1;
    const days = n * mult;
    if (best === null || days > best) best = days;
  });
  return best;
}

export interface Episode { date: string; days: number | null; name: string }
export interface Recurrence { key: string; name: string; code: string; previous: Episode[]; total: number; alert: boolean }

/** Cuántas veces consultó el paciente por el mismo diagnóstico en los últimos 12 meses (contando la consulta actual). */
export function recurrences(history: ConsultationRecord[], currentDx: ClinicalDiagnosis[], currentDate: string, excludeId: number | string | null, threshold = 3): Recurrence[] {
  const cur = parseDmy(currentDate) || new Date();
  const limit = new Date(cur.getTime() - 365 * 86400000);
  const out: Recurrence[] = [];
  currentDx.forEach(dx => {
    const key = dxKey(dx);
    if (!key) return;
    const previous: Episode[] = [];
    history.forEach(h => {
      if (excludeId !== null && h.id === excludeId) return;
      const d = parseDmy(h.date);
      if (!d || d < limit || d > cur) return;
      const hit = (h.diagnoses || []).find(x => dxKey(x) === key);
      if (hit) previous.push({ date: h.date, days: treatmentDays(h.medications), name: hit.name });
    });
    if (!previous.length) return;
    previous.sort((a, b) => (parseDmy(a.date)!.getTime() - parseDmy(b.date)!.getTime()));
    const total = previous.length + 1;
    out.push({ key, name: dx.name, code: dx.code, previous, total, alert: total >= threshold });
  });
  return out;
}

/** "hace 3 meses" a partir de una fecha dd/mm/aaaa. */
export function agoLabel(dmy?: string, now: Date = new Date()): string {
  const d = parseDmy(dmy);
  if (!d) return '';
  const days = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (days < 0) return '';
  const pt = isPt();
  if (days < 1) return pt ? 'hoje' : 'hoy';
  if (days < 31) return pt ? `há ${days} dia${days === 1 ? '' : 's'}` : `hace ${days} día${days === 1 ? '' : 's'}`;
  const months = Math.floor(days / 30.4);
  if (months < 12) return pt ? `há ${months} ${months === 1 ? 'mês' : 'meses'}` : `hace ${months} mes${months === 1 ? '' : 'es'}`;
  const y = Math.floor(months / 12), mm = months % 12;
  return pt ? `há ${y} ano${y === 1 ? '' : 's'}${mm ? ` e ${mm} m` : ''}` : `hace ${y} año${y === 1 ? '' : 's'}${mm ? ` y ${mm} m` : ''}`;
}

/** Texto de la medicación de una consulta para guardarlo junto al diagnóstico. */
export function medicationSummary(meds: Medication[]): string {
  return meds.filter(m => m.drug.trim()).map(m => {
    const base = `${m.drug} ${m.conc}`.trim();
    const how = [m.dose, m.freq].filter(Boolean).join(' ');
    return `${base}${how ? ` ${how}` : ''}${m.duration ? ` x ${m.duration}` : ''}`;
  }).join('; ');
}

// ---------------------------------------------------------------
// Antecedentes del paciente: una sola lista (ficha) usada en consulta, internación y pre-quirúrgico
// ---------------------------------------------------------------

/** Código CIE-10 si el nombre coincide exactamente con uno del catálogo base. */
export const findCie = (name: string): string => {
  const m = /^\s*([A-Z]\d{2}(?:\.\d{1,2})?)\s*[-–:]\s*/i.exec(name || '');
  if (m) return m[1].toUpperCase();
  // «Diabetes mellitus (E11.9)»: así los agrega la IA
  const end = /\(([A-Z]\d{2}(?:\.\d{1,2})?)\)\s*$/i.exec(name || '');
  if (end) return end[1].toUpperCase();
  const n = strip(name);
  return BASE_CIE10.find(e => strip(e.name) === n)?.code || '';
};

/** Quita el sufijo "(resuelto)" que se agrega en la evolución. */
export const cleanDxName = (name: string): string => name.replace(/\s*\(\s*resuelt[oa]\s*\)\s*$/i, '').trim();
/** "K29.7 - Gastritis" → "Gastritis" (el código se guarda aparte). */
export const dxNameOnly = (name: string): string => name.replace(/^\s*[A-Z]\d{2}(?:\.\d{1,2})?\s*[-–:]\s*/i, '').replace(/\s*\([A-Z]\d{2}(?:\.\d{1,2})?\)\s*$/i, '').trim();

const antKey = (a: { code?: string; name: string }) => dxKey({ code: a.code || '', name: a.name });

/** Agrega antecedentes nuevos sin duplicar los que ya están. */
export function mergeAntecedents(list: StructuredAntecedent[], additions: StructuredAntecedent[]): StructuredAntecedent[] {
  const out = [...list];
  additions.forEach(a => {
    if (!a.name.trim()) return;
    if (!out.some(x => antKey(x) === antKey(a) || strip(x.name) === strip(a.name))) out.push(a);
  });
  return out;
}

export const rowFromAnt = (a: StructuredAntecedent, id: number | string): PastHistoryRow => ({
  id, condition: a.name, treatment: a.treatment ? a.medication || 'En tratamiento' : '',
  since: a.time || (a.dxDate ? `desde ${a.dxDate}` : ''), code: a.code, dxDate: a.dxDate, adherence: a.adherence || '',
});

/** La lista de filas de la historia de ingreso pasa a ser la lista de antecedentes del paciente (agrega, cambia y elimina). */
export function antsFromRows(rows: PastHistoryRow[], previous: StructuredAntecedent[]): StructuredAntecedent[] {
  return rows.filter(r => r.condition.trim()).map(r => {
    const old = previous.find(x => strip(x.name) === strip(r.condition)) || (r.code ? previous.find(x => x.code === r.code) : undefined);
    const code = r.code ?? old?.code ?? findCie(r.condition);
    const dxDate = r.dxDate ?? old?.dxDate;
    const auto = dxDate ? `desde ${dxDate}` : '';
    const since = r.since.trim() === auto ? '' : r.since.trim();
    const tr = r.treatment.trim();
    return {
      // El estado, lo marcado por el médico y las hojas de origen se conservan.
      ...(old || {}), code: code || '', name: r.condition.trim(), time: since, treatment: !!tr,
      medication: tr === 'En tratamiento' ? '' : tr, adherence: r.adherence ?? old?.adherence ?? '', ...(dxDate ? { dxDate } : {}),
    };
  });
}

const sameItem = (a: StructuredAntecedent, b: StructuredAntecedent) => strip(a.name) === strip(b.name) && (a.code || '') === (b.code || '');
/**
 * Guarda una lista editada en una pantalla sin borrar lo que entró desde otra mientras tanto.
 * `base`: la lista como estaba al abrir la pantalla. Solo se aplica lo que el médico cambió, agregó o quitó ahí.
 */
export function applyListEdit(current: StructuredAntecedent[], base: StructuredAntecedent[], edited: StructuredAntecedent[]): StructuredAntecedent[] {
  const plain = ({ sources, auto, treatment, ...a }: StructuredAntecedent) => JSON.stringify(Object.entries({ ...a, treatment: treatment || '' }).filter(([, v]) => v !== undefined && v !== '').sort(([x], [y]) => x.localeCompare(y)));
  const out: StructuredAntecedent[] = current.filter(c => !base.some(b => sameItem(b, c)) || edited.some(e => sameItem(e, c)));
  edited.forEach(e => {
    const was = base.find(b => sameItem(b, e));
    const at = out.findIndex(c => sameItem(c, e));
    if (was && plain(was) === plain(e)) return; // no lo tocó: queda como esté ahora en la ficha (o quitado)
    if (at >= 0) out[at] = { ...e, ...(out[at].sources ? { sources: out[at].sources } : {}) };
    else {
      const k = out.findIndex(c => antKey(c) === antKey(e));
      if (k < 0) out.push(e);
      // Estaba por confirmar o como episodio y el médico lo escribe como antecedente: eso lo confirma.
      else if (!isStanding(out[k])) out[k] = { ...out[k], ...e, status: statusByHand(e.code, e.name), auto: undefined, sources: out[k].sources };
    }
  });
  return out;
}
/** Lo mismo para un texto libre: si la hoja no lo cambió, manda el de la ficha; si cambió los dos, se conservan ambos. */
export function applyTextEdit(current: string, base: string, edited: string): string {
  const c = (current || '').trim(), b = (base || '').trim(), e = (edited || '').trim();
  if (e === b || e === c) return current || '';
  if (!c || c === b) return e;
  return strip(e).includes(strip(c)) ? e : strip(c).includes(strip(e)) ? current : `${c}\n${e}`;
}

/** Texto corto de la adherencia para mostrar junto al tratamiento. */
export const adherenceText = (a?: string): string => (a ? ` — tratamiento ${a.toLowerCase()}` : '');

/** Un diagnóstico de hoy queda fijo si el médico lo marcó crónico o, sin marcar, si su código es de enfermedad crónica. */
export function dxIsChronic(d: { code?: string; chronic?: boolean }): boolean {
  return d.chronic ?? isChronicCode(d.code);
}
/** Se muestra fijo: problema activo o antecedente importante. Los estados están en data/problemStatus. */
export const isStandingAntecedent = isStanding;
