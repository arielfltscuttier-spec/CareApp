import type { Attachment, Patient } from '../types/clinical';
import type { Admission, AdmissionEntry, DayOrders, DischargeInfo, Evolution } from '../types/hospital';
import { EVOLUTION_SYSTEM_KEYS, emptyEntry, emptyOrders } from '../types/hospital';
import { labSummary } from '../data/labs';
import type { LabResult } from '../data/labs';
import { admissionAfterEvolution, admissionDateLocked, evolutionDateProblem } from '../components/InpatientEditors';
import { newId } from '../components/HospitalShared';
import { acceptDoubt, hasDoubt, joinList } from '../services/inpatientReader';
import type { InpatientReading, ReadDischarge, ReadLab } from '../services/inpatientReader';
import { antsFromRows, applyListEdit, applyTextEdit, mergeAntecedents, rowFromAnt } from './episodes';
import { previousTo, reconcile } from './problems';
import { dmyToIso, parseDmy, timeStr, todayStr } from './format';

/**
 * Hojas leídas de una internación, listas para revisar, y cómo pasan a la ficha.
 * Regla: lo que ya estaba escrito no se cambia salvo que el médico elija «Cambiar» o «Sumar».
 */
export type Mode = 'keep' | 'use' | 'add';
export type SheetKind = 'admission' | 'entry' | 'day' | 'lab' | 'discharge';
/** `key` es la ruta dentro de la hoja (ej. «vitals.pa»). Las listas se editan un renglón por elemento. */
export interface SheetField { key: string; label: string; value: string; list?: boolean; long?: boolean; options?: readonly string[]; mode?: Mode }
export interface HistoryRow { id: string; condition: string; treatment: string; since: string }
export interface Sheet {
  id: string;
  kind: SheetKind;
  date: string;
  time: string;
  include: boolean;
  reviewed: boolean;
  pages: number[];
  fields: SheetField[];
  orders?: DayOrders;
  ordersMode?: Mode;
  history?: HistoryRow[];
  lab?: ReadLab;
  meds?: ReadDischarge['medications'];
  medsMode?: Mode;
}

const VITAL_LABELS: Record<string, string> = {
  pa: 'Presión arterial', pulse: 'Pulso', fr: 'Frecuencia respiratoria', temp: 'Temperatura', so2: 'SatO₂', o2req: 'Requerimiento de O₂', hgt: 'HGT', weight: 'Peso (kg)', diuresis: 'Diuresis', catarsis: 'Catarsis',
};
const SYS_LABEL = Object.fromEntries(EVOLUTION_SYSTEM_KEYS) as Record<string, string>;
export const DISCHARGE_CONDITIONS = ['Mejoría', 'Curación', 'Alta a pedido', 'Traslado', 'Fallecimiento'] as const;

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
const lines = (t: string) => t.split('\n').map(x => x.trim()).filter(Boolean);

type Def = [key: string, label: string, kind?: 'long' | 'list'];
const ADMISSION_DEFS: Def[] = [
  ['date', 'Fecha de ingreso'], ['time', 'Hora'], ['sanatorium', 'Sanatorio / hospital'], ['room', 'Habitación / sala / cama'], ['insurance', 'Seguro'], ['registry', 'N° de registro'],
  ['familyContact', 'Familiar responsable'], ['reason', 'Motivo de internación', 'long'], ['diagnoses', 'Diagnósticos de ingreso', 'list'],
];
const vitals = (keys: string[]): Def[] => keys.map(k => [`vitals.${k}`, VITAL_LABELS[k]]);
const SYSTEM_DEFS: Def[] = EVOLUTION_SYSTEM_KEYS.map(([k]) => [`systems.${k}`, SYS_LABEL[k], 'long']);
const ENTRY_DEFS: Def[] = [
  ['motive', 'Motivo de consulta', 'long'], ['hpi', 'Enfermedad actual', 'long'], ['antecedents', 'Antecedentes de la enfermedad actual', 'long'],
  ['pathOther', 'Otros antecedentes', 'long'], ['allergies', 'Alergias'], ['state', 'Estado'],
  ...vitals(['pa', 'pulse', 'fr', 'temp', 'so2', 'hgt', 'weight']), ['exam', 'Estado general / cabeza y cuello', 'long'], ...SYSTEM_DEFS,
  ['diagnoses', 'Diagnósticos', 'list'], ['imaging', 'Imágenes', 'long'], ['consults', 'Interconsultas', 'long'], ['pendingStudies', 'Estudios solicitados', 'long'], ['plan', 'Plan', 'long'],
];
const DAY_DEFS: Def[] = [
  ['evolution', 'Evolución', 'long'], ['dde', 'Días de enfermedad'], ['diagnoses', 'Diagnósticos de sala', 'list'], ['antibiotics', 'Antibióticos'], ['corticoids', 'Corticoides'],
  ...vitals(['pa', 'pulse', 'fr', 'temp', 'so2', 'o2req', 'hgt', 'diuresis', 'catarsis']), ...SYSTEM_DEFS, ['imaging', 'Imágenes', 'long'], ['plan', 'Plan', 'long'],
];
const DISCHARGE_DEFS: Def[] = [
  ['condition', 'Condición al alta'], ['diagnoses', 'Diagnósticos de egreso', 'list'], ['summary', 'Epicrisis', 'long'], ['indications', 'Indicaciones de alta', 'long'], ['restDays', 'Días de reposo'], ['followUp', 'Control', 'long'],
];

