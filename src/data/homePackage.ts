import type { ConsultationRecord, Patient, StructuredAntecedent } from '../types/clinical';
import { patientAgeYears } from '../types/clinical';
import type { Admission } from '../types/hospital';
import { tr } from '../i18n';
import { dmyToIso, isoToDisplay, todayStr } from '../utils/format';
import { applyListEdit, dxKey, dxNameOnly, findCie, isStandingAntecedent } from '../utils/episodes';
import { finalDiagnoses, nextControl, parseDxText, takingNow } from '../utils/problems';
import { drugHow, drugName, sameDrug } from '../utils/drugName';
import { doseHours, planGoalsDate, planGoalsText } from './homePlan';
import { ALL_DEFS, collectVitalColumns, fmt, hasTarget, refText, shortDate } from './labs';
import { antStatus } from './problemStatus';
import { isMetabolicPatient, metabolicGoalRows, weightGoal } from './metabolicGoals';
import { gestationalDays, latestPregnancy } from './specialtyForms';

/**
 * Paquete para llevar a casa: un solo PDF informativo con lo que el médico elige.
 * Todo sale de lo escrito en la ficha; lo que falta queda en blanco y se le avisa al médico, no se completa solo.
 * Receta, indicación formal, certificados y consentimientos siguen siendo documentos aparte.
 */

// ---------------------------------------------------------------
// VALORES POR DEFECTO (fáciles de cambiar)
// ---------------------------------------------------------------
export type SectionId = 'resumen' | 'antecedentes' | 'indicaciones' | 'metas' | 'remedios' | 'procedimientos' | 'proxima' | 'contacto';
/** Casillas en el orden en que salen impresas. `on`: viene marcada. */
export const PACKAGE_SECTIONS: { id: SectionId; label: string; on: boolean }[] = [
  { id: 'resumen', label: 'Resumen de la consulta', on: true },
  { id: 'antecedentes', label: 'Antecedentes relevantes', on: true },
  { id: 'remedios', label: 'Medicamentos vigentes', on: true },
  { id: 'indicaciones', label: 'Indicación higiénico-dietética', on: true },
  { id: 'metas', label: 'Metas del paciente', on: true },
  { id: 'procedimientos', label: 'Procedimientos realizados y cuidados', on: true },
  { id: 'proxima', label: 'Próxima consulta', on: true },
  { id: 'contacto', label: 'Datos de contacto del consultorio', on: true },
];
export const PACKAGE_DEFAULTS = {
  showDxNames: false,   // diagnósticos: solo el código CIE-10
  showDose: false,      // remedios: solo nombre y horario
  logRows: 14,          // renglones en blanco de la hoja de controles
  surgeryDays: 30,      // cirugías de los últimos días que se proponen en «Procedimientos»
};

export type ControlId = 'presion' | 'glicemia' | 'peso' | 'cintura' | 'pulso' | 'sintomas' | 'otro';
interface ControlDef {
  id: ControlId;
  label: string;
  /** Título de la columna para anotar (la lectura por foto de «Mi control en casa» reconoce los cuatro primeros). */
  column: string;
  keys: string[];
  unit: string;
  /** Viene marcada si tiene uno de estos diagnósticos; `name` se usa solo cuando el diagnóstico no tiene código. */
  when?: { code: RegExp; name: RegExp };
  note: string;
  /** Meta general que ya usan las hojas de presión y azúcar en casa. Solo adultos sin embarazo. */
  goal?: string;
}
export const CONTROLS: ControlDef[] = [
  { id: 'presion', label: 'Presión arterial', column: 'Presión (máx/mín)', keys: ['pas', 'pad'], unit: 'mmHg', when: { code: /^I1[0-35]/, name: /^hipertensi[oó]n( arterial)?\b(?!.*(ocular|pulmonar|portal|intracran))|\bhta\b/i }, goal: 'menos de 135/85 en casa',
    note: 'Sentado, después de 5 minutos de descanso, con el brazo apoyado. Ir a la guardia si está en 180/110 o más con dolor de pecho, falta de aire, dolor de cabeza fuerte, visión borrosa, confusión o debilidad de un lado.' },
  { id: 'glicemia', label: 'Glicemia (azúcar)', column: 'Azúcar', keys: ['capglu'], unit: 'mg/dL', when: { code: /^E1[0-4]/, name: /^(diabetes(?! ins[ií]pida)|dm\b)/i }, goal: '80 a 130 en ayunas y antes de comer; menos de 180 a las 2 horas de comer',
    note: 'Anote si fue en ayunas o después de comer. Llamar a su médico o ir a la guardia si tiene menos de 70 que no mejora, o más de 300 dos veces seguidas.' },
  { id: 'peso', label: 'Peso', column: 'Peso (kg)', keys: ['weight'], unit: 'kg', when: { code: /^(E66|I50)/, name: /^obesidad|^insuficiencia card[ií]aca|\bicc\b/i }, note: 'Siempre a la misma hora, con poca ropa y en la misma balanza.' },
  { id: 'cintura', label: 'Circunferencia abdominal', column: 'Cintura (cm)', keys: ['waist'], unit: 'cm', note: 'De pie, con la cinta a la altura del ombligo y sin apretar.' },
  { id: 'pulso', label: 'Frecuencia cardíaca', column: 'Pulso', keys: ['pulse'], unit: 'lpm', note: 'En reposo, después de 5 minutos sentado.' },
  { id: 'sintomas', label: 'Síntomas', column: 'Síntomas', keys: [], unit: '', note: 'Anote qué sintió, a qué hora y cuánto duró.' },
  { id: 'otro', label: 'Otro control', column: 'Otro', keys: [], unit: '', note: '' },
];

