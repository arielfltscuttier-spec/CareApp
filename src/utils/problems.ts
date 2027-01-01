/**
 * Problemas y antecedentes del paciente: UNA lista (patient.structuredAntecedents) alimentada por todas las hojas
 * (consulta, ingreso, evolución, alta, preoperatorio y evaluación laboral).
 *
 * `reconcile` lee las hojas y pone la lista al día. Se puede correr las veces que haga falta: cada diagnóstico de cada hoja
 * se procesa una sola vez (patient.problemSync), lo que el médico decidió no se toca y lo que quitó no vuelve.
 */
import { tr } from '../i18n';
import type { Medication, Patient, ProblemSource, SourceKind, StructuredAntecedent } from '../types/clinical';
import type { Admission, Evolution } from '../types/hospital';
import { COMORBIDITIES, antecedentMatches } from '../data/baseline';
import type { Comorbidity } from '../data/baseline';
import { RESOLVED_TEXT, antStatus, classify, isChronicCode, isStanding, statusByHand } from '../data/problemStatus';
import type { ProblemStatus } from '../data/problemStatus';
import { cleanDxName, dxIsChronic, dxKey, dxNameOnly, findCie, medicationSummary, treatmentDays } from './episodes';
import { sameDrug } from './drugName';
import { dmyToIso, isoToDisplay, parseDmy, todayStr } from './format';

const s = (x: unknown) => String(x ?? '').trim();
const strip = (x: string) => s(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
const iso = (d?: string) => dmyToIso(d || '') || '';

export const SOURCE_LABEL: Record<SourceKind, string> = {
  consulta: 'Consulta', ingreso: 'Ingreso', evolucion: 'Evolución', alta: 'Alta', preoperatorio: 'Preoperatorio', laboral: 'Evaluación laboral',
};

/** Un diagnóstico escrito en una hoja. */
interface Mention {
  sync: string;
  source: ProblemSource;
  code: string;
  name: string;
  status: ProblemStatus;
  dxDate?: string;
  medication?: string;
  comorb?: Comorbidity;
  /** Si falta en la lista, ¿se agrega? (los agudos de una consulta quedan solo en la consulta) */
  add: boolean;
  /** Las versiones anteriores ya lo pasaban a la lista: si falta, el médico lo quitó. */
  before: boolean;
}

/** «E11.9 - Diabetes», «Diabetes (E11.9)» o texto libre. */
export const parseDxText = (t: string) => { const c = cleanDxName(t); return { code: findCie(c), name: dxNameOnly(c) || c }; };

/** Tratamiento que se puede pasar al diagnóstico: el que el médico vinculó o, si hay un solo diagnóstico, lo que no es un curso corto. */
function medsForDx(meds: Medication[] | undefined, key: string, only: boolean): string {
  const list = (meds || []).filter(m => s(m.drug));
  const linked = list.some(m => (m.forDx || []).length);
  return medicationSummary(list.filter(m => (!isShortCourse(m) && (linked ? (m.forDx || []).includes(key) : only))));
}
/** Curso corto (antibiótico de 7 días…): es un tratamiento temporal, no medicación habitual. */
export const SHORT_COURSE_DAYS = 28;
export const isShortCourse = (m: Medication) => { const d = treatmentDays([m]); return d !== null && d < SHORT_COURSE_DAYS; };

const evoTime = (e: Evolution) => iso(e.date) + (e.time || '');
export const lastEvolution = (a: Admission): Evolution | undefined => [...(a.evolutions || [])].sort((x, y) => evoTime(y).localeCompare(evoTime(x)))[0];

/** El mismo día: primero el ingreso y al final el alta, que es la que manda. */
const ORDER: SourceKind[] = ['consulta', 'preoperatorio', 'laboral', 'ingreso', 'evolucion', 'alta'];
const PREOP_ROWS = ['diabetes', 'hta', 'asma', 'acv', 'cardiopatia'];
/** «HTA (5 años) — Losartán» → «HTA» */
const rowName = (x: string) => s(x.split(' — ')[0].replace(/\s*\((?![A-Z]\d{2})[^)]*\)\s*$/i, ''));

