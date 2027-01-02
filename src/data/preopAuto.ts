/**
 * Evaluación pre-quirúrgica automática:
 *  - llena la hoja con lo que ya está en la ficha (signos vitales, examen físico, laboratorio, estudios, remedios);
 *  - marca el laboratorio normal / anormal según los valores de referencia;
 *  - sugiere ASA, Lee (Goldman revisado), STOP-Bang y Caprini a partir de los antecedentes (el médico decide);
 *  - lo que se escribe en la hoja pasa a la ficha del paciente (cirugías, grupo sanguíneo, antecedentes y remedios).
 */
import type { Patient, StructuredAntecedent, VitalSigns } from '../types/clinical';
import type { EvolutionSystems, NormalRow, PreopEvaluation, PreopVitals, VitalOrigin } from '../types/hospital';
import { NORMAL_EXAM } from '../types/hospital';
import { ALL_DEFS, ageAt, collectLabColumns, collectVitalColumns, displayToIso, fmt, level, limits, shortDate } from './labs';
import { COMORBIDITIES, antecedentMatches, baselineFromPreop, bmi as calcBmi, num } from './baseline';
import { PREOP_MEDS } from './specialtyForms';
import { antStatus, isStanding } from './problemStatus';
import { bangRisk, isInfarct, isPast, isTia, isVte, monthsBefore, neckLimit, onHormones, pregnantNow, surgeryHighRisk } from './preopRisk';
import type { BangRisk } from './preopRisk';
import { medicationList, reconcile } from '../utils/problems';
import type { MedEntry } from '../utils/problems';
import { isoToDisplay, parseDmy } from '../utils/format';
import { tr } from '../i18n';

// ---------------------------------------------------------------
// De dónde sale la información (la pantalla que abrió la evaluación)
// ---------------------------------------------------------------
export interface PreopSource {
  from: 'consulta' | 'internacion' | 'ficha';
  date?: string;                 // dd/mm/aaaa de la consulta o del día de internación
  vitals?: PreopVitals;
  vitalsOrigin?: PreopEvaluation['vitalsOrigin']; // de qué día es cada signo; si falta, son de la consulta del día `vitalsDate` o `date`
  vitalsDate?: string;
  examText?: string;             // examen físico de la consulta (texto libre)
  systems?: Partial<EvolutionSystems>; // examen por aparatos (internación)
  studies?: { type: string; content: string }[]; // estudios con resultado (ECG, Rx, eco…)
  meds?: string[];               // nombres de remedios que recibe ahora
  diagnosis?: string;
  admissionId?: number | string;
  consultId?: number | string | null;
}

const clean = (s: unknown) => String(s ?? '').trim();

/** Signos vitales de una consulta (formato de la consulta). */
export function vitalsFromConsult(v?: VitalSigns): PreopVitals {
  if (!v) return {};
  const pa = v.bp_systolic || v.bp_diastolic ? `${clean(v.bp_systolic)}/${clean(v.bp_diastolic)}` : '';
  const b = calcBmi(v.weight, v.height);
  return { pa, pulse: clean(v.pulse), fr: clean(v.respRate), temp: clean(v.temp), sat: clean(v.satO2), glu: clean(v.glycemia), weight: clean(v.weight), height: clean(v.height), bmi: b ? String(b) : '' };
}

const COLUMN_FROM: Record<string, VitalOrigin['from']> = { Consulta: 'consulta', 'Internación': 'ingreso', 'En casa': 'casa', Laboral: 'laboral' };

/** Si faltan peso o talla en la pantalla actual, toma los últimos de la ficha (hasta el día de la evaluación) y anota de cuándo son. */
export function completeVitals(p: Patient, v: PreopVitals, origin: NonNullable<PreopEvaluation['vitalsOrigin']>, onDmy: string): { vitals: PreopVitals; vitalsOrigin: NonNullable<PreopEvaluation['vitalsOrigin']> } {
  const out = { ...v }, from = { ...origin }, until = isoOf(onDmy);
  if (!clean(out.height)) {
    const h = (p.history || []).filter(x => clean(x.vitals?.height) && displayToIso(x.date) <= until).sort((x, y) => displayToIso(y.date).localeCompare(displayToIso(x.date)))[0];
    if (h) { out.height = clean(h.vitals.height); from.height = { date: h.date, from: 'consulta' }; }
  }
  if (!clean(out.weight)) {
    const c = collectVitalColumns(p).filter(x => x.values.weight !== undefined && x.date <= until).pop();
    if (c) { out.weight = c.raw.weight; from.weight = { date: isoToDisplay(c.date), from: COLUMN_FROM[c.sources[c.sources.length - 1]] || 'consulta' }; }
  }
  if (!clean(out.bmi)) { const b = calcBmi(out.weight, out.height); if (b) out.bmi = String(b); }
  if (clean(out.bmi) && from.weight) from.bmi = from.weight;
  return { vitals: out, vitalsOrigin: from };
}

