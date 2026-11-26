import type { Patient } from '../types/clinical';
import { num } from './baseline';
import { ageAt, collectLabColumns, collectVitalColumns, displayToIso } from './labs';
import type { Level } from './labs';

/**
 * Seguimiento por enfermedad (diabetes, pie diabético, arteriopatía, EPOC, ICC…).
 * Cada programa aparece en la ficha solo si el paciente tiene el diagnóstico (CIE-10) o el médico lo agrega.
 * Los controles se guardan con su fecha en Patient.followups.
 */

export type Values = Record<string, string | string[] | undefined>;

export interface FollowUp {
  id: string;
  program: string;
  date: string;              // aaaa-mm-dd: fecha del control
  values: Values;
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

interface Base { key: string; label: string; section?: string; hint?: string; showIf?: (v: Values) => boolean; summary?: boolean; carry?: boolean /* número que se copia al próximo control (ej. dosis) */ }
export type FieldDef = Base & (
  | { type: 'number'; unit?: string; low?: number; high?: number; decimals?: number }
  | { type: 'choice'; options: string[] }
  | { type: 'multi'; options: string[] }
  | { type: 'yesno' }
  | { type: 'date' }
  | { type: 'text' }
);

export interface Ctx { patient: Patient; date: string; age: number | null; sex: 'M' | 'F' | null; weight: number | null; labs: Record<string, number> }
export interface Computed { key: string; label: string; value: string; level?: Level; note?: string }

/** Control periódico: de dónde sale la última fecha y cada cuántos meses toca. */
export interface CheckDef { label: string; months: number | ((c: ComputedMap) => number); field?: string; lab?: string; vital?: string }
type ComputedMap = Record<string, Computed>;

export interface ProgramDef {
  key: string;
  title: string;
  guide: string;                 // guía en la que se basa
  codes: string[];               // prefijos CIE-10 que lo activan
  color: string;                 // clases de color del borde/título
  fields: FieldDef[];
  compute?: (v: Values, ctx: Ctx) => Computed[];
  checks?: CheckDef[];
  advice?: (v: Values, ctx: Ctx, comp: ComputedMap) => string[];
}

// ---------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------
const n = (v: Values, k: string) => num(v[k]);
const has = (v: Values, k: string, opt: string) => { const x = v[k]; return Array.isArray(x) ? x.includes(opt) : x === opt; };
const yes = (v: Values, k: string) => v[k] === 'Sí';
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Índice tobillo-brazo con la presión del brazo más alta. */
function abi(v: Values): Computed[] {
  const arm = Math.max(n(v, 'armR') ?? 0, n(v, 'armL') ?? 0);
  const out: Computed[] = [];
  for (const [k, side] of [['ankleR', 'derecho'], ['ankleL', 'izquierdo']] as const) {
    const a = n(v, k);
    if (!arm || !a) continue;
    const i = r2(a / arm);
    const [level, note]: [Level, string] = i > 1.4 ? ['near', 'arteria no compresible (calcificada)'] : i >= 1 ? ['ok', 'normal'] : i > 0.9 ? ['near', 'limítrofe'] : i > 0.4 ? ['far', 'arteriopatía leve a moderada'] : ['far', 'arteriopatía grave'];
    out.push({ key: `abi${k.slice(-1)}`, label: `ITB ${side}`, value: String(i).replace('.', ','), level, note });
  }
  return out;
}
const ABI_FIELDS: FieldDef[] = [
  { key: 'armR', label: 'PAS brazo derecho', type: 'number', unit: 'mmHg', section: 'Índice tobillo-brazo (doppler)' },
  { key: 'armL', label: 'PAS brazo izquierdo', type: 'number', unit: 'mmHg', section: 'Índice tobillo-brazo (doppler)' },
  { key: 'ankleR', label: 'PAS tobillo derecho', type: 'number', unit: 'mmHg', section: 'Índice tobillo-brazo (doppler)', hint: 'la más alta entre pedia y tibial posterior' },
  { key: 'ankleL', label: 'PAS tobillo izquierdo', type: 'number', unit: 'mmHg', section: 'Índice tobillo-brazo (doppler)' },
];

// ---------------------------------------------------------------
// Programas
// ---------------------------------------------------------------
const INSULINS_BASAL = ['NPH', 'Glargina', 'Detemir', 'Degludec'];
const INSULINS_RAPID = ['Regular (cristalina)', 'Lispro', 'Aspart', 'Glulisina'];

export const PROGRAMS: ProgramDef[] = [
  {
    key: 'dm', title: 'Diabetes', guide: 'ADA, Standards of Care 2025', codes: ['E10', 'E11', 'E12', 'E13', 'E14', 'O24'], color: 'border-sky-300 text-sky-900',
    fields: [
      { key: 'type', label: 'Tipo', type: 'choice', options: ['Tipo 1', 'Tipo 2', 'Gestacional', 'Otra'], section: 'Diagnóstico', summary: true },
      { key: 'retino', label: 'Retinopatía', type: 'choice', options: ['No', 'No proliferativa leve', 'No proliferativa moderada', 'No proliferativa severa', 'Proliferativa', 'Edema macular', 'Sin dato'], section: 'Diagnóstico' },
      { key: 'neuro', label: 'Neuropatía', type: 'yesno', section: 'Diagnóstico' },
      { key: 'eyeDate', label: 'Último fondo de ojo', type: 'date', section: 'Diagnóstico' },
      { key: 'meds', label: 'Tratamiento', type: 'multi', options: ['Dieta y ejercicio', 'Metformina', 'iSGLT2 (dapagliflozina, empagliflozina…)', 'aGLP-1 (semaglutida, liraglutida…)', 'Tirzepatida', 'iDPP-4', 'Sulfonilurea', 'Pioglitazona', 'Insulina basal', 'Insulina rápida', 'Bomba de insulina'], section: 'Tratamiento' },
      { key: 'basalType', label: 'Insulina basal', type: 'choice', options: INSULINS_BASAL, section: 'Insulina', showIf: v => has(v, 'meds', 'Insulina basal') },
      { key: 'basalU', label: 'Unidades basal por día', type: 'number', unit: 'U/día', section: 'Insulina', showIf: v => has(v, 'meds', 'Insulina basal'), summary: true, carry: true },
      { key: 'rapidType', label: 'Insulina rápida', type: 'choice', options: INSULINS_RAPID, section: 'Insulina', showIf: v => has(v, 'meds', 'Insulina rápida') },
      { key: 'rapidU', label: 'Unidades rápida por día', type: 'number', unit: 'U/día', section: 'Insulina', showIf: v => has(v, 'meds', 'Insulina rápida'), summary: true, carry: true },
      { key: 'fpg', label: 'Glucemia en ayunas (automonitoreo, promedio)', type: 'number', unit: 'mg/dL', low: 80, high: 130, section: 'Control glucémico', summary: true },
      { key: 'tir', label: 'Tiempo en rango (sensor)', type: 'number', unit: '%', low: 70, section: 'Control glucémico' },
      { key: 'hypo', label: 'Hipoglucemias desde el último control', type: 'number', unit: 'veces', high: 0, section: 'Control glucémico', summary: true },
      { key: 'hypoSevere', label: 'Alguna hipoglucemia grave (necesitó ayuda)', type: 'yesno', section: 'Control glucémico' },
      { key: 'vacc', label: 'Vacunas al día', type: 'multi', options: ['Influenza (este año)', 'Neumococo', 'Hepatitis B', 'COVID-19', 'Herpes zóster'], section: 'Prevención' },
      { key: 'educ', label: 'Educación diabetológica / nutricionista', type: 'yesno', section: 'Prevención' },
      { key: 'note', label: 'Nota', type: 'text', section: 'Prevención' },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      const total = (n(v, 'basalU') ?? 0) + (n(v, 'rapidU') ?? 0);
      if (total && c.weight) out.push({ key: 'ukg', label: 'Insulina total', value: `${total} U · ${r2(total / c.weight).toString().replace('.', ',')} U/kg`, level: total / c.weight > 0.5 && !has(v, 'meds', 'Insulina rápida') ? 'near' : 'none', note: total / c.weight > 0.5 && !has(v, 'meds', 'Insulina rápida') ? 'basal > 0,5 U/kg: evaluar sobrebasalización' : undefined });
      if (c.labs.hba1c !== undefined) {
        const goal = c.age !== null && c.age >= 65 ? 7.5 : 7;
        out.push({ key: 'a1c', label: 'Última HbA1c', value: `${String(c.labs.hba1c).replace('.', ',')} %`, level: c.labs.hba1c < goal ? 'ok' : c.labs.hba1c < goal + 1 ? 'near' : 'far', note: `meta general < ${String(goal).replace('.', ',')} % (ajustar a cada paciente)` });
      }
      return out;
    },
    checks: [
      { label: 'HbA1c', months: 6, lab: 'hba1c' },
      { label: 'Fondo de ojo', months: 12, field: 'eyeDate' },
      { label: 'Albuminuria (albúmina/creatinina)', months: 12, lab: 'acr' },
      { label: 'Creatinina y filtración', months: 12, lab: 'creat' },
      { label: 'Perfil lipídico', months: 12, lab: 'ldl' },
      { label: 'Presión arterial', months: 3, vital: 'pas' },
      { label: 'Peso', months: 3, vital: 'weight' },
    ],
    advice: (v, c) => {
      const tips: string[] = [];
      const meds = (v.meds as string[]) || [];
      const egfr = c.labs.egfr;
      if (egfr !== undefined && egfr < 30 && meds.includes('Metformina')) tips.push('Filtración < 30: la metformina está contraindicada.');
      else if (egfr !== undefined && egfr < 45 && meds.includes('Metformina')) tips.push('Filtración 30–44: revisar dosis de metformina (máximo 1000 mg/día).');
      if (((egfr !== undefined && egfr < 60) || (c.labs.acr ?? 0) >= 30) && !meds.some(m => m.startsWith('iSGLT2'))) tips.push('Enfermedad renal (filtración < 60 o albuminuria ≥ 30): la ADA recomienda iSGLT2 si la filtración es ≥ 20.');
      if (yes(v, 'hypoSevere') || (n(v, 'hypo') ?? 0) >= 2) tips.push('Hipoglucemias: revisar la meta y bajar 10–20 % la insulina o la sulfonilurea.');
      if (meds.includes('Insulina basal') && (n(v, 'fpg') ?? 0) > 130 && !yes(v, 'hypoSevere') && !(n(v, 'hypo') ?? 0)) tips.push('Ayunas > 130 sin hipoglucemias: se puede subir la basal 2 U cada 3 días hasta 80–130.');
      if (!meds.some(m => m.startsWith('Insulina')) && c.labs.hba1c !== undefined && c.labs.hba1c >= 10) tips.push('HbA1c ≥ 10 %: considerar insulina. Inicio orientativo: basal 10 U/día o 0,1–0,2 U/kg' + (c.weight ? ` (${Math.round(c.weight * 0.1)}–${Math.round(c.weight * 0.2)} U)` : '') + '.');
      return tips;
    },
  },
  {
    key: 'pie', title: 'Pie diabético', guide: 'IWGDF 2023 (riesgo de úlcera)', codes: ['E10', 'E11', 'E12', 'E13', 'E14', 'L97'], color: 'border-amber-300 text-amber-900',
    fields: [
      { key: 'lops', label: 'Sensibilidad con monofilamento 10 g', type: 'choice', options: ['Conservada', 'Pérdida'], section: 'Examen', summary: true },
      { key: 'pulses', label: 'Pulsos pedio y tibial posterior', type: 'choice', options: ['Presentes', 'Disminuidos o ausentes'], section: 'Examen', summary: true },
      { key: 'deform', label: 'Deformidad, callos o piel con riesgo', type: 'yesno', section: 'Examen' },
      { key: 'prevUlcer', label: 'Úlcera previa', type: 'yesno', section: 'Antecedentes' },
      { key: 'amput', label: 'Amputación previa', type: 'yesno', section: 'Antecedentes' },
      { key: 'esrd', label: 'Enfermedad renal terminal (diálisis)', type: 'yesno', section: 'Antecedentes' },
      { key: 'ulcer', label: 'Úlcera actual', type: 'yesno', section: 'Úlcera', summary: true },
      { key: 'wagner', label: 'Grado de Wagner', type: 'choice', options: ['0 · piel intacta con riesgo', '1 · superficial', '2 · profunda (tendón, cápsula)', '3 · absceso u osteomielitis', '4 · gangrena localizada', '5 · gangrena extensa'], section: 'Úlcera', showIf: v => yes(v, 'ulcer') },
      { key: 'infection', label: 'Signos de infección', type: 'yesno', section: 'Úlcera', showIf: v => yes(v, 'ulcer') },
      ...ABI_FIELDS,
      { key: 'shoes', label: 'Calzado adecuado y educación de cuidado', type: 'yesno', section: 'Cuidado' },
    ],
    compute: v => {
      const lops = v.lops === 'Pérdida', pad = v.pulses === 'Disminuidos o ausentes';
      const out: Computed[] = [...abi(v)];
      if (v.lops || v.pulses) {
        const anyAbiLow = out.some(c => c.level === 'far');
        const padX = pad || anyAbiLow;
        let risk = 0;
        if (lops || padX) risk = 1;
        if ((lops && padX) || ((lops || padX) && yes(v, 'deform'))) risk = 2;
        if ((lops || padX) && (yes(v, 'prevUlcer') || yes(v, 'amput') || yes(v, 'esrd'))) risk = 3;
        const freq = ['una vez por año', 'cada 6 a 12 meses', 'cada 3 a 6 meses', 'cada 1 a 3 meses'][risk];
        out.unshift({ key: 'risk', label: 'Riesgo IWGDF', value: String(risk), level: (['ok', 'near', 'far', 'far'] as Level[])[risk], note: `revisar los pies ${freq}` });
      }
      if (yes(v, 'ulcer')) out.push({ key: 'ulc', label: 'Úlcera activa', value: String(v.wagner || 'sí').split(' ·')[0], level: 'far', note: yes(v, 'infection') ? 'con infección: tratar y derivar' : 'curación y descarga; derivar si no mejora en 4 semanas' });
      return out;
    },
    checks: [{ label: 'Examen de pie', months: c => ({ '0': 12, '1': 6, '2': 3, '3': 1 } as Record<string, number>)[c.risk?.value ?? '0'] ?? 12, field: '@self' }],
  },
  {
    key: 'eap', title: 'Arteriopatía periférica', guide: 'AHA/ACC 2024 · ESC 2024', codes: ['I70.2', 'I73.9', 'I74.3', 'I74.4', 'I79.2'], color: 'border-rose-300 text-rose-900',
    fields: [
      { key: 'fontaine', label: 'Estadio de Fontaine', type: 'choice', options: ['I · sin síntomas', 'IIa · claudica a más de 200 m', 'IIb · claudica a menos de 200 m', 'III · dolor en reposo', 'IV · úlcera o gangrena'], section: 'Síntomas', summary: true },
      { key: 'walk', label: 'Distancia hasta que duele', type: 'number', unit: 'metros', section: 'Síntomas', summary: true },
      ...ABI_FIELDS,
      { key: 'meds', label: 'Tratamiento', type: 'multi', options: ['Antiagregante (AAS o clopidogrel)', 'Estatina de alta intensidad', 'Rivaroxabán 2,5 mg c/12 h + AAS', 'Cilostazol', 'Ejercicio supervisado', 'Dejó de fumar'], section: 'Tratamiento' },
      { key: 'revasc', label: 'Revascularización (fecha y tipo)', type: 'text', section: 'Tratamiento' },
    ],
    compute: v => {
      const out = abi(v);
      const f = String(v.fontaine || '');
      if (f.startsWith('III') || f.startsWith('IV')) out.unshift({ key: 'cli', label: 'Isquemia crítica', value: f.split(' ·')[0], level: 'far', note: 'derivar a cirugía vascular' });
      return out;
    },
    checks: [{ label: 'Control vascular', months: 6, field: '@self' }, { label: 'LDL (meta < 55)', months: 12, lab: 'ldl' }],
  },
];
export const PROGRAM_BY_KEY: Record<string, ProgramDef> = Object.fromEntries(PROGRAMS.map(p => [p.key, p]));

// ---------------------------------------------------------------
// Cuáles se muestran
// ---------------------------------------------------------------
export function patientCodes(p: Patient): string[] {
  const s = new Set<string>();
  for (const a of p.structuredAntecedents || []) if (a.code) s.add(a.code.toUpperCase());
  for (const h of p.history || []) for (const d of h.diagnoses || []) if (d.code) s.add(String(d.code).toUpperCase());
  return [...s];
}
export function activePrograms(p: Patient): { def: ProgramDef; byDx: boolean }[] {
  const codes = patientCodes(p);
  const on = p.programs?.on || [], off = p.programs?.off || [];
  const used = new Set((p.followups || []).filter(f => !f.deleted).map(f => f.program));
  return PROGRAMS.filter(def => {
    const byDx = codes.some(c => def.codes.some(pre => c.startsWith(pre.toUpperCase())));
    if (off.includes(def.key) && !on.includes(def.key)) return false;
    return byDx || on.includes(def.key) || used.has(def.key);
  }).map(def => ({ def, byDx: codes.some(c => def.codes.some(pre => c.startsWith(pre.toUpperCase()))) }));
}

// ---------------------------------------------------------------
// Contexto de un control y estado de los controles periódicos
// ---------------------------------------------------------------
export function contextFor(p: Patient, date: string): Ctx {
  const labs: Record<string, number> = {};
  for (const c of collectLabColumns(p).filter(c => c.date <= date)) Object.assign(labs, c.values);
  let weight: number | null = null;
  for (const c of collectVitalColumns(p).filter(c => c.date <= date)) if (c.values.weight !== undefined) weight = c.values.weight;
  const sex = p.gender === 'M' || p.gender === 'F' ? p.gender : null;
  return { patient: p, date, age: ageAt(p, date), sex, weight, labs };
}

export function followupsOf(p: Patient, program: string): FollowUp[] {
  return (p.followups || []).filter(f => f.program === program && !f.deleted).sort((a, b) => a.date.localeCompare(b.date));
}

export interface CheckStatus { label: string; last: string | null; due: string | null; state: 'ok' | 'soon' | 'late' | 'never'; months: number }
const addMonths = (iso: string, m: number) => { const [y, mo, d] = iso.split('-').map(Number); const x = new Date(y, mo - 1 + m, d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export function checkStatuses(p: Patient, def: ProgramDef, today: string, comp: ComputedMap): CheckStatus[] {
  const labCols = collectLabColumns(p), vitCols = collectVitalColumns(p);
  return (def.checks || []).map(ch => {
    let last: string | null = null;
    if (ch.lab) last = [...labCols].reverse().find(c => c.values[ch.lab!] !== undefined)?.date || null;
    else if (ch.vital) last = [...vitCols].reverse().find(c => c.values[ch.vital!] !== undefined)?.date || null;
    else if (ch.field === '@self') last = followupsOf(p, def.key).at(-1)?.date || null;
    else if (ch.field?.startsWith('@')) last = followupsOf(p, ch.field.slice(1)).at(-1)?.date || null;
    else if (ch.field) {
      for (const f of followupsOf(p, def.key)) {
        const val = f.values[ch.field];
        if (typeof val === 'string' && val) last = displayToIso(val) || f.date;
      }
    }
    const months = typeof ch.months === 'function' ? ch.months(comp) : ch.months;
    const due = last ? addMonths(last, months) : null;
    const soonLimit = months >= 4 ? addMonths(today, 1) : (() => { const [y, mo, d] = today.split('-').map(Number); const x = new Date(y, mo - 1, d + 7); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
    const state: CheckStatus['state'] = !last ? 'never' : due! < today ? 'late' : due! <= soonLimit ? 'soon' : 'ok';
    return { label: ch.label, last, due, state, months };
  });
}
