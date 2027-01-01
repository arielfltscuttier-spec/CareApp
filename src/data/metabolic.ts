import { countsAsDisease } from './problemStatus';
import type { Patient } from '../types/clinical';
import { num } from './baseline';
import { collectLabColumns, collectVitalColumns } from './labs';
import type { Level } from './labs';

/**
 * Síndrome metabólico y obesidad: remedios para bajar de peso (con sus dosis habituales y avisos),
 * criterios de síndrome metabólico, HOMA y las curvas de evolución (peso, IMC, cintura, glucemia, HbA1c, lípidos).
 *
 * Todo es ORIENTATIVO: dosis y avisos según prospectos y guías (ADA 2025, AACE, Endocrine Society).
 * El médico decide. Las dosis se pueden escribir a mano si no están en la lista.
 */

export interface WeightDrug {
  key: string;
  name: string;              // como se muestra y se guarda
  route: string;             // vía y frecuencia
  doses: string[];           // dosis habituales (escalamiento)
  brands?: string;           // marcas comunes (PY/BR), solo para reconocerlo
  /** Grupo para los avisos. */
  kind: 'glp1' | 'metformina' | 'orlistat' | 'simpatico' | 'sibutramina' | 'bupnal' | 'fentop';
}

export const WEIGHT_DRUGS: WeightDrug[] = [
  { key: 'metformina', name: 'Metformina', kind: 'metformina', route: 'oral, con las comidas', doses: ['500 mg/día', '850 mg/día', '1000 mg/día', '1500 mg/día', '1700 mg/día', '2000 mg/día', '2550 mg/día'], brands: 'Glucophage, Glafornil' },
  { key: 'semaglutida', name: 'Semaglutida', kind: 'glp1', route: 'subcutánea, 1 vez por semana', doses: ['0,25 mg/semana', '0,5 mg/semana', '1 mg/semana', '1,7 mg/semana', '2 mg/semana', '2,4 mg/semana'], brands: 'Ozempic, Wegovy' },
  { key: 'semaglutidaOral', name: 'Semaglutida oral', kind: 'glp1', route: 'oral, en ayunas, 1 vez por día', doses: ['3 mg/día', '7 mg/día', '14 mg/día'], brands: 'Rybelsus' },
  { key: 'tirzepatida', name: 'Tirzepatida', kind: 'glp1', route: 'subcutánea, 1 vez por semana', doses: ['2,5 mg/semana', '5 mg/semana', '7,5 mg/semana', '10 mg/semana', '12,5 mg/semana', '15 mg/semana'], brands: 'Mounjaro, Zepbound' },
  { key: 'liraglutida', name: 'Liraglutida', kind: 'glp1', route: 'subcutánea, 1 vez por día', doses: ['0,6 mg/día', '1,2 mg/día', '1,8 mg/día', '2,4 mg/día', '3 mg/día'], brands: 'Saxenda, Victoza' },
  { key: 'orlistat', name: 'Orlistat', kind: 'orlistat', route: 'oral, con cada comida principal', doses: ['60 mg con cada comida', '120 mg con cada comida'], brands: 'Xenical' },
  { key: 'fentermina', name: 'Fentermina', kind: 'simpatico', route: 'oral, a la mañana', doses: ['15 mg/día', '30 mg/día', '37,5 mg/día'] },
  { key: 'sibutramina', name: 'Sibutramina', kind: 'sibutramina', route: 'oral, a la mañana', doses: ['10 mg/día', '15 mg/día'] },
  { key: 'anfepramona', name: 'Anfepramona (dietilpropión)', kind: 'simpatico', route: 'oral', doses: ['25 mg 2 veces/día', '25 mg 3 veces/día', '75 mg/día (liberación prolongada)'] },
  { key: 'mazindol', name: 'Mazindol', kind: 'simpatico', route: 'oral, antes del almuerzo', doses: ['1 mg/día', '2 mg/día', '3 mg/día'] },
  { key: 'bupnal', name: 'Bupropión + naltrexona', kind: 'bupnal', route: 'oral (comprimidos de 8/90 mg)', doses: ['1 comp/día (semana 1)', '1 comp cada 12 h (semana 2)', '2 comp mañana + 1 noche (semana 3)', '2 comp cada 12 h (mantenimiento)'], brands: 'Contrave, Mysimba' },
  { key: 'fentop', name: 'Fentermina + topiramato', kind: 'fentop', route: 'oral, a la mañana', doses: ['3,75/23 mg/día (2 semanas)', '7,5/46 mg/día', '11,25/69 mg/día', '15/92 mg/día'], brands: 'Qsymia' },
];
export const WEIGHT_DRUG_NAMES = WEIGHT_DRUGS.map(d => d.name);

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Reconoce el remedio por el nombre genérico o la marca (también en la receta). */
export function findWeightDrug(text: string | undefined): WeightDrug | undefined {
  if (!text) return undefined;
  const t = norm(text);
  if (/bupropion/.test(t) && /naltrex/.test(t)) return WEIGHT_DRUGS.find(d => d.key === 'bupnal');
  if (/fentermin/.test(t) && /topiram/.test(t)) return WEIGHT_DRUGS.find(d => d.key === 'fentop');
  if (/semaglutid/.test(t) && /oral|rybelsus/.test(t)) return WEIGHT_DRUGS.find(d => d.key === 'semaglutidaOral');
  return WEIGHT_DRUGS.find(d => t.includes(norm(d.name.split(' (')[0])) || (d.brands || '').split(', ').some(b => t.includes(norm(b))) || (d.key === 'anfepramona' && /dietilpropion/.test(t)));
}