// ---------------------------------------------------------------
// Examen físico
// ---------------------------------------------------------------
const NORMAL_WORDS = /(normal|conservad|sin (alteraci|particular|ruidos agreg|soplos|foco|edema|visceromeg)|blando|depresible|indoloro|r1 y r2|eupneic|l[uú]cido|orientad|glasgow 15|rhn?a?\s*\+|mv\s*\+|rcr)/i;
const ABNORMAL_WORDS = /(anormal|soplo(?!s)|crepitant|crepitac|sibilan|roncus|estertor|hipoventila|abolid|disminuid|edema|ingurgit|galope|arr[ií]tmic|irregular|dolor(oso)? a la palp|defensa|ascitis|hepatomegal|esplenomeg|ictericia|cianosis|foco motor|paresia|pl[eé]jia|desorientad|somnolient|glasgow (1[0-4]|[3-9])\b|signos men[ií]ngeos)/i;

/** Normal / anormal a partir del texto (null = que decida el médico). */
export function judgeText(text: string, normalTemplate?: string): boolean | null {
  const t = clean(text);
  if (!t) return null;
  if (normalTemplate && t === normalTemplate.trim()) return false;
  // "sin edemas", "no soplos" no son anormales
  const neg = t.replace(/\b(sin|no|niega|ausencia de)\s+[a-záéíóúñ ]{0,25}?(soplos?|edemas?|crepitantes?|sibilancias?|ingurgitaci[oó]n|galope|defensa|ascitis|visceromegalias?|ictericia|cianosis|foco motor|signos men[ií]ngeos|dolor)/gi, '');
  if (ABNORMAL_WORDS.test(neg)) return true;
  if (NORMAL_WORDS.test(t)) return false;
  return null;
}

const EXAM_SPLIT: [string, RegExp][] = [
  ['snc', /(neuro|snc|sistema nervioso|l[uú]cid|orientad|glasgow|vigil|pares craneales|foco motor|consciente)/i],
  ['cardio', /(cardio|coraz|r1|r2|rcr|ruidos card|soplo|pulsos|latidos|ingurgit|edema)/i],
  ['resp', /(respir|pulm|t[oó]rax|murmullo|\bmv\b|crepit|sibil|roncus|eupne|disne|taquipne|campos pulm)/i],
  ['abdomen', /(abdom|blando|depresible|rha|rhn|ruidos hidro|visceromeg|hepatomeg|peritone|murphy|mc ?burney)/i],
];

/** Reparte el examen físico de la consulta (texto) en las filas de la hoja. */
export function examFromText(text: string, base: Record<string, NormalRow>): Record<string, NormalRow> {
  const out: Record<string, NormalRow> = JSON.parse(JSON.stringify(base));
  const pieces = clean(text).split(/(?:\r?\n|\.\s+|;\s*)/).map(s => s.trim()).filter(Boolean);
  const rest: string[] = [];
  const add = (k: string, s: string) => { const r = out[k]; if (!r) return; r.obs = r.obs ? `${r.obs}. ${s}` : s; };
  for (const s of pieces) {
    const hit = EXAM_SPLIT.find(([, re]) => re.test(s));
    if (hit) add(hit[0], s); else rest.push(s);
  }
  if (rest.length) add('otros', rest.join('. '));
  for (const k of Object.keys(out)) if (out[k].obs && out[k].abnormal === null) out[k].abnormal = judgeText(out[k].obs);
  return out;
}

/** Examen por aparatos de la internación → filas de la hoja. */
export function examFromSystems(sys: Partial<EvolutionSystems>, base: Record<string, NormalRow>): Record<string, NormalRow> {
  const out: Record<string, NormalRow> = JSON.parse(JSON.stringify(base));
  const map: [keyof EvolutionSystems, string][] = [['nervioso', 'snc'], ['cardiovascular', 'cardio'], ['respiratorio', 'resp'], ['abdomen', 'abdomen']];
  for (const [s, k] of map) {
    const t = clean(sys[s]);
    if (!t || !out[k]) continue;
    out[k] = { obs: t, abnormal: judgeText(t, NORMAL_EXAM[s]) };
  }
  const others = (['genitourinario', 'osteoarticular', 'piel'] as (keyof EvolutionSystems)[]).filter(s => clean(sys[s]));
  if (others.length && out.otros) {
    const judged = others.map(s => judgeText(clean(sys[s]), NORMAL_EXAM[s]));
    out.otros = { obs: others.map(s => clean(sys[s])).join(' '), abnormal: judged.some(j => j === true) ? true : judged.every(j => j === false) ? false : null };
  }
  return out;
}

// ---------------------------------------------------------------
// Laboratorio: normal / anormal automático
// ---------------------------------------------------------------
export const PREOP_LAB_GROUPS: Record<string, string[]> = {
  hemograma: ['hb', 'hto', 'wbc', 'plt', 'neu', 'lin', 'eos', 'vcm', 'hcm'],
  coagulograma: ['tp', 'ttpa', 'inr', 'fib'],
  quimica: ['glu', 'hba1c', 'urea', 'creat', 'egfr', 'na', 'k', 'cl', 'ca', 'mg', 'uric', 'got', 'gpt', 'bt', 'alb'],
};
const LAB_WINDOW_DAYS = 180; // laboratorio de los últimos 6 meses

