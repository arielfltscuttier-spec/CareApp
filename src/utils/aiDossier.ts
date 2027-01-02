import type { Patient, ConsultationRecord, VitalSigns, StructuredAntecedent, ClinicalDiagnosis, Medication, StudyRequest } from '../types/clinical';
import { EVOLUTION_SYSTEM_KEYS } from '../types/hospital';
import type { Admission, DayOrders, EvolutionSystems } from '../types/hospital';
import { ddi, dmyToIso } from './format';
import { dxKey, isStandingAntecedent, recurrences, treatmentDays } from './episodes';
import { finalDiagnoses, lastEvolution, medicationList, sourceText } from './problems';
import { antStatus } from '../data/problemStatus';
import type { ProblemStatus } from '../data/problemStatus';
import { PREOP_HISTORY_KEYS } from '../types/hospital';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, shortDate } from '../data/labs';
import { activePrograms, contextFor, followupsOf } from '../data/programs';

// Los textos que se arman acá se envían a la IA. NUNCA incluyen nombre, cédula ni teléfono del paciente.

const line = (label: string, v?: string | number | null) => (v !== undefined && v !== null && String(v).trim() ? `${label}: ${String(v).trim()}\n` : '');

export function antecedentsText(ants: StructuredAntecedent[], free?: string): string {
  const all = (ants || []).filter(a => a.name);
  const list = all.filter(isStandingAntecedent);
  const at = (s: ProblemStatus) => all.filter(a => antStatus(a) === s);
  const from = (a: StructuredAntecedent) => (sourceText(a) ? `; figura en: ${sourceText(a)}` : '');
  const named = (l: StructuredAntecedent[], when: (a: StructuredAntecedent) => string = () => '') => l.map(a => `${a.code ? `${a.code} ` : ''}${a.name}${[a.dxDate, when(a)].filter(Boolean).length ? ` (${[a.dxDate, when(a)].filter(Boolean).join('; ')})` : ''}`).join('; ');
  const groups: [string, string][] = [
    ['Por confirmar (NO son problemas activos todavía)', named(at('pendiente'), a => sourceText(a))],
    ['Resueltos', named(at('resuelto'), a => (a.resolvedDate ? `resuelto el ${a.resolvedDate}` : ''))],
    ['Episodios agudos (no son crónicos)', named(at('agudo'))],
    ['Datos laborales (no mezclar con enfermedades comunes)', named(at('laboral'))],
  ];
  const out = list.map(a => {
    const bits = [a.code ? `CIE-10 ${a.code}` : '', antStatus(a) === 'activo' ? 'activo' : 'antecedente importante', a.time ? `evolución ${a.time}` : '', a.dxDate ? `diagnosticado ${a.dxDate}` : '',
      a.treatment ? `en tratamiento${a.medication ? ': ' + a.medication : ''}${a.adherence ? ` (cumplimiento ${a.adherence.toLowerCase()})` : ''}` : ''].filter(Boolean);
    return `- ${a.name} (${bits.join('; ')}${from(a)})`;
  }).join('\n') + groups.filter(([, t]) => t).map(([l, t]) => `\n${l}: ${t}`).join('');
  return (out.trim() || '- Sin antecedentes estructurados') + (free && free.trim() ? `\nOtros antecedentes (texto libre): ${free.trim()}` : '');
}

function vitalsText(v: Partial<VitalSigns> | undefined): string {
  if (!v) return '';
  const bp = v.bp_systolic || v.bp_diastolic ? `${v.bp_systolic || '--'}/${v.bp_diastolic || '--'} mmHg` : '';
  const parts = [bp && `PA ${bp}`, v.pulse && `FC ${v.pulse} lpm`, v.respRate && `FR ${v.respRate} rpm`, v.temp && `Temp ${v.temp} °C`, v.satO2 && `SatO2 ${v.satO2} %`,
    v.glycemia && `Glucemia ${v.glycemia} mg/dL`, v.weight && `Peso ${v.weight} kg`, v.height && `Talla ${v.height} cm`, v.abdCircumference && `Circ. abdominal ${v.abdCircumference} cm`].filter(Boolean);
  return parts.join(' | ');
}
const dxText = (d: ClinicalDiagnosis[]) => d.map(x => `${x.code ? x.code + ' - ' : ''}${x.name}`).join('; ');
const medsText = (m: Medication[]) => m.filter(x => x.drug.trim()).map(x => `${x.drug} ${x.conc} (${x.presentation}) ${x.dose} ${x.freq}${x.duration ? ' x ' + x.duration : ''}`.replace(/\s+/g, ' ').trim()).join('; ');
const studiesText = (s: StudyRequest[]) => (s || []).filter(x => x.content?.trim()).map(x => `${x.type}: ${x.content}`).join(' | ');

