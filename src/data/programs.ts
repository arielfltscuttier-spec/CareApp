import { countsAsDisease } from './problemStatus';
import type { Patient } from '../types/clinical';
import { num } from './baseline';
import { ageAt, collectLabColumns, collectVitalColumns, displayToIso } from './labs';
import type { Level } from './labs';
import { DIET_TYPES, SIDE_EFFECTS, WEIGHT_DRUG_NAMES, bodySeries, dosesFor, homaIr, metabolicSyndrome, startWeight, treatmentAdvice } from './metabolic';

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
  consultId?: number | string; // control cargado dentro de una consulta
}

interface Base { key: string; label: string; section?: string; hint?: string; showIf?: (v: Values) => boolean; summary?: boolean; carry?: boolean /* número que se copia al próximo control (ej. dosis) */ }
export type FieldDef = Base & (
  | { type: 'number'; unit?: string; low?: number; high?: number; decimals?: number }
  | { type: 'choice'; options: string[] }
  | { type: 'multi'; options: string[] }
  | { type: 'yesno' }
  | { type: 'date' }
  | { type: 'text' }
  /** Texto libre con botones de sugerencia (ej. la dosis según el remedio elegido). */
  | { type: 'combo'; optionsFrom: (v: Values) => string[] }
);

export interface Ctx { patient: Patient; date: string; age: number | null; sex: 'M' | 'F' | null; weight: number | null; bmi: number | null; vitals: Record<string, number>; labs: Record<string, number> }
export interface Computed { key: string; label: string; value: string; level?: Level; note?: string }

/** Control periódico: de dónde sale la última fecha y cada cuántos meses toca. */
export interface CheckDef { label: string; months: number | ((c: ComputedMap) => number); field?: string; lab?: string; vital?: string; when?: (v: Values) => boolean /* solo si corresponde, según el último control */ }
type ComputedMap = Record<string, Computed>;

