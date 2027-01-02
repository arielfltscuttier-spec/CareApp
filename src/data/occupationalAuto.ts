/**
 * Evaluación médica laboral automática (igual que la pre-quirúrgica):
 *  - trae de la ficha del paciente los diagnósticos (CIE-10), los signos vitales, los remedios,
 *    las cirugías, el laboratorio de rutina (normal / ANORMAL) y los estudios (ECG, Rx, audiometría…);
 *  - sugiere el dictamen y las recomendaciones para el trabajador y para el empleador (el médico decide).
 * Nunca pisa lo que el médico ya escribió.
 */
import type { Patient } from '../types/clinical';
import type { AptitudeStatus, JobTasks, OccupationalAntecedents, OccupationalPhysicalExam, OccupationalRiskFactors, OccupationalStudies } from '../types/occupational';
import { collectVitalColumns, displayToIso, shortDate } from './labs';
import { bmi as calcBmi, num } from './baseline';
import { SURGERY_TEXT, antStatus, classify, isStanding } from './problemStatus';
import { dxKey } from '../utils/episodes';
import { finalDiagnoses, medicationList, parseDxText, sourceText } from '../utils/problems';
import { judgeStudy, labRowForKeys, recentLabs } from './preopAuto';
import type { LabFinding } from './preopAuto';

const clean = (s: unknown) => String(s ?? '').trim();
const normTxt = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** Laboratorio de rutina de los últimos 12 meses (los exámenes laborales son anuales). */
export const OCC_LAB_WINDOW_DAYS = 365;

/** Análisis de rutina del examen laboral, por renglón de la hoja. */
export const OCC_LAB_ROWS: Record<'hemograma' | 'perfilLipidico' | 'quimica', string[]> = {
  hemograma: ['hb', 'hto', 'wbc', 'plt', 'neu', 'lin', 'eos', 'vcm', 'hcm', 'vsg'],
  perfilLipidico: ['chol', 'ldl', 'hdl', 'tg'],
  quimica: ['glu', 'hba1c', 'urea', 'creat', 'egfr', 'uric', 'got', 'gpt', 'ggt', 'tsh'],
};

/** Estudios que se buscan en la ficha (resultados de consultas y fotos adjuntas). */
const STUDY_FIELDS: [keyof OccupationalStudies, RegExp][] = [
  ['ecgResultado', /\b(ecg|electrocardio|ekg)/i],
  ['rxTorax', /\b(rx|radiograf|rayos)|t[oó]rax|tomograf|resonancia|\beco(graf)?/i],
  ['audiometria', /audiometr|audici[oó]n|hipoacus/i],
  ['espirometria', /espirometr/i],
  ['evaluacionVisual', /ishihara|campimetr|oftalmol|agudeza visual|fondo de ojo/i],
  ['orinaSimple', /orina|urian[aá]lisis|sedimento urin/i],
];

export interface OccFill {
  antecedents: OccupationalAntecedents;
  vitals: { bp_systolic: string; bp_diastolic: string; pulse: string; weight: string; height: string; source?: string };
  studies: OccupationalStudies;
  /** Qué se trajo (para avisar al médico). */
  filled: string[];
  /** Lo que está en la ficha y el médico debe decidir si agrega. */
  notes: string[];
}

/** «I10 - Hipertensión…» a partir de un antecedente con código. */
const dxText = (code: string, name: string) => (code && !/^\s*[A-Z]\d{2}/i.test(name) ? `${code} - ${name}` : name);

/** Un diagnóstico de la ficha y de dónde sale. */
export interface ChartDx { text: string; origin: string }

/**
 * Diagnósticos de la ficha: problemas activos y antecedentes importantes de cualquier hoja (también internaciones y preoperatorio)
 * + los de la última consulta que no son un episodio agudo. Sin cirugías, sin lo resuelto y sin lo que falta confirmar.
 */