const getPath = (o: any, path: string): unknown => path.split('.').reduce((x, k) => x?.[k], o);
const asText = (v: unknown): string => (Array.isArray(v) ? v.join('\n') : String(v ?? ''));
function setPath<T>(o: T, path: string, v: unknown): T {
  const [k, ...rest] = path.split('.');
  return { ...(o as any), [k]: rest.length ? setPath((o as any)?.[k] || {}, rest.join('.'), v) : v };
}
const fieldsFrom = (o: unknown, defs: Def[]): SheetField[] => defs
  .map(([key, label, kind]) => ({ key, label, value: asText(getPath(o, key)).trim(), ...(kind === 'list' ? { list: true } : {}), ...(kind === 'long' ? { long: true } : {}) }))
  .filter(f => f.value);

/**
 * Historia de ingreso con los antecedentes de la ficha (son una sola lista, la del paciente).
 * Muestra lo activo y lo importante; los episodios, lo resuelto y lo pendiente se ven y deciden en la ficha.
 */
export function entryFor(p: Patient | undefined, a: Admission): AdmissionEntry {
  const master = previousTo(p?.structuredAntecedents || [], a.id);
  const rows = master.map(x => rowFromAnt(x, newId()));
  if (a.entry) return { ...a.entry, pathHistory: p?.structuredAntecedents?.length ? rows : (a.entry.pathHistory || []) };
  return { ...emptyEntry(), motive: a.reason, pathHistory: rows, pathOther: p?.antecedents || '', diagnoses: [...a.diagnoses] };
}

/**
 * Guarda la historia de ingreso. `opened`: la hoja como estaba al abrirla, para aplicar solo lo que el médico cambió
 * y no borrar lo que entró a la ficha desde otra pantalla.
 */
export function saveEntryIn(p: Patient, admissionId: number | string, en: AdmissionEntry, opened: AdmissionEntry, extra: (a: Admission) => Partial<Admission> = () => ({})): Patient {
  const current = p.structuredAntecedents || [];
  const base = antsFromRows(opened.pathHistory || [], current);
  return reconcile({
    ...p,
    structuredAntecedents: applyListEdit(current, base, antsFromRows(en.pathHistory, current)),
    antecedents: applyTextEdit(p.antecedents, opened.pathOther, en.pathOther),
    admissions: (p.admissions || []).map(a => (a.id === admissionId ? {
      ...a, entry: en, reason: a.reason || en.motive, diagnoses: en.diagnoses.length ? en.diagnoses : a.diagnoses, editedAt: new Date().toISOString(), ...extra(a),
    } : a)),
  });
}

/** Registra el alta. Los diagnósticos finales llegan a los antecedentes con su estado: lo agudo y lo resuelto no queda como activo. */
export function dischargePatient(p: Patient, admissionId: number | string, d: DischargeInfo): Patient {
  return reconcile({
    ...p,
    admissions: (p.admissions || []).map(a => (a.id === admissionId ? { ...a, status: 'discharged' as const, discharge: d, editedAt: new Date().toISOString() } : a)),
  });
}

const evoKey = (e: Pick<Evolution, 'date' | 'time'>) => dmyToIso(e.date) + (e.time || '');
export const sortEvolutions = (l: Evolution[]) => [...l].sort((x, y) => evoKey(y).localeCompare(evoKey(x)));