const isoOf = (dmy?: string) => { const d = parseDmy(dmy); return d ? d.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10); };
const daysBetweenIso = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export interface LabFinding { key: string; label: string; value: string; unit: string; date: string; status: 'ok' | 'alto' | 'bajo' | 'sin rango' }

/** Último valor de cada análisis (hasta 6 meses antes de la evaluación). */
export function recentLabs(p: Patient, onDmy?: string, windowDays = LAB_WINDOW_DAYS): Record<string, LabFinding> {
  const ref = isoOf(onDmy);
  const cols = collectLabColumns(p).filter(c => { const d = daysBetweenIso(c.date, ref); return d >= -1 && d <= windowDays; });
  const out: Record<string, LabFinding> = {};
  for (const c of cols) {
    for (const [k, v] of Object.entries(c.values)) {
      const d = ALL_DEFS[k];
      if (!d) continue;
      let status: LabFinding['status'] = 'sin rango';
      if (k === 'inr') status = v > 1.5 ? 'alto' : 'ok';
      else {
        const lv = level(d, v, p.gender, p.targets?.values);
        if (lv === 'ok') status = 'ok';
        else if (lv === 'near' || lv === 'far') { const lo = limits(d, p.gender, p.targets?.values).low; status = lo !== undefined && v < lo ? 'bajo' : 'alto'; }
      }
      out[k] = { key: k, label: d.label, value: fmt(v, d.decimals), unit: d.unit, date: c.date, status };
    }
  }
  return out;
}

/** Fila de la hoja para un grupo de análisis: Normal / Anormal y el detalle (lo anormal primero). */
export function labRowFor(group: string, found: Record<string, LabFinding>): NormalRow | null {
  return labRowForKeys(PREOP_LAB_GROUPS[group] || [], found);
}

/** Igual que labRowFor, con la lista de análisis que se quiera (la usa también la evaluación laboral). */
export function labRowForKeys(keys: string[], found: Record<string, LabFinding>): NormalRow | null {
  const list = keys.map(k => found[k]).filter(Boolean) as LabFinding[];
  if (!list.length) return null;
  const bad = list.filter(f => f.status === 'alto' || f.status === 'bajo');
  const good = list.filter(f => f.status === 'ok' || f.status === 'sin rango');
  const dates = [...new Set(list.map(f => f.date))].sort();
  const txt = (f: LabFinding) => `${f.label} ${f.value}${f.unit && f.unit !== '%' ? ` ${f.unit}` : f.unit}`;
  const parts: string[] = [];
  if (bad.length) parts.push(`ANORMAL: ${bad.map(f => `${txt(f)} (${f.status})`).join(', ')}`);
  if (good.length) parts.push(`${bad.length ? 'Resto normal' : 'Normal'}: ${good.map(txt).join(', ')}`);
  const when = dates.length === 1 ? shortDate(dates[0]) : `${shortDate(dates[0])} a ${shortDate(dates[dates.length - 1])}`;
  const anyRange = list.some(f => f.status !== 'sin rango');
  return { abnormal: bad.length ? true : anyRange ? false : null, obs: `${when}: ${parts.join('. ')}` };
}

const STUDY_ROWS: [string, RegExp][] = [
  ['ecg', /\b(ecg|electrocardio|ekg)/i],
  ['rx', /\b(rx|radiograf)[^.]{0,30}t[oó]rax|t[oó]rax[^.]{0,20}\b(rx|radiograf)|\brx de t/i],
  ['eco', /\b(eco|ecograf|ultrason)/i],
];
const STUDY_ABNORMAL = /(anormal|alterad|patol[oó]gic|bloqueo|isquemi|infarto|fibrilaci|flutter|extras[ií]stol|hipertrofia|cardiomegal|derrame|infiltrad|consolidaci|n[oó]dulo|masa|litiasis|c[aá]lculo|quiste|engrosamiento|dilataci|estenosis|insuficiencia|hidronefr|colecist|esteatosis|neumot|atelect)/i;
const STUDY_NORMAL = /(normal|sin (alteraci|particular|hallazgos|lesiones)|ritmo sinusal|dentro de l[ií]mites|conservad)/i;

export function judgeStudy(text: string): boolean | null {
  const t = clean(text).replace(/\b(sin|no se observa[n]?|no hay)\s+[a-záéíóúñ ]{0,25}/gi, ' ');
  if (STUDY_ABNORMAL.test(t)) return true;
  if (STUDY_NORMAL.test(clean(text))) return false;
  return null;
}