function mentionsOf(p: Patient): Mention[] {
  const out: Mention[] = [];
  const push = (kind: SourceKind, id: unknown, date: string, d: { code: string; name: string }, rest: Partial<Mention> & { status: ProblemStatus; resolved?: boolean }, tag = dxKey(d)) => {
    if (!s(d.name) || !tag) return;
    const { resolved, ...m } = rest;
    const sync = `${kind}|${id}|${tag}`;
    if (out.some(x => x.sync === sync)) return;
    out.push({ sync, source: { kind, id: String(id), date, ...(resolved ? { resolved: true } : {}) }, code: d.code, name: d.name, add: true, before: false, ...m });
  };
  /** Ingreso, evolución y borrador laboral son provisorios: lo agudo se reconoce, el resto espera al médico. */
  const provisional = (c: ProblemStatus): ProblemStatus => (c === 'agudo' || c === 'laboral' ? c : 'pendiente');

  for (const h of p.history || []) for (const d of h.diagnoses || []) {
    const c = classify(d.code, d.name);
    push('consulta', h.id, h.date, { code: d.code || '', name: d.name }, {
      status: d.chronic === true ? (c === 'antecedente' ? c : 'activo') : d.chronic === false ? 'agudo' : c,
      add: dxIsChronic(d), before: true, dxDate: h.date, medication: medsForDx(h.medications, dxKey(d), h.diagnoses.length === 1),
    });
  }

  for (const a of p.admissions || []) {
    const own = [...(a.diagnoses || []), ...(a.entry?.diagnoses || [])];
    for (const t of own) { const d = parseDxText(t); push('ingreso', a.id, a.date, d, { status: provisional(classify(d.code, d.name)), resolved: RESOLVED_TEXT.test(t), dxDate: a.date }); }
    for (const r of a.entry?.pathHistory || []) {
      const d = { code: r.code || findCie(r.condition), name: dxNameOnly(r.condition) };
      push('ingreso', a.id, a.date, d, { status: statusByHand(d.code, d.name), before: true, medication: r.treatment === 'En tratamiento' ? '' : s(r.treatment) }, `previo:${dxKey(d)}`);
    }
    // Todas las evoluciones de una internación cuentan como una sola fuente (el mismo diagnóstico se repite cada día).
    const evs = [...(a.evolutions || [])].sort((x, y) => evoTime(x).localeCompare(evoTime(y)));
    const latest = new Map<string, { resolved: boolean; date: string }>();
    for (const e of evs) for (const t of e.diagnoses || []) latest.set(dxKey(parseDxText(t)), { resolved: RESOLVED_TEXT.test(t), date: e.date });
    for (const e of evs) for (const t of e.diagnoses || []) {
      const d = parseDxText(t);
      const l = latest.get(dxKey(d))!;
      push('evolucion', a.id, l.resolved ? l.date : e.date, d, { status: provisional(classify(d.code, d.name)), resolved: l.resolved, dxDate: e.date });
    }
    if (a.discharge) {
      const list = a.discharge.diagnoses?.length ? a.discharge.diagnoses : a.diagnoses || [];
      for (const t of list) {
        const d = parseDxText(t);
        push('alta', a.id, a.discharge.date || a.date, d, {
          status: classify(d.code, d.name), before: true, resolved: RESOLVED_TEXT.test(t), dxDate: a.date, medication: medsForDx(a.discharge.medications, dxKey(d), list.length === 1),
        });
      }
    }
  }

  for (const e of p.preopEvaluations || []) {
    for (const row of PREOP_ROWS) {
      const r = e.history?.[row];
      const c = COMORBIDITIES.find(x => x.key === row)!;
      if (r?.yes === true) push('preoperatorio', e.id, e.date, c, { status: classify(c.code, c.name), comorb: c, before: true, medication: s(r.obs) }, `fila:${row}`);
    }
    const otras = e.history?.otras;
    if (otras?.yes === true) {
      for (const x of s(e.historyOtherLabel).split(/[;\n]/).map(s).filter(Boolean)) { const d = parseDxText(x); push('preoperatorio', e.id, e.date, d, { status: classify(d.code, d.name), before: true }); }
      // Lo escrito en la observación de «Otras» antes quedaba solo en la hoja.
      for (const x of s(otras.obs).split(/[;\n]/).map(rowName).filter(Boolean)) { const d = parseDxText(x); push('preoperatorio', e.id, e.date, d, { status: classify(d.code, d.name), before: true }); }
    }
    if (e.history?.quirurgicos?.yes === true) {
      for (const x of s(e.history.quirurgicos.obs).split(/[;\n]/).map(rowName).filter(Boolean)) {
        push('preoperatorio', e.id, e.date, { code: '', name: /^cirug/i.test(x) ? x : `Cirugía: ${x}` }, { status: 'antecedente', before: true }, `cirugia:${strip(x)}`);
      }
    }
    // La cirugía propuesta todavía no se hizo: queda por confirmar.
    if (s(e.procedure)) push('preoperatorio', e.id, e.date, { code: '', name: `Cirugía: ${s(e.procedure)}` }, { status: 'pendiente', before: true, dxDate: e.date }, `propuesta:${strip(e.procedure)}`);
  }

  for (const e of p.occupationalHistory || []) for (const t of e.antecedents?.basePathologies || []) {
    const d = parseDxText(t);
    const c = classify(d.code, d.name);
    push('laboral', e.id, e.date, d, { status: e.status === 'draft' ? provisional(c) : c, before: true, resolved: RESOLVED_TEXT.test(t), dxDate: e.date,
      // Lo que se trajo de la ficha no es un dato nuevo: solo se anota que figura ahí.
      add: !e.antecedents.origins?.[t] });
  }
  return out.sort((a, b) => iso(a.source.date).localeCompare(iso(b.source.date)) || ORDER.indexOf(a.source.kind) - ORDER.indexOf(b.source.kind) || a.sync.localeCompare(b.sync));
}

