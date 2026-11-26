/**
 * Ficha basal del paciente: datos comunes para estadística y estudios científicos.
 * Se carga una vez y se comparte entre consulta, internación y prequirúrgico.
 * Cada respuesta tiene tres estados: Sí (true), No (false) y sin dato (null o ausente).
 */
import type { StructuredAntecedent } from '../types/clinical';

export type Tri = boolean | null;

export interface Baseline {
  department?: string;
  area?: '' | 'urbana' | 'rural';
  education?: '' | 'ninguno' | 'primaria' | 'secundaria' | 'terciaria' | 'universitaria';
  occupation?: string;
  conditions?: Record<string, Tri>;
  smoking?: '' | 'nunca' | 'ex' | 'activo';
  cigsPerDay?: string;
  smokingYears?: string;
  alcohol?: '' | 'no' | 'ocasional' | 'riesgo';
  activity?: '' | 'sedentario' | 'ocasional' | 'regular';
  drugs?: Tri;
  updatedAt?: string;
}

export interface Comorbidity {
  key: string;
  label: string;
  code: string;      // CIE-10 que se agrega al antecedente al marcar Sí
  name: string;      // nombre CIE-10
  charlson: number;  // puntos del índice de Charlson
  /** Prefijos CIE-10 y texto que la reconocen en los antecedentes ya cargados. */
  codes: string[];
  re: RegExp;
  /** Solo para completar el índice de Charlson (se muestra aparte). */
  extra?: boolean;
}

