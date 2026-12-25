import type { Patient } from '../types/clinical';
import type { CompanyPreset } from '../types/occupational';
import type { Appointment } from '../types/agenda';
import { calculateAgeFromBirthDate } from '../types/clinical';
import { DoctorProfile, mergeDoctor } from '../config/doctor';
import { mergeById, mergePatient } from '../utils/merge';
import {
  getAllRecords, getRevision, isPatientKey, patientKey, setMeta, writeRecords, RecordKey, StoredRecord,
} from './localStore';

export interface DbSnapshot {
  revision: number;
  patients: Patient[];
  companies: CompanyPreset[];
  settings: DoctorProfile;
  appointments: Appointment[];
}

export type SaveResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: true; current: DbSnapshot }
  | { ok: false; conflict: false; error: string };

/** Ficha de ejemplo que traía la versión anterior de la app. Se elimina si está intacta. */
function isUntouchedDemoPatient(p: Patient): boolean {
  return (
    p.id === '4500100' &&
    p.fullName === 'Juan Pérez González' &&
    (p.history?.length || 0) <= 1 &&
    (p.history?.[0] ? p.history[0].id === 1705423000 : true)
  );
}

const DEMO_COMPANY_IDS = new Set(['1', '2', '3', '4']);
const DEMO_COMPANY_NAMES = new Set([
  'Frigorífico Concepción S.A.',
  'Cervepar S.A.',
  'Itaipú Binacional (Contratistas)',
  'Manufactura de Alimentos Guaraní',
]);

export function stripDemoData(patients: Patient[], companies: CompanyPreset[]) {
  return {
    patients: patients.filter(p => !isUntouchedDemoPatient(p)),
    companies: companies.filter(c => !(DEMO_COMPANY_IDS.has(c.id) && DEMO_COMPANY_NAMES.has(c.name))),
  };
}

/** Deja los datos consistentes: edad recalculada, listas siempre presentes. */
export function normalizePatient(p: Patient): Patient {
  const calc = calculateAgeFromBirthDate(p.birthDate);
  return {
    ...p,
    id: String(p.id ?? '').trim(),
    fullName: p.fullName || '',
    gender: p.gender || 'M',
    phone: p.phone || '',
    origin: p.origin || '',
    allergies: p.allergies || '',
    antecedents: p.antecedents || '',
    age: calc !== '' ? calc : p.age ?? '',
    structuredAntecedents: Array.isArray(p.structuredAntecedents) ? p.structuredAntecedents : [],
    history: Array.isArray(p.history) ? p.history : [],
    occupationalHistory: Array.isArray(p.occupationalHistory) ? p.occupationalHistory : [],
    admissions: Array.isArray(p.admissions) ? p.admissions : [],
    preopEvaluations: Array.isArray(p.preopEvaluations) ? p.preopEvaluations : [],
    urgencies: Array.isArray(p.urgencies) ? p.urgencies : [],
  };
}

export function normalizeSnapshot(raw: any): DbSnapshot {
  const patients: Patient[] = Array.isArray(raw?.patients) ? raw.patients.map(normalizePatient) : [];
  const companies: CompanyPreset[] = Array.isArray(raw?.companies) ? raw.companies : [];
  const stripped = stripDemoData(patients, companies);
  return {
    revision: Number(raw?.revision) || 0,
    patients: stripped.patients,
    companies: stripped.companies,
    settings: mergeDoctor(raw?.settings),
    appointments: Array.isArray(raw?.appointments) ? raw.appointments.filter((a: any) => a && a.id && a.date) : [],
  };
}

/** Los turnos se guardan por mes: un registro 'a:aaaa-mm' por cada mes con turnos. */
export function agendaKey(date: string): RecordKey {
  return `a:${String(date || '').slice(0, 7)}`;
}
export function isAgendaKey(key: RecordKey): boolean {
  return key.startsWith('a:');
}
/** Registro de accesos: un registro 'log:aaaa-mm' por mes. No forma parte de la foto de datos de la app. */
export function isLogKey(key: RecordKey): boolean {
  return key.startsWith('log:');
}
/** Gastos del consultorio: un registro 'g:aaaa-mm' por mes. Se guardan aparte, como el registro de accesos. */
export function isExpenseKey(key: RecordKey): boolean {
  return key.startsWith('g:');
}
/** Elección de IA del médico ('ai'): viaja entre sus equipos por su Drive, pero no va en los respaldos. */
export function isAiKey(key: RecordKey): boolean {
  return key === 'ai';
}
/** Registros que se guardan por su cuenta (no forman parte de la foto de datos de la pantalla). */
export function isSideKey(key: RecordKey): boolean {
  return isLogKey(key) || isExpenseKey(key) || isAiKey(key);
}

