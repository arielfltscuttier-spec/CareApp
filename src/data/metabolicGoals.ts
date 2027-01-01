import { countsAsDisease } from './problemStatus';
import { isPregnant } from './specialtyForms';
import { patientAgeYears } from '../types/clinical';
import type { Medication, Patient } from '../types/clinical';
import { num } from './baseline';
import { activePrograms } from './programs';
import { bodySeries, findWeightDrug, labSeries, startWeight } from './metabolic';
import type { Point, WeightDrug } from './metabolic';
import { collectVitalColumns } from './labs';
import { planMeds } from './homePlan';
import type { PlanConsult } from './homePlan';

/**
 * Hoja "Mis metas" para pacientes con obesidad o síndrome metabólico:
 *  - metas (peso, % bajado, IMC, cintura, presión, glucemia, HbA1c, triglicéridos, HDL, LDL)
 *    con el valor del inicio, el anterior, el de ahora y hacia dónde va;
 *  - plan de subida de dosis del remedio para bajar de peso;
 *  - síntomas que el paciente anota cada semana en "Cómo me siento con el tratamiento".
 */

type FU = { date: string; values: Record<string, unknown>; program: string; deleted?: boolean };
const obesFus = (p: Patient) => ((p.followups || []) as FU[]).filter(f => f.program === 'obes' && !f.deleted).sort((a, b) => a.date.localeCompare(b.date));

/** ¿Corresponde la hoja metabólica? (programa de obesidad activo, controles cargados o remedio para bajar de peso). */
export function isMetabolicPatient(p: Patient, consult?: PlanConsult | null): boolean {
  if (obesFus(p).length) return true;
  if (activePrograms(p).some(x => x.def.key === 'obes')) return true;
  return planMeds(p, consult).some(m => !!findWeightDrug(m.drug));
}

/** Peso meta: el que escribió el médico en el control; si no, bajar 10 % del peso inicial. */
export function weightGoal(p: Patient): { goal: number; suggested: boolean } | null {
  const fus = obesFus(p);
  for (let i = fus.length - 1; i >= 0; i--) { const g = num(fus[i].values.goalW); if (g) return { goal: g, suggested: false }; }
  const s = startWeight(p);
  return s ? { goal: Math.round(s * 0.9 * 10) / 10, suggested: true } : null;
}

/** Fecha de inicio del tratamiento (escrita en el control o la del primer remedio). */
export function treatmentStart(p: Patient): string {
  for (const f of obesFus(p)) { const d = f.values.startDate || f.values.medStart; if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10); }
  return '';
}

export type Trend = 'better' | 'worse' | 'same' | 'none';
export interface GoalRow {
  key: string;
  label: string;
  unit: string;
  goal: string;            // texto de la meta ("menos de 90")
  suggested?: boolean;     // meta sugerida (el médico no la escribió)
  start: Point | null;
  prev: Point | null;
  now: Point | null;
  text?: (pt: Point) => string;
  lvl: 'ok' | 'near' | 'far' | 'none';
  trend: Trend;
  decimals: number;
}

const r = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
export const fmtN = (n: number, d = 1) => n.toLocaleString('es-PY', { maximumFractionDigits: d });

/** Valores del inicio, el anterior y el último (desde el comienzo del tratamiento si se sabe). */
function pick(pts: Point[] | undefined, from: string) {
  const all = pts || [];
  // el valor del inicio: el último antes de empezar o, si no hay, el primero
  const before = from ? [...all].reverse().find(x => x.date <= from) : undefined;
  const start = before || all[0] || null;
  const now = all.at(-1) || null;
  const prevCand = all.length >= 2 ? all[all.length - 2] : null;
  const prev = prevCand && start && prevCand.date > start.date ? prevCand : null;
  return { start, prev, now };
}

interface Spec { key: string; label: string; unit: string; dec: number; lowerIsBetter: boolean; low?: number; high?: number; goal: string }