export interface ProgramDef {
  key: string;
  title: string;
  guide: string;                 // guía en la que se basa
  codes: string[];               // prefijos CIE-10 que lo activan
  minAge?: number;               // también aparece solo desde esta edad
  auto?: (p: Patient) => boolean; // también aparece solo con este dato (ej. IMC ≥ 30)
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
  {
    key: 'epoc', title: 'EPOC', guide: 'GOLD 2025', codes: ['J44', 'J43'], color: 'border-cyan-300 text-cyan-900',
    fields: [
      { key: 'fev1fvc', label: 'FEV1/FVC post-broncodilatador', type: 'number', unit: 'cociente, ej. 0,62', section: 'Espirometría', decimals: 2 },
      { key: 'fev1', label: 'FEV1 post-broncodilatador', type: 'number', unit: '% del teórico', low: 80, section: 'Espirometría', summary: true },
      { key: 'mmrc', label: 'Disnea mMRC', type: 'choice', options: ['0 · solo con ejercicio intenso', '1 · al apurarse o subir una cuesta', '2 · camina más lento que otros', '3 · se detiene a los 100 m', '4 · no sale de casa / al vestirse'], section: 'Síntomas', summary: true },
      { key: 'cat', label: 'CAT', type: 'number', unit: '0–40', high: 9, section: 'Síntomas', summary: true },
      { key: 'exMod', label: 'Exacerbaciones moderadas (últimos 12 meses)', type: 'number', unit: 'veces', high: 1, section: 'Exacerbaciones', hint: 'tratadas con corticoide o antibiótico, sin internación' },
      { key: 'exHosp', label: 'Internaciones por exacerbación (últimos 12 meses)', type: 'number', unit: 'veces', high: 0, section: 'Exacerbaciones' },
      { key: 'smoke', label: 'Tabaco', type: 'choice', options: ['Nunca fumó', 'Ex fumador', 'Fuma'], section: 'Tratamiento' },
      { key: 'inh', label: 'Inhaladores y otros', type: 'multi', options: ['SABA (salbutamol) a demanda', 'LAMA (tiotropio…)', 'LABA (formoterol, salmeterol…)', 'LABA + LAMA', 'LABA + LAMA + CI (triple)', 'LABA + CI', 'Roflumilast', 'Azitromicina', 'Dupilumab'], section: 'Tratamiento' },
      { key: 'tech', label: 'Técnica inhalatoria correcta', type: 'yesno', section: 'Tratamiento' },
      { key: 'o2', label: 'Oxígeno domiciliario', type: 'yesno', section: 'Tratamiento' },
      { key: 'rehab', label: 'Rehabilitación respiratoria', type: 'yesno', section: 'Tratamiento' },
      { key: 'vacc', label: 'Vacunas', type: 'multi', options: ['Influenza (este año)', 'Neumococo', 'COVID-19', 'VSR (≥ 60 años)', 'dTpa'], section: 'Prevención' },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      const ratio = n(v, 'fev1fvc'), fev1 = n(v, 'fev1');
      if (ratio !== null && ratio >= 0.7) out.push({ key: 'noCopd', label: 'Espirometría', value: 'no obstructiva', level: 'near', note: 'FEV1/FVC ≥ 0,70 no confirma EPOC' });
      if (fev1 !== null && (ratio === null || ratio < 0.7)) {
        const g = fev1 >= 80 ? 1 : fev1 >= 50 ? 2 : fev1 >= 30 ? 3 : 4;
        out.push({ key: 'grade', label: 'Obstrucción', value: `GOLD ${g}`, level: (['ok', 'near', 'far', 'far'] as Level[])[g - 1], note: ['leve', 'moderada', 'grave', 'muy grave'][g - 1] });
      }
      const mm = v.mmrc ? Number(String(v.mmrc)[0]) : null, cat = n(v, 'cat');
      const exM = n(v, 'exMod'), exH = n(v, 'exHosp');
      if ((exM ?? 0) >= 2 || (exH ?? 0) >= 1) out.push({ key: 'group', label: 'Grupo', value: 'E', level: 'far', note: 'exacerbador' });
      else if (mm !== null || cat !== null) {
        const b = (mm !== null && mm >= 2) || (cat !== null && cat >= 10);
        out.push({ key: 'group', label: 'Grupo', value: b ? 'B' : 'A', level: b ? 'near' : 'ok', note: b ? 'más síntomas' : 'pocos síntomas' });
      }
      if (c.labs.eos !== undefined) out.push({ key: 'eos', label: 'Eosinófilos', value: `${c.labs.eos}/µL`, level: c.labs.eos >= 300 ? 'near' : 'none', note: c.labs.eos >= 300 ? '≥ 300: el corticoide inhalado suma beneficio' : undefined });
      return out;
    },
    checks: [{ label: 'Control de EPOC', months: c => (c.group?.value === 'E' ? 3 : 6), field: '@self' }, { label: 'Espirometría', months: 12, field: 'fev1' }],
    advice: (v, c, comp) => {
      const tips: string[] = [];
      const inh = (v.inh as string[]) || [];
      const g = comp.group?.value;
      const dual = inh.includes('LABA + LAMA') || (inh.includes('LAMA (tiotropio…)') && inh.includes('LABA (formoterol, salmeterol…)'));
      const triple = inh.includes('LABA + LAMA + CI (triple)');
      if (v.smoke === 'Fuma') tips.push('Sigue fumando: dejar de fumar es lo que más cambia la evolución (consejo + tratamiento).');
      if (g === 'A' && !inh.some(x => x.startsWith('LAMA') || x.startsWith('LABA'))) tips.push('Grupo A: un broncodilatador (de acción larga si se puede).');
      if (g === 'B' && !dual && !triple) tips.push('Grupo B: GOLD recomienda LABA + LAMA.');
      if (g === 'E' && !dual && !triple) tips.push('Grupo E: LABA + LAMA; triple (con CI) si eosinófilos ≥ 300.');
      if (g === 'E' && dual && (c.labs.eos ?? 0) >= 100) tips.push('Sigue exacerbando con LABA + LAMA y eosinófilos ≥ 100: considerar pasar a triple.');
      if (inh.includes('LABA + CI')) tips.push('LABA + CI no se recomienda en EPOC: si necesita CI, mejor triple.');
      if (triple && (c.labs.eos ?? 999) < 100) tips.push('Toma CI con eosinófilos < 100: poco beneficio y más neumonías; evaluar retirarlo.');
      if (v.tech === 'No') tips.push('Técnica inhalatoria incorrecta: corregir antes de subir el tratamiento.');
      if (!(v.vacc as string[] | undefined)?.includes('Influenza (este año)')) tips.push('Vacuna antigripal de este año pendiente.');
      if ((c.vitals.sat ?? 100) <= 88) tips.push('Saturación ≤ 88 %: evaluar oxígeno domiciliario (gasometría).');
      return tips;
    },
  },
  {
    key: 'ic', title: 'Insuficiencia cardíaca', guide: 'ESC 2021 + actualización 2023', codes: ['I50', 'I11.0', 'I13.0', 'I13.2', 'I42', 'B57.2'], color: 'border-red-300 text-red-900',
    fields: [
      { key: 'etio', label: 'Causa', type: 'choice', options: ['Isquémica', 'Hipertensiva', 'Valvular', 'Chagásica', 'Dilatada idiopática', 'Taquicardiomiopatía', 'Otra'], section: 'Diagnóstico' },
      { key: 'fevi', label: 'FEVI (fracción de eyección)', type: 'number', unit: '%', low: 50, section: 'Diagnóstico', summary: true },
      { key: 'echoDate', label: 'Último ecocardiograma', type: 'date', section: 'Diagnóstico' },
      { key: 'nyha', label: 'Clase funcional NYHA', type: 'choice', options: ['I · sin síntomas', 'II · con esfuerzos habituales', 'III · con esfuerzos menores', 'IV · en reposo'], section: 'Estado actual', summary: true },
      { key: 'congest', label: 'Signos de congestión (edemas, crepitantes, ingurgitación)', type: 'yesno', section: 'Estado actual', summary: true },
      { key: 'hosp', label: 'Internaciones por IC (últimos 12 meses)', type: 'number', unit: 'veces', high: 0, section: 'Estado actual' },
      { key: 'meds', label: 'Tratamiento', type: 'multi', options: ['ARNI (sacubitril/valsartán)', 'IECA', 'ARA-II', 'Betabloqueante (bisoprolol, carvedilol, metoprolol, nebivolol)', 'ARM (espironolactona, eplerenona)', 'iSGLT2 (dapagliflozina, empagliflozina)', 'Diurético de asa', 'Ivabradina', 'Digoxina', 'Hierro endovenoso', 'Vericiguat'], section: 'Tratamiento' },
      { key: 'furo', label: 'Furosemida', type: 'number', unit: 'mg/día', section: 'Tratamiento', carry: true, showIf: v => has(v, 'meds', 'Diurético de asa') },
      { key: 'device', label: 'Dispositivo', type: 'choice', options: ['Ninguno', 'Marcapasos', 'Cardiodesfibrilador (DAI)', 'Resincronizador (TRC)', 'TRC con DAI'], section: 'Tratamiento' },
      { key: 'selfcare', label: 'Se pesa a diario y sabe qué hacer si sube', type: 'yesno', section: 'Educación' },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      const ef = n(v, 'fevi');
      const meds = (v.meds as string[]) || [];
      if (ef !== null) out.push({ key: 'pheno', label: 'Tipo', value: ef <= 40 ? 'FE reducida' : ef < 50 ? 'FE levemente reducida' : 'FE preservada', level: ef <= 40 ? 'far' : ef < 50 ? 'near' : 'ok' });
      if (ef !== null && ef <= 40) {
        const pillars = [meds.some(m => m.startsWith('ARNI') || m === 'IECA' || m === 'ARA-II'), meds.some(m => m.startsWith('Betabloqueante')), meds.some(m => m.startsWith('ARM')), meds.some(m => m.startsWith('iSGLT2'))].filter(Boolean).length;
        out.push({ key: 'pillars', label: 'Pilares del tratamiento', value: `${pillars} de 4`, level: pillars === 4 ? 'ok' : pillars >= 2 ? 'near' : 'far' });
      }
      if (c.labs.ntprobnp !== undefined) out.push({ key: 'bnp', label: 'Último NT-proBNP', value: `${c.labs.ntprobnp} pg/mL`, level: c.labs.ntprobnp > 1000 ? 'far' : c.labs.ntprobnp > 125 ? 'near' : 'ok' });
      if (c.labs.k !== undefined) out.push({ key: 'k', label: 'Potasio', value: String(c.labs.k).replace('.', ','), level: c.labs.k > 5.5 || c.labs.k < 3.5 ? 'far' : c.labs.k > 5 ? 'near' : 'ok' });
      return out;
    },
    checks: [{ label: 'Control de IC', months: 3, field: '@self' }, { label: 'Potasio y creatinina', months: 6, lab: 'k' }, { label: 'NT-proBNP', months: 12, lab: 'ntprobnp' }, { label: 'Ecocardiograma', months: 12, field: 'echoDate' }, { label: 'Peso', months: 3, vital: 'weight' }],
    advice: (v, c) => {
      const tips: string[] = [];
      const ef = n(v, 'fevi'), meds = (v.meds as string[]) || [];
      if (ef !== null && ef <= 40) {
        if (!meds.some(m => m.startsWith('ARNI') || m === 'IECA' || m === 'ARA-II')) tips.push('Falta ARNI (o IECA/ARA-II).');
        else if (!meds.some(m => m.startsWith('ARNI'))) tips.push('Con IECA/ARA-II y síntomas: considerar pasar a ARNI (36 h sin IECA antes).');
        if (!meds.some(m => m.startsWith('Betabloqueante'))) tips.push('Falta betabloqueante.');
        if (!meds.some(m => m.startsWith('ARM'))) tips.push('Falta ARM (espironolactona), si potasio < 5 y filtración ≥ 30.');
        if (!meds.some(m => m.startsWith('iSGLT2'))) tips.push('Falta iSGLT2.');
        if (ef <= 35 && String(v.nyha || '').match(/^(II|III) /) && !String(v.device || '').includes('DAI')) tips.push('FEVI ≤ 35 % y NYHA II–III tras 3 meses de tratamiento completo: evaluar cardiodesfibrilador (y TRC si QRS ancho).');
      } else if (ef !== null && !meds.some(m => m.startsWith('iSGLT2'))) tips.push('FEVI > 40 %: la actualización 2023 recomienda iSGLT2.');
      if ((c.labs.k ?? 0) > 5.5 && meds.some(m => m.startsWith('ARM'))) tips.push('Potasio > 5,5 con ARM: bajar o suspender la espironolactona.');
      if ((c.labs.egfr ?? 99) < 30 && meds.some(m => m.startsWith('ARM'))) tips.push('Filtración < 30 con ARM: alto riesgo de hiperpotasemia.');
      if (v.etio === 'Chagásica') tips.push('Chagas: buscar arritmias y trastornos de conducción (Holter, ECG) y valorar anticoagulación si hay aneurisma o trombo.');
      if (c.labs.hb !== undefined && c.labs.hb < 12) tips.push('Anemia: pedir ferritina y saturación de transferrina (hierro EV si ferritina < 100, o 100–299 con saturación < 20 %).');
      return tips;
    },
  },
  {
    key: 'fa', title: 'Fibrilación auricular y arritmias', guide: 'ESC 2024 (AF-CARE, CHA₂DS₂-VA)', codes: ['I48', 'I47', 'I49', 'I44', 'I45'], color: 'border-fuchsia-300 text-fuchsia-900',
    fields: [
      { key: 'rhythm', label: 'Arritmia', type: 'choice', options: ['FA paroxística', 'FA persistente', 'FA permanente', 'Aleteo (flutter)', 'Taquicardia supraventricular', 'Extrasístoles', 'Bloqueo AV', 'Otra'], section: 'Diagnóstico', summary: true },
      { key: 'ehra', label: 'Síntomas EHRA', type: 'choice', options: ['I · sin síntomas', 'IIa · leves', 'IIb · molestos', 'III · limitan la actividad', 'IV · incapacitantes'], section: 'Diagnóstico' },
      { key: 'strategy', label: 'Estrategia', type: 'choice', options: ['Control de frecuencia', 'Control de ritmo', 'Ablación realizada'], section: 'Diagnóstico' },
      { key: 'hr', label: 'Frecuencia cardíaca en reposo', type: 'number', unit: 'lpm', low: 50, high: 110, section: 'Diagnóstico', summary: true },
      { key: 'risk', label: 'Factores de riesgo de ACV', type: 'multi', options: ['Insuficiencia cardíaca', 'Hipertensión', 'Diabetes', 'ACV, AIT o embolia previa', 'Enfermedad vascular (infarto, arteriopatía, placa aórtica)'], section: 'Riesgo de ACV (CHA₂DS₂-VA; la edad la toma sola)' },
      { key: 'bleed', label: 'Factores de sangrado', type: 'multi', options: ['PAS > 160', 'Función renal alterada (diálisis, trasplante, creatinina > 2,26)', 'Función hepática alterada', 'ACV previo', 'Sangrado previo o predisposición', 'INR lábil', 'Fármacos (AAS, AINE)', 'Alcohol ≥ 8 tragos por semana'], section: 'Riesgo de sangrado (HAS-BLED; la edad la toma sola)' },
      { key: 'ac', label: 'Anticoagulante', type: 'choice', options: ['Ninguno', 'Apixabán', 'Rivaroxabán', 'Dabigatrán', 'Edoxabán', 'Warfarina', 'Acenocumarol'], section: 'Tratamiento', summary: true },
      { key: 'acDose', label: 'Dosis del anticoagulante', type: 'text', section: 'Tratamiento' },
      { key: 'rate', label: 'Control de frecuencia o ritmo', type: 'multi', options: ['Betabloqueante', 'Diltiazem o verapamilo', 'Digoxina', 'Amiodarona', 'Flecainida o propafenona', 'Sotalol'], section: 'Tratamiento' },
      { key: 'bleedEvent', label: 'Sangrado desde el último control', type: 'yesno', section: 'Tratamiento' },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      const r = (v.risk as string[]) || [];
      const age = c.age ?? 0;
      const af = String(v.rhythm || '').startsWith('FA') || String(v.rhythm || '').startsWith('Aleteo');
      if (af || r.length) {
        const score = (r.includes('Insuficiencia cardíaca') ? 1 : 0) + (r.includes('Hipertensión') ? 1 : 0) + (age >= 75 ? 2 : age >= 65 ? 1 : 0) + (r.includes('Diabetes') ? 1 : 0) + (r.includes('ACV, AIT o embolia previa') ? 2 : 0) + (r.some(x => x.startsWith('Enfermedad vascular')) ? 1 : 0);
        out.push({ key: 'cha', label: 'CHA₂DS₂-VA', value: String(score), level: score >= 2 ? 'far' : score === 1 ? 'near' : 'ok', note: score >= 2 ? 'anticoagular' : score === 1 ? 'considerar anticoagular' : 'sin anticoagulación' });
      }
      const b = (v.bleed as string[]) || [];
      if (v.bleed !== undefined || af) {
        const hb = b.length + (age > 65 ? 1 : 0);
        out.push({ key: 'hasbled', label: 'HAS-BLED', value: String(hb), level: hb >= 3 ? 'near' : 'ok', note: hb >= 3 ? 'alto: corregir lo modificable, no es motivo para no anticoagular' : undefined });
      }
      if ((v.ac === 'Warfarina' || v.ac === 'Acenocumarol') && c.labs.inr !== undefined) out.push({ key: 'inr', label: 'Último INR', value: String(c.labs.inr).replace('.', ','), level: c.labs.inr >= 2 && c.labs.inr <= 3 ? 'ok' : 'far', note: 'meta 2–3' });
      return out;
    },
    checks: [{ label: 'Control', months: 6, field: '@self' }, { label: 'Creatinina (dosis del anticoagulante)', months: 12, lab: 'creat' }, { label: 'Hemoglobina', months: 12, lab: 'hb' }, { label: 'TSH', months: 12, lab: 'tsh' }],
    advice: (v, c, comp) => {
      const tips: string[] = [];
      const cha = Number(comp.cha?.value ?? -1);
      if (cha >= 2 && (!v.ac || v.ac === 'Ninguno')) tips.push('CHA₂DS₂-VA ≥ 2 sin anticoagulante: la ESC recomienda anticoagular (preferir anticoagulantes directos).');
      if (v.ac === 'Apixabán') {
        const crit = [(c.age ?? 0) >= 80, (c.weight ?? 99) <= 60, (c.labs.creat ?? 0) >= 1.5].filter(Boolean).length;
        tips.push(crit >= 2 ? 'Apixabán: cumple 2 o más criterios (≥ 80 años, ≤ 60 kg, creatinina ≥ 1,5): dosis 2,5 mg c/12 h.' : 'Apixabán: dosis plena 5 mg c/12 h (no cumple 2 criterios de reducción).');
      }
      if (v.ac === 'Dabigatrán' && (c.labs.egfr ?? 99) < 30) tips.push('Dabigatrán con filtración < 30: contraindicado.');
      if ((n(v, 'hr') ?? 0) > 110) tips.push('Frecuencia > 110 en reposo: ajustar el control de frecuencia.');
      if (((v.bleed as string[]) || []).includes('Fármacos (AAS, AINE)') && v.ac && v.ac !== 'Ninguno') tips.push('Anticoagulado y con AAS/AINE: revisar si hace falta (más sangrado).');
      return tips;
    },
  },
  {
    key: 'geri', title: 'Valoración geriátrica', guide: 'VGI · FRAIL · Beers/STOPP', codes: ['R54', 'F00', 'F01', 'F02', 'F03', 'G30', 'R26', 'R29.6', 'Z74', 'Z91.81'], minAge: 80, color: 'border-violet-300 text-violet-900',
    fields: [
      { key: 'barthel', label: 'Barthel (actividades básicas)', type: 'number', unit: '0–100', low: 91, section: 'Funcional', summary: true },
      { key: 'lawton', label: 'Lawton (actividades instrumentales)', type: 'number', unit: '0–8', section: 'Funcional' },
      { key: 'frail', label: 'FRAIL (marque las que tiene)', type: 'multi', options: ['Fatiga la mayor parte del tiempo', 'No sube 10 escalones sin parar', 'No camina 100 m', 'Más de 5 enfermedades', 'Bajó > 5 % de peso en un año'], section: 'Funcional' },
      { key: 'falls', label: 'Caídas en el último año', type: 'number', unit: 'veces', high: 0, section: 'Funcional', summary: true },
      { key: 'minicog', label: 'Mini-Cog', type: 'number', unit: '0–5', low: 3, section: 'Mental' },
      { key: 'mmse', label: 'Minimental (MMSE)', type: 'number', unit: '0–30', low: 24, section: 'Mental' },
      { key: 'gds', label: 'Depresión geriátrica Yesavage (GDS-15)', type: 'number', unit: '0–15', high: 5, section: 'Mental' },
      { key: 'mna', label: 'MNA-SF (nutrición)', type: 'number', unit: '0–14', low: 12, section: 'Nutrición' },
      { key: 'drugs', label: 'Cantidad de medicamentos que toma', type: 'number', unit: 'fármacos', high: 4, section: 'Medicamentos', summary: true },
      { key: 'beers', label: 'Toma alguno potencialmente inapropiado', type: 'multi', options: ['Benzodiacepina o "droga Z"', 'Antihistamínico de 1.ª generación', 'Antidepresivo tricíclico', 'Antipsicótico', 'AINE crónico', 'Sulfonilurea de larga acción (glibenclamida)', 'Inhibidor de bomba > 8 semanas sin indicación', 'Relajante muscular'], section: 'Medicamentos' },
      { key: 'senses', label: 'Problema de visión o audición', type: 'yesno', section: 'Otros' },
      { key: 'incont', label: 'Incontinencia', type: 'yesno', section: 'Otros' },
      { key: 'living', label: 'Vive', type: 'choice', options: ['Solo', 'Con familia', 'Con cuidador', 'En institución'], section: 'Social' },
      { key: 'directives', label: 'Habló de directivas anticipadas', type: 'yesno', section: 'Social' },
    ],
    compute: v => {
      const out: Computed[] = [];
      const b = n(v, 'barthel');
      if (b !== null) out.push({ key: 'barthelC', label: 'Dependencia', value: b >= 100 ? 'independiente' : b >= 91 ? 'leve' : b >= 61 ? 'moderada' : b >= 21 ? 'severa' : 'total', level: b >= 91 ? 'ok' : b >= 61 ? 'near' : 'far' });
      if (Array.isArray(v.frail)) { const f = v.frail.length; out.push({ key: 'frailC', label: 'FRAIL', value: `${f} · ${f >= 3 ? 'frágil' : f >= 1 ? 'prefrágil' : 'robusto'}`, level: f >= 3 ? 'far' : f >= 1 ? 'near' : 'ok' }); }
      const mc = n(v, 'minicog');
      if (mc !== null) out.push({ key: 'mc', label: 'Mini-Cog', value: String(mc), level: mc < 3 ? 'far' : 'ok', note: mc < 3 ? 'cribado positivo: evaluar deterioro cognitivo' : undefined });
      const g = n(v, 'gds');
      if (g !== null && g > 5) out.push({ key: 'gdsC', label: 'GDS', value: String(g), level: g > 9 ? 'far' : 'near', note: 'depresión probable' });
      const m = n(v, 'mna');
      if (m !== null) out.push({ key: 'mnaC', label: 'Nutrición', value: m >= 12 ? 'normal' : m >= 8 ? 'riesgo' : 'desnutrición', level: m >= 12 ? 'ok' : m >= 8 ? 'near' : 'far' });
      return out;
    },
    checks: [{ label: 'Valoración geriátrica', months: 12, field: '@self' }, { label: 'Vitamina B12', months: 12, lab: 'b12' }, { label: 'Vitamina D', months: 12, lab: 'vitd' }],
    advice: v => {
      const tips: string[] = [];
      if ((n(v, 'drugs') ?? 0) >= 5) tips.push('Polifarmacia (5 o más): revisar con criterios STOPP/START o Beers y desprescribir lo que no suma.');
      if (((v.beers as string[]) || []).length) tips.push(`Potencialmente inapropiados: ${(v.beers as string[]).map(x => x.split(' (')[0]).join(', ')}. Evaluar suspender o cambiar.`);
      if ((n(v, 'falls') ?? 0) >= 2) tips.push('2 o más caídas: evaluación de caídas (marcha, ortostatismo, fármacos, visión, hogar) y vitamina D.');
      if (v.living === 'Solo' && (n(v, 'barthel') ?? 100) < 91) tips.push('Vive solo y con dependencia: activar red de apoyo o cuidador.');
      return tips;
    },
  },
  {
    key: 'ar', title: 'Artritis reumatoidea', guide: 'EULAR 2022 (tratar hasta la meta)', codes: ['M05', 'M06'], color: 'border-orange-300 text-orange-900',
    fields: [
      { key: 'tjc', label: 'Articulaciones dolorosas (de 28)', type: 'number', unit: '0–28', section: 'Actividad (DAS28)' },
      { key: 'sjc', label: 'Articulaciones tumefactas (de 28)', type: 'number', unit: '0–28', section: 'Actividad (DAS28)' },
      { key: 'global', label: 'Evaluación global del paciente', type: 'number', unit: '0–100 mm', section: 'Actividad (DAS28)' },
      { key: 'pcr', label: 'PCR de hoy (si no está en laboratorio)', type: 'number', unit: 'mg/L', section: 'Actividad (DAS28)' },
      { key: 'vsg', label: 'VSG de hoy (si no está en laboratorio)', type: 'number', unit: 'mm/h', section: 'Actividad (DAS28)' },
      { key: 'meds', label: 'Tratamiento', type: 'multi', options: ['Metotrexato', 'Ácido fólico', 'Hidroxicloroquina', 'Leflunomida', 'Sulfasalazina', 'Prednisona', 'Biológico', 'Inhibidor de JAK'], section: 'Tratamiento' },
      { key: 'mtx', label: 'Metotrexato', type: 'number', unit: 'mg/semana', section: 'Tratamiento', carry: true, showIf: v => has(v, 'meds', 'Metotrexato'), summary: true },
      { key: 'pred', label: 'Prednisona', type: 'number', unit: 'mg/día', high: 5, section: 'Tratamiento', carry: true, showIf: v => has(v, 'meds', 'Prednisona'), summary: true },
      { key: 'bio', label: 'Biológico o JAK (nombre)', type: 'text', section: 'Tratamiento', showIf: v => has(v, 'meds', 'Biológico') || has(v, 'meds', 'Inhibidor de JAK') },
      { key: 'eyeDate', label: 'Último fondo de ojo (hidroxicloroquina)', type: 'date', section: 'Controles', showIf: v => has(v, 'meds', 'Hidroxicloroquina') },
      { key: 'dxaDate', label: 'Última densitometría', type: 'date', section: 'Controles' },
    ],
    compute: (v, c) => {
      const t = n(v, 'tjc'), s = n(v, 'sjc'), gl = n(v, 'global');
      if (t === null || s === null || gl === null) return [];
      const pcr = n(v, 'pcr') ?? c.labs.pcr, vsg = n(v, 'vsg') ?? c.labs.vsg;
      const out: Computed[] = [];
      const cat = (x: number, low: number): [Level, string] => (x < low ? ['ok', 'remisión'] : x <= 3.2 ? ['ok', 'actividad baja'] : x <= 5.1 ? ['near', 'actividad moderada'] : ['far', 'actividad alta']);
      if (pcr !== undefined && pcr !== null) { const d = r1(0.56 * Math.sqrt(t) + 0.28 * Math.sqrt(s) + 0.36 * Math.log(pcr + 1) + 0.014 * gl + 0.96); const [l, note] = cat(d, 2.4); out.push({ key: 'dasP', label: 'DAS28-PCR', value: String(d).replace('.', ','), level: l, note }); }
      if (vsg !== undefined && vsg !== null && vsg > 0) { const d = r1(0.56 * Math.sqrt(t) + 0.28 * Math.sqrt(s) + 0.7 * Math.log(vsg) + 0.014 * gl); const [l, note] = cat(d, 2.6); out.push({ key: 'dasV', label: 'DAS28-VSG', value: String(d).replace('.', ','), level: l, note }); }
      return out;
    },
    checks: [{ label: 'Control de actividad', months: 3, field: '@self' }, { label: 'Hemograma', months: 3, lab: 'hb' }, { label: 'TGP (ALT)', months: 3, lab: 'gpt' }, { label: 'Creatinina', months: 3, lab: 'creat' }, { label: 'Densitometría', months: 24, field: 'dxaDate', when: v => has(v, 'meds', 'Prednisona') }, { label: 'Fondo de ojo', months: 12, field: 'eyeDate', when: v => has(v, 'meds', 'Hidroxicloroquina') }],
    advice: (v, c, comp) => {
      const tips: string[] = [];
      const meds = (v.meds as string[]) || [];
      const das = Number((comp.dasP || comp.dasV)?.value?.replace(',', '.') ?? NaN);
      if (das > 3.2) tips.push('No está en meta (DAS28 > 3,2): EULAR sugiere ajustar el tratamiento y revisar en 1–3 meses.');
      if (meds.includes('Metotrexato') && !meds.includes('Ácido fólico')) tips.push('Metotrexato sin ácido fólico: agregar (≥ 5 mg por semana).');
      if (meds.includes('Metotrexato') && (c.labs.egfr ?? 99) < 30) tips.push('Filtración < 30: evitar metotrexato.');
      if ((c.labs.gpt ?? 0) > 120 && meds.includes('Metotrexato')) tips.push('TGP > 3 veces lo normal con metotrexato: suspender y repetir.');
      if ((n(v, 'pred') ?? 0) >= 7.5) tips.push('Prednisona ≥ 7,5 mg/día: bajar lo antes posible; calcio, vitamina D y densitometría.');
      if (meds.includes('Hidroxicloroquina')) tips.push('Hidroxicloroquina: fondo de ojo al inicio y anual desde los 5 años (antes si hay riesgo); dosis ≤ 5 mg/kg/día' + (c.weight ? ` (≤ ${Math.round(c.weight * 5)} mg)` : '') + '.');
      return tips;
    },
  },
  {
    key: 'tiro', title: 'Tiroides', guide: 'ATA · ACR TI-RADS', codes: ['E00', 'E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07'], color: 'border-teal-300 text-teal-900',
    fields: [
      { key: 'dx', label: 'Diagnóstico', type: 'multi', options: ['Hipotiroidismo', 'Hipertiroidismo', 'Nódulo', 'Bocio multinodular', 'Tiroiditis'], section: 'Diagnóstico', summary: true },
      { key: 'levo', label: 'Levotiroxina', type: 'number', unit: 'µg/día', section: 'Tratamiento', carry: true, summary: true },
      { key: 'mmi', label: 'Metimazol', type: 'number', unit: 'mg/día', section: 'Tratamiento', carry: true, showIf: v => has(v, 'dx', 'Hipertiroidismo') },
      { key: 'nodule', label: 'Tamaño del nódulo mayor', type: 'number', unit: 'mm', section: 'Nódulo', showIf: v => has(v, 'dx', 'Nódulo') || has(v, 'dx', 'Bocio multinodular') },
      { key: 'tirads', label: 'TI-RADS', type: 'choice', options: ['TR1', 'TR2', 'TR3', 'TR4', 'TR5'], section: 'Nódulo', showIf: v => has(v, 'dx', 'Nódulo') || has(v, 'dx', 'Bocio multinodular') },
      { key: 'bethesda', label: 'Punción (Bethesda)', type: 'choice', options: ['I', 'II', 'III', 'IV', 'V', 'VI'], section: 'Nódulo', showIf: v => has(v, 'dx', 'Nódulo') || has(v, 'dx', 'Bocio multinodular') },
      { key: 'echoDate', label: 'Última ecografía', type: 'date', section: 'Nódulo', showIf: v => has(v, 'dx', 'Nódulo') || has(v, 'dx', 'Bocio multinodular') },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      if (c.labs.tsh !== undefined) out.push({ key: 'tsh', label: 'Última TSH', value: String(c.labs.tsh).replace('.', ','), level: c.labs.tsh < 0.4 || c.labs.tsh > 4.5 ? (c.labs.tsh < 0.1 || c.labs.tsh > 10 ? 'far' : 'near') : 'ok' });
      const l = n(v, 'levo');
      if (l && c.weight) out.push({ key: 'ugkg', label: 'Dosis', value: `${r2(l / c.weight).toString().replace('.', ',')} µg/kg`, level: 'none', note: 'reemplazo completo ≈ 1,6 µg/kg' });
      const t = String(v.tirads || ''), mm = n(v, 'nodule');
      if (t && mm) {
        const rule: Record<string, [number, number]> = { TR3: [25, 15], TR4: [15, 10], TR5: [10, 5] };
        const r = rule[t];
        if (!r) out.push({ key: 'ti', label: 'Nódulo', value: `${t} · ${mm} mm`, level: 'ok', note: 'no requiere punción' });
        else out.push({ key: 'ti', label: 'Nódulo', value: `${t} · ${mm} mm`, level: mm >= r[0] ? 'far' : mm >= r[1] ? 'near' : 'ok', note: mm >= r[0] ? 'indicada la punción (PAAF)' : mm >= r[1] ? 'seguimiento ecográfico' : 'sin punción ni seguimiento por tamaño' });
      }
      return out;
    },
    checks: [{ label: 'TSH', months: 12, lab: 'tsh' }, { label: 'Ecografía', months: 12, field: 'echoDate', when: v => has(v, 'dx', 'Nódulo') || has(v, 'dx', 'Bocio multinodular') }],
    advice: (v, c) => {
      const tips: string[] = [];
      const tsh = c.labs.tsh;
      if (n(v, 'levo') && tsh !== undefined && tsh > 4.5) tips.push('TSH alta con levotiroxina: revisar toma (en ayunas, separada de hierro/calcio) y subir 12,5–25 µg; repetir TSH en 6–8 semanas.');
      if (n(v, 'levo') && tsh !== undefined && tsh < 0.4) tips.push('TSH baja con levotiroxina: bajar la dosis (más riesgo de FA y osteoporosis en mayores).');
      if (has(v, 'dx', 'Hipertiroidismo') && n(v, 'mmi')) tips.push('Metimazol: hemograma si tiene fiebre o dolor de garganta (agranulocitosis).');
      return tips;
    },
  },
  {
    key: 'obes', title: 'Síndrome metabólico y obesidad', guide: 'ADA 2025 · AACE · IDF', codes: ['E66', 'E88.8', 'E88.9', 'R73'], color: 'border-lime-400 text-lime-900',
    auto: p => { const w = bodySeries(p).bmi; return !!w?.length && w[w.length - 1].value >= 30; },
    fields: [
      { key: 'startW', label: 'Peso al inicio del tratamiento', type: 'number', unit: 'kg', section: 'Inicio y meta', carry: true },
      { key: 'startDate', label: 'Fecha de inicio', type: 'date', section: 'Inicio y meta' },
      { key: 'goalW', label: 'Peso meta', type: 'number', unit: 'kg', section: 'Inicio y meta', carry: true },
      { key: 'weight', label: 'Peso', type: 'number', unit: 'kg', section: 'Medidas de hoy', hint: 'si lo pesó en la consulta ya está; acá para controles sin consulta' },
      { key: 'waist', label: 'Cintura', type: 'number', unit: 'cm', section: 'Medidas de hoy' },
      { key: 'hip', label: 'Cadera', type: 'number', unit: 'cm', section: 'Medidas de hoy' },
      { key: 'fat', label: '% de grasa (bioimpedancia)', type: 'number', unit: '%', section: 'Medidas de hoy' },
      { key: 'muscle', label: 'Masa muscular', type: 'number', unit: 'kg', section: 'Medidas de hoy' },
      { key: 'visceral', label: 'Grasa visceral (nivel)', type: 'number', unit: 'nivel', section: 'Medidas de hoy' },
      { key: 'med1', label: 'Medicamento', type: 'choice', options: WEIGHT_DRUG_NAMES, section: 'Medicación para bajar de peso', summary: true },
      { key: 'dose1', label: 'Dosis', type: 'combo', optionsFrom: v => dosesFor(v.med1), section: 'Medicación para bajar de peso', showIf: v => !!v.med1, summary: true },
      { key: 'med2', label: 'Segundo medicamento (si usa)', type: 'choice', options: WEIGHT_DRUG_NAMES, section: 'Medicación para bajar de peso', showIf: v => !!v.med1, summary: true },
      { key: 'dose2', label: 'Dosis del segundo', type: 'combo', optionsFrom: v => dosesFor(v.med2), section: 'Medicación para bajar de peso', showIf: v => !!v.med2, summary: true },
      { key: 'medStart', label: 'Desde cuándo con esta medicación', type: 'date', section: 'Medicación para bajar de peso', showIf: v => !!v.med1 },
      { key: 'medAdh', label: 'Cumplimiento', type: 'choice', options: ['Toma bien', 'Se olvida a veces', 'Dejó de tomar'], section: 'Medicación para bajar de peso', showIf: v => !!v.med1 },
      { key: 'sideFx', label: 'Efectos adversos', type: 'multi', options: SIDE_EFFECTS, section: 'Medicación para bajar de peso', showIf: v => !!v.med1 },
      { key: 'sideFxOther', label: 'Otro efecto o detalle', type: 'text', section: 'Medicación para bajar de peso', showIf: v => !!v.med1 },
      { key: 'diet', label: 'Plan de alimentación', type: 'multi', options: DIET_TYPES, section: 'Dieta y actividad', summary: true },
      { key: 'kcal', label: 'Calorías del plan', type: 'number', unit: 'kcal/día', section: 'Dieta y actividad', carry: true },
      { key: 'dietAdh', label: 'Cumple la dieta', type: 'choice', options: ['Bien', 'Regular', 'Mal'], section: 'Dieta y actividad', summary: true },
      { key: 'hunger', label: 'Hambre o ansiedad por comer', type: 'choice', options: ['Poca', 'Moderada', 'Mucha'], section: 'Dieta y actividad' },
      { key: 'activity', label: 'Actividad física', type: 'number', unit: 'min/semana', low: 150, section: 'Dieta y actividad', summary: true },
      { key: 'plan', label: 'Otros apoyos', type: 'multi', options: ['Nutricionista', 'Psicología', 'Entrenador o fisioterapia', 'Cirugía bariátrica'], section: 'Dieta y actividad' },
      { key: 'comorb', label: 'Complicaciones', type: 'multi', options: ['Prediabetes o diabetes', 'Hipertensión', 'Dislipemia', 'Hígado graso', 'Apnea del sueño', 'Artrosis', 'Enfermedad cardiovascular', 'Ovario poliquístico'], section: 'Complicaciones' },
    ],
    compute: (v, c) => {
      const out: Computed[] = [];
      if (c.bmi !== null) out.push({ key: 'bmiC', label: 'IMC', value: `${String(c.bmi).replace('.', ',')} · ${c.bmi >= 40 ? 'obesidad III' : c.bmi >= 35 ? 'obesidad II' : c.bmi >= 30 ? 'obesidad I' : c.bmi >= 25 ? 'sobrepeso' : 'normal'}`, level: c.bmi >= 35 ? 'far' : c.bmi >= 25 ? 'near' : 'ok' });
      const s = n(v, 'startW') ?? startWeight(c.patient);
      const w = c.weight ?? n(v, 'weight');
      if (s && w && s !== w) { const p = r1(((s - w) / s) * 100); out.push({ key: 'lost', label: p >= 0 ? 'Bajó' : 'Subió', value: `${String(Math.abs(r1(s - w))).replace('.', ',')} kg · ${String(Math.abs(p)).replace('.', ',')} %`, level: p >= 5 ? 'ok' : p > 0 ? 'near' : 'far', note: p >= 15 ? 'más de 15 %: excelente respuesta' : p >= 10 ? 'más de 10 %' : p >= 5 ? 'meta inicial de 5–10 % lograda' : 'meta inicial: bajar 5–10 %' }); }
      const g = n(v, 'goalW');
      if (g && w && w > g) out.push({ key: 'toGoal', label: 'Falta para la meta', value: `${String(r1(w - g)).replace('.', ',')} kg`, level: 'none' });
      const waist = c.vitals.waist ?? n(v, 'waist'), hip = n(v, 'hip');
      if (waist && hip) { const x = r2(waist / hip); out.push({ key: 'whr', label: 'Cintura/cadera', value: String(x).replace('.', ','), level: x > (c.sex === 'F' ? 0.85 : 0.9) ? 'far' : 'ok' }); }
      const ms = metabolicSyndrome(c.patient, { ...c.vitals, ...(waist ? { waist } : {}) }, c.labs);
      if (ms.known >= 3 || ms.count >= 3) out.push({ key: 'sm', label: 'Síndrome metabólico', value: `${ms.count} de 5 criterios`, level: ms.count >= 3 ? 'far' : ms.count === 2 ? 'near' : 'ok', note: ms.count >= 3 ? 'cumple (3 o más)' : ms.known < 5 ? `faltan datos (${5 - ms.known})` : 'no cumple' });
      const h = homaIr(c.labs.glu, c.labs.insulin);
      if (h !== null) out.push({ key: 'homa', label: 'HOMA-IR', value: String(h).replace('.', ','), level: h > 2.5 ? 'far' : 'ok', note: h > 2.5 ? 'resistencia a la insulina' : undefined });
      return out;
    },
    checks: [{ label: 'Peso', months: 1, vital: 'weight' }, { label: 'Cintura', months: 3, vital: 'waist' }, { label: 'Glucemia', months: 6, lab: 'glu' }, { label: 'HbA1c', months: 6, lab: 'hba1c' }, { label: 'Perfil lipídico', months: 6, lab: 'tg' }, { label: 'TGP (hígado graso)', months: 12, lab: 'gpt' }, { label: 'Creatinina', months: 12, lab: 'creat' }],
    advice: (v, c) => {
      const tips: string[] = treatmentAdvice(v, { patient: c.patient, date: c.date, vitals: c.vitals, labs: c.labs });
      const fx = (v.sideFx as string[]) || [];
      if (fx.includes('Vómitos') || fx.includes('Dolor abdominal')) tips.push('Vómitos o dolor abdominal: no subir la dosis; si el dolor es intenso y va a la espalda, descartar pancreatitis o vesícula.');
      if (v.medAdh === 'Dejó de tomar') tips.push('Dejó la medicación: preguntar el motivo (costo, efectos, falta en farmacia).');
      if (c.bmi !== null && (c.bmi >= 40 || (c.bmi >= 35 && ((v.comorb as string[]) || []).length))) tips.push('IMC ≥ 40, o ≥ 35 con complicaciones: puede evaluarse cirugía bariátrica.');
      if ((n(v, 'activity') ?? 999) < 150) tips.push('Menos de 150 minutos por semana de actividad física (sumar fuerza 2 veces por semana para no perder músculo).');
      return tips;
    },
  },
];
export const PROGRAM_BY_KEY: Record<string, ProgramDef> = Object.fromEntries(PROGRAMS.map(p => [p.key, p]));