/** Dosis sugeridas para el remedio elegido. */
export const dosesFor = (drug: unknown): string[] => findWeightDrug(typeof drug === 'string' ? drug : undefined)?.doses || [];

// ---------------------------------------------------------------
// Diagnósticos del paciente (para avisos)
// ---------------------------------------------------------------
function codes(p: Patient): string[] {
  const s = new Set<string>();
  for (const a of p.structuredAntecedents || []) if (a.code && countsAsDisease(a)) s.add(a.code.toUpperCase());
  for (const h of p.history || []) for (const d of h.diagnoses || []) if (d.code) s.add(String(d.code).toUpperCase());
  return [...s];
}
const hasCode = (p: Patient, ...pre: string[]) => codes(p).some(c => pre.some(x => c.startsWith(x)));
const hasText = (p: Patient, re: RegExp) => (p.structuredAntecedents || []).some(a => countsAsDisease(a) && re.test(norm(a.name))) || re.test(norm(p.antecedents || ''));

// ---------------------------------------------------------------
// Síndrome metabólico (criterios armonizados 2009; cintura según IDF para Centro y Sudamérica)
// ---------------------------------------------------------------
export interface MetSyn { count: number; known: number; items: { label: string; met: boolean | null; detail: string }[] }

export function metabolicSyndrome(p: Patient, vitals: Record<string, number>, labs: Record<string, number>): MetSyn {
  const f = p.gender === 'F';
  const waist = vitals.waist;
  const htaTx = hasCode(p, 'I10', 'I11', 'I12', 'I13', 'I15');
  const dmTx = hasCode(p, 'E11', 'E10', 'E13', 'E14', 'R73');
  const lipTx = hasCode(p, 'E78');
  const items: MetSyn['items'] = [
    { label: `Cintura ≥ ${f ? 80 : 90} cm`, met: waist === undefined ? null : waist >= (f ? 80 : 90), detail: waist !== undefined ? `${waist} cm` : 'sin dato' },
    { label: 'Triglicéridos ≥ 150 o en tratamiento', met: labs.tg === undefined ? (lipTx ? true : null) : labs.tg >= 150 || lipTx, detail: labs.tg !== undefined ? `${labs.tg} mg/dL` : lipTx ? 'dislipemia' : 'sin dato' },
    { label: `HDL < ${f ? 50 : 40}`, met: labs.hdl === undefined ? null : labs.hdl < (f ? 50 : 40), detail: labs.hdl !== undefined ? `${labs.hdl} mg/dL` : 'sin dato' },
    { label: 'Presión ≥ 130/85 o hipertenso', met: vitals.pas === undefined && vitals.pad === undefined ? (htaTx ? true : null) : (vitals.pas ?? 0) >= 130 || (vitals.pad ?? 0) >= 85 || htaTx, detail: vitals.pas !== undefined ? `${vitals.pas}/${vitals.pad ?? '–'}` : htaTx ? 'hipertensión' : 'sin dato' },
    { label: 'Glucemia ≥ 100 o diabetes/prediabetes', met: labs.glu === undefined ? (dmTx ? true : null) : labs.glu >= 100 || dmTx, detail: labs.glu !== undefined ? `${labs.glu} mg/dL` : dmTx ? 'diagnóstico' : 'sin dato' },
  ];
  return { count: items.filter(i => i.met).length, known: items.filter(i => i.met !== null).length, items };
}

