import type { ConsultationRecord, ClinicalDiagnosis, Medication, StructuredAntecedent, Patient } from '../types/clinical';
import type { PastHistoryRow } from '../types/hospital';
import { BASE_CIE10 } from '../data/catalogs';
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
  if (days < 1) return 'hoy';
  if (days < 31) return `hace ${days} día${days === 1 ? '' : 's'}`;
  const months = Math.floor(days / 30.4);
  if (months < 12) return `hace ${months} mes${months === 1 ? '' : 'es'}`;
  const y = Math.floor(months / 12), mm = months % 12;
  return `hace ${y} año${y === 1 ? '' : 's'}${mm ? ` y ${mm} m` : ''}`;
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
  const n = strip(name);
  return BASE_CIE10.find(e => strip(e.name) === n)?.code || '';
};

/** Quita el sufijo "(resuelto)" que se agrega en la evolución. */
export const cleanDxName = (name: string): string => name.replace(/\s*\(resuelto\)\s*$/i, '').trim();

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
    const old = previous.find(x => strip(x.name) === strip(r.condition));
    const code = r.code ?? old?.code ?? findCie(r.condition);
    const dxDate = r.dxDate ?? old?.dxDate;
    const auto = dxDate ? `desde ${dxDate}` : '';
    const since = r.since.trim() === auto ? '' : r.since.trim();
    const tr = r.treatment.trim();
    return {
      code: code || '', name: r.condition.trim(), time: since, treatment: !!tr,
      medication: tr === 'En tratamiento' ? '' : tr, adherence: r.adherence ?? old?.adherence ?? '', ...(dxDate ? { dxDate } : {}),
    };
  });
}

/** Texto corto de la adherencia para mostrar junto al tratamiento. */
export const adherenceText = (a?: string): string => (a ? ` — tratamiento ${a.toLowerCase()}` : '');

/**
 * Una sola vez por paciente: pasa a la lista de antecedentes los diagnósticos que ya estaban cargados
 * (consultas, altas de internación, cirugías pre-quirúrgicas y patologías de base de evaluaciones laborales).
 * Nunca borra nada; después el médico elimina lo que no necesite.
 */
export function backfillPatient(p: Patient): Patient {
  if (p.antecedentsBackfilled) return p;
  const items: StructuredAntecedent[] = [];
  const when = (d?: string) => parseDmy(d)?.getTime() ?? 0;
  (p.history || []).forEach(h => {
    const meds = medicationSummary(h.medications || []);
    (h.diagnoses || []).forEach(dx => items.push({ code: dx.code || '', name: dx.name, time: '', treatment: !!meds, medication: meds, dxDate: h.date }));
  });
  (p.admissions || []).forEach(a => {
    if (!a.discharge) return;
    const meds = medicationSummary(a.discharge.medications || []);
    (a.discharge.diagnoses?.length ? a.discharge.diagnoses : a.diagnoses || []).map(cleanDxName).filter(Boolean)
      .forEach(n => items.push({ code: findCie(n), name: n, time: '', treatment: !!meds, medication: meds, dxDate: a.date }));
  });
  (p.preopEvaluations || []).forEach(e => {
    if ((e.procedure || '').trim()) items.push({ code: '', name: `Cirugía: ${e.procedure.trim()}`, time: '', treatment: false, medication: '', dxDate: e.date });
  });
  (p.occupationalHistory || []).forEach(e => (e.antecedents?.basePathologies || []).forEach(n => {
    if (n && n.trim()) items.push({ code: findCie(n), name: n.trim(), time: '', treatment: false, medication: '', dxDate: e.date });
  }));
  items.sort((a, b) => when(a.dxDate) - when(b.dxDate));
  const map = new Map<string, StructuredAntecedent>();
  items.forEach(it => {
    const k = antKey(it) || strip(it.name);
    const ex = map.get(k);
    if (!ex) map.set(k, { ...it });
    else if (it.medication) { ex.medication = it.medication; ex.treatment = true; }
  });
  return { ...p, structuredAntecedents: mergeAntecedents(p.structuredAntecedents || [], Array.from(map.values())), antecedentsBackfilled: true };
}