/** Nombres cortos que significan lo mismo que un código. */
const ALIAS: [RegExp, string[]][] = [
  [/^(hta|hipertension( arterial)?( sistemica| esencial)?)$/, ['I10']],
  [/^(dm ?(tipo )?(2|ii)?|diabetes( mellitus)?( tipo (2|ii))?)$/, ['E11', 'E14']],
  [/^(dm ?(tipo )?(1|i)|diabetes( mellitus)? tipo (1|i))$/, ['E10']],
  [/^asma( bronquial)?$/, ['J45']], [/^epoc$/, ['J44']], [/^(icc|insuficiencia cardiaca)$/, ['I50']], [/^hipotiroidismo$/, ['E03']],
];
const DIABETES = /^E1[0-4]/;
/** ¿Es el mismo problema? Por código (3 caracteres), nombre o nombre corto conocido. */
function sameProblem(a: StructuredAntecedent, m: Pick<Mention, 'code' | 'name' | 'comorb'>): boolean {
  if (strip(a.name) === strip(m.name)) return true;
  const ac = s(a.code).toUpperCase(), mc = s(m.code).toUpperCase();
  if (m.comorb) return antecedentMatches(m.comorb, [a]);
  if (ac && mc) return ac.slice(0, 3) === mc.slice(0, 3) || (DIABETES.test(ac) && DIABETES.test(mc) && (ac.startsWith('E14') || mc.startsWith('E14')));
  const code = ac || mc, name = strip(ac ? m.name : a.name);
  return !!code && ALIAS.some(([re, l]) => re.test(name) && l.some(x => code.startsWith(x)));
}

/** Estado de un problema que el médico todavía no decidió, según todas las hojas donde figura. */
function autoStatus(ms: Mention[]): ProblemStatus {
  const own = ms.filter(m => m.add);
  const list = own.length ? own : ms;
  const last = list[list.length - 1];
  if (last.source.resolved) return 'resuelto';
  return (['activo', 'antecedente', 'laboral', 'pendiente', 'agudo'] as ProblemStatus[]).find(x => list.some(m => m.status === x)) || 'pendiente';
}