// ---------------------------------------------------------------
// Lectura → hojas
// ---------------------------------------------------------------
export function sheetsFrom(r: InpatientReading, isNew: boolean): Sheet[] {
  const base = (kind: SheetKind, pages: number[], date = '', time = '') => ({ id: `h${newId()}`, kind, date, time, include: true, reviewed: false, pages });
  const out: Sheet[] = [];
  const adm = fieldsFrom(r.admission, ADMISSION_DEFS);
  // Una internación nueva siempre necesita su fecha: si no se leyó, la pone el médico.
  if (isNew && !adm.some(f => f.key === 'date')) adm.unshift({ key: 'date', label: 'Fecha de ingreso', value: '' });
  if (adm.length) out.push({ ...base('admission', r.entryPages), fields: adm });
  const entry = fieldsFrom(r.entry, ENTRY_DEFS);
  if (entry.length || r.entry.history.length) out.push({ ...base('entry', r.entryPages), fields: entry, history: r.entry.history.map(h => ({ id: `h${newId()}`, ...h })) });
  const days = [...r.days].sort((a, b) => evoKey(a).localeCompare(evoKey(b)));
  for (const d of days) {
    const fields = fieldsFrom(d, DAY_DEFS);
    const hasOrders = d.orders.meds.length + d.orders.hydration.length + d.orders.general.length > 0;
    if (fields.length || hasOrders) out.push({ ...base('day', d.pages, d.date, d.time), fields, ...(hasOrders ? { orders: d.orders } : {}) });
  }
  for (const l of [...r.labs].sort((a, b) => dmyToIso(a.date).localeCompare(dmyToIso(b.date)))) out.push({ ...base('lab', l.pages, l.date), fields: [], lab: l });
  if (r.discharge) {
    const d = r.discharge;
    const fields = fieldsFrom(d, DISCHARGE_DEFS);
    if (!fields.some(f => f.key === 'condition')) fields.unshift({ key: 'condition', label: 'Condición al alta', value: '' });
    out.push({ ...base('discharge', d.pages, d.date, d.time), fields: fields.map(f => (f.key === 'condition' ? { ...f, options: DISCHARGE_CONDITIONS } : f)), ...(d.medications.length ? { meds: d.medications } : {}) });
  }
  return out;
}

// ---------------------------------------------------------------
// Qué hay ya escrito
// ---------------------------------------------------------------
export interface Ctx { patient: Patient; admission: Admission; isNew: boolean; sheets: Sheet[] }