export function chartDiagnosesFrom(p: Patient): ChartDx[] {
  const out: ChartDx[] = [];
  const core = (t: string) => normTxt(t.replace(/^[A-Z]\d{2}(?:\.\d{1,2})?\s*-\s*/i, ''));
  const push = (t: string, origin: string) => { const c = clean(t); if (c && !out.some(o => normTxt(o.text).includes(core(c)))) out.push({ text: c, origin }); };
  const ants = p.structuredAntecedents || [];
  for (const a of ants) if (isStanding(a) && !SURGERY_TEXT.test(a.name)) push(dxText(a.code, a.name), sourceText(a) || (a.dxDate ? `Ficha ${a.dxDate}` : 'Ficha'));
  const last = (p.history || [])[0];
  for (const d of last?.diagnoses || []) {
    const known = ants.find(a => dxKey({ code: a.code, name: a.name }) === dxKey(d));
    const st = known ? antStatus(known) : d.chronic === false ? 'agudo' : classify(d.code, d.name);
    if (known || st === 'agudo' || st === 'laboral') continue;
    push(dxText(d.code, d.name), `Consulta ${last.date}`);
  }
  return out;
}
export const chartDiagnoses = (p: Patient): string[] => chartDiagnosesFrom(p).map(d => d.text);

/** Patologías de la evaluación anterior que siguen valiendo: se sacan las que la ficha ya da por resueltas o como episodio. */
export function stillCurrent(p: Patient, list: string[]): string[] {
  return list.filter(t => {
    const d = parseDxText(t);
    const a = (p.structuredAntecedents || []).find(x => dxKey({ code: x.code, name: x.name }) === dxKey(d) || normTxt(x.name) === normTxt(d.name));
    return !a || !['resuelto', 'agudo'].includes(antStatus(a));
  });
}

/** Lo que conviene saber y no se copia solo: internaciones recientes, diagnósticos por confirmar y recetas que ya terminaron. */
export function chartNotes(p: Patient, onDmy: string): string[] {
  const ref = displayToIso(onDmy) || new Date().toISOString().slice(0, 10);
  const out: string[] = [];
  for (const a of p.admissions || []) {
    const d = displayToIso(a.discharge?.date || a.date);
    if (a.status !== 'active' && d && (Date.parse(ref) - Date.parse(d)) / 86400000 > OCC_LAB_WINDOW_DAYS) continue;
    out.push(`${a.status === 'active' ? `Internado desde el ${a.date}` : `Internación del ${a.date} al ${a.discharge?.date || '—'}`}: ${finalDiagnoses(a).join('; ') || a.reason || 'sin diagnóstico'}`);
  }
  const pend = (p.structuredAntecedents || []).filter(a => antStatus(a) === 'pendiente');
  if (pend.length) out.push(`Por confirmar en la ficha: ${pend.map(a => `${dxText(a.code, a.name)}${sourceText(a) ? ` (${sourceText(a)})` : ''}`).join('; ')}`);
  const meds = medicationList(p, onDmy);
  const temp = meds.filter(m => m.kind === 'temporal' || m.kind === 'internacion');
  if (temp.length) out.push(`Tratamiento temporal: ${temp.map(m => `${m.text} (${m.from} ${m.date})`).join('; ')}`);
  const old = meds.filter(m => m.kind === 'anterior');
  if (old.length) out.push(`Recetas anteriores (pregunte si los sigue tomando): ${old.map(m => `${m.text} (${m.date})`).join('; ')}`);
  return out;
}

/** Remedios que toma: medicación habitual de sus antecedentes + recetas vigentes. Los cursos cortos y lo de la internación van aparte. */
export function chartMedications(p: Patient, onDmy?: string): string {
  return medicationList(p, onDmy).filter(m => m.kind === 'habitual' || m.kind === 'vigente').map(m => m.text).join('; ');
}

/** Cirugías y traumatismos: antecedentes «Cirugía: …» y cirugías registradas. */
export function chartSurgeries(p: Patient): string {
  const out = new Set<string>();
  for (const a of p.structuredAntecedents || []) if (['activo', 'antecedente', 'agudo', 'resuelto'].includes(antStatus(a)) && /^cirug|fractur|trauma|amputa/i.test(a.name)) out.add(a.name.replace(/^cirug[ií]a:\s*/i, ''));
  return [...out].join('; ');
}