export const COMORBIDITIES: Comorbidity[] = [
  { key: 'hta', label: 'HTA', code: 'I10', name: 'Hipertensión esencial (primaria)', charlson: 0, codes: ['I10', 'I11', 'I12', 'I13', 'I15'], re: /hipertens|\bhta\b/i },
  { key: 'diabetes', label: 'Diabetes', code: 'E14.9', name: 'Diabetes mellitus, no especificada sin mención de complicación', charlson: 1, codes: ['E10', 'E11', 'E12', 'E13', 'E14'], re: /diabet|\bdm\s?(ii|2|1|i)?\b/i },
  { key: 'dislipidemia', label: 'Dislipidemia', code: 'E78.5', name: 'Hiperlipidemia no especificada', charlson: 0, codes: ['E78'], re: /dislipid|hiperlipid|hipercolest|hipertrigli/i },
  { key: 'obesidad', label: 'Obesidad', code: 'E66.9', name: 'Obesidad, no especificada', charlson: 0, codes: ['E66'], re: /obesi/i },
  { key: 'cardiopatia', label: 'Cardiopatía isquémica', code: 'I25.9', name: 'Enfermedad isquémica crónica del corazón, no especificada', charlson: 1, codes: ['I20', 'I21', 'I22', 'I23', 'I24', 'I25'], re: /isquem.*coraz|infarto (agudo )?(de|del) mioc|\biam\b|coronari|angina/i },
  { key: 'icc', label: 'Insuficiencia cardíaca', code: 'I50.9', name: 'Insuficiencia cardíaca, no especificada', charlson: 1, codes: ['I50'], re: /insuficiencia card|\bicc\b/i },
  { key: 'arritmia', label: 'Arritmia / FA', code: 'I49.9', name: 'Arritmia cardíaca, no especificada', charlson: 0, codes: ['I47', 'I48', 'I49'], re: /arritm|fibrilaci[oó]n auric|aleteo|flutter/i },
  { key: 'acv', label: 'ACV', code: 'I64', name: 'Accidente vascular encefálico agudo, no especificado como hemorrágico o isquémico', charlson: 1, codes: ['I60', 'I61', 'I62', 'I63', 'I64', 'I69', 'G45'], re: /\bacv\b|ictus|accidente (vascular|cerebro)|\bait\b/i },
  { key: 'epoc', label: 'EPOC', code: 'J44.9', name: 'Enfermedad pulmonar obstructiva crónica, no especificada', charlson: 1, codes: ['J43', 'J44'], re: /\bepoc\b|obstructiva cr[oó]nica|enfisema/i },
  { key: 'asma', label: 'Asma', code: 'J45.9', name: 'Asma, no especificada', charlson: 1, codes: ['J45', 'J46'], re: /asma/i },
  { key: 'erc', label: 'Enfermedad renal crónica', code: 'N18.9', name: 'Insuficiencia renal crónica, no especificada', charlson: 2, codes: ['N18', 'N19'], re: /renal cr[oó]nica|\berc\b|\birc\b|di[aá]lisis/i },
  { key: 'hepatopatia', label: 'Hepatopatía crónica', code: 'K76.9', name: 'Enfermedad del hígado, no especificada', charlson: 1, codes: ['K70', 'K73', 'K75', 'K76', 'B18'], re: /hepatopat|hepatitis cr[oó]nica|esteatosis|h[ií]gado graso/i },
  { key: 'cancer', label: 'Cáncer', code: 'C80', name: 'Tumor maligno de sitios no especificados', charlson: 2, codes: ['C0', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C70', 'C71', 'C72', 'C73', 'C74', 'C75', 'C76', 'C80'], re: /c[aá]ncer|neoplasia maligna|carcinoma|tumor maligno|\bca\b de/i },
  { key: 'vih', label: 'VIH', code: 'B24', name: 'Enfermedad por virus de la inmunodeficiencia humana [VIH], sin otra especificación', charlson: 0, codes: ['B20', 'B21', 'B22', 'B23', 'B24', 'Z21'], re: /\bvih\b|\bhiv\b/i },
  { key: 'tbc', label: 'Tuberculosis', code: 'A16.9', name: 'Tuberculosis respiratoria no especificada, sin mención de confirmación bacteriológica o histológica', charlson: 0, codes: ['A15', 'A16', 'A17', 'A18', 'A19'], re: /tubercul|\btbc\b/i },
  { key: 'chagas', label: 'Chagas', code: 'B57', name: 'Enfermedad de Chagas', charlson: 0, codes: ['B57'], re: /chagas/i },
  { key: 'hipotiroidismo', label: 'Hipotiroidismo', code: 'E03.9', name: 'Hipotiroidismo, no especificado', charlson: 0, codes: ['E02', 'E03'], re: /hipotiroid/i },
  { key: 'depresion', label: 'Depresión', code: 'F32.9', name: 'Episodio depresivo, no especificado', charlson: 0, codes: ['F32', 'F33'], re: /depresi/i },
  // Para completar el índice de Charlson
  { key: 'vascperif', label: 'Enf. vascular periférica', code: 'I73.9', name: 'Enfermedad vascular periférica, no especificada', charlson: 1, codes: ['I70', 'I71', 'I73'], re: /vascular perif|arteriopat[ií]a perif|claudicaci/i, extra: true },
  { key: 'demencia', label: 'Demencia', code: 'F03', name: 'Demencia, no especificada', charlson: 1, codes: ['F00', 'F01', 'F02', 'F03', 'G30'], re: /demencia|alzheimer/i, extra: true },
  { key: 'conectivo', label: 'Enf. del tejido conectivo (LES, AR…)', code: 'M35.9', name: 'Compromiso sistémico del tejido conjuntivo, no especificado', charlson: 1, codes: ['M05', 'M06', 'M32', 'M33', 'M34', 'M35'], re: /lupus|artritis reumat|esclerodermia|conectivopat/i, extra: true },
  { key: 'ulcera', label: 'Úlcera péptica', code: 'K27.9', name: 'Úlcera péptica, de sitio no especificado', charlson: 1, codes: ['K25', 'K26', 'K27', 'K28'], re: /[uú]lcera (p[eé]ptica|g[aá]strica|duodenal)/i, extra: true },
  { key: 'hemiplejia', label: 'Hemiplejía / paraplejía', code: 'G81.9', name: 'Hemiplejía, no especificada', charlson: 2, codes: ['G81', 'G82'], re: /hemipl|parapl|cuadripl/i, extra: true },
  { key: 'dmdano', label: 'Diabetes con daño de órgano', code: 'E14.7', name: 'Diabetes mellitus, no especificada con complicaciones múltiples', charlson: 1, codes: ['E10.2', 'E10.3', 'E10.4', 'E10.5', 'E10.7', 'E11.2', 'E11.3', 'E11.4', 'E11.5', 'E11.7', 'E14.2', 'E14.3', 'E14.4', 'E14.5', 'E14.7'], re: /nefropat[ií]a diab|retinopat[ií]a diab|neuropat[ií]a diab|pie diab/i, extra: true },
  { key: 'cirrosis', label: 'Cirrosis / hepatopatía grave', code: 'K74.6', name: 'Otras cirrosis del hígado y las no especificadas', charlson: 2, codes: ['K72', 'K74', 'I85'], re: /cirrosis|v[aá]rices esof/i, extra: true },
  { key: 'metastasis', label: 'Tumor con metástasis', code: 'C79.8', name: 'Tumor maligno secundario de otros sitios especificados', charlson: 4, codes: ['C77', 'C78', 'C79'], re: /met[aá]stas/i, extra: true },
  { key: 'leucemia', label: 'Leucemia o linfoma', code: 'C95.9', name: 'Leucemia, no especificada', charlson: 0, codes: ['C81', 'C82', 'C83', 'C84', 'C85', 'C91', 'C92', 'C93', 'C94', 'C95'], re: /leucemia|linfoma/i, extra: true },
  { key: 'sida', label: 'Sida (VIH avanzado)', code: 'B22.7', name: 'Enfermedad por VIH, resultante en enfermedades múltiples clasificadas en otra parte', charlson: 6, codes: ['B20', 'B21', 'B22'], re: /\bsida\b/i, extra: true },
];

export const comorbidity = (key: string) => COMORBIDITIES.find(c => c.key === key);

/** ¿Algún antecedente cargado corresponde a esta enfermedad? */
export function antecedentMatches(c: Comorbidity, ants: StructuredAntecedent[]): boolean {
  return ants.some(a => {
    const code = String(a.code || '').toUpperCase();
    if (code && c.codes.some(p => code.startsWith(p))) return true;
    return c.re.test(a.name || '');
  });
}

/** Valor que se muestra: lo marcado, o "Sí" si ya figura en los antecedentes. */
export function conditionValue(b: Baseline | undefined, key: string, ants: StructuredAntecedent[]): Tri {
  const v = b?.conditions?.[key];
  if (v === true || v === false) return v;
  const c = comorbidity(key);
  return c && antecedentMatches(c, ants) ? true : null;
}

/** Índice de Charlson (con puntos por edad). Devuelve null si faltan respuestas de la lista principal. */
export function charlsonIndex(b: Baseline | undefined, ants: StructuredAntecedent[], age: number | null) {
  const yes = (k: string) => conditionValue(b, k, ants) === true;
  let pts = 0;
  // Cada ítem de Charlson cuenta una vez; las versiones graves reemplazan a las leves.
  if (yes('cardiopatia')) pts += 1;
  if (yes('icc')) pts += 1;
  if (yes('vascperif')) pts += 1;
  if (yes('acv')) pts += 1;
  if (yes('demencia')) pts += 1;
  if (yes('epoc') || yes('asma')) pts += 1;
  if (yes('conectivo')) pts += 1;
  if (yes('ulcera')) pts += 1;
  if (yes('cirrosis')) pts += 3; else if (yes('hepatopatia')) pts += 1;
  if (yes('dmdano')) pts += 2; else if (yes('diabetes')) pts += 1;
  if (yes('hemiplejia')) pts += 2;
  if (yes('erc')) pts += 2;
  if (yes('metastasis')) pts += 6; else if (yes('cancer')) pts += 2;
  if (yes('leucemia')) pts += 2;
  if (yes('sida')) pts += 6;
  const agePts = age == null ? 0 : age >= 80 ? 4 : age >= 70 ? 3 : age >= 60 ? 2 : age >= 50 ? 1 : 0;
  const pending = COMORBIDITIES.filter(c => !c.extra && conditionValue(b, c.key, ants) === null).length;
  return { points: pts, agePoints: agePts, total: pts + agePts, pending };
}

/** Paquetes-año = (cigarrillos por día / 20) × años fumando. */
export function packYears(b: Baseline | undefined): number | null {
  const cigs = parseFloat(String(b?.cigsPerDay || '').replace(',', '.'));
  const yrs = parseFloat(String(b?.smokingYears || '').replace(',', '.'));
  if (!(cigs > 0) || !(yrs > 0)) return null;
  return Math.round((cigs / 20) * yrs * 10) / 10;
}

/** Cuántas preguntas de la ficha están respondidas (para mostrar el avance). */
export function baselineProgress(b: Baseline | undefined, ants: StructuredAntecedent[], origin: string) {
  const main = COMORBIDITIES.filter(c => !c.extra);
  const answers = [
    ...main.map(c => conditionValue(b, c.key, ants) !== null),
    !!(b?.department || origin), !!b?.area, !!b?.education, !!b?.occupation,
    !!b?.smoking, !!b?.alcohol, !!b?.activity, b?.drugs === true || b?.drugs === false,
  ];
  return { done: answers.filter(Boolean).length, total: answers.length };
}

export const DEPARTMENTS = [
  'Asunción', 'Concepción', 'San Pedro', 'Cordillera', 'Guairá', 'Caaguazú', 'Caazapá', 'Itapúa', 'Misiones',
  'Paraguarí', 'Alto Paraná', 'Central', 'Ñeembucú', 'Amambay', 'Canindeyú', 'Presidente Hayes', 'Boquerón', 'Alto Paraguay', 'Exterior',
];

/** Se agrega el antecedente con su código si todavía no figura. */
export function addConditionAntecedent(key: string, ants: StructuredAntecedent[]): StructuredAntecedent[] {
  const c = comorbidity(key);
  if (!c || antecedentMatches(c, ants)) return ants;
  return [...ants, { code: c.code, name: c.name, time: '', treatment: false, medication: '', dxDate: '' }];
}

/** Correspondencia entre la grilla Sí/No del prequirúrgico y la ficha basal. */
const PREOP_TO_CONDITION: Record<string, string> = { diabetes: 'diabetes', hta: 'hta', asma: 'asma', acv: 'acv', cardiopatia: 'cardiopatia' };

/** Completa la grilla del prequirúrgico con lo que ya dice la ficha basal (solo filas sin responder). */
export function preopHistoryFromBaseline<T extends { yes: boolean | null; obs: string }>(history: Record<string, T>, b: Baseline | undefined): Record<string, T> {
  const out = { ...history };
  for (const [row, key] of Object.entries(PREOP_TO_CONDITION)) {
    const v = b?.conditions?.[key];
    if (out[row] && out[row].yes === null && (v === true || v === false)) out[row] = { ...out[row], yes: v };
  }
  if (out.fuma && out.fuma.yes === null && b?.smoking) {
    out.fuma = { ...out.fuma, yes: b.smoking === 'activo', obs: out.fuma.obs || (b.smoking === 'ex' ? 'Exfumador' : '') };
  }
  if (out.alcohol && out.alcohol.yes === null && b?.alcohol) out.alcohol = { ...out.alcohol, yes: b.alcohol !== 'no' };
  return out;
}

/** Lo respondido en el prequirúrgico pasa a la ficha basal (sin pisar lo que ya estaba respondido). */
export function baselineFromPreop(b: Baseline | undefined, history: Record<string, { yes: boolean | null }>): Baseline {
  const conditions = { ...(b?.conditions || {}) };
  let changed = false;
  for (const [row, key] of Object.entries(PREOP_TO_CONDITION)) {
    const v = history[row]?.yes;
    if ((v === true || v === false) && conditions[key] !== v && (conditions[key] == null || v === true)) { conditions[key] = v; changed = true; }
  }
  const next: Baseline = { ...(b || {}), conditions };
  if (history.fuma?.yes === true && b?.smoking !== 'activo') { next.smoking = 'activo'; changed = true; }
  if (history.alcohol?.yes === false && !b?.alcohol) { next.alcohol = 'no'; changed = true; }
  if (history.alcohol?.yes === true && (!b?.alcohol || b.alcohol === 'no')) { next.alcohol = 'ocasional'; changed = true; }
  return changed ? { ...next, updatedAt: new Date().toISOString() } : (b || {});
}

// ---------------------------------------------------------------
// Datos de cada consulta o ingreso (para estadística)
// ---------------------------------------------------------------
export const LAB_FIELDS = [
  ['hb', 'Hemoglobina', 'g/dL'],
  ['wbc', 'Glóbulos blancos', '/mm³'],
  ['plt', 'Plaquetas', '/mm³'],
  ['glu', 'Glucemia', 'mg/dL'],
  ['urea', 'Urea', 'mg/dL'],
  ['creat', 'Creatinina', 'mg/dL'],
  ['pcr', 'PCR', 'mg/L'],
  ['na', 'Sodio', 'mEq/L'],
  ['k', 'Potasio', 'mEq/L'],
] as const;
export type LabKey = (typeof LAB_FIELDS)[number][0];

export interface EncounterData {
  symptomDays?: string;  // días desde el inicio de los síntomas
  eva?: string;          // dolor 0–10
  glasgow?: string;      // 3–15
  height?: string;       // cm (en internación; en consulta va en signos vitales)
  labs?: Partial<Record<LabKey, string>>;
  labDate?: string;      // aaaa-mm-dd: fecha de toma de esos valores (vacío = fecha de la consulta o del ingreso)
}

export const num = (s: unknown): number | null => {
  const n = parseFloat(String(s ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** IMC con peso en kg y talla en cm o m. */
export function bmi(weight: unknown, height: unknown): number | null {
  const w = num(weight);
  let h = num(height);
  if (!w || !h) return null;
  if (h > 3) h = h / 100;
  return Math.round((w / (h * h)) * 10) / 10;
}

/** qSOFA: FR ≥ 22, PAS ≤ 100, Glasgow < 15. Devuelve null si falta algún dato. */
export function qsofa(fr: unknown, sbp: unknown, glasgow: unknown): number | null {
  const f = num(fr), s = num(sbp), g = num(glasgow);
  if (f === null || s === null || g === null) return null;
  return (f >= 22 ? 1 : 0) + (s <= 100 ? 1 : 0) + (g < 15 ? 1 : 0);
}

/** Resultados de la internación para estudios. */
export interface AdmissionOutcomes {
  icu?: Tri;
  ventilation?: Tri;
  complications?: Tri;
  complicationsText?: string;
}

/** Días de estadía entre dos fechas dd/mm/aaaa (hasta hoy si sigue internado). */
export function stayDays(from: string, to?: string): number | null {
  const d = (s?: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null; };
  const a = d(from);
  const now = new Date();
  const b = to ? d(to) : Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  if (a === null || b === null) return null;
  return Math.max(0, Math.round((b - a) / 86400000));
}