interface DraftLike {
  id: number | string | null; date: string; motive: string; hpi: string; physicalExam: string; vitals: VitalSigns;
  diagnoses: ClinicalDiagnosis[]; medications: Medication[]; studyRequests: StudyRequest[]; studyResults: StudyRequest[];
  goals: string; activeAntecedents: StructuredAntecedent[];
}

/** Todo lo cargado en la consulta actual + el resumen de las consultas anteriores. */
export function buildConsultDossier(patient: Patient, d: DraftLike): string {
  let t = '';
  t += `== CONSULTA ACTUAL (${d.date}) ==\n`;
  t += line('Motivo de consulta', d.motive);
  t += line('Enfermedad actual', d.hpi);
  t += line('Signos vitales', vitalsText(d.vitals));
  t += line('Examen físico', d.physicalExam);
  t += line('Diagnósticos ya cargados hoy', dxText(d.diagnoses));
  const dxName = new Map([...d.diagnoses, ...d.activeAntecedents].map(x => [dxKey({ code: x.code, name: x.name }), x.name]));
  t += line('Medicación ya recetada hoy', d.medications.filter(x => x.drug.trim()).map(x => medsText([x]) + ((x.forDx || []).length ? ` [para: ${(x.forDx || []).map(k => dxName.get(k) || k).join(', ')}]` : '')).join('; '));
  t += line('Estudios ya solicitados hoy', studiesText(d.studyRequests));
  t += line('Resultados de estudios cargados', studiesText(d.studyResults));
  t += line('Indicaciones ya escritas', d.goals);
  t += `\n== ALERGIAS ==\n${patient.allergies?.trim() || 'No refiere / no registradas'}\n`;
  t += `\n== ANTECEDENTES ACTIVOS ==\n${antecedentsText(d.activeAntecedents, patient.antecedents)}\n`;
  t += encountersText(patient);
  t += evolutionText(patient);
  const recs = recurrences(patient.history || [], d.diagnoses, d.date, d.id);
  if (recs.length) {
    t += '\n== RECURRENCIAS (mismo diagnóstico en los últimos 12 meses) ==\n';
    recs.forEach(r => { t += `- ${r.name}: ${r.total}ª vez; episodios previos: ${r.previous.map(e => `${e.date}${e.days ? ` (tratamiento ${e.days} días)` : ''}`).join(', ')}\n`; });
  }
  const prev = (patient.history || []).filter(h => h.id !== d.id).slice(0, 6);
  if (prev.length) {
    t += '\n== CONSULTAS ANTERIORES (de la más reciente a la más antigua) ==\n';
    prev.forEach((h: ConsultationRecord) => {
      t += `[${h.date}] Motivo: ${h.motive || '—'}`;
      if (h.hpi) t += ` | Enfermedad actual: ${h.hpi.slice(0, 400)}`;
      const vt = vitalsText(h.vitals); if (vt) t += ` | Signos vitales: ${vt}`;
      if (h.physicalExam) t += ` | Examen: ${h.physicalExam.slice(0, 300)}`;
      if (h.diagnoses?.length) t += ` | Diagnósticos: ${dxText(h.diagnoses)}`;
      const ms = medsText(h.medications || []); if (ms) t += ` | Tratamiento${treatmentDays(h.medications) ? ` (${treatmentDays(h.medications)} días)` : ''}: ${ms}`;
      const ss = studiesText(h.studyRequests || []); if (ss) t += ` | Estudios solicitados: ${ss}`;
      const rs = studiesText(h.studyResults || []); if (rs) t += ` | Resultados: ${rs}`;
      if (h.goals) t += ` | Indicaciones: ${h.goals.slice(0, 200)}`;
      t += '\n';
    });
  }
  return t;
}