// ---------------------------------------------------------------
export type PackageVisit = Partial<Omit<ConsultationRecord, 'id'>> & { id?: number | string | null; antecedentsBase?: StructuredAntecedent[] };

export interface PackDx { code: string; name: string; key: string }
export interface PackMed { name: string; when: string; dose: string; on: boolean; /** No está en la última receta: hay que preguntar si lo sigue tomando. */ ask?: string }
export interface PackControl { id: ControlId; on: boolean; label: string; last: string; lastDate: string; goal: string; note: string }
export interface PackageData {
  /** Ficha con la consulta abierta incluida, aunque no esté guardada. */
  patient: Patient;
  visit: PackageVisit | null;
  visitDx: PackDx[];
  antecedents: PackDx[];
  /** Problemas que el médico todavía no confirmó: no se imprimen. */
  toConfirm: string[];
  /** Antecedentes escritos a mano, sin código: no se imprimen. */
  freeText: string;
  stays: { id: string; text: string; dx: PackDx[] }[];
  ended: { name: string; date: string }[];
  /** Pasó la fecha del próximo control y no volvió: no se imprime. */
  lateNext: string;
  adviceDate: string;
  /** Metas generales permitidas (adulto sin embarazo); si no, solo las que puso el médico. */
  generalGoals: boolean;
  /** Lleva la tabla de metas de obesidad / síndrome metabólico. */
  metabolic: boolean;
}
export interface PackageDraft {
  sections: Record<SectionId, boolean>;
  showDxNames: boolean;
  showDose: boolean;
  hidden: string[];
  stays: string[];
  summary: string;
  advice: string;
  procedures: string;
  next: string;
  meds: PackMed[];
  controls: PackControl[];
  logRows: number;
}

const s = (x: unknown) => String(x ?? '').trim();
const sameId = (a: unknown, b: unknown) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

/** ¿La consulta abierta ya tiene algo escrito? (abrirla no alcanza). */
const hasContent = (c: PackageVisit) => !!(s(c.motive) || c.diagnoses?.length || (c.medications || []).some(m => s(m.drug)) || s(c.goals) || s(c.nextVisit)
  || Object.values(c.vitals || {}).some(s) || (c.studyRequests || []).some(x => s(x.content)));

function withVisit(p: Patient, c?: PackageVisit | null): { patient: Patient; visit: PackageVisit | null } {
  const sorted = [...(p.history || [])].sort((a, b) => (dmyToIso(b.date) || '').localeCompare(dmyToIso(a.date) || '') || Number(b.id) - Number(a.id));
  if (!c || !hasContent(c)) return { patient: p, visit: sorted[0] || null };
  const open = { studyRequests: [], diagnoses: [], medications: [], goals: '', motive: '', date: todayStr(), ...c, id: c.id ?? 'consulta-abierta' } as unknown as ConsultationRecord;
  const ants = c.antecedentsBase && c.activeAntecedents ? applyListEdit(p.structuredAntecedents || [], c.antecedentsBase, c.activeAntecedents) : p.structuredAntecedents;
  return { patient: { ...p, structuredAntecedents: ants, history: [open, ...(p.history || []).filter(h => !sameId(h.id, c.id))] }, visit: open };
}

/** El código escrito, o el que ya figura en el texto. Nunca uno supuesto. */
const toDx = (code: string | undefined, name: string): PackDx => {
  const c = s(code) || findCie(name);
  const d = { code: c.toUpperCase(), name: dxNameOnly(s(name)) || s(name) };
  return { ...d, key: dxKey(d) };
};
const uniqDx = (l: PackDx[]) => l.filter((d, i) => d.name && l.findIndex(x => x.code === d.code && (d.code ? true : x.key === d.key)) === i);