// ---------------------------------------------------------------
// Remedios que toma → botones de "Remedios que toma"
// ---------------------------------------------------------------
const MED_RULES: [string, RegExp][] = [
  ['Aspirina', /aspirin|acetilsalic|\baas\b|cardioaspirin/i],
  ['Clopidogrel / prasugrel / ticagrelor', /clopidogrel|prasugrel|ticagrelor/i],
  ['Warfarina / acenocumarol', /warfarin|acenocumarol|sintrom|coumadin/i],
  ['Rivaroxabán / apixabán / edoxabán', /rivaroxab|apixab|edoxab|xarelto|eliquis/i],
  ['Dabigatrán', /dabigatr|pradaxa/i],
  ['Heparina de bajo peso', /enoxaparin|heparin|nadroparin|fondaparin|clexane/i],
  ['Semaglutida / liraglutida / tirzepatida (GLP-1)', /semaglut|liraglut|tirzepat|dulaglut|exenat|ozempic|wegovy|saxenda|victoza|mounjaro|rybelsus|trulicity/i],
  ['Dapagliflozina / empagliflozina (SGLT2)', /dapaglifl|empaglifl|canaglifl|ertuglifl|forxiga|jardiance/i],
  ['Insulina', /insulin|glargin|detemir|degludec|lispro|aspart|glulisin|\bnph\b|lantus|tresiba/i],
  ['Corticoides crónicos', /prednis|metilpredn|dexametas|deflazacort|hidrocortis|betametas/i],
  ['AINEs', /ibuprof|diclofen|naprox|ketorol|meloxic|celecox|etoricox|piroxic|nimesul|indometac|ketoprof/i],
];
export function preopMedsFrom(names: string[]): string[] {
  const out = new Set<string>();
  for (const n of names) for (const [label, re] of MED_RULES) if (re.test(n)) out.add(label);
  return PREOP_MEDS.filter(m => out.has(m));
}

const ORIGIN: Record<MedEntry['kind'], string> = { habitual: 'medicación habitual', vigente: 'receta', temporal: 'tratamiento temporal', anterior: 'receta anterior', internacion: 'internación actual' };
const originText = (m: MedEntry) => [ORIGIN[m.kind], m.kind === 'habitual' ? `(${m.from})` : m.date && `del ${m.date}`].filter(Boolean).join(' ');

/**
 * Lo que recibe ahora (habitual, recetas vigentes, internación actual y lo de la pantalla) y, aparte, las recetas que ya terminaron:
 * no se marcan solas, pero tampoco se esconden, porque pueden cambiar la cirugía (un anticoagulante, por ejemplo).
 */
export function preopMedsOf(p: Patient, onDmy: string, extra: string[] = [], from: PreopSource['from'] = 'ficha'): { meds: string[]; origin: Record<string, string>; ask: string[] } {
  const all = medicationList(p, onDmy);
  const now: { text: string; origin: string }[] = [
    ...all.filter(m => m.kind !== 'anterior').map(m => ({ text: m.text, origin: originText(m) })),
    ...extra.map(text => ({ text, origin: from === 'internacion' ? 'internación actual' : from === 'consulta' ? 'esta consulta' : 'ficha' })),
  ];
  const origin: Record<string, string> = {};
  for (const m of now) for (const label of preopMedsFrom([m.text])) if (!origin[label]?.includes(m.origin)) origin[label] = [origin[label], m.origin].filter(Boolean).join(' · ');
  const meds = PREOP_MEDS.filter(m => origin[m]);
  const ask = all.filter(m => m.kind === 'anterior' && preopMedsFrom([m.text]).some(l => !meds.includes(l))).map(m => `${m.text} (${originText(m)})`);
  return { meds, origin, ask };
}

