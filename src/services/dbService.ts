import type { Patient } from '../types/clinical';
import type { CompanyPreset } from '../types/occupational';
import { calculateAgeFromBirthDate } from '../types/clinical';
import { DoctorProfile, mergeDoctor } from '../config/doctor';

export interface DbSnapshot {
  revision: number;
  patients: Patient[];
  companies: CompanyPreset[];
  settings: DoctorProfile;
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

function normalizeSnapshot(raw: any): DbSnapshot {
  const patients: Patient[] = Array.isArray(raw?.patients) ? raw.patients.map(normalizePatient) : [];
  const companies: CompanyPreset[] = Array.isArray(raw?.companies) ? raw.companies : [];
  const stripped = stripDemoData(patients, companies);
  return {
    revision: Number(raw?.revision) || 0,
    patients: stripped.patients,
    companies: stripped.companies,
    settings: mergeDoctor(raw?.settings),
  };
}

async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Respuesta inesperada del servidor (${res.status}).`);
  }
}

export async function loadDb(): Promise<DbSnapshot> {
  const res = await fetch('/api/db', { cache: 'no-store' });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || `Error del servidor (${res.status}).`);
  return normalizeSnapshot(data);
}

export async function saveDb(
  snapshot: Omit<DbSnapshot, 'revision'>,
  baseRevision: number
): Promise<SaveResult> {
  try {
    const res = await fetch('/api/db', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseRevision, ...snapshot }),
    });
    const data = await readJson(res);
    if (res.status === 409) return { ok: false, conflict: true, current: normalizeSnapshot(data.current) };
    if (!res.ok) return { ok: false, conflict: false, error: data?.error || `Error del servidor (${res.status}).` };
    return { ok: true, revision: Number(data.revision) };
  } catch (e: any) {
    return { ok: false, conflict: false, error: e?.message || 'Sin conexión con el servidor.' };
  }
}

export async function restoreDb(json: unknown): Promise<DbSnapshot> {
  const res = await fetch('/api/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(json),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || `Error del servidor (${res.status}).`);
  return normalizeSnapshot(data);
}

export function downloadBackup(): void {
  const a = document.createElement('a');
  a.href = '/api/backup';
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