function stayText(a: Admission): string {
  const at = s(a.sanatorium) ? ` ${tr('en')} ${s(a.sanatorium)}` : '';
  return a.discharge ? `${tr('Del')} ${a.date} ${tr('al')} ${a.discharge.date}${at}` : `${tr('Desde el')} ${a.date}${at} (${tr('internación en curso')})`;
}

/** Horario de un remedio: las horas si es una toma fija diaria; si no, lo que escribió el médico; si no hay nada, vacío. */
export function medSchedule(freq: string, text = ''): string {
  const f = s(freq) || drugHow(text).replace(/\s*\b(x|por|durante)\s*\d+\s*(d[ií]as?|semanas?|mes(es)?)\s*$/i, '');
  if (!f) return '';
  const hours = doseHours(f);
  if (hours.length) return hours.join(' · ');
  // De «1 comprimido por semana» queda la frecuencia: la cantidad va en la receta.
  return s(freq) || (/^(?:\d+(?:[.,/]\d+)?|[½¼¾]|una?|uma|medio|media)\s*(?!ve[cz])[\p{L}.]+\s+(.+)$/iu.exec(f)?.[1] ?? f);
}
const toMed = (m: { drug: string; dose?: string; freq?: string }, on: boolean, ask?: string): PackMed => ({ name: drugName(m.drug), when: medSchedule(m.freq || '', m.drug), dose: s(m.dose), on, ...(ask ? { ask } : {}) });

const isPregnant = (p: Patient) => {
  const preg = latestPregnancy((p.specForms || []).filter(r => !r.deleted));
  const g = preg ? gestationalDays(preg.values, new Date()) : null;
  return !!g && g.days >= 0 && g.days < 310;
};

function controlOf(p: Patient, d: ControlDef, dx: PackDx[], general: boolean, metabolic: boolean): PackControl {
  const cols = collectVitalColumns(p);
  const col = d.keys.length ? [...cols].reverse().find(c => d.keys.every(k => c.values[k] !== undefined)) : undefined;
  const t = p.targets?.values;
  const own = d.keys.filter(k => hasTarget(ALL_DEFS[k], t)).length > 0;
  let goal = '';
  if (own) goal = d.keys.map(k => (hasTarget(ALL_DEFS[k], t) ? refText(ALL_DEFS[k], p.gender, t) : d.id === 'presion' ? '—' : '')).join(' / ');
  else if (d.id === 'peso') { const w = weightGoal(p); goal = w && (!w.suggested || metabolic) ? `${fmt(w.goal, 1)} kg` : ''; }
  // La misma meta de presión que la tabla de metas que va en la hoja anterior.
  else if (metabolic && d.id === 'presion') goal = metabolicGoalRows(p).find(r => r.key === 'pas')?.goal || '';
  else if (general && d.goal) goal = d.goal;
  return {
    id: d.id, label: d.label,
    on: !!d.when && dx.some(x => (x.code ? d.when!.code.test(x.code) : d.when!.name.test(x.name))),
    last: col ? `${d.keys.map(k => fmt(col.values[k], ALL_DEFS[k].decimals)).join('/')} ${d.unit}`.trim() : '',
    lastDate: col ? shortDate(col.date) : '', goal,
    // Los avisos de alarma por valor son para adultos sin embarazo: en los demás los escribe el médico.
    note: general || !d.goal ? d.note : d.note.split('. ')[0] + '.',
  };
}