export const homaIr = (glu?: number, insulin?: number): number | null => (glu && insulin ? Math.round(((glu * insulin) / 405) * 10) / 10 : null);

// ---------------------------------------------------------------
// Curvas: peso y medidas (de consultas, ingresos y controles) + laboratorio
// ---------------------------------------------------------------
export interface SeriesDef { key: string; label: string; unit: string; low?: number; high?: number; lowF?: number; highF?: number; decimals?: number; from: 'body' | 'lab' }
export const METABOLIC_SERIES: SeriesDef[] = [
  { key: 'weight', label: 'Peso', unit: 'kg', decimals: 1, from: 'body' },
  { key: 'lostPct', label: '% de peso bajado', unit: '%', decimals: 1, from: 'body' },
  { key: 'bmi', label: 'IMC', unit: 'kg/m²', low: 18.5, high: 24.9, decimals: 1, from: 'body' },
  { key: 'waist', label: 'Cintura', unit: 'cm', high: 90, highF: 80, decimals: 0, from: 'body' },
  { key: 'hip', label: 'Cadera', unit: 'cm', decimals: 0, from: 'body' },
  { key: 'whr', label: 'Cintura/cadera', unit: '', high: 0.9, highF: 0.85, decimals: 2, from: 'body' },
  { key: 'fat', label: '% de grasa', unit: '%', high: 25, highF: 32, decimals: 1, from: 'body' },
  { key: 'muscle', label: 'Masa muscular', unit: 'kg', decimals: 1, from: 'body' },
  { key: 'pas', label: 'Presión sistólica', unit: 'mmHg', high: 129, decimals: 0, from: 'body' },
  { key: 'glu', label: 'Glucemia', unit: 'mg/dL', low: 70, high: 99, decimals: 0, from: 'lab' },
  { key: 'hba1c', label: 'HbA1c', unit: '%', high: 5.6, decimals: 1, from: 'lab' },
  { key: 'insulin', label: 'Insulina', unit: 'µUI/mL', high: 25, decimals: 1, from: 'lab' },
  { key: 'homa', label: 'HOMA-IR', unit: '', high: 2.5, decimals: 1, from: 'lab' },
  { key: 'tg', label: 'Triglicéridos', unit: 'mg/dL', high: 149, decimals: 0, from: 'lab' },
  { key: 'hdl', label: 'HDL', unit: 'mg/dL', low: 40, lowF: 50, decimals: 0, from: 'lab' },
  { key: 'ldl', label: 'LDL', unit: 'mg/dL', high: 99, decimals: 0, from: 'lab' },
  { key: 'gpt', label: 'TGP (hígado graso)', unit: 'U/L', high: 41, decimals: 0, from: 'lab' },
];

export interface Point { date: string; value: number }
type FU = { date: string; values: Record<string, unknown>; program: string; deleted?: boolean };