// ---------------------------------------------------------------
// Llenar la hoja
// ---------------------------------------------------------------
/** Completa la evaluación con lo que hay en la ficha y en la pantalla de origen. No pisa lo que ya escribió el médico. */
export function autofillPreop(p: Patient, e: PreopEvaluation, src: PreopSource): PreopEvaluation {
  const next: PreopEvaluation = JSON.parse(JSON.stringify(e));
  next.origin = src.from;
  if (src.admissionId != null) next.admissionId = src.admissionId;
  if (src.consultId != null) next.consultId = src.consultId;
  // Abierta desde una internación, el diagnóstico es el de esa internación y no el de la última consulta.
  if (src.diagnosis && (!next.diagnosis || src.from === 'internacion')) next.diagnosis = src.diagnosis;

  // Signos vitales, cada uno con su fecha y de dónde salió
  const given = Object.fromEntries(Object.entries({ ...(src.vitals || {}), ...Object.fromEntries(Object.entries(next.vitals || {}).filter(([, v]) => clean(v))) }).filter(([, v]) => clean(v))) as PreopVitals;
  const day = src.vitalsDate || src.date || '';
  const origin: NonNullable<PreopEvaluation['vitalsOrigin']> = { ...(src.vitalsOrigin || {}), ...(next.vitalsOrigin || {}) };
  if (src.from !== 'internacion' && parseDmy(day)) for (const k of Object.keys(given) as (keyof PreopVitals)[]) origin[k] ??= { date: day, from: 'consulta' };
  Object.assign(next, completeVitals(p, given, origin, next.date));

  // Examen físico
  const emptyExam = Object.values(next.exam).every(r => r.abnormal === null && !r.obs);
  if (emptyExam) {
    if (src.systems && Object.values(src.systems).some(v => clean(v))) next.exam = examFromSystems(src.systems, next.exam);
    else if (clean(src.examText)) next.exam = examFromText(src.examText as string, next.exam);
  }

  // Laboratorio (últimos 6 meses), marcado normal / anormal
  const found = recentLabs(p, next.date);
  for (const g of Object.keys(PREOP_LAB_GROUPS)) {
    const cur = next.labs[g];
    if (!cur || cur.abnormal !== null || cur.obs) continue;
    const row = labRowFor(g, found);
    if (row) next.labs[g] = row;
  }

  // ECG, Rx de tórax, ecografía: resultados escritos en la consulta / internación y fotos adjuntas recientes
  const studies = [...(src.studies || [])];
  const ref = isoOf(next.date);
  for (const a of p.attachments || []) {
    if (a.deleted || !a.note) continue;
    const d = daysBetweenIso(isoOf(a.date), ref);
    if (d >= -1 && d <= LAB_WINDOW_DAYS) studies.push({ type: a.note, content: `foto adjunta del ${a.date}` });
  }
  for (const [k, re] of STUDY_ROWS) {
    const cur = next.labs[k];
    if (!cur || cur.abnormal !== null || cur.obs) continue;
    const hits = studies.filter(s => re.test(`${s.type} ${s.content}`));
    if (!hits.length) continue;
    const obs = hits.map(s => (re.test(s.content) ? s.content : `${s.type}: ${s.content}`).trim()).join(' · ');
    next.labs[k] = { obs, abnormal: judgeStudy(obs) };
    if (k === 'eco' && !next.ecoLabel) { const m = /ecograf[ií]a\s+([a-záéíóúñ]+)/i.exec(obs); if (m) next.ecoLabel = m[1]; }
  }

  // Remedios que toma
  if (!(next.meds || []).length) {
    const m = preopMedsOf(p, next.date, src.meds || [], src.from);
    if (m.meds.length) { next.meds = m.meds; next.medsOrigin = m.origin; }
    if (m.ask.length) next.medsAsk = m.ask;
  }
  return next;
}

// ---------------------------------------------------------------
// Sugerencia de puntajes según la ficha (el médico decide)
// ---------------------------------------------------------------
export interface ScoreHint<T = string> { value: T; why: string[]; missing?: string[] }
export interface ScoreHints {
  asa: ScoreHint<PreopEvaluation['asa']>;
  rcri: ScoreHint<PreopEvaluation['rcri']>;
  stopBang: ScoreHint<number> & { risk: BangRisk; stopYes: number; body: boolean };
  caprini: ScoreHint<number>;
  highRiskGuess: boolean;
  /** El nombre de la cirugía no alcanza para saber si es de alto riesgo: hay que preguntarlo. */
  highRiskAsk: boolean;
  /** Meses desde el último ACV o AIT (null = no tuvo o no se sabe) y si corresponde preguntarlo. */
  strokeMonths: number | null;
  strokeDate?: string;
  asks: { stroke: boolean; icc: boolean; hormones: boolean; onHormones: boolean };
}

const COND = (k: string) => COMORBIDITIES.find(c => c.key === k)!;
const VARICES = /v[aá]rices|insuficiencia venosa/i;
const APNEA = /apnea|sahos|\bsaos\b/i;