export function buildPackage(saved: Patient, consult?: PackageVisit | null): { data: PackageData; draft: PackageDraft } {
  const { patient: p, visit } = withVisit(saved, consult);
  const today = dmyToIso(todayStr()) || '';
  const ants = p.structuredAntecedents || [];
  const visitDx = uniqDx((visit?.diagnoses || []).map(d => toDx(d.code, d.name)));
  const antecedents = uniqDx(ants.filter(isStandingAntecedent).map(a => toDx(a.code, a.name)));
  const age = patientAgeYears(p);
  const generalGoals = age !== null && age >= 18 && !isPregnant(p);

  const metabolic = generalGoals && isMetabolicPatient(p);

  // Remedios: lo que toma ahora. Lo de la receta anterior que no se repitió se ofrece sin marcar.
  const now = takingNow(p);
  const before = takingNow({ ...p, history: (p.history || []).filter(h => h !== visit && !sameId(h.id, visit?.id)) });
  const meds = [
    ...now.meds.map(m => toMed(m, true)),
    ...before.meds.filter(m => !now.meds.some(x => sameDrug(x.drug, m.drug))).map(m => toMed(m, false, 'No está en la última receta. ¿Lo sigue tomando?')),
  ];

  const since = new Date(); since.setDate(since.getDate() - PACKAGE_DEFAULTS.surgeryDays);
  const sinceIso = dmyToIso(todayStr(since)) || '';
  const procedures = [
    ...(visit?.procedures || []).map(x => s(x.name)).filter(Boolean).map(x => `${x} (${visit!.date})`),
    ...(p.surgeries || []).filter(x => !x.deleted && s(x.procedure) && x.date <= today && x.date >= sinceIso).map(x => `${s(x.procedure)} (${isoToDisplay(x.date)})`),
  ].join('\n');

  const asked = [...new Set((visit?.studyRequests || []).filter(x => s(x.content)).map(x => tr(x.type)))];
  const summary = !visit ? '' : [
    `${tr('Consulta del')} ${visit.date}.`,
    s(visit.motive) ? `${tr('Motivo')}: ${s(visit.motive)}` : '',
    asked.length ? `${tr('Estudios que me pidieron')}: ${asked.join(', ')}` : '',
  ].filter(Boolean).join('\n');

  const nc = nextControl(p);
  const nv = s(visit?.nextVisit);
  const next = nv && nv >= today ? isoToDisplay(nv) : !nc || nc.late ? '' : nc.iso ? isoToDisplay(nc.iso) : `${nc.text}${nc.from ? ` (${tr('indicado el')} ${nc.from})` : ''}`;
  const date = planGoalsDate(p);

  return {
    data: {
      patient: p, visit, visitDx, antecedents, generalGoals, metabolic, freeText: s(p.antecedents),
      toConfirm: ants.filter(a => antStatus(a) === 'pendiente').map(a => a.name),
      stays: [...(p.admissions || [])].sort((a, b) => (dmyToIso(b.date) || '').localeCompare(dmyToIso(a.date) || ''))
        .map(a => ({ id: String(a.id), text: stayText(a), dx: uniqDx(finalDiagnoses(a).map(t => { const d = parseDxText(t); return toDx(d.code, d.name); })) })),
      ended: now.ended.map(e => ({ name: drugName(e.med.drug), date: e.date })),
      lateNext: !next && nc?.late && nc.iso ? isoToDisplay(nc.iso) : '',
      adviceDate: date === todayStr() ? '' : date,
    },
    draft: {
      sections: Object.fromEntries(PACKAGE_SECTIONS.map(x => [x.id, x.on])) as Record<SectionId, boolean>,
      showDxNames: PACKAGE_DEFAULTS.showDxNames, showDose: PACKAGE_DEFAULTS.showDose, logRows: PACKAGE_DEFAULTS.logRows,
      hidden: [], stays: [], summary, advice: planGoalsText(p), procedures, next, meds,
      controls: CONTROLS.map(d => controlOf(p, d, [...visitDx, ...antecedents], generalGoals, metabolic)),
    },
  };
}

/** Diagnósticos de cada parte, ya sin los ocultos ni los repetidos. Sin nombre a la vista, los que no tienen código no salen. */
export function printedDx(data: PackageData, d: PackageDraft) {
  const show = (l: PackDx[]) => l.filter(x => !d.hidden.includes(x.key) && (d.showDxNames || x.code));
  const inVisit = d.sections.resumen ? data.visitDx.map(x => x.key) : [];
  return {
    visit: d.sections.resumen ? show(data.visitDx) : [],
    antecedents: d.sections.antecedentes ? show(data.antecedents.filter(x => !inVisit.includes(x.key))) : [],
    stays: data.stays.filter(x => d.stays.includes(x.id)).map(x => ({ ...x, dx: show(x.dx) })),
  };
}
/** Todos los diagnósticos que puede mostrar el paquete tal como está armado (para las casillas de ocultar). */
export function dxChoices(data: PackageData, d: PackageDraft): { key: string; items: PackDx[] }[] {
  const all = uniqDx([...(d.sections.resumen ? data.visitDx : []), ...(d.sections.antecedentes ? data.antecedents : []), ...data.stays.filter(x => d.stays.includes(x.id)).flatMap(x => x.dx)]);
  return [...new Set(all.map(x => x.key))].map(key => ({ key, items: all.filter(x => x.key === key) }));
}
export const dxText = (x: PackDx, names: boolean) => (!names ? x.code : x.code ? `${x.code} - ${x.name}` : x.name);