/** Fecha de ingreso como va a quedar con lo que el médico eligió. */
export function admissionDate(c: Ctx): string {
  const sh = c.sheets.find(x => x.kind === 'admission' && x.include);
  const f = sh?.fields.find(x => x.key === 'date');
  if (!f) return c.admission.date;
  return modeOf(c, sh!, f) === 'keep' ? c.admission.date : f.value;
}
/** Indicaciones del día de ingreso sin nota de evolución: van en el día 1, no en una evolución nueva. */
const isEntryOrders = (c: Ctx, sh: Sheet) => sh.kind === 'day' && !sh.fields.length && !!sh.date && sh.date === admissionDate(c);
const evoFor = (c: Ctx, sh: Sheet): Evolution | undefined => {
  const day = c.admission.evolutions.filter(e => e.date === sh.date);
  return day.find(e => e.time === sh.time) || (day.length === 1 && c.sheets.filter(x => x.kind === 'day' && x.include && x.date === sh.date && !isEntryOrders(c, x)).length === 1 ? day[0] : undefined);
};
/** Lo ya guardado que corresponde a esa hoja. */
function target(c: Ctx, sh: Sheet): any {
  const a = c.admission;
  if (sh.kind === 'admission') return c.isNew ? {} : a;
  if (sh.kind === 'entry') return { ...entryFor(c.patient, a), allergies: c.patient.allergies };
  if (sh.kind === 'day') return isEntryOrders(c, sh) ? { orders: a.entryOrders } : evoFor(c, sh) || {};
  if (sh.kind === 'discharge') return a.discharge || {};
  return {};
}
export const currentText = (c: Ctx, sh: Sheet, f: SheetField) => asText(getPath(target(c, sh), f.key)).trim();
export const dateFieldLocked = (c: Ctx, sh: Sheet, f: SheetField) => !c.isNew && sh.kind === 'admission' && (f.key === 'date' || f.key === 'time') && admissionDateLocked(c.admission);
/** Si ya hay algo escrito, por defecto se deja. */
export function modeOf(c: Ctx, sh: Sheet, f: SheetField): Mode {
  if (dateFieldLocked(c, sh, f)) return 'keep';
  return currentText(c, sh, f) ? f.mode || 'keep' : 'use';
}
export const alreadySame = (c: Ctx, sh: Sheet, f: SheetField) => { const cur = currentText(c, sh, f); return !!cur && same(cur, f.value); };
export const currentOrders = (c: Ctx, sh: Sheet): DayOrders | undefined => {
  const o: DayOrders | undefined = target(c, sh).orders;
  return o && (o.meds.length || o.hydration.length || o.general.length) ? o : undefined;
};
export const ordersMode = (c: Ctx, sh: Sheet): Mode => (currentOrders(c, sh) ? sh.ordersMode || 'keep' : 'use');
/** Indicaciones del día anterior (leídas o ya guardadas), para cuando la hoja dice «mismas indicaciones». */
export function previousOrders(c: Ctx, sh: Sheet): { date: string; orders: DayOrders } | undefined {
  const has = (o?: DayOrders) => !!o && (o.meds.length > 0 || o.hydration.length > 0 || o.general.length > 0);
  const all = [
    { date: admissionDate(c), time: '', orders: c.admission.entryOrders },
    ...c.admission.evolutions.map(e => ({ date: e.date, time: e.time, orders: e.orders })),
    ...c.sheets.filter(x => x.kind === 'day' && x.include && x.id !== sh.id).map(x => ({ date: x.date, time: x.time, orders: x.orders })),
  ].filter(x => has(x.orders) && x.date && evoKey(x) < evoKey(sh)).sort((x, y) => evoKey(x).localeCompare(evoKey(y)));
  const last = all.at(-1);
  return last && { date: last.date, orders: last.orders! };
}
export const currentMeds = (c: Ctx, sh: Sheet) => (sh.kind === 'discharge' ? (c.admission.discharge?.medications || []).filter(m => m.drug.trim()) : []);
export const medsMode = (c: Ctx, sh: Sheet): Mode => (currentMeds(c, sh).length ? sh.medsMode || 'keep' : 'use');
/** El mismo laboratorio (misma fecha y valores) ya está en la ficha. */
export function labAlreadySaved(p: Patient, l: ReadLab): boolean {
  const iso = dmyToIso(l.date);
  const keys = Object.keys(l.values);
  return !!iso && keys.length > 0 && (p.labResults || []).some(r => !r.deleted && r.date === iso && keys.every(k => parseFloat(String(r.values[k]).replace(',', '.')) === parseFloat(l.values[k])));
}