export function reconcile(p: Patient): Patient {
  const ms = mentionsOf(p);
  const first = !p.problemSync;
  const done = new Set(p.problemSync || []);
  const items = (p.structuredAntecedents || []).map(a => ({ a: { ...a }, ms: [] as Mention[] }));
  for (const m of ms) {
    const isNew = !done.has(m.sync);
    let it = items.find(x => sameProblem(x.a, m));
    if (!it && isNew && m.add) {
      // Ficha que ya usaba la versión anterior: si falta es porque el médico lo quitó o porque nunca pasó.
      // No se adivina: lo crónico se pregunta y lo demás queda en su hoja.
      const old = first && !!p.antecedentsBackfilled && m.before;
      if (old && m.status !== 'activo' && !isChronicCode(m.code)) continue;
      const resolved = m.source.resolved;
      it = {
        a: {
          code: m.code, name: m.name, time: '', treatment: false, medication: '', ...(m.dxDate ? { dxDate: m.dxDate } : {}),
          status: old ? 'pendiente' : resolved ? 'resuelto' : m.status, ...(old ? {} : { auto: true }),
        }, ms: [],
      };
      items.push(it);
    }
    if (!it) continue;
    it.ms.push(m);
    if (!isNew) continue;
    // Un tratamiento nuevo solo completa lo vacío: nunca reemplaza el que ya estaba.
    if (m.medication && !s(it.a.medication) && !it.a.treatment && !(first && p.antecedentsBackfilled) && m.status !== 'agudo'
      && !strip(m.medication).includes(strip(it.a.name))) Object.assign(it.a, { treatment: true, medication: m.medication });
    // «Diabetes no especificada» pasa a la que tiene código preciso.
    if (it.a.auto && /^E14/.test(it.a.code) && DIABETES.test(m.code) && !/^E14/.test(m.code)) Object.assign(it.a, { code: m.code, name: m.name });
  }
  const list: StructuredAntecedent[] = [];
  for (const { a, ms: mine } of items) {
    const sources: ProblemSource[] = [];
    mine.forEach(m => {
      const same = sources.find(x => x.kind === m.source.kind && x.id === m.source.id);
      if (!same) sources.push(m.source);
      else if (m.source.resolved) same.resolved = true;
    });
    if (sources.length) {
      a.sources = sources;
      if (a.auto) a.status = autoStatus(mine);
    } else if (a.sources?.length) {
      // Ya no figura en ninguna hoja. Lo agudo que nadie confirmó se va con su hoja; lo demás queda y se avisa.
      if (a.auto && a.status === 'agudo') continue;
      a.sources = a.sources.map(x => ({ ...x, gone: true }));
      if (a.auto) a.status = 'pendiente';
    }
    list.push(a);
  }
  const problemSync = ms.map(m => m.sync).sort();
  const json = JSON.stringify;
  if (p.antecedentsBackfilled && !first && json(problemSync) === json(p.problemSync) && json(list) === json(p.structuredAntecedents || [])) return p;
  return { ...p, structuredAntecedents: list, problemSync, antecedentsBackfilled: true };
}

const upToDate = new WeakSet<Patient>();
/** Pone al día solo los pacientes que cambiaron. Devuelve la misma lista si no hubo nada que hacer. */
export function reconcileAll(list: Patient[]): Patient[] {
  let changed = false;
  const out = list.map(p => {
    if (upToDate.has(p)) return p;
    const r = reconcile(p);
    upToDate.add(r);
    if (r !== p) changed = true;
    return r;
  });
  return changed ? out : list;
}

// ---------------------------------------------------------------
// Decisiones del médico
// ---------------------------------------------------------------
export function withStatus(a: StructuredAntecedent, status: ProblemStatus, now = new Date()): StructuredAntecedent {
  const { auto, resolvedDate, ...rest } = a;
  return {
    ...rest, name: cleanDxName(a.name), status, statusAt: now.toISOString(),
    chronic: status === 'activo' || status === 'antecedente',
    ...(a.sources ? { sources: a.sources.filter(x => !x.gone) } : {}),
    ...(status === 'resuelto' ? { resolvedDate: todayStr(now) } : {}),
  };
}
/** Qué propone el programa para un problema por confirmar. */
export const suggestedStatus = (a: StructuredAntecedent): ProblemStatus => classify(a.code, a.name);