/** Peso inicial del tratamiento: el escrito en un control o el primer peso registrado. */
export function startWeight(p: Patient): number | null {
  const fus = ((p.followups || []) as FU[]).filter(f => f.program === 'obes' && !f.deleted).sort((a, b) => a.date.localeCompare(b.date));
  for (const f of fus) { const s = num(f.values.startW); if (s) return s; }
  const first = bodySeries(p).weight?.[0];
  return first ? first.value : null;
}

/** Medidas del cuerpo por fecha: consultas/ingresos (signos vitales) + controles de obesidad. */
export function bodySeries(p: Patient): Record<string, Point[]> {
  const byDate = new Map<string, Record<string, number>>();
  const put = (date: string, k: string, v: number | null) => {
    if (!date || v === null || !(v > 0)) return;
    const row = byDate.get(date) || {};
    if (row[k] === undefined) row[k] = v;
    byDate.set(date, row);
  };
  for (const c of collectVitalColumns(p)) for (const k of ['weight', 'bmi', 'waist', 'pas'] as const) put(c.date, k, c.values[k] ?? null);
  // Talla más reciente (para el IMC de los pesos cargados en el control)
  let height: number | null = null;
  for (const h of p.history || []) { const x = num(h.vitals?.height); if (x) { height = x; break; } }
  for (const f of ((p.followups || []) as FU[]).filter(x => x.program === 'obes' && !x.deleted)) {
    put(f.date, 'weight', num(f.values.weight));
    put(f.date, 'waist', num(f.values.waist));
    put(f.date, 'hip', num(f.values.hip));
    put(f.date, 'fat', num(f.values.fat));
    put(f.date, 'muscle', num(f.values.muscle));
  }
  const rows = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const out: Record<string, Point[]> = {};
  const add = (k: string, date: string, v: number) => (out[k] ||= []).push({ date, value: v });
  let s: number | null = null;
  for (const f of ((p.followups || []) as FU[]).filter(x => x.program === 'obes' && !x.deleted).sort((a, b) => a.date.localeCompare(b.date))) { const w = num(f.values.startW); if (w) { s = w; break; } }
  for (const [date, r] of rows) {
    if (r.weight !== undefined && r.bmi === undefined && height) r.bmi = Math.round((r.weight / ((height / 100) ** 2)) * 10) / 10;
    if (r.waist && r.hip) r.whr = Math.round((r.waist / r.hip) * 100) / 100;
    for (const [k, v] of Object.entries(r)) add(k, date, v);
    if (r.weight !== undefined) {
      if (s === null) s = r.weight;
      add('lostPct', date, Math.round(((s - r.weight) / s) * 1000) / 10);
    }
  }
  return out;
}

export function labSeries(p: Patient): Record<string, Point[]> {
  const out: Record<string, Point[]> = {};
  for (const c of collectLabColumns(p)) {
    for (const k of ['glu', 'hba1c', 'insulin', 'tg', 'hdl', 'ldl', 'gpt']) if (c.values[k] !== undefined) (out[k] ||= []).push({ date: c.date, value: c.values[k] });
    const h = homaIr(c.values.glu, c.values.insulin);
    if (h !== null) (out.homa ||= []).push({ date: c.date, value: h });
  }
  return out;
}

export function seriesLevel(d: SeriesDef, v: number, gender?: string): Level {
  const f = gender === 'F';
  const low = f && d.lowF !== undefined ? d.lowF : d.low;
  const high = f && d.highF !== undefined ? d.highF : d.high;
  if (low === undefined && high === undefined) return 'none';
  if ((low !== undefined && v < low) || (high !== undefined && v > high)) return 'far';
  return 'ok';
}

// ---------------------------------------------------------------
// Avisos del tratamiento (según el remedio, la presión, el pulso, la filtración y los antecedentes)
// ---------------------------------------------------------------
export interface TxCtx { patient: Patient; date: string; vitals: Record<string, number>; labs: Record<string, number> }