// ---------------------------------------------------------------
// Dudas y errores
// ---------------------------------------------------------------
/** Textos con marcas de duda que se guardarían (lo que se deja como estaba no cuenta). */
export function doubtsOf(c: Ctx, sh: Sheet): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const row = (where: string, r: object) => Object.values(r).forEach(v => { if (typeof v === 'string' && hasDoubt(v)) out.push({ where, text: v }); });
  sh.fields.forEach(f => { if (modeOf(c, sh, f) !== 'keep' && hasDoubt(f.value)) out.push({ where: f.label, text: f.value }); });
  sh.history?.forEach(h => row(h.condition, h));
  if (sh.orders && ordersMode(c, sh) !== 'keep') {
    sh.orders.meds.forEach(m => row(m.drug, m));
    sh.orders.hydration.forEach(h => row(h.solution, h));
    sh.orders.general.forEach(g => row('Medidas generales', { g }));
  }
  if (sh.meds && medsMode(c, sh) !== 'keep') sh.meds.forEach(m => row(m.drug, m));
  if (sh.lab) { row('Laboratorio', { lab: sh.lab.lab, ...sh.lab.values }); sh.lab.extra.forEach(x => row(x.name, x)); }
  return out;
}
/** Acepta lo leído en un texto dudoso, donde aparezca dentro de la hoja. */
export function acceptIn(sh: Sheet, text: string): Sheet {
  const walk = (v: any): any => (v === text ? acceptDoubt(text) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  return walk(sh);
}

export function problemsOf(c: Ctx, sh: Sheet): string[] {
  const out: string[] = [];
  const admDate = admissionDate(c);
  const today = dmyToIso(todayStr());
  if (sh.kind === 'admission') {
    if (!parseDmy(admDate)) out.push('Indique la fecha de ingreso.');
    else if (dmyToIso(admDate) > today) out.push('La fecha de ingreso no puede ser posterior a hoy.');
    else { const e = admissionAfterEvolution({ date: admDate, evolutions: c.admission.evolutions }); if (e) out.push(`Ya hay una evolución del ${e}: la fecha de ingreso no puede ser posterior.`); }
  }
  if (sh.kind === 'day') {
    const dis = c.sheets.find(x => x.kind === 'discharge' && x.include);
    const adm: Admission = { ...c.admission, date: admDate, ...(dis?.date ? { status: 'discharged' as const, discharge: { date: dis.date } as DischargeInfo } : {}) };
    const e = evolutionDateProblem(adm, sh.date);
    if (e) out.push(e);
  }
  if (sh.kind === 'lab') {
    if (!parseDmy(sh.date)) out.push('Ponga la fecha de toma de la muestra.');
    else if (dmyToIso(sh.date) > today) out.push('La fecha es posterior a hoy.');
  }
  if (sh.kind === 'discharge') {
    if (!parseDmy(sh.date)) out.push('Indique la fecha del alta.');
    else if (dmyToIso(sh.date) > today) out.push('La fecha es posterior a hoy.');
    else if (dmyToIso(sh.date) < dmyToIso(admDate)) out.push(`La fecha es anterior al ingreso (${admDate}).`);
    else { const last = c.admission.evolutions.find(e => dmyToIso(e.date) > dmyToIso(sh.date)); if (last) out.push(`Ya hay una evolución del ${last.date}, posterior a esta fecha de alta.`); }
    const f = sh.fields.find(x => x.key === 'condition');
    if (f && modeOf(c, sh, f) !== 'keep' && !f.value) out.push('Elija la condición al alta.');
  }
  return out;
}

// ---------------------------------------------------------------
// Hojas → ficha
// ---------------------------------------------------------------
/** Pone en `obj` los campos elegidos de la hoja, respetando lo que ya estaba. */
function applyFields<T extends object>(c: Ctx, sh: Sheet, obj: T, skip: string[] = []): T {
  let out = obj;
  for (const f of sh.fields) {
    if (skip.includes(f.key) || !f.value.trim()) continue;
    const mode = modeOf(c, sh, f);
    if (mode === 'keep') continue;
    const cur = getPath(target(c, sh), f.key);
    if (f.list) out = setPath(out, f.key, mode === 'add' ? joinList((cur as string[]) || [], lines(f.value)) : lines(f.value));
    else out = setPath(out, f.key, mode === 'add' && asText(cur).trim() ? `${asText(cur).trim()}\n${f.value.trim()}` : f.value.trim());
  }
  return out;
}
function mergedOrders(c: Ctx, sh: Sheet, cur?: DayOrders): DayOrders | undefined {
  if (!sh.orders) return cur;
  const mode = ordersMode(c, sh);
  if (mode === 'keep') return cur;
  const read: DayOrders = {
    meds: sh.orders.meds.filter(m => m.drug.trim()).map(m => ({ ...m, id: newId() })),
    hydration: sh.orders.hydration.filter(h => h.solution.trim()).map(h => ({ ...h, id: newId() })),
    general: sh.orders.general.map(g => g.trim()).filter(Boolean),
  };
  const b = cur || emptyOrders();
  return mode === 'add' ? { meds: joinList(b.meds, read.meds), hydration: joinList(b.hydration, read.hydration), general: joinList(b.general, read.general) } : read;
}
const blankEvolution = (date: string, time: string): Evolution => ({
  id: newId(), date, time: time || '', dde: '', immunization: '', diagnoses: [], corticoids: '', antibiotics: '', evolution: '',
  vitals: { pa: '', pulse: '', fr: '', so2: '', o2req: '', temp: '', hgt: '', diuresis: '', catarsis: '' },
  systems: { respiratorio: '', cardiovascular: '', abdomen: '', genitourinario: '', osteoarticular: '', piel: '', nervioso: '' },
  labs: '', imaging: '', plan: '',
});

/** Pasa las hojas revisadas a la ficha. Función pura: devuelve el paciente nuevo. */
export function applySheets(c: Ctx, attachments: Attachment[] = []): Patient {
  const now = new Date().toISOString();
  const sheets = c.sheets.filter(x => x.include);
  const of = (k: SheetKind) => sheets.filter(x => x.kind === k);
  const admDate = admissionDate(c);
  let p: Patient = { ...c.patient };
  let a: Admission = { ...c.admission, ...(c.isNew ? {} : { editedAt: now }) };

  for (const sh of of('admission')) a = applyFields(c, sh, a);
  // Si la hoja trae otro sanatorio, el membrete anterior ya no vale: se vuelve a buscar por el nombre idéntico o se pregunta.
  if (a.sanatorium !== c.admission.sanatorium) a = { ...a, placeId: undefined };

  for (const sh of of('entry')) {
    let en = applyFields(c, sh, entryFor(c.patient, c.admission), ['allergies']);
    const al = sh.fields.find(f => f.key === 'allergies');
    if (al?.value.trim() && modeOf(c, sh, al) !== 'keep') p.allergies = al.value.trim();
    const read = antsFromRows((sh.history || []).map(h => ({ ...h })), []);
    // Un antecedente que ya estaba sin tratamiento se completa con el leído; el resto no se toca.
    const master = p.structuredAntecedents?.length ? p.structuredAntecedents : antsFromRows(en.pathHistory, []);
    const known = master.map(x => {
      const r = read.find(y => same(y.name, x.name) || (!!y.code && y.code === x.code));
      return r?.treatment && !x.treatment ? { ...x, treatment: true, medication: r.medication } : x;
    });
    p.structuredAntecedents = mergeAntecedents(known, read);
    en = { ...en, pathHistory: previousTo(p.structuredAntecedents, a.id).map(x => rowFromAnt(x, newId())) };
    p.antecedents = applyTextEdit(p.antecedents, entryFor(c.patient, c.admission).pathOther, en.pathOther);
    a = { ...a, entry: en, reason: a.reason || en.motive, diagnoses: a.diagnoses.length ? a.diagnoses : en.diagnoses };
  }

  for (const sh of of('day')) {
    if (isEntryOrders(c, sh)) { a = { ...a, entryOrders: mergedOrders(c, sh, a.entryOrders) }; continue; }
    const old = evoFor(c, sh);
    const base = old ? a.evolutions.find(e => e.id === old.id)! : blankEvolution(sh.date, sh.time);
    const orders = mergedOrders(c, sh, base.orders);
    const evo: Evolution = { ...applyFields(c, sh, base), ...(orders ? { orders } : {}) };
    a = { ...a, evolutions: old ? a.evolutions.map(e => (e.id === old.id ? evo : e)) : [...a.evolutions, evo] };
  }

  for (const sh of of('lab')) {
    const l = sh.lab!;
    const extra = l.extra.filter(x => x.name.trim() && x.value.trim());
    const values = Object.fromEntries(Object.entries(l.values).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim().replace(',', '.')]));
    if (!Object.keys(values).length && !extra.length) continue;
    const result: LabResult = {
      id: `lab${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: dmyToIso(sh.date), values, lab: l.lab.trim() || undefined,
      ...(extra.length ? { extra } : {}), attachmentIds: [], source: 'foto', createdAt: now, editedAt: now,
    };
    p.labResults = [...(p.labResults || []), result];
    // También como texto en el día que corresponde, para que salga en las hojas impresas.
    const text = labSummary(result);
    const put = (t: string) => (t ? `${t}\n${text}` : text);
    if (sh.date === admDate && a.entry) a = { ...a, entry: { ...a.entry, labs: put(a.entry.labs) } };
    else { const e = a.evolutions.find(x => x.date === sh.date); if (e) a = { ...a, evolutions: a.evolutions.map(x => (x.id === e.id ? { ...x, labs: put(x.labs) } : x)) }; }
  }

  a = { ...a, evolutions: sortEvolutions(a.evolutions) };
  p.admissions = c.isNew ? [a, ...(p.admissions || [])] : (p.admissions || []).map(x => (x.id === a.id ? a : x));
  if (attachments.length) p.attachments = [...(p.attachments || []), ...attachments];

  for (const sh of of('discharge')) {
    const base: DischargeInfo = c.admission.discharge || {
      date: '', time: timeStr(), condition: '', diagnoses: [], summary: '', indications: '', restDays: '', medications: [], studyRequests: [], followUp: '', certificateNote: '',
    };
    let d = applyFields(c, sh, { ...base, date: sh.date, time: sh.time || base.time });
    const mode = medsMode(c, sh);
    const read = (sh.meds || []).filter(m => m.drug.trim());
    if (read.length && mode !== 'keep') d = { ...d, medications: mode === 'add' ? joinList(base.medications, read) : read };
    p = dischargePatient(p, a.id, d);
  }
  return reconcile(p);
}