export function suggestScores(p: Patient, e: PreopEvaluation, all: StructuredAntecedent[] = p.structuredAntecedents || []): ScoreHints {
  // Lo resuelto y lo propio del trabajo no suma puntos, salvo los hechos que dejan riesgo para siempre (trombosis, cáncer, ACV, AIT, infarto).
  const ants = all.filter(a => !['resuelto', 'laboral'].includes(antStatus(a)));
  const past = all.filter(isPast);
  const ans = e.riskAnswers || {};
  const b = p.baseline;
  const has = (k: string) => {
    if (b?.conditions?.[k] === true) return true;
    const c = COND(k);
    if (c && antecedentMatches(c, ants)) return true;
    const row = e.history?.[k];
    return !!row && row.yes === true;
  };
  const antHit = (re: RegExp, codes: string[] = []) => ants.some(a => re.test(a.name) || codes.some(c => String(a.code || '').toUpperCase().startsWith(c)));
  const ageOk = ageAt(p, isoOf(e.date)); // años cumplidos el día de la evaluación
  const v = e.vitals || {};
  const bmiV = num(v.bmi) ?? calcBmi(v.weight, v.height);
  const labs = recentLabs(p, e.date);
  const creat = labs.creat ? num(labs.creat.value) : null;
  const hba1c = labs.hba1c ? num(labs.hba1c.value) : null;
  const pas = num(String(v.pa || '').split('/')[0]);
  const smoker = b?.smoking === 'activo' || e.history?.fuma?.yes === true;
  const alcohol = (b?.alcohol && b.alcohol !== 'no') || e.history?.alcohol?.yes === true;
  const irregular = (re: RegExp) => ants.some(a => re.test(a.name) && a.adherence === 'Irregular');
  const meds = e.meds || [];

  // Último ACV o AIT: manda lo que contestó el médico; si no, la fecha de la ficha.
  const strokes = [...ants, ...past].filter(a => antecedentMatches(COND('acv'), [a]) || isTia(a));
  const hadStroke = strokes.length > 0 || has('acv');
  const dated = strokes.map(a => ({ a, m: monthsBefore(a.dxDate, e.date) })).filter((x): x is { a: StructuredAntecedent; m: number } => x.m !== null).sort((x, y) => x.m - y.m)[0];
  const strokeMonths = !hadStroke ? null : ans.stroke ? { '<1': 0, '1-3': 2, '>3': 12 }[ans.stroke] : dated ? dated.m : null;
  const onlyTia = strokes.length > 0 && strokes.every(isTia);
  const hadInfarct = has('cardiopatia') || past.some(isInfarct);
  const pregnant = pregnantNow(p, all, e.date);

  // ----- ASA -----
  const iv: string[] = [], iii: string[] = [], ii: string[] = [];
  if ([...ants.filter(a => antecedentMatches(COND('cardiopatia'), [a])), ...past.filter(isInfarct)].some(a => (monthsBefore(a.dxDate, e.date) ?? 99) < 3)) iv.push(`${COND('cardiopatia').label} hace menos de 3 meses`);
  if (strokeMonths !== null && strokeMonths < 3) iv.push('ACV o AIT hace menos de 3 meses');
  const iiiMap: [string, string][] = [['icc', 'insuficiencia cardíaca'], ['cardiopatia', 'cardiopatía isquémica'], ['acv', 'ACV previo'], ['epoc', 'EPOC'], ['erc', 'enfermedad renal crónica'], ['cirrosis', 'cirrosis'], ['dmdano', 'diabetes con daño de órgano'], ['metastasis', 'cáncer con metástasis'], ['hemiplejia', 'hemiplejía']];
  for (const [k, l] of iiiMap) if (k === 'acv' ? hadStroke : k === 'cardiopatia' ? hadInfarct : has(k)) iii.push(l);
  if (bmiV !== null && bmiV >= 40) iii.push(`IMC ${fmt(bmiV, 1)} (≥ 40)`);
  if (has('diabetes') && ((hba1c !== null && hba1c >= 9) || irregular(COND('diabetes').re))) iii.push('diabetes mal controlada');
  if (has('hta') && ((pas !== null && pas >= 180) || irregular(COND('hta').re))) iii.push('HTA mal controlada');
  if (antHit(/marcapas|desfibrilador/i)) iii.push('marcapasos');
  if (creat !== null && creat > 2 && !iii.includes('enfermedad renal crónica')) iii.push(`creatinina ${labs.creat.value}`);
  const iiMap: [string, string][] = [['hta', 'HTA'], ['diabetes', 'diabetes'], ['asma', 'asma'], ['arritmia', 'arritmia'], ['hipotiroidismo', 'hipotiroidismo'], ['hepatopatia', 'hepatopatía'], ['cancer', 'cáncer'], ['vih', 'VIH'], ['chagas', 'Chagas'], ['obesidad', 'obesidad']];
  for (const [k, l] of iiMap) if (has(k) && !iii.some(x => x.toLowerCase().startsWith(l.toLowerCase()))) ii.push(l);
  if (bmiV !== null && bmiV >= 30 && bmiV < 40 && !ii.includes('obesidad')) ii.push(`IMC ${fmt(bmiV, 1)}`);
  if (pregnant) ii.push('embarazo');
  if (smoker) ii.push('fuma');
  if (alcohol) ii.push('bebe alcohol');
  const asa: ScoreHint<PreopEvaluation['asa']> = iv.length ? { value: 'IV', why: iv } : iii.length ? { value: 'III', why: iii } : ii.length ? { value: 'II', why: ii } : { value: 'I', why: ants.length || b?.conditions ? ['sin enfermedades cargadas en la ficha'] : ['no hay antecedentes cargados: revise'] };

  // ----- Lee (Goldman revisado) -----
  const byName = surgeryHighRisk(e.procedure);
  const highRiskGuess = byName === true;
  const highRiskAsk = byName === null && e.highRiskSurgery === undefined;
  const highRisk = e.highRiskSurgery ?? highRiskGuess;
  const lee: string[] = [];
  if (highRisk) lee.push('cirugía de alto riesgo');
  if (hadInfarct) lee.push('cardiopatía isquémica');
  if (has('icc')) lee.push('insuficiencia cardíaca');
  if (hadStroke) lee.push('ACV / AIT');
  if (meds.includes('Insulina') || antHit(/insulin/i) || ants.some(a => /insulin|glargin|nph|degludec|detemir/i.test(a.medication || ''))) lee.push('diabetes con insulina');
  if (creat !== null && creat > 2) lee.push(`creatinina ${labs.creat.value} (> 2)`);
  const rcri: ScoreHint<PreopEvaluation['rcri']> = { value: (['I', 'II', 'III', 'IV'] as const)[Math.min(lee.length, 3)], why: lee.length ? lee : ['ningún factor'], missing: [...(creat === null ? ['creatinina reciente'] : []), ...(highRiskAsk ? ['si la cirugía es de alto riesgo'] : [])] };

  // ----- STOP-Bang (lo que se sabe por la ficha) -----
  const sb: string[] = [];
  if (has('hta')) sb.push('P: hipertensión');
  if (bmiV !== null && bmiV > 35) sb.push(`B: IMC ${fmt(bmiV, 1)} > 35`);
  if (ageOk !== null && ageOk > 50) sb.push(`A: ${ageOk} años`);
  if (p.gender === 'M') sb.push('G: varón');
  const sbMissing: string[] = [];
  for (const [k, yes, ask] of [['snore', 'S: ronca fuerte', 'S: ¿ronca fuerte?'], ['tired', 'T: cansancio de día', 'T: ¿cansancio de día?'], ['observed', 'O: le vieron dejar de respirar', 'O: ¿le vieron dejar de respirar?'], ['neck', `N: cuello de ${neckLimit(p)} cm o más`, `N: ¿cuello de ${neckLimit(p)} cm o más?`]] as const) {
    if (ans[k] === true) sb.push(yes); else if (ans[k] === undefined) sbMissing.push(ask);
  }
  if (bmiV === null) sbMissing.push('B: peso y talla');
  if (antHit(APNEA, ['G47.3'])) sb.push('ya tiene diagnóstico de apnea del sueño');
  const sbCount = (re: RegExp) => sb.filter(x => re.test(x)).length;
  const sbValue = sbCount(/^[STOPBANG]:/), stopYes = sbCount(/^[STOP]:/);
  const body = p.gender === 'M' || (bmiV !== null && bmiV > 35) || ans.neck === true;
  const stopBang: ScoreHints['stopBang'] = { value: sbValue, why: sb, missing: sbMissing, risk: bangRisk(sbValue, stopYes, body), stopYes, body };

  // ----- Caprini (lo que se sabe por la ficha; falta la cirugía) -----
  const cp: [number, string][] = [];
  if (ageOk !== null) { if (ageOk >= 75) cp.push([3, `${ageOk} años`]); else if (ageOk >= 61) cp.push([2, `${ageOk} años`]); else if (ageOk >= 41) cp.push([1, `${ageOk} años`]); }
  if (bmiV !== null && bmiV > 25) cp.push([1, `IMC ${fmt(bmiV, 1)} > 25`]);
  const pastCancer = past.some(a => ['cancer', 'metastasis', 'leucemia'].some(k => antecedentMatches(COND(k), [a]))) || antHit(/^$/, ['Z85']);
  if (has('cancer') || has('metastasis') || has('leucemia')) cp.push([2, 'cáncer']); else if (pastCancer) cp.push([2, 'cáncer previo']);
  if ([...ants, ...past].some(isVte)) cp.push([3, 'trombosis o embolia previa']);
  if (ans.familyVte) cp.push([3, 'familiar con trombosis']);
  if (strokeMonths !== null && strokeMonths < 1 && !onlyTia) cp.push([5, 'ACV hace menos de un mes']);
  if (ans.fracture) cp.push([5, 'fractura de cadera, pelvis o pierna hace menos de un mes']);
  // La insuficiencia cardíaca cuenta solo si fue hace menos de un mes.
  if (has('icc') && ans.iccMonth) cp.push([1, 'insuficiencia cardíaca en el último mes']);
  if (antHit(/crohn|colitis ulcer|enfermedad inflamatoria intestinal/i, ['K50', 'K51'])) cp.push([1, 'enfermedad inflamatoria intestinal']);
  const hormones = p.gender !== 'M' && onHormones(p, e.date);
  if (pregnant || (ans.hormones ?? hormones)) cp.push([1, pregnant ? 'embarazo' : 'anticonceptivos, hormonas, embarazo o posparto']);
  if (has('epoc')) cp.push([1, 'EPOC']);
  if (antHit(VARICES, ['I83', 'I87.2'])) cp.push([1, 'várices']);
  if (has('conectivo') && antHit(/lupus/i, ['M32'])) cp.push([3, 'lupus (anticoagulante lúpico posible)']);
  const caprini: ScoreHint<number> = { value: cp.reduce((s, [n]) => s + n, 0), why: cp.map(([n, t]) => `${t} (+${n})`), missing: ['tipo de cirugía: menor +1, mayor o laparoscópica > 45 min +2, artroplastia +5', 'reposo en cama o yeso',
    ...(ans.familyVte === undefined ? ['familiar con trombosis'] : []), ...(ans.fracture === undefined ? ['fractura en el último mes'] : []),
    ...(has('icc') && ans.iccMonth === undefined ? ['fecha de la insuficiencia cardíaca'] : []), ...(hadStroke && strokeMonths === null ? ['fecha del último ACV'] : []),
    ...(p.gender !== 'M' && !pregnant && !hormones && ans.hormones === undefined ? ['anticonceptivos, hormonas o posparto'] : [])] };

  return { asa, rcri, stopBang, caprini, highRiskGuess, highRiskAsk, strokeMonths, strokeDate: ans.stroke ? undefined : dated?.a.dxDate, asks: { stroke: hadStroke, icc: has('icc'), hormones: p.gender !== 'M' && !pregnant, onHormones: hormones } };
}