function specs(p: Patient): Spec[] {
  const f = p.gender === 'F';
  const t = p.targets?.values || {};
  // Sin código CIE-10 se mira el nombre, igual que el control de azúcar del paquete para casa.
  const diabetic = [...(p.structuredAntecedents || []).filter(countsAsDisease), ...(p.history || []).flatMap(h => h.diagnoses || [])]
    .some(d => (d.code ? /^E1[0-4]/i.test(String(d.code)) : /^(diabetes(?! (ins[ií]pida|gestacional))|dm\b)/i.test(String(d.name || '').trim())));
  // Con diabetes, 80 a 130 en ayunas, como la hoja de azúcar en casa (decisión de Ariel, 01/01/2027). No se aplica a menores ni embarazadas.
  const age = patientAgeYears(p);
  const homeGlu = diabetic && !(age !== null && age < 18) && !isPregnant(p);
  const tg = (k: string, low: number | undefined, high: number | undefined, text: string) => {
    const x = t[k];
    if (x && (x.low !== undefined || x.high !== undefined)) {
      const txt = x.label || (x.low !== undefined && x.high !== undefined ? `${fmtN(x.low)} a ${fmtN(x.high)}` : x.high !== undefined ? `menos de ${fmtN(x.high + (Number.isInteger(x.high) ? 1 : 0.1))}` : `más de ${fmtN(x.low!)}`);
      return { low: x.low, high: x.high, goal: txt };
    }
    return { low, high, goal: text };
  };
  return [
    { key: 'bmi', label: 'IMC', unit: 'kg/m²', dec: 1, lowerIsBetter: true, ...tg('bmi', undefined, 24.9, 'menos de 25') },
    { key: 'waist', label: 'Cintura', unit: 'cm', dec: 0, lowerIsBetter: true, ...tg('waist', undefined, f ? 79 : 89, `menos de ${f ? 80 : 90}`) },
    { key: 'pas', label: 'Presión (máxima)', unit: 'mmHg', dec: 0, lowerIsBetter: true, ...tg('pas', undefined, 129, 'menos de 130') },
    { key: 'glu', label: 'Azúcar en ayunas (glucemia)', unit: 'mg/dL', dec: 0, lowerIsBetter: true, ...(homeGlu ? tg('glu', 80, 130, '80 a 130') : tg('glu', 70, 99, '70 a 99')) },
    { key: 'hba1c', label: 'HbA1c (azúcar de 3 meses)', unit: '%', dec: 1, lowerIsBetter: true, ...tg('hba1c', undefined, diabetic ? 6.9 : 5.6, diabetic ? 'menos de 7' : 'menos de 5,7') },
    { key: 'tg', label: 'Triglicéridos', unit: 'mg/dL', dec: 0, lowerIsBetter: true, ...tg('tg', undefined, 149, 'menos de 150') },
    { key: 'hdl', label: 'Colesterol bueno (HDL)', unit: 'mg/dL', dec: 0, lowerIsBetter: false, ...tg('hdl', f ? 50 : 40, undefined, `más de ${f ? 50 : 40}`) },
    { key: 'ldl', label: 'Colesterol malo (LDL)', unit: 'mg/dL', dec: 0, lowerIsBetter: true, ...tg('ldl', undefined, 99, 'menos de 100') },
  ];
}

function lvlOf(v: number, low?: number, high?: number): GoalRow['lvl'] {
  if (low === undefined && high === undefined) return 'none';
  if (low !== undefined && v < low) return v >= low * 0.9 ? 'near' : 'far';
  if (high !== undefined && v > high) return v <= high * 1.1 ? 'near' : 'far';
  return 'ok';
}
function trendOf(a: Point | null, b: Point | null, lowerIsBetter: boolean, eps: number): Trend {
  if (!a || !b || a.date === b.date) return 'none';
  const d = b.value - a.value;
  if (Math.abs(d) < eps) return 'same';
  return (d < 0) === lowerIsBetter ? 'better' : 'worse';
}