// ---------------------------------------------------------------
// Cuáles se muestran
// ---------------------------------------------------------------
export function patientCodes(p: Patient): string[] {
  const s = new Set<string>();
  for (const a of p.structuredAntecedents || []) if (a.code && countsAsDisease(a)) s.add(a.code.toUpperCase());
  for (const h of p.history || []) for (const d of h.diagnoses || []) if (d.code) s.add(String(d.code).toUpperCase());
  return [...s];
}
export function activePrograms(p: Patient): { def: ProgramDef; byDx: boolean }[] {
  const codes = patientCodes(p);
  const on = p.programs?.on || [], off = p.programs?.off || [];
  const used = new Set((p.followups || []).filter(f => !f.deleted).map(f => f.program));
  const age = ageAt(p, new Date().toISOString().slice(0, 10));
  const hit = (def: ProgramDef) => codes.some(c => def.codes.some(pre => c.startsWith(pre.toUpperCase()))) || (def.minAge !== undefined && age !== null && age >= def.minAge) || !!def.auto?.(p);
  return PROGRAMS.filter(def => {
    const byDx = hit(def);
    if (off.includes(def.key) && !on.includes(def.key)) return false;
    return byDx || on.includes(def.key) || used.has(def.key);
  }).map(def => ({ def, byDx: hit(def) }));
}