/** Algo no coincide entre las hojas y la ficha: se muestra, no se corrige solo. */
export function conflictsOf(p: Patient, a: StructuredAntecedent): string[] {
  const out: string[] = [];
  const src = a.sources || [];
  if (src.length && src.every(x => x.gone)) out.push('La hoja de donde vino se borró o ya no lo menciona.');
  const st = antStatus(a);
  const last = src[src.length - 1];
  /** Lo que el médico decidió después de esa hoja ya la tuvo en cuenta. */
  const open = (date: string) => !a.statusAt || iso(date) > a.statusAt.slice(0, 10);
  if ((st === 'activo' || st === 'antecedente') && last?.resolved && open(last.date)) out.push(`${tr(SOURCE_LABEL[last.kind])} del ${last.date}: figura como resuelto.`);
  if (st === 'resuelto' && a.statusAt && last && !last.resolved && iso(last.date) > a.statusAt.slice(0, 10)) out.push(`Aparece de nuevo: ${tr(SOURCE_LABEL[last.kind]).toLowerCase()} del ${last.date}.`);
  const pre = [...(p.preopEvaluations || [])].sort((x, y) => iso(y.date).localeCompare(iso(x.date)))[0];
  if (pre && isStanding(a) && open(pre.date)) for (const row of PREOP_ROWS) {
    if (pre.history?.[row]?.yes === false && antecedentMatches(COMORBIDITIES.find(c => c.key === row)!, [a])) out.push(`El preoperatorio del ${pre.date} respondió «No».`);
  }
  return out;
}
export const sourceText = (a: StructuredAntecedent): string => (a.sources || []).map(x => `${tr(SOURCE_LABEL[x.kind])} ${x.date}`).join(' · ');

/** Antecedentes que existían antes de esa internación (sus propios diagnósticos no son «previos»). */
export const previousTo = (list: StructuredAntecedent[], admissionId: number | string) => list.filter(a => isStanding(a)
  && !(a.sources?.length && a.dxDate && a.sources.every(x => x.id === String(admissionId) && (x.kind === 'ingreso' || x.kind === 'evolucion' || x.kind === 'alta'))));

// ---------------------------------------------------------------
// Medicación: habitual, receta vigente, temporal y lo que recibe internado
// ---------------------------------------------------------------
export interface MedEntry { kind: 'habitual' | 'vigente' | 'temporal' | 'anterior' | 'internacion'; drug: string; text: string; from: string; date: string }
/** Una receta sin duración escrita se toma como vigente hasta 6 meses; después se pregunta. */
export const OPEN_RX_DAYS = 180;

/** Cada remedio de la última receta de consulta y de la última alta, con si sigue vigente o ya terminó. */
export interface RxEntry { kind: 'vigente' | 'temporal' | 'anterior'; med: Medication; from: 'consulta' | 'alta'; date: string }
export function lastPrescriptions(p: Patient, onDmy = todayStr()): RxEntry[] {
  const on = parseDmy(onDmy)?.getTime() ?? Date.now();
  const byDate = <T extends { date: string }>(l: T[]) => l.sort((x, y) => iso(y.date).localeCompare(iso(x.date)))[0];
  const rx = [
    byDate((p.history || []).filter(h => (h.medications || []).some(m => s(m.drug))).map(h => ({ date: h.date, from: 'consulta' as const, meds: h.medications }))),
    byDate((p.admissions || []).filter(a => (a.discharge?.medications || []).some(m => s(m.drug))).map(a => ({ date: a.discharge!.date, from: 'alta' as const, meds: a.discharge!.medications }))),
  ].filter(Boolean).sort((x, y) => iso(y.date).localeCompare(iso(x.date)));
  return rx.flatMap(r => r.meds.filter(x => s(x.drug)).map(m => {
    const age = (on - (parseDmy(r.date)?.getTime() ?? on)) / 86400000;
    const over = age > (treatmentDays([m]) ?? OPEN_RX_DAYS);
    return { kind: over ? 'anterior' as const : isShortCourse(m) ? 'temporal' as const : 'vigente' as const, med: m, from: r.from, date: r.date };
  }));
}

/**
 * Lo que el paciente toma hoy, para las hojas que se lleva a su casa: recetas vigentes (con su horario) y la medicación
 * habitual de sus antecedentes. Lo que ya terminó no entra: va en `ended` para que el médico lo pregunte.
 */