/** Signos vitales más recientes de la ficha (consulta, internación o examen laboral anterior). */
export function chartVitals(p: Patient): OccFill['vitals'] | null {
  const cols = collectVitalColumns(p);
  if (!cols.length) return null;
  const pick = (k: string) => { for (let i = cols.length - 1; i >= 0; i--) if (cols[i].raw[k] !== undefined) return { v: cols[i].raw[k], date: cols[i].date, src: cols[i].sources[0] }; return null; };
  const pas = pick('pas'), pad = pick('pad'), pulse = pick('pulse'), weight = pick('weight');
  let height = '';
  for (const h of p.history || []) if (clean(h.vitals?.height)) { height = clean(h.vitals.height); break; }
  if (!height) for (const e of p.occupationalHistory || []) if (clean(e.vitals?.height)) { height = clean(e.vitals.height); break; }
  const ref = pas || pulse || weight;
  if (!ref) return null;
  return {
    bp_systolic: pas?.v || '', bp_diastolic: pad?.v || '', pulse: pulse?.v || '', weight: weight?.v || '', height,
    source: `${(ref.src || 'ficha').toLowerCase()} del ${shortDate(ref.date)}`,
  };
}

/** Estudios con resultado escritos en las consultas y fotos adjuntas con descripción (últimos 12 meses). */
function chartStudies(p: Patient, onDmy: string): { type: string; content: string; date: string }[] {
  const ref = displayToIso(onDmy) || new Date().toISOString().slice(0, 10);
  const within = (dmy: string) => { const d = displayToIso(dmy); if (!d) return false; const days = (Date.parse(ref) - Date.parse(d)) / 86400000; return days >= -1 && days <= OCC_LAB_WINDOW_DAYS; };
  const out: { type: string; content: string; date: string }[] = [];
  for (const h of p.history || []) {
    if (!within(h.date)) continue;
    for (const s of h.studyResults || []) if (clean(s.content) && !/laboratorio/i.test(s.type)) out.push({ type: s.type, content: s.content, date: h.date });
  }
  for (const a of p.attachments || []) {
    if (a.deleted || !clean(a.note) || !within(a.date)) continue;
    out.push({ type: a.note as string, content: `foto adjunta del ${a.date}`, date: a.date });
  }
  return out;
}