// ---------------------------------------------------------------
// Lo escrito en la hoja queda fijo en la ficha del paciente
// ---------------------------------------------------------------
const ROW_COND: Record<string, string> = { diabetes: 'diabetes', hta: 'hta', asma: 'asma', acv: 'acv', cardiopatia: 'cardiopatia' };
const NEG_ALLERGY = /^(ninguna|niega|negad|no refiere|sin alerg|no registr|s\/d|no)$/i;
const normTxt = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Guarda la evaluación. Los diagnósticos, las cirugías y «Otras» llegan a los antecedentes con su estado y su origen (ver utils/problems).
 * Los remedios marcados para revisar antes de operar NO pasan a la medicación habitual.
 */
export function applyPreopToPatient(p: Patient, e: PreopEvaluation, isNew: boolean, antsIn?: StructuredAntecedent[]): Patient {
  const ants = [...(antsIn ?? (p.structuredAntecedents || []))].map(a => {
    // El tratamiento escrito en la fila se guarda si ese antecedente no tenía ninguno.
    for (const [row, key] of Object.entries(ROW_COND)) {
      const r = e.history?.[row], obs = clean(r?.obs);
      if (r?.yes === true && obs && isStanding(a) && antecedentMatches(COND(key), [a]) && !clean(a.medication) && !normTxt(obs).includes(normTxt(a.name))) return { ...a, treatment: true, medication: obs };
    }
    return a;
  });

  // Alergias
  let allergies = p.allergies || '';
  const al = clean(e.history?.alergia?.obs) || 'Alergia a medicamentos (falta especificar cuál)';
  if (e.history?.alergia?.yes === true && (clean(e.history.alergia.obs) || !clean(allergies) || NEG_ALLERGY.test(clean(allergies)))) {
    if (!clean(allergies) || NEG_ALLERGY.test(clean(allergies))) allergies = al;
    else if (!normTxt(allergies).includes(normTxt(al))) allergies = `${allergies}; ${al}`;
  }

  return reconcile({
    ...p,
    structuredAntecedents: ants,
    allergies,
    bloodGroup: clean(e.bloodGroup) || p.bloodGroup,
    baseline: baselineFromPreop(p.baseline, e.history),
    preopEvaluations: isNew ? [e, ...(p.preopEvaluations || [])] : (p.preopEvaluations || []).map(x => (x.id === e.id ? e : x)),
    updatedAt: new Date().toISOString(),
  });
}