export function takingNow(p: Patient, onDmy = todayStr()): { meds: Medication[]; ended: RxEntry[] } {
  const meds: Medication[] = [];
  const has = (x: string) => meds.some(m => sameDrug(m.drug, x));
  const rx = lastPrescriptions(p, onDmy);
  // Dentro de una misma receta no se quita nada: dos insulinas o dos dosis del mismo remedio son a propósito.
  for (const from of new Set(rx.map(r => r.from))) meds.push(...rx.filter(r => r.from === from && r.kind !== 'anterior' && !has(r.med.drug)).map(r => r.med));
  for (const a of (p.structuredAntecedents || []).filter(isStanding)) {
    if (a.treatment) for (const m of s(a.medication).split(/\s*;\s*/).filter(Boolean)) if (!has(m)) meds.push({ drug: m, conc: '', presentation: '', qty: '', dose: '', freq: '', duration: '' });
  }
  return { meds, ended: rx.filter((r, i) => r.kind === 'anterior' && !has(r.med.drug) && rx.findIndex(x => sameDrug(x.med.drug, r.med.drug)) === i) };
}

/** Próximo control: la fecha puesta en la consulta o lo indicado en un alta más nueva. «late»: pasó la fecha y no volvió. */
export function nextControl(p: Patient, onDmy = todayStr()): { iso?: string; text?: string; from: string; late: boolean } | null {
  const today = iso(onDmy);
  const visits = (p.history || []).map(h => iso(h.date)).filter(Boolean).sort();
  const nv = (p.history || []).map(h => h.nextVisit).filter((x): x is string => !!x).sort().at(-1);
  if (nv && nv >= today) return { iso: nv, from: '', late: false };
  const out = (p.admissions || []).filter(a => s(a.discharge?.followUp)).map(a => a.discharge!).sort((a, b) => iso(b.date).localeCompare(iso(a.date)))[0];
  if (out && iso(out.date) > (visits.at(-1) || '')) return { text: s(out.followUp), from: out.date, late: false };
  return nv && !visits.some(d => d >= nv) ? { iso: nv, from: '', late: true } : null;
}

export function medicationList(p: Patient, onDmy = todayStr()): MedEntry[] {
  const out: MedEntry[] = [];
  const push = (e: MedEntry) => { if (s(e.drug) && !out.some(o => o.kind !== 'internacion' && e.kind !== 'internacion' && !(e.date && o.from === e.from && o.date === e.date) && sameDrug(o.drug, e.drug))) out.push(e); };
  for (const a of (p.structuredAntecedents || []).filter(isStanding)) {
    if (a.treatment) for (const m of s(a.medication).split(/\s*;\s*/).filter(Boolean)) push({ kind: 'habitual', drug: m, text: m, from: a.name, date: '' });
  }
  for (const r of lastPrescriptions(p, onDmy)) push({ kind: r.kind, drug: r.med.drug, text: medicationSummary([r.med]), from: r.from, date: r.date });
  const adm = (p.admissions || []).find(a => a.status === 'active');
  if (adm) {
    const evo = [...(adm.evolutions || [])].sort((x, y) => evoTime(y).localeCompare(evoTime(x))).find(e => e.orders);
    for (const m of (evo?.orders || adm.entryOrders)?.meds || []) {
      if (s(m.drug)) out.push({ kind: 'internacion', drug: m.drug, text: [m.drug, m.dose, m.route, m.freq].map(s).filter(Boolean).join(' '), from: 'internación actual', date: evo?.date || adm.date });
    }
  }
  return out;
}