const sysText = (s?: Partial<EvolutionSystems>) => (s ? EVOLUTION_SYSTEM_KEYS.filter(([k]) => (s[k] || '').trim()).map(([k, l]) => `${l}: ${s[k]}`).join(' | ') : '');
const ordersText = (o?: DayOrders) => {
  if (!o) return '';
  const m = (o.meds || []).filter(x => x.drug.trim()).map(x => `${x.drug} ${x.dose} ${x.route} ${x.freq}${x.dilution ? ` (dilución: ${x.dilution}${x.rate ? ', ' + x.rate : ''})` : ''}`.replace(/\s+/g, ' ').trim()).join('; ');
  const h = (o.hydration || []).filter(x => x.solution.trim()).map(x => `${x.solution} ${x.volume} ${x.rate}`.replace(/\s+/g, ' ').trim()).join('; ');
  const g = (o.general || []).filter(Boolean).join('; ');
  return [m && `Medicación: ${m}`, h && `Hidratación: ${h}`, g && `Medidas generales: ${g}`].filter(Boolean).join(' || ');
};

/** TODA la internación: ingreso, evoluciones día por día (signos, examen, laboratorio, imágenes), indicaciones, diagnósticos y antecedentes. */
export function buildAdmissionDossier(patient: Patient, a: Admission): string {
  let t = '';
  t += `== INTERNACIÓN: ingreso ${a.date} ${a.time || ''} ==\n`;
  t += line('Motivo de internación', a.reason);
  t += line('Diagnósticos de ingreso', (a.diagnoses || []).join('; '));
  t += `\n== ALERGIAS ==\n${patient.allergies?.trim() || 'No refiere / no registradas'}\n`;
  const en = a.entry;
  t += `\n== ANTECEDENTES ==\n${antecedentsText(patient.structuredAntecedents || [], en?.pathOther || patient.antecedents)}\n`;
  t += evolutionText(patient);
  if (en) {
    t += '\n== HISTORIA CLÍNICA DE INGRESO (día 0) ==\n';
    t += line('Estado al ingreso', en.state);
    t += line('Motivo', en.motive);
    t += line('Enfermedad actual', en.hpi);
    t += line('Antecedentes de la enfermedad actual', en.antecedents);
    const v = en.vitals;
    t += line('Signos vitales', [v.pa && `PA ${v.pa}`, v.pulse && `FC ${v.pulse}`, v.fr && `FR ${v.fr}`, v.temp && `Temp ${v.temp}`, v.so2 && `SatO2 ${v.so2}`, v.hgt && `HGT ${v.hgt}`, v.weight && `Peso ${v.weight} kg`].filter(Boolean).join(' | '));
    t += line('Estado general / cabeza y cuello', en.exam);
    t += line('Examen por aparatos', sysText(en.systems));
    t += line('Diagnósticos', (en.diagnoses || []).join('; '));
    t += line('Laboratorio', en.labs);
    t += line('Imágenes', en.imaging);
    t += line('Interconsultas', en.consults);
    t += line('Estudios solicitados', en.pendingStudies);
    t += line('Plan', en.plan);
  }
  if (a.entryOrders) t += line('Indicaciones del día de ingreso', ordersText(a.entryOrders));
  const evs = [...(a.evolutions || [])].sort((x, y) => (ddi(a.date, x.date) ?? 0) - (ddi(a.date, y.date) ?? 0));
  evs.forEach(e => {
    t += `\n== EVOLUCIÓN ${e.date} ${e.time || ''} (día de internación ${ddi(a.date, e.date) ?? '?'}) ==\n`;
    t += line('Días de enfermedad', e.dde);
    t += line('Diagnósticos de sala (de más a menos grave)', (e.diagnoses || []).join('; '));
    const v = e.vitals;
    t += line('Signos vitales', [v.pa && `PA ${v.pa}`, v.pulse && `FC ${v.pulse}`, v.fr && `FR ${v.fr}`, v.so2 && `SatO2 ${v.so2}`, v.o2req && `O2 ${v.o2req}`, v.temp && `Temp ${v.temp}`, v.hgt && `HGT ${v.hgt}`, v.diuresis && `Diuresis ${v.diuresis}`, v.catarsis && `Catarsis ${v.catarsis}`].filter(Boolean).join(' | '));
    t += line('Examen por aparatos', sysText(e.systems));
    t += line('Evolución', e.evolution);
    t += line('Laboratorio', e.labs);
    t += line('Imágenes', e.imaging);
    t += line('Corticoides', e.corticoids);
    t += line('Antibióticos', e.antibiotics);
    t += line('Inmunizaciones', e.immunization);
    t += line('Plan', e.plan);
    t += line('Indicaciones del día', ordersText(e.orders));
  });
  return t;
}