/** Orina y otros análisis que no tienen casilla propia (se guardan como «extra» en el laboratorio). */
function extraLabText(p: Patient, re: RegExp, onDmy: string): string {
  const ref = displayToIso(onDmy) || new Date().toISOString().slice(0, 10);
  const parts: string[] = [];
  for (const r of p.labResults || []) {
    if (r.deleted) continue;
    const days = (Date.parse(ref) - Date.parse(r.date)) / 86400000;
    if (days < -1 || days > OCC_LAB_WINDOW_DAYS) continue;
    const hits = (r.extra || []).filter(x => re.test(x.name));
    if (hits.length) parts.push(`${shortDate(r.date)}: ${hits.map(x => `${x.name} ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join(', ')}`);
  }
  return parts.join(' · ');
}

/** Texto de un renglón de laboratorio para la hoja laboral. */
const labLine = (keys: string[], found: Record<string, LabFinding>) => {
  const row = labRowForKeys(keys, found);
  return row ? row.obs : '';
};

/**
 * Completa lo que esté vacío con los datos de la ficha. Lo que el médico ya escribió no se toca.
 * `onDmy`: fecha del examen (dd/mm/aaaa).
 */
export function autofillOccupational(
  p: Patient,
  cur: { antecedents: OccupationalAntecedents; vitals: OccFill['vitals']; studies: OccupationalStudies },
  onDmy: string,
): OccFill {
  const filled: string[] = [];
  const antecedents: OccupationalAntecedents = { ...cur.antecedents, basePathologies: [...(cur.antecedents.basePathologies || [])] };
  const dx = chartDiagnosesFrom(p);
  const origins = { ...(antecedents.origins || {}) };
  const before = antecedents.basePathologies.length;
  for (const { text: d, origin } of dx) {
    const core = normTxt(d.replace(/^[A-Z]\d{2}(?:\.\d{1,2})?\s*-\s*/i, ''));
    if (!antecedents.basePathologies.some(x => normTxt(x).includes(core) || core.includes(normTxt(x.replace(/^[A-Z]\d{2}(?:\.\d{1,2})?\s*-\s*/i, ''))))) { antecedents.basePathologies.push(d); origins[d] = origin; }
  }
  if (Object.keys(origins).length) antecedents.origins = origins;
  if (antecedents.basePathologies.length > before) filled.push('diagnósticos');
  if (!clean(antecedents.regularMedication)) { const m = chartMedications(p, onDmy); if (m) { antecedents.regularMedication = m; filled.push('medicación'); } }
  if (!clean(antecedents.surgicalTrauma)) { const s = chartSurgeries(p); if (s) { antecedents.surgicalTrauma = s; filled.push('cirugías'); } }

  const vitals = { ...cur.vitals };
  const emptyVitals = !clean(vitals.bp_systolic) && !clean(vitals.pulse) && !clean(vitals.weight);
  const cv = chartVitals(p);
  if (cv) {
    if (emptyVitals) { Object.assign(vitals, cv); filled.push(`signos vitales (${cv.source})`); }
    else if (!clean(vitals.height) && cv.height) vitals.height = cv.height;
  }

  const studies: OccupationalStudies = { ...cur.studies };
  const found = recentLabs(p, onDmy, OCC_LAB_WINDOW_DAYS);
  for (const [field, keys] of Object.entries(OCC_LAB_ROWS) as [keyof typeof OCC_LAB_ROWS, string[]][]) {
    if (clean(studies[field])) continue;
    const t = labLine(keys, found);
    if (t) { studies[field] = t; filled.push(field === 'perfilLipidico' ? 'perfil lipídico' : field === 'quimica' ? 'química' : 'hemograma'); }
  }
  if (!clean(studies.orinaSimple)) { const t = extraLabText(p, /orina|urin|sediment|densidad|leucocit.*orina/i, onDmy); if (t) { studies.orinaSimple = t; filled.push('orina'); } }

  const st = chartStudies(p, onDmy);
  for (const [field, re] of STUDY_FIELDS) {
    if (clean(studies[field])) continue;
    const hits = st.filter(s => re.test(`${s.type} ${s.content}`));
    if (!hits.length) continue;
    studies[field] = hits.map(s => `${s.date}: ${re.test(s.content) ? s.content : `${s.type}: ${s.content}`}`.trim()).join(' · ');
    filled.push(String(field) === 'ecgResultado' ? 'ECG' : String(field) === 'rxTorax' ? 'imágenes' : String(field));
  }
  return { antecedents, vitals, studies, filled, notes: chartNotes(p, onDmy) };
}

// ---------------------------------------------------------------
// Sugerencia de dictamen y recomendaciones (el médico decide)
// ---------------------------------------------------------------
export interface AptitudeHint {
  /** '' = faltan las tareas del puesto: no se sugiere APTO sin saberlas. */
  aptitude: AptitudeStatus | '';
  /** Por qué se sugiere. */
  why: string[];
  /** Restricciones sugeridas: solo la tarea, SIN el motivo (salen en la copia del empleador). */
  restrictions: string[];
  /** Para el empleador: solo lo funcional, SIN diagnósticos (secreto médico). */
  employer: string[];
  /** Para el trabajador: puede nombrar sus enfermedades y qué controlar. */
  worker: string[];
  /** Lo que falta para decidir (estudios, controles). */
  missing: string[];
}

export interface AptitudeInput {
  patient: Patient;
  date: string;
  jobTasks: JobTasks;
  riskFactors: OccupationalRiskFactors;
  antecedents: OccupationalAntecedents;
  vitals: { bp_systolic: string; bp_diastolic: string; pulse: string; weight: string; height: string };
  physicalExam: OccupationalPhysicalExam;
  studies: OccupationalStudies;
}

const has = (list: string[], re: RegExp) => list.some(x => re.test(x));
/** Snellen 20/x → x (más alto = peor). */
const snellen = (s: string) => { const m = /20\s*\/\s*(\d{2,3})/.exec(s || ''); return m ? Number(m[1]) : null; };

// Textos funcionales (L1, aprobado el 02/01/2027): no nombran ni dejan adivinar la enfermedad.
const NO_HEIGHT_EFFORT = 'No trabajar en altura ni hacer esfuerzo físico intenso.';
const NO_HEIGHT_MACHINES = 'No trabajar en altura ni manejar vehículos o máquinas peligrosas.';

/** Reglas aprobadas por el médico responsable el 02/01/2027 (L1 a L8). No cambiar sin su aprobación. */
export function suggestAptitude(i: AptitudeInput): AptitudeHint {
  // Una enfermedad profesional descartada no cuenta.
  const workDx = i.antecedents.diseases ? i.antecedents.diseases.filter(d => d.state !== 'descartada').map(d => d.disease) : [i.antecedents.declaredOccupationalDiseases];
  const dx = [...i.antecedents.basePathologies, ...workDx, i.physicalExam.hallazgosPatologicos || ''].filter(Boolean);
  const r = i.riskFactors;
  // Las tareas se preguntan: el nombre del puesto no alcanza.
  const t = i.jobTasks || {};
  const heights = t.altura === true, driving = t.vehiculos === true || t.maquinas === true;
  const unasked = (['altura', 'vehiculos', 'maquinas', 'nocturno'] as const).some(k => typeof t[k] !== 'boolean');
  const reasons: string[] = []; // motivo de cada restricción: solo para la hoja del trabajador
  const restrict = (text: string, reason: string) => { restrictions.push(text); reasons.push(reason); };
  const why: string[] = [], restrictions: string[] = [], employer: string[] = [], worker: string[] = [], missing: string[] = [];
  let level = 0; // 0 apto · 1 con restricciones · 2 pendiente de reevaluación
  const up = (n: number) => { level = Math.max(level, n); };

  // ----- Presión arterial -----
  const pas = num(i.vitals.bp_systolic), pad = num(i.vitals.bp_diastolic);
  if (pas === null || pad === null) missing.push('presión arterial');
  else if (pas >= 180 || pad >= 110) {
    up(2); why.push(`PA ${pas}/${pad} mmHg (muy alta)`);
    worker.push('Presión arterial muy alta: consultar a su médico en las próximas 24-48 horas para ajustar el tratamiento.');
  } else if (pas >= 160 || pad >= 100) {
    up(1); why.push(`PA ${pas}/${pad} mmHg`);
    restrict(NO_HEIGHT_EFFORT, 'presión arterial alta');
    worker.push('Presión alta: control con su médico, menos sal, actividad física y tomar la medicación todos los días.');
  } else if (pas >= 140 || pad >= 90) {
    why.push(`PA ${pas}/${pad} mmHg (elevada)`);
    worker.push('Presión arterial elevada: controlarla en las próximas semanas y consultar con su médico.');
  }

  if (has(dx, /hipertensi|\bhta\b|I1[0-5]/i) && pas !== null && pas < 140 && (pad ?? 0) < 90) {
    worker.push('Presión controlada: seguir con su tratamiento todos los días y controlarse cada 3 a 6 meses.');
  }

  // ----- Peso -----
  const b = calcBmi(i.vitals.weight, i.vitals.height);
  if (b === null) missing.push('peso y talla');
  else if (b >= 40) {
    up(r.ergonomicos || heights ? 1 : 0); why.push(`IMC ${b.toFixed(1)}`);
    if (r.ergonomicos || heights) restrict(NO_HEIGHT_EFFORT, 'peso');
    worker.push('Obesidad: plan de alimentación y actividad física con seguimiento médico.');
  } else if (b >= 30) {
    why.push(`IMC ${b.toFixed(1)}`);
    worker.push('Sobrepeso/obesidad: plan de alimentación, caminar 30 minutos al día y control de peso.');
  }

  // ----- Enfermedades de base -----
  if (has(dx, /diabet|E1[0-4]/i)) {
    const insulin = /insulin/i.test(i.antecedents.regularMedication);
    why.push(insulin ? 'diabetes con insulina' : 'diabetes');
    worker.push('Diabetes: tomar la medicación, comer en horario y llevar control de glucemia; control médico cada 3 meses.');
    employer.push('Permitir pausas breves durante la jornada.');
    if (insulin && (heights || driving)) { up(1); restrict(NO_HEIGHT_MACHINES, 'riesgo de baja de azúcar por la insulina'); }
  }
  if (has(dx, /hernia discal|lumbalg|lumbociat|M5[1-4]|escoliosis|espondil/i)) {
    if (r.ergonomicos) { up(1); restrict('No levantar ni cargar más de 15 kg en forma repetida; alternar posiciones y hacer pausas activas.', 'columna'); }
    why.push('problema de columna');
    worker.push('Columna: ejercicios de fortalecimiento, cuidar la postura y la forma de levantar peso.');
  }
  if (has(dx, /asma|epoc|J4[4-5]|bronquit/i)) {
    why.push('enfermedad respiratoria');
    if (r.quimicos) { up(1); restrict('Usar protección respiratoria y no exponerse a polvos, humos ni vapores.', 'enfermedad respiratoria'); }
    worker.push('Respiratorio: llevar siempre su inhalador y control con su médico.');
    if (!clean(i.studies.espirometria)) missing.push('espirometría');
  }
  if (has(dx, /epileps|convuls|G40/i)) {
    why.push('epilepsia');
    if (heights || driving) { up(1); restrict(NO_HEIGHT_MACHINES, 'epilepsia'); }
    worker.push('Epilepsia: no suspender la medicación y dormir bien.');
  }
  if (has(dx, /cardiopat|infarto|insuficiencia card|arritm|fibrilaci|I2[0-5]|I4[89]|I50/i)) {
    why.push('enfermedad del corazón');
    if (heights || r.ergonomicos) { up(1); restrict(NO_HEIGHT_EFFORT, 'enfermedad del corazón'); }
    worker.push('Corazón: control con cardiología y tomar la medicación indicada.');
  }
  if (has(dx, /hipoacus|sordera|H9[01]/i) || /hipoacus|descenso|trauma ac[uú]stic|anormal/i.test(i.studies.audiometria || '')) {
    why.push('pérdida de audición');
    worker.push('Audición: usar siempre el protector auditivo en el trabajo.');
  }
  if (has(dx, /embaraz|Z3[3-4]|O\d{2}/i)) {
    why.push('embarazo');
    if (r.quimicos || r.biologicos || r.fisicos || r.ergonomicos || t.nocturno) { up(1); restrict('No exponerse a sustancias químicas, radiación ni cargas pesadas, y no hacer turnos nocturnos.', 'embarazo'); }
  }

  // ----- Visión -----
  const od = snellen(i.physicalExam.agudezaVisualOD), oi = snellen(i.physicalExam.agudezaVisualOI);
  if (od === null && oi === null) missing.push('agudeza visual');
  else if ((od ?? 20) > 40 || (oi ?? 20) > 40) {
    why.push(`agudeza visual ${i.physicalExam.agudezaVisualOD || '-'} / ${i.physicalExam.agudezaVisualOI || '-'}`);
    if (driving) up(1);
    worker.push('Visión disminuida: consulta con oftalmología para anteojos.');
    if (driving) restrict('No manejar vehículos ni máquinas.', 'visión disminuida');
  }
  if (i.physicalExam.conLentes) employer.push('Debe usar sus lentes correctores durante la tarea.');

  // ----- Laboratorio y estudios -----
  const labs = recentLabs(i.patient, i.date, OCC_LAB_WINDOW_DAYS);
  const lv = (k: string) => (labs[k] ? num(labs[k].value) : null);
  const glu = lv('glu'), a1c = lv('hba1c'), ldl = lv('ldl'), tg = lv('tg'), hb = lv('hb');
  if ((glu !== null && glu >= 126) || (a1c !== null && a1c >= 6.5)) {
    if (!has(dx, /diabet|E1[0-4]/i)) worker.push(`Azúcar alta en sangre (${glu !== null ? `glucemia ${glu}` : ''}${a1c !== null ? ` HbA1c ${a1c}` : ''}): consultar a su médico para descartar diabetes.`);
    why.push('glucemia alta');
  } else if (glu !== null && glu >= 100) worker.push(`Glucemia ${glu} mg/dL (prediabetes): cuidar la alimentación y repetir el análisis en 6 meses.`);
  if ((ldl !== null && ldl >= 160) || (tg !== null && tg >= 200)) worker.push('Colesterol o triglicéridos altos: dieta baja en grasas y azúcares, actividad física y control médico.');
  if (hb !== null && hb < (i.patient.gender === 'F' ? 12 : 13)) { why.push(`hemoglobina ${hb}`); worker.push('Anemia: consultar a su médico para estudiarla y tratarla.'); }
  const ecg = judgeStudy(i.studies.ecgResultado || '');
  if (ecg === true) { why.push('ECG alterado'); up(2); worker.push('Electrocardiograma con alteraciones: evaluación con cardiología.'); missing.push('evaluación de cardiología'); }
  const rx = judgeStudy(i.studies.rxTorax || '');
  if (rx === true) { why.push('imagen alterada'); worker.push('Estudio de imágenes con hallazgos: control con su médico.'); }
  if (!clean(i.studies.hemograma) && !clean(i.studies.quimica)) missing.push('laboratorio de rutina');

  // ----- Riesgos del puesto: recomendaciones generales -----
  if (r.fisicos) employer.push('Proveer y exigir protección personal para ruido, vibración o calor; audiometría anual.');
  if (r.quimicos) employer.push('Proveer protección respiratoria y de piel; control anual de función hepática y renal.');
  if (r.biologicos) { employer.push('Asegurar vacunación (hepatitis B, tétanos, influenza) y elementos de bioseguridad.'); worker.push('Completar las vacunas: hepatitis B, tétanos e influenza.'); }
  if (r.ergonomicos) employer.push('Capacitar en levantamiento de cargas y permitir pausas activas.');
  if (r.psicosociales) employer.push('Evitar turnos rotativos seguidos y respetar el descanso entre turnos.');

  if (unasked) missing.unshift('tareas del puesto (altura, vehículos, máquinas, trabajo nocturno)');
  if (reasons.length) worker.push(`Motivo de sus restricciones: ${[...new Set(reasons)].join(', ')}.`);
  if (level === 2) employer.unshift('Reevaluar la aptitud en la fecha indicada.');
  if (!employer.length && level === 0 && !unasked) employer.push('Sin restricciones para el puesto. Control médico laboral anual.');
  if (!worker.length) worker.push('Mantener hábitos saludables y realizar su control médico anual.');
  const aptitude: AptitudeHint['aptitude'] = level === 2 ? 'PENDIENTE DE REEVALUACIÓN' : unasked ? '' : level === 1 ? 'APTO CON RESTRICCIONES' : 'APTO';
  if (!why.length) why.push('examen y estudios sin hallazgos que limiten el puesto');
  return { aptitude, why, restrictions: [...new Set(restrictions)], employer: [...new Set(employer)], worker: [...new Set(worker)], missing: [...new Set(missing)] };
}

/** Une texto sugerido con lo ya escrito, sin repetir frases. */
export function appendLines(current: string, lines: string[]): string {
  const have = normTxt(current);
  const add = lines.filter(l => !have.includes(normTxt(l)));
  if (!add.length) return current;
  return [clean(current), ...add.map(l => `• ${l}`)].filter(Boolean).join('\n');
}