/** Filas de la tabla de metas metabólicas (solo las que tienen algún dato, salvo peso, cintura y presión). */
export function metabolicGoalRows(p: Patient): GoalRow[] {
  const body = bodySeries(p), labs = labSeries(p);
  const from = treatmentStart(p);
  const out: GoalRow[] = [];
  const w = weightGoal(p);
  const wp = pick(body.weight, from);
  const s = startWeight(p);
  const start = s && wp.start && s !== wp.start.value ? { date: from || wp.start.date, value: s } : wp.start;
  out.push({
    key: 'weight', label: 'Peso', unit: 'kg', decimals: 1, goal: w ? `${fmtN(w.goal)}` : '', suggested: w?.suggested,
    start, prev: wp.prev, now: wp.now,
    lvl: wp.now && w ? (wp.now.value <= w.goal ? 'ok' : start && (start.value - wp.now.value) / start.value >= 0.05 ? 'near' : 'far') : 'none',
    trend: trendOf(wp.prev || start, wp.now, true, 0.2),
  });
  if (start && wp.now && start.date !== wp.now.date) {
    const lost = r(((start.value - wp.now.value) / start.value) * 100, 1);
    const goalPct = w ? r(((start.value - w.goal) / start.value) * 100, 0) : 10;
    out.push({
      key: 'lost', label: 'Cuánto bajé', unit: '', decimals: 1, goal: `${fmtN(goalPct, 0)} %`, suggested: w?.suggested,
      start: null, prev: null, now: { date: wp.now.date, value: lost },
      text: () => `${fmtN(Math.abs(r(start.value - wp.now!.value, 1)))} kg (${fmtN(Math.abs(lost))} %)${lost < 0 ? ' subí' : ''}`,
      lvl: lost >= goalPct ? 'ok' : lost >= 5 ? 'near' : 'far', trend: lost > 0 ? 'better' : lost < 0 ? 'worse' : 'same',
    });
  }
  for (const sp of specs(p)) {
    const pts = sp.key in body ? body[sp.key] : labs[sp.key];
    const always = sp.key === 'waist' || sp.key === 'pas';
    if (!pts?.length && !always) continue;
    const x = pick(pts, from);
    const now = x.now;
    let text: GoalRow['text'];
    if (sp.key === 'pas') {
      // Presión: "máxima/mínima" con la mínima de la misma fecha
      const vit = collectVitalColumns(p);
      text = (pt: Point) => { const pad = vit.find(c => c.date === pt.date)?.values.pad; return `${fmtN(pt.value, 0)}${pad ? `/${fmtN(pad, 0)}` : ''}`; };
    }
    out.push({
      key: sp.key, label: sp.key === 'pas' ? 'Presión' : sp.label, unit: sp.unit, decimals: sp.dec,
      goal: sp.key === 'pas' ? (p.targets?.values?.pas ? sp.goal : 'menos de 130/80') : sp.goal,
      start: x.start, prev: x.prev, now, text,
      lvl: now ? lvlOf(now.value, sp.low, sp.high) : 'none',
      trend: trendOf(x.prev || x.start, now, sp.lowerIsBetter, sp.dec ? 0.1 : 1),
    });
  }
  return out;
}

/** Pesos para el gráfico (desde el inicio del tratamiento, incluye lo anotado en casa). */
export function weightPoints(p: Patient): Point[] {
  const pts = bodySeries(p).weight || [];
  const from = treatmentStart(p);
  if (!from) return pts.slice(-12);
  const before = [...pts].reverse().find(x => x.date < from);
  return [...(before ? [before] : []), ...pts.filter(x => x.date >= from)].slice(-14);
}

// ---------------------------------------------------------------
// Plan de subida de dosis
// ---------------------------------------------------------------
/** Semanas habituales en cada dosis antes de subir (según prospecto). */
const STEP_WEEKS: Record<string, number> = { tirzepatida: 4, semaglutida: 4, semaglutidaOral: 4, liraglutida: 1, bupnal: 1, fentop: 2 };

export interface DoseStep { dose: string; weeks: number | null; current: boolean }
export interface DosePlan { drug: WeightDrug; label: string; weekly: boolean; steps: DoseStep[]; showSteps: boolean }

const firstNum = (s: string) => { const m = /(\d+(?:[.,]\d+)?)/.exec(s || ''); return m ? parseFloat(m[1].replace(',', '.')) : null; };

/** Plan de dosis para cada remedio para bajar de peso de la receta (o del control). */
export function dosePlans(p: Patient, consult?: PlanConsult | null): DosePlan[] {
  const meds: { drug: string; dose: string }[] = planMeds(p, consult).map((m: Medication) => ({ drug: `${m.drug} ${m.conc || ''}`, dose: `${m.dose || ''} ${m.conc || ''}` }));
  const last = obesFus(p).at(-1);
  if (last) for (const [mk, dk] of [['med1', 'dose1'], ['med2', 'dose2']] as const) {
    const d = last.values[mk];
    if (typeof d === 'string' && d && !meds.some(m => findWeightDrug(m.drug)?.name === findWeightDrug(d)?.name)) meds.push({ drug: d, dose: String(last.values[dk] || '') });
  }
  const out: DosePlan[] = [];
  for (const m of meds) {
    const drug = findWeightDrug(m.drug);
    if (!drug || out.some(x => x.drug.key === drug.key)) continue;
    // Dosis actual: la de la receta (o la escrita en el control)
    const fuDose = last && (findWeightDrug(String(last.values.med1 || ''))?.key === drug.key ? last.values.dose1 : findWeightDrug(String(last.values.med2 || ''))?.key === drug.key ? last.values.dose2 : '');
    const cands = [m.dose, String(fuDose || '')];
    let cur = -1;
    for (const c of cands) {
      const n = firstNum(c);
      if (n === null) continue;
      cur = drug.doses.findIndex(d => firstNum(d) === n);
      if (cur >= 0) break;
    }
    const wk = STEP_WEEKS[drug.key] ?? null;
    out.push({
      drug, label: drug.name, weekly: /semana/.test(drug.route), showSteps: drug.key in STEP_WEEKS,
      steps: drug.doses.map((d, i) => ({ dose: d, weeks: i < drug.doses.length - 1 ? wk : null, current: i === cur })),
    });
  }
  return out;
}