// ---------------------------------------------------------------
// Historia por fecha: lo agudo y lo crónico, sin repetir
// ---------------------------------------------------------------
export interface TimelineRow { kind: 'consulta' | 'internacion' | 'urgencia' | 'preoperatorio' | 'laboral' | 'laboratorio' | 'cirugia' | 'estetica' | 'documento'; id: string; date: string; end?: string; active?: boolean; title: string; dx: string[]; /** Evoluciones cargadas y fecha de la última. */ evos?: number; lastEvo?: string }
/** Diagnósticos de una internación completa, una sola vez aunque estén en el ingreso, las evoluciones y el alta. */
export function admissionDiagnoses(a: Admission): string[] {
  const out = new Map<string, string>();
  const all = [...(a.discharge?.diagnoses || []), ...(lastEvolution(a)?.diagnoses || []), ...(a.evolutions || []).flatMap(e => e.diagnoses || []), ...(a.diagnoses || []), ...(a.entry?.diagnoses || [])];
  for (const t of all) {
    const d = parseDxText(t), k = dxKey(d);
    if (k && ![...out.values()].some(x => strip(parseDxText(x).name) === strip(d.name)) && !out.has(k)) out.set(k, s(t));
  }
  return [...out.values()];
}
/** Los diagnósticos que valen hoy de una internación: los del alta; si no hay, los de la última evolución; si no, los del ingreso. */
export function finalDiagnoses(a: Admission): string[] {
  const l = a.discharge?.diagnoses?.length ? a.discharge.diagnoses : lastEvolution(a)?.diagnoses?.length ? lastEvolution(a)!.diagnoses : a.diagnoses || [];
  return l.map(s).filter((x, i) => x && l.findIndex(y => dxKey(parseDxText(y)) === dxKey(parseDxText(x))) === i);
}
const alive = <T extends { deleted?: boolean }>(l?: T[]) => (l || []).filter(x => !x.deleted);
export function timeline(p: Patient): TimelineRow[] {
  const labDates = new Map<string, number>();
  for (const r of alive(p.labResults)) if (r.date) labDates.set(r.date, (labDates.get(r.date) || 0) + Object.values(r.values || {}).filter(s).length + (r.extra || []).filter(e => s(e.value)).length);
  const rows: TimelineRow[] = [
    ...(p.history || []).map(h => ({ kind: 'consulta' as const, id: String(h.id), date: h.date, title: s(h.motive), dx: (h.diagnoses || []).map(d => d.name) })),
    ...(p.admissions || []).map(a => ({ kind: 'internacion' as const, id: String(a.id), date: a.date, end: a.discharge?.date, active: a.status === 'active', title: s(a.reason), dx: admissionDiagnoses(a), evos: (a.evolutions || []).length, lastEvo: lastEvolution(a)?.date })),
    ...(p.urgencies || []).map(u => ({ kind: 'urgencia' as const, id: String(u.id), date: u.date, title: s(u.motive), dx: [s(u.diagnosis)].filter(Boolean) })),
    ...(p.preopEvaluations || []).map(e => ({ kind: 'preoperatorio' as const, id: String(e.id), date: e.date, title: s(e.procedure), dx: s(e.diagnosis).split(';').map(s).filter(Boolean) })),
    ...(p.occupationalHistory || []).map(e => ({ kind: 'laboral' as const, id: String(e.id), date: e.date, title: s(e.examType), dx: e.antecedents?.basePathologies || [] })),
    ...[...labDates].map(([d, n]) => ({ kind: 'laboratorio' as const, id: d, date: isoToDisplay(d), title: `${n} ${tr(n === 1 ? 'valor' : 'valores')}`, dx: [] })),
    ...alive(p.surgeries).map(x => ({ kind: 'cirugia' as const, id: x.id, date: isoToDisplay(x.date), title: s(x.procedure), dx: [] })),
    ...alive(p.aesthetic).map(x => ({ kind: 'estetica' as const, id: x.id, date: isoToDisplay(x.date), title: (x.plan || []).join(', '), dx: [] })),
    ...alive(p.attachments).filter(x => x.kind === 'estudio' || x.kind === 'documento').map(x => ({ kind: 'documento' as const, id: x.id, date: x.date, title: s(x.note) || s(x.name), dx: [] })),
  ];
  return rows.sort((a, b) => iso(b.date).localeCompare(iso(a.date)));
}

/** ¿Hay algo con qué armar un resumen? También alcanza con una internación, un preoperatorio o una evaluación laboral. */
export const hasClinicalData = (p: Patient): boolean => [p.history, p.labResults, p.admissions, p.urgencies, p.preopEvaluations, p.occupationalHistory, p.structuredAntecedents].some(l => (l || []).length > 0) || !!s(p.antecedents);