const ORIGIN_LABEL: Record<VitalOrigin['from'], string> = { consulta: 'Consulta', ingreso: 'Al ingreso', evolucion: 'Evolución', casa: 'En casa', laboral: 'Examen laboral', mano: 'Escrito por el médico' };
/** «Consulta 02/01/2027» */
export const originLabel = (o?: VitalOrigin) => (o ? `${tr(ORIGIN_LABEL[o.from])} ${o.date}` : '');

/** Signos para la hoja, juntos los que son del mismo día y lugar. Las evaluaciones viejas no traen el origen: un solo grupo sin título. */
export function vitalsGroups(v?: PreopVitals, origin?: PreopEvaluation['vitalsOrigin']): { origin: string; text: string }[] {
  const by = new Map<string, PreopVitals>();
  for (const k of ['pa', 'pulse', 'fr', 'temp', 'sat', 'glu', 'weight', 'height', 'bmi'] as const) {
    const val = v?.[k];
    if (!clean(val)) continue;
    const g = originLabel(origin?.[k] ?? (k === 'bmi' ? origin?.weight : undefined));
    by.set(g, { ...(by.get(g) || {}), [k]: val });
  }
  return [...by.entries()].map(([o, vals]) => ({ origin: o, text: vitalsLine(vals) })).filter(g => g.text);
}

/** Línea corta de signos vitales para la hoja. */
export function vitalsLine(v?: PreopVitals): string {
  if (!v) return '';
  const parts: string[] = [];
  if (clean(v.pa) && clean(v.pa) !== '/') parts.push(`PA ${v.pa} mmHg`);
  if (clean(v.pulse)) parts.push(`FC ${v.pulse} lpm`);
  if (clean(v.fr)) parts.push(`FR ${v.fr} rpm`);
  if (clean(v.temp)) parts.push(`T ${v.temp} °C`);
  if (clean(v.sat)) parts.push(`SatO₂ ${v.sat} %`);
  if (clean(v.glu)) parts.push(`Glucemia ${v.glu} mg/dL`);
  if (clean(v.weight)) parts.push(`Peso ${v.weight} kg`);
  if (clean(v.height)) parts.push(`Talla ${v.height} cm`);
  if (clean(v.bmi)) parts.push(`IMC ${String(v.bmi).replace('.', ',')}`);
  return parts.join(' · ');
}