// ---------------------------------------------------------------
// Contexto de un control y estado de los controles periódicos
// ---------------------------------------------------------------
export function contextFor(p: Patient, date: string): Ctx {
  const labs: Record<string, number> = {};
  for (const c of collectLabColumns(p).filter(c => c.date <= date)) Object.assign(labs, c.values);
  const vitals: Record<string, number> = {};
  for (const c of collectVitalColumns(p).filter(c => c.date <= date)) Object.assign(vitals, c.values);
  const sex = p.gender === 'M' || p.gender === 'F' ? p.gender : null;
  return { patient: p, date, age: ageAt(p, date), sex, weight: vitals.weight ?? null, bmi: vitals.bmi ?? null, vitals, labs };
}

export function followupsOf(p: Patient, program: string): FollowUp[] {
  return (p.followups || []).filter(f => f.program === program && !f.deleted).sort((a, b) => a.date.localeCompare(b.date));
}

export interface CheckStatus { label: string; last: string | null; due: string | null; state: 'ok' | 'soon' | 'late' | 'never'; months: number }
const addMonths = (iso: string, m: number) => { const [y, mo, d] = iso.split('-').map(Number); const x = new Date(y, mo - 1 + m, d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export function checkStatuses(p: Patient, def: ProgramDef, today: string, comp: ComputedMap): CheckStatus[] {
  const labCols = collectLabColumns(p), vitCols = collectVitalColumns(p);
  const lastVals = followupsOf(p, def.key).at(-1)?.values || {};
  return (def.checks || []).filter(ch => !ch.when || ch.when(lastVals)).map(ch => {
    let last: string | null = null;
    if (ch.lab) last = [...labCols].reverse().find(c => c.values[ch.lab!] !== undefined)?.date || null;
    else if (ch.vital) {
      last = [...vitCols].reverse().find(c => c.values[ch.vital!] !== undefined)?.date || null;
      // También cuenta la medida cargada en un control (sin consulta)
      const fu = followupsOf(p, def.key).filter(f => num(f.values[ch.vital!]) !== null).at(-1);
      if (fu && (!last || fu.date > last)) last = fu.date;
    }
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

// ---------------------------------------------------------------
// Control cargado desde la consulta
// ---------------------------------------------------------------
/** Lo que se copia al próximo control: todo menos los números (salvo los marcados "carry"). */
export function carryValues(p: Patient, program: string): Values {
  const def = PROGRAM_BY_KEY[program];
  const prev = followupsOf(p, program).at(-1);
  const values: Values = {};
  if (prev && def) for (const f of def.fields) if ((f.type !== 'number' || f.carry) && f.type !== 'text' && !(f.type === 'multi' && f.key === 'sideFx')) values[f.key] = prev.values[f.key];
  return values;
}
export const consultFollowup = (p: Patient, program: string, consultId: number | string | null): FollowUp | undefined =>
  consultId === null ? undefined : (p.followups || []).find(f => f.program === program && !f.deleted && f.consultId === consultId);

/** Guarda (o actualiza) el control de la consulta dentro de la lista de controles. */
export function upsertConsultFollowup(list: FollowUp[], program: string, consultId: number | string, date: string, values: Values): FollowUp[] {
  const now = new Date().toISOString();
  const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
  const old = list.find(f => f.program === program && f.consultId === consultId && !f.deleted);
  if (old) return list.map(f => (f === old ? { ...f, date, values: clean, editedAt: now } : f));
  return [...list, { id: `fuc${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, program, date, values: clean, createdAt: now, editedAt: now, consultId }];
}