/** Laboratorio y signos con fecha, metas propias y seguimientos por enfermedad (lo que ve el médico en la ficha). */
export function evolutionText(p: Patient): string {
  let t = '';
  const fmtCols = (cols: ReturnType<typeof collectLabColumns>, title: string) => {
    if (!cols.length) return;
    const last = cols.slice(-4);
    const keys = [...new Set(last.flatMap(c => Object.keys(c.values)))].filter(k => ALL_DEFS[k]);
    if (!keys.length) return;
    t += `\n== ${title} (últimas ${last.length} fechas) ==\n`;
    for (const k of keys) {
      const vals = last.filter(c => c.values[k] !== undefined).map(c => `${shortDate(c.date)}: ${c.values[k]}`);
      if (vals.length) t += `- ${ALL_DEFS[k].label}${ALL_DEFS[k].unit ? ` (${ALL_DEFS[k].unit})` : ''}: ${vals.join(' · ')}\n`;
    }
  };
  fmtCols(collectVitalColumns(p), 'SIGNOS VITALES Y MEDIDAS POR FECHA');
  fmtCols(collectLabColumns(p), 'LABORATORIO POR FECHA DE TOMA');
  const tg = p.targets?.values || {};
  const goals = Object.entries(tg).filter(([k, v]) => ALL_DEFS[k] && (v.low !== undefined || v.high !== undefined)).map(([k, v]) => `${ALL_DEFS[k].label} ${v.label || [v.low !== undefined ? `≥ ${v.low}` : '', v.high !== undefined ? `≤ ${v.high}` : ''].filter(Boolean).join(' y ')}`);
  if (goals.length) t += `\n== METAS QUE FIJÓ EL MÉDICO ==\n${goals.join('; ')}\n`;
  const progs = activePrograms(p);
  for (const { def } of progs) {
    const last = followupsOf(p, def.key).at(-1);
    if (!last) continue;
    const comp = def.compute ? def.compute(last.values, contextFor(p, last.date)) : [];
    const vals = def.fields.map(f => { const v = last.values[f.key]; const s = Array.isArray(v) ? v.join(', ') : v; return s ? `${f.label}: ${s}` : ''; }).filter(Boolean);
    t += `\n== SEGUIMIENTO ${def.title.toUpperCase()} (último control ${shortDate(last.date)}) ==\n`;
    if (comp.length) t += comp.map(c => `${c.label}: ${c.value}${c.note ? ` (${c.note})` : ''}`).join('; ') + '\n';
    if (vals.length) t += vals.join('; ') + '\n';
  }
  return t;
}

/** Instrucciones para pegar el caso en otra IA (Gemini, ChatGPT…): respuesta corta y concreta, no un libro. */
export const EXTERNAL_ASK = `

INSTRUCCIONES PARA LA RESPUESTA (soy médico; no me expliques las enfermedades):
- Máximo 200 palabras, en viñetas, sin introducción ni conclusión.
- 1) Impresión: 1 línea.
- 2) Diagnósticos: el más probable y hasta 3 diferenciales, con CIE-10 y una razón de no más de 10 palabras cada uno.
- 3) Estudios que cambian la conducta (solo esos).
- 4) Conducta: medicamentos genéricos disponibles en Paraguay con dosis, frecuencia y duración; ajustes por edad, función renal e interacciones con lo que ya toma.
- 5) Banderas rojas para derivar o internar.
- Si falta un dato clave para decidir, dime cuál en una línea.`;

const newest = <T extends { date: string }>(l: T[] | undefined, n: number): T[] => [...(l || [])].sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date))).slice(0, n);

/** Medicación separada: habitual, recetas vigentes, temporal, internación actual y recetas que ya terminaron. */
function medicationText(p: Patient): string {
  const all = medicationList(p);
  const row = (k: string, l: string) => { const m = all.filter(x => x.kind === k); return m.length ? `${l}: ${m.map(x => `${x.text}${x.date ? ` (${x.from} ${x.date})` : ''}`).join('; ')}\n` : ''; };
  const t = row('habitual', 'Habitual') + row('vigente', 'Receta vigente') + row('temporal', 'Tratamiento temporal') + row('internacion', 'Recibe internado') + row('anterior', 'Recetas anteriores (no se sabe si sigue)');
  return t ? `\n== MEDICACIÓN ==\n${t}` : '';
}