/** Arma la foto completa de los datos a partir de los registros guardados en el dispositivo. */
function snapshotFromRecords(records: StoredRecord[], revision: number): DbSnapshot {
  const patients: Patient[] = [];
  let companies: CompanyPreset[] = [];
  let settings: any = undefined;
  const appointments: Appointment[] = [];
  for (const r of records) {
    if (r.deleted || r.data == null) continue;
    if (isPatientKey(r.key)) patients.push(r.data);
    else if (isAgendaKey(r.key)) appointments.push(...(Array.isArray(r.data) ? r.data : []));
    else if (r.key === 'companies') companies = Array.isArray(r.data) ? r.data : [];
    else if (r.key === 'settings') settings = r.data;
  }
  return normalizeSnapshot({ revision, patients, companies, settings, appointments });
}

/** Lo último guardado de cada registro (texto), para detectar qué cambió sin releer todo. */
const savedJson = new Map<RecordKey, string>();

function rememberSaved(records: StoredRecord[]) {
  savedJson.clear();
  for (const r of records) if (!r.deleted && r.data != null && !isSideKey(r.key)) savedJson.set(r.key, JSON.stringify(r.data));
}

/** Avisos a quien quiera saber que los datos locales cambiaron (por ejemplo, la sincronización). */
type Listener = () => void;
const listeners = new Set<Listener>();
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function emitLocalChange() {
  listeners.forEach(fn => {
    try {
      fn();
    } catch {
      /* ignorar */
    }
  });
}

export async function loadDb(): Promise<DbSnapshot> {
  const [records, revision] = await Promise.all([getAllRecords(), getRevision()]);
  rememberSaved(records);
  return snapshotFromRecords(records, revision);
}

/** Registros que hay que escribir para que el dispositivo quede igual a `snapshot`. */
function diffRecords(snapshot: Omit<DbSnapshot, 'revision'>, now: string, replaceAll: boolean): StoredRecord[] {
  const out: StoredRecord[] = [];
  const seen = new Set<RecordKey>();
  const put = (key: RecordKey, data: unknown) => {
    seen.add(key);
    const json = JSON.stringify(data);
    if (!replaceAll && savedJson.get(key) === json) return;
    out.push({ key, data, updatedAt: now, dirty: true });
  };
  for (const p of snapshot.patients) {
    const id = String(p.id ?? '').trim();
    if (!id) continue;
    put(patientKey(id), p);
  }
  put('companies', snapshot.companies);
  put('settings', snapshot.settings);
  const byMonth = new Map<RecordKey, Appointment[]>();
  for (const a of snapshot.appointments || []) {
    const k = agendaKey(a.date);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k)!.push(a);
  }
  for (const [k, list] of byMonth) put(k, list);
  for (const key of savedJson.keys()) {
    if (!seen.has(key)) out.push({ key, data: null, deleted: true, updatedAt: now, dirty: true });
  }
  return out;
}

function applyToCache(records: StoredRecord[]) {
  for (const r of records) {
    if (isSideKey(r.key)) continue;
    if (r.deleted || r.data == null) savedJson.delete(r.key);
    else savedJson.set(r.key, JSON.stringify(r.data));
  }
}

export async function saveDb(
  snapshot: Omit<DbSnapshot, 'revision'>,
  baseRevision: number
): Promise<SaveResult> {
  try {
    const now = new Date().toISOString();
    const changes = diffRecords(snapshot, now, false);
    const lost = changes.filter(r => r.deleted && isPatientKey(r.key)).length;
    if (lost > 1) {
      return { ok: false, conflict: false, error: `Operación rechazada por seguridad: se perderían ${lost} pacientes de una sola vez.` };
    }
    if (changes.length === 0) return { ok: true, revision: baseRevision };
    const revision = await writeRecords(changes, baseRevision, {}, true);
    if (revision === null) return { ok: false, conflict: true, current: await loadDb() };
    applyToCache(changes);
    emitLocalChange();
    return { ok: true, revision };
  } catch (e: any) {
    return { ok: false, conflict: false, error: e?.message || 'No se pudo guardar en este dispositivo.' };
  }
}