// ---------------------------------------------------------------
// Hoja "Cómo me siento con el tratamiento"
// ---------------------------------------------------------------
const SYMPTOMS_BY_KIND: Record<WeightDrug['kind'], string[]> = {
  glp1: ['Náuseas', 'Vómitos', 'Diarrea', 'Estreñimiento', 'Acidez o reflujo', 'Dolor de panza', 'Casi no tengo apetito', 'Cansancio', 'Mareos', 'Molestia donde me apliqué'],
  metformina: ['Náuseas', 'Diarrea', 'Dolor de panza', 'Gusto metálico'],
  orlistat: ['Heces grasas o urgencia', 'Gases', 'Dolor de panza'],
  simpatico: ['Palpitaciones', 'Dormí mal', 'Boca seca', 'Nervios o ansiedad', 'Dolor de cabeza'],
  sibutramina: ['Palpitaciones', 'Dormí mal', 'Boca seca', 'Estreñimiento', 'Dolor de cabeza'],
  bupnal: ['Náuseas', 'Dolor de cabeza', 'Dormí mal', 'Mareos', 'Ánimo bajo o tristeza'],
  fentop: ['Hormigueos', 'Me cuesta concentrarme', 'Boca seca', 'Dormí mal', 'Ánimo bajo o tristeza'],
};
const GENERIC_SYMPTOMS = ['Náuseas', 'Dolor de panza', 'Diarrea', 'Estreñimiento', 'Dolor de cabeza', 'Mareos', 'Cansancio', 'Dormí mal', 'Picazón o ronchas', 'Hinchazón'];

/** Molestias a anotar, según los remedios que toma (máximo 11). */
export function feelSymptoms(p: Patient, consult?: PlanConsult | null): string[] {
  const kinds = new Set(dosePlans(p, consult).map(d => d.drug.kind));
  if (!kinds.size) return GENERIC_SYMPTOMS;
  const out: string[] = [];
  for (const k of ['glp1', 'metformina', 'orlistat', 'simpatico', 'sibutramina', 'bupnal', 'fentop'] as const) if (kinds.has(k)) for (const s of SYMPTOMS_BY_KIND[k]) if (!out.includes(s)) out.push(s);
  return out.slice(0, 11);
}

/** Lo que el paciente marca cada semana con ✔ o ✘. */
export const FEEL_TASKS = ['Tomé o me apliqué el remedio', 'Comí según mi plan', 'Me moví 30 minutos al menos 3 días'];

/** Avisos para consultar ya, según el remedio. */
export function feelAlarms(p: Patient, consult?: PlanConsult | null): string[] {
  const kinds = new Set(dosePlans(p, consult).map(d => d.drug.kind));
  const out: string[] = [];
  if (kinds.has('glp1')) out.push('Dolor de panza fuerte que no se calma o que va hacia la espalda.', 'Vómitos que no paran o no puedo tomar líquidos.', 'Ojos o piel amarillos.');
  if (kinds.has('simpatico') || kinds.has('sibutramina') || kinds.has('fentop')) out.push('Palpitaciones fuertes, dolor de pecho o falta de aire.');
  if (kinds.has('bupnal') || kinds.has('fentop')) out.push('Tristeza muy fuerte o ideas de hacerme daño.');
  if (!out.length) out.push('Ronchas en todo el cuerpo, hinchazón de labios o falta de aire.', 'Vómitos o diarrea que no paran.');
  out.push('Mareo con desmayo o sudor frío (si es diabético: medir el azúcar).');
  return out;
}

/** Semanas anotadas por el paciente (para el panel de la ficha). */
export function feelWeeks(p: Patient) {
  return (p.homeLog || []).filter(e => !e.deleted && e.feel).sort((a, b) => a.date.localeCompare(b.date));
}