const weeksSince = (from: unknown, to: string): number | null => {
  if (typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(from)) return null;
  return Math.floor((Date.parse(to) - Date.parse(from)) / (7 * 864e5));
};

export function treatmentAdvice(v: Record<string, unknown>, c: TxCtx): string[] {
  const tips: string[] = [];
  const meds = [v.med1, v.med2].map(x => findWeightDrug(typeof x === 'string' ? x : undefined)).filter(Boolean) as WeightDrug[];
  if (!meds.length) return tips;
  const p = c.patient;
  const kinds = new Set(meds.map(m => m.kind));
  const pas = c.vitals.pas, pad = c.vitals.pad, pulse = c.vitals.pulse, egfr = c.labs.egfr;
  const cv = hasCode(p, 'I20', 'I21', 'I22', 'I23', 'I24', 'I25', 'I48', 'I49', 'I50', 'I63', 'I64', 'I65', 'I66', 'I70', 'I73');
  const fem = p.gender === 'F';
  const sympath = meds.filter(m => m.kind === 'simpatico' || m.kind === 'sibutramina' || m.kind === 'fentop');

  if (sympath.length > 1) tips.push(`Dos anorexígenos juntos (${sympath.map(m => m.name).join(' + ')}): no se recomienda combinarlos.`);
  if (kinds.has('glp1')) {
    if (meds.filter(m => m.kind === 'glp1').length > 1) tips.push('Dos agonistas GLP-1 juntos: no se combinan.');
    if (hasText(p, /carcinoma medular|men ?2|neoplasia endocrina multiple/)) tips.push('GLP-1/tirzepatida: contraindicado con antecedente (propio o familiar) de carcinoma medular de tiroides o MEN 2.');
    if (hasCode(p, 'K85', 'K86.0', 'K86.1') || hasText(p, /pancreatitis/)) tips.push('Antecedente de pancreatitis: GLP-1/tirzepatida con mucha precaución (suspender si hay dolor abdominal intenso).');
    tips.push('GLP-1/tirzepatida: avisar antes de una cirugía o endoscopía (vaciamiento gástrico lento, riesgo de aspiración).');
    if (fem) tips.push('Embarazo: no usar; si busca embarazo, suspender antes (semaglutida 2 meses antes).');
    if (fem && meds.some(m => m.key === 'tirzepatida')) tips.push('Tirzepatida baja el efecto del anticonceptivo oral: método de barrera 4 semanas al iniciar y en cada aumento.');
  }
  if (kinds.has('metformina')) {
    if (egfr !== undefined && egfr < 30) tips.push(`Metformina con filtración ${Math.round(egfr)}: contraindicada (< 30).`);
    else if (egfr !== undefined && egfr < 45) tips.push(`Metformina con filtración ${Math.round(egfr)}: máximo 1000 mg/día.`);
    else if (egfr === undefined) tips.push('Metformina: falta la filtración (creatinina) para confirmar la dosis.');
    tips.push('Metformina: vitamina B12 una vez por año.');
  }
  if (kinds.has('orlistat')) tips.push('Orlistat: multivitamínico con A, D, E y K separado 2 horas; levotiroxina separada 4 horas; controlar RIN si toma warfarina.');
  if (sympath.length || kinds.has('bupnal')) {
    if (cv) tips.push(`${[...sympath, ...meds.filter(m => m.kind === 'bupnal')].map(m => m.name).join(', ')}: contraindicado con enfermedad cardiovascular (infarto, arritmia, insuficiencia cardíaca, ACV).`);
    if (pas !== undefined && (pas >= 140 || (pad ?? 0) >= 90)) tips.push(`Presión ${pas}/${pad ?? '–'} con ${[...sympath, ...meds.filter(m => m.kind === 'bupnal')].map(m => m.name).join(', ')}: no usar si la hipertensión no está controlada.`);
    if (pulse !== undefined && pulse > 100) tips.push(`Pulso ${pulse}: los anorexígenos aceleran el corazón; revisar la dosis.`);
    if (pas === undefined) tips.push('Con anorexígenos: controlar presión y pulso en cada visita.');
    if (hasCode(p, 'E05') || hasText(p, /glaucoma/)) tips.push('Hipertiroidismo o glaucoma: los simpaticomiméticos están contraindicados.');
  }
  if (kinds.has('simpatico')) {
    const w = weeksSince(v.medStart, c.date);
    if (w !== null && w > 12) tips.push(`${sympath.map(m => m.name).join(', ')}: lleva ${w} semanas. Están aprobados para uso corto (hasta 12 semanas según la regulación); evaluar suspender o rotar.`);
  }
  if (kinds.has('sibutramina')) tips.push('Sibutramina: no con antidepresivos (ISRS/IMAO), tramadol ni triptanes (síndrome serotoninérgico).');
  if (kinds.has('bupnal')) {
    tips.push('Bupropión + naltrexona: no con opioides (tramadol, codeína) ni con convulsiones, anorexia o bulimia. Vigilar el ánimo e ideas suicidas.');
    if (egfr !== undefined && egfr < 60) tips.push(`Filtración ${Math.round(egfr)}: bupropión + naltrexona máximo 1 comprimido cada 12 h.`);
  }
  if (kinds.has('fentop')) {
    if (fem) tips.push('Topiramato: puede causar malformaciones. Anticoncepción eficaz y prueba de embarazo antes y cada mes.');
    tips.push('Topiramato: hormigueos, cálculos renales, dificultad para concentrarse. Al suspender, bajar de a poco.');
  }
  // Respuesta: menos de 5 % a las 12 semanas con dosis de mantenimiento
  const w = weeksSince(v.medStart, c.date);
  const s = startWeight(p), cur = c.vitals.weight ?? num(v.weight);
  if (w !== null && w >= 12 && s && cur && (s - cur) / s < 0.05) tips.push(`${w} semanas con medicación y bajó menos de 5 %: revisar dosis y adherencia, o cambiar de estrategia.`);
  return tips;
}