/** Internaciones, preoperatorio y evaluación laboral (sin nombre de empresa ni de sanatorio). */
function encountersText(p: Patient): string {
  let t = '';
  const adm = newest(p.admissions, 3);
  const act = (p.admissions || []).find(a => a.status === 'active');
  if (act && !adm.includes(act)) adm.unshift(act);
  if (adm.length) t += '\n== INTERNACIONES ==\n';
  for (const a of adm) {
    t += `- Ingreso ${a.date}${a.status === 'active' ? ' (INTERNADO AHORA)' : a.discharge ? ` (alta ${a.discharge.date}${a.discharge.condition ? `, ${a.discharge.condition.toLowerCase()}` : ''})` : ''}. Motivo: ${a.reason || a.entry?.motive || 'sin cargar'}. Diagnósticos: ${finalDiagnoses(a).join('; ') || 'sin cargar'}\n`;
    const e = lastEvolution(a);
    if (a.status === 'active' && e?.evolution?.trim()) t += `  Última evolución ${e.date}: ${e.evolution.trim().slice(0, 500)}\n`;
    if (a.status !== 'active' && a.discharge?.summary?.trim()) t += `  Epicrisis: ${a.discharge.summary.trim().slice(0, 500)}\n`;
  }
  for (const u of newest(p.urgencies, 2)) t += `- Urgencia ${u.date}: ${u.diagnosis || u.motive || 'sin diagnóstico'}\n`;
  const pre = newest(p.preopEvaluations, 1)[0];
  if (pre) {
    const yes = PREOP_HISTORY_KEYS.filter(([k]) => pre.history?.[k]?.yes === true).map(([k, l]) => `${l}${pre.history[k].obs ? `: ${pre.history[k].obs}` : ''}`);
    t += `\n== PREOPERATORIO ${pre.date} ==\n` + line('Diagnóstico', pre.diagnosis) + line('Cirugía propuesta', pre.procedure) + line('Respondió sí', yes.join('; '))
      + line('Riesgo', [pre.asa && `ASA ${pre.asa}${pre.asaE ? ' E' : ''}`, pre.rcri && `Lee ${pre.rcri}`, pre.surgicalRisk && `quirúrgico ${pre.surgicalRisk}`].filter(Boolean).join(', '))
      + line('Remedios marcados para revisar antes de operar (no es la medicación habitual)', (pre.meds || []).join('; ')) + line('Recomendaciones', pre.recommendations?.slice(0, 400));
  }
  const occ = newest(p.occupationalHistory, 1)[0];
  if (occ) {
    const o = occ.antecedents;
    t += `\n== EVALUACIÓN LABORAL ${occ.date}${occ.status === 'draft' ? ' (borrador)' : ''} ==\n` + line('Puesto', occ.jobPosition) + line('Dictamen', occ.aptitude) + line('Restricciones', occ.restrictionsDetail)
      + line('Patologías de base declaradas', (o?.basePathologies || []).join('; ')) + line('Medicación declarada', o?.regularMedication) + line('Cirugías y traumatismos declarados', o?.surgicalTrauma)
      + line('Accidentes de trabajo declarados', o?.declaredWorkAccidents) + line('Enfermedades del trabajo declaradas', o?.declaredOccupationalDiseases) + line('Hallazgos', occ.physicalExam?.hallazgosPatologicos);
  }
  return t;
}

/** Ficha completa resumida para «Resumen del paciente» (sin nombre, C.I. ni teléfono). */
export function buildPatientDossier(p: Patient): string {
  let t = '';
  t += line('Sexo', p.gender === 'M' ? 'masculino' : p.gender === 'F' ? 'femenino' : '');
  t += line('Alergias', p.allergies);
  t += `\n== ANTECEDENTES ==\n${antecedentsText(p.structuredAntecedents || [], p.antecedents)}\n`;
  const hist = (p.history || []).slice(0, 5);
  if (hist.length) {
    t += `\n== ÚLTIMAS CONSULTAS ==\n`;
    for (const h of hist) {
      t += `- ${h.date}: ${h.motive || 'control'}${h.diagnoses?.length ? ` | Dx: ${dxText(h.diagnoses)}` : ''}${h.medications?.length ? ` | Receta: ${medsText(h.medications)}` : ''}${h.studyRequests?.length ? ` | Pidió: ${studiesText(h.studyRequests)}` : ''}\n`;
    }
  }
  t += medicationText(p) + encountersText(p);
  t += evolutionText(p);
  return t.slice(0, 12000);
}