function validateBackup(raw: any): string | null {
  if (!raw || typeof raw !== 'object') return 'no es un archivo de datos.';
  if (!Array.isArray(raw.patients)) return 'no tiene la lista de pacientes.';
  if (raw.companies !== undefined && !Array.isArray(raw.companies)) return 'la lista de empresas no es válida.';
  return null;
}

export interface RestoreResult {
  snapshot: DbSnapshot;
  added: number; // pacientes que no estaban en este equipo
  merged: number; // pacientes que ya estaban y se completaron con lo del archivo
}

/** JSON con las claves ordenadas (y sin listas vacías): para saber si dos fichas son iguales aunque cambie el orden de los campos. */
function stableJson(v: any): string {
  return JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().filter(k => !(Array.isArray(x[k]) && x[k].length === 0)).map(k => [k, x[k]]))
      : x
  );
}

const isBlank = (v: any) =>
  v == null || v === '' || v === 0 || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);

/**
 * Importa un respaldo .json (de Vitafolio o de MediGestión) UNIÉNDOLO con lo que ya hay en este equipo.
 * Nunca borra pacientes: los nuevos se agregan y los que ya estaban se completan (consultas, internaciones,
 * etc. se suman por id). Así, pasar un respaldo de la PC al celular no hace perder lo cargado en el celular.
 */
export async function restoreDb(json: unknown): Promise<RestoreResult> {
  const raw: any = json;
  const problem = validateBackup(raw);
  if (problem) throw new Error(`El archivo no es un respaldo válido: ${problem}`);
  // Copia de seguridad de lo que había antes, dentro del mismo dispositivo.
  const before = await loadDb();
  if (before.patients.length > 0) await setMeta('preRestoreCopy', { ...before, savedAt: new Date().toISOString() });
  const incoming = normalizeSnapshot({ ...raw, revision: 0 });

  // Pacientes: se unen por número de documento (id).
  const byId = new Map(before.patients.map(p => [p.id, p]));
  let added = 0;
  let merged = 0;
  for (const p of incoming.patients) {
    if (!p.id) continue;
    const have = byId.get(p.id);
    if (!have) {
      byId.set(p.id, p);
      added++;
      continue;
    }
    const both = normalizePatient(mergePatient(have, p));
    if (stableJson(both) !== stableJson(have)) {
      byId.set(p.id, both);
      merged++;
    }
  }

  // Configuración: si el equipo está vacío se toma la del archivo (conservando horarios y precios por lugar);
  // si ya tenía datos, manda la de este equipo y solo se completan los campos vacíos.
  let settings = before.settings;
  if (raw.settings && typeof raw.settings === 'object') {
    if (before.patients.length === 0) {
      settings = mergeDoctor({ ...raw.settings, places: raw.settings.places || before.settings.places });
    } else {
      const out: any = { ...before.settings };
      for (const k of Object.keys(incoming.settings)) if (isBlank(out[k]) && !isBlank((incoming.settings as any)[k])) out[k] = (incoming.settings as any)[k];
      settings = out;
    }
  }

  const snapshot: Omit<DbSnapshot, 'revision'> = {
    patients: [...byId.values()],
    companies: mergeById(before.companies, incoming.companies),
    settings,
    appointments: mergeById(before.appointments, incoming.appointments),
  };
  const changes = diffRecords(snapshot, new Date().toISOString(), false).filter(r => !r.deleted);
  const revision = changes.length ? await writeRecords(changes, null, {}, true) : before.revision;
  applyToCache(changes);
  if (Array.isArray(raw.expenses) && raw.expenses.length) {
    const { importExpenses } = await import('./expenses');
    await importExpenses(raw.expenses);
  }
  emitLocalChange();
  return { snapshot: { ...snapshot, revision: revision ?? 0 }, added, merged };
}

function dateStamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Descarga un respaldo .json con todos los datos (mismo formato que MediGestión). */
export async function downloadBackup(): Promise<void> {
  const snap = await loadDb();
  const expenses = (await getAllRecords()).filter(r => isExpenseKey(r.key) && !r.deleted && Array.isArray(r.data)).flatMap(r => r.data);
  const body = JSON.stringify({ version: 2, ...snap, expenses, exportedAt: new Date().toISOString() });
  const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Vitafolio_respaldo_${dateStamp()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