/** Línea del tratamiento: cada vez que cambió el remedio o la dosis. */
export interface TxStep { date: string; text: string; weight?: number }
export function treatmentTimeline(p: Patient): TxStep[] {
  const fus = ((p.followups || []) as FU[]).filter(f => f.program === 'obes' && !f.deleted).sort((a, b) => a.date.localeCompare(b.date));
  const body = bodySeries(p).weight || [];
  const wAt = (d: string) => [...body].reverse().find(x => x.date <= d)?.value;
  const out: TxStep[] = [];
  let prev = '';
  for (const f of fus) {
    const parts = [[f.values.med1, f.values.dose1], [f.values.med2, f.values.dose2]].filter(([m]) => m).map(([m, d]) => `${m}${d ? ` ${d}` : ''}`);
    const txt = parts.join(' + ') || 'sin medicación';
    if (txt === prev) continue;
    if (!prev && txt === 'sin medicación') { prev = txt; continue; }
    if (out.at(-1)?.date === f.date) out.pop(); // dos controles el mismo día: vale el último
    out.push({ date: f.date, text: txt, weight: wAt(f.date) });
    prev = txt;
  }
  return out;
}

export const SIDE_EFFECTS = ['Náuseas', 'Vómitos', 'Diarrea', 'Estreñimiento', 'Dolor abdominal', 'Reflujo o acidez', 'Falta de apetito excesiva', 'Cefalea', 'Mareos', 'Insomnio', 'Ansiedad o irritabilidad', 'Palpitaciones', 'Boca seca', 'Caída de cabello', 'Hormigueos', 'Hipoglucemia', 'Reacción en el sitio de inyección', 'Heces grasas o urgencia'];
export const DIET_TYPES = ['Hipocalórico', 'Mediterráneo', 'Bajo en carbohidratos', 'Alto en proteínas', 'Ayuno intermitente', 'Cetogénico', 'Plan de nutricionista', 'Reemplazo de comidas'];
