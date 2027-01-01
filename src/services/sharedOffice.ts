/**
 * Consultorio compartido con la secretaria.
 *
 * Es UN archivo JSON en el Google Drive del médico (creado por Vitafolio, permiso drive.file) que el médico
 * comparte con el Gmail de la secretaria. Tiene solo:
 *  - los datos personales de los pacientes (nombre, C.I., teléfono…), SIN historia clínica;
 *  - de cada consulta, solo lo necesario para cobrar a los seguros (fecha, lugar, cobertura, monto, pagado);
 *  - la agenda;
 *  - lo que hizo la secretaria (registro de accesos).
 * La Vitafolio del médico lo actualiza y toma de ahí lo que cargó la secretaria; la de la secretaria lo lee y escribe.
 */
import type { ConsultationRecord, Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import type { DoctorProfile } from '../config/doctor';
import type { LogEntry } from './accessLog';
import { mergeById } from '../utils/merge';
import { normalizePatient } from './dbService';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export type SharedConsult = Pick<ConsultationRecord, 'id' | 'date' | 'placeId' | 'coverageId' | 'coverageName' | 'paysLater' | 'paidAt' | 'costTotal' | 'visitType' | 'modality' | 'editedAt'>;
export interface SharedPatient {
  id: string; fullName: string; gender: Patient['gender']; birthDate?: string; age: Patient['age'];
  phone: string; origin: string; createdAt?: string; infoEditedAt?: string;
  newborn?: Patient['newborn']; // recién nacido o paciente sin documento (datos de la madre o tutor)
  history: SharedConsult[];
}
export interface SharedOffice {
  kind: 'careapp-consultorio';
  version: 1;
  doctor: { name: string; email: string };
  doctorSyncAt: string;      // última vez que la Vitafolio del médico procesó y reescribió el archivo
  settings: Partial<DoctorProfile>;
  patients: SharedPatient[];
  appointments: Appointment[];
  log: LogEntry[];           // movimientos de la secretaria
  team?: { email: string; name: string }[]; // secretarias con acceso
}

// ------------------------------------------------------------------
// Armar el contenido (lado del médico)
// ------------------------------------------------------------------
function sharedSettings(p: DoctorProfile): Partial<DoctorProfile> {
  return {
    name: p.name, specialty: p.specialty, license: p.license, city: p.city,
    places: p.places,
    // Solo los nombres de los lugares (sin logos, firma ni sello).
    letterheads: (p.letterheads || []).map(l => ({ ...l, logo: '', logoRight: '', lines: '' })),
  } as Partial<DoctorProfile>;
}

export function sharedPatient(p: Patient): SharedPatient {
  return {
    id: p.id, fullName: p.fullName, gender: p.gender, birthDate: p.birthDate, age: p.age, phone: p.phone || '', origin: p.origin || '',
    createdAt: p.createdAt, infoEditedAt: p.infoEditedAt, newborn: p.newborn,
    history: (p.history || []).filter(h => h.paysLater).map(h => ({
      id: h.id, date: h.date, placeId: h.placeId, coverageId: h.coverageId, coverageName: h.coverageName, paysLater: h.paysLater,
      paidAt: h.paidAt, costTotal: h.costTotal, visitType: h.visitType, modality: h.modality, editedAt: h.editedAt,
    })),
  };
}

export function buildShared(patients: Patient[], appointments: Appointment[], profile: DoctorProfile, email: string, log: LogEntry[], syncAt = new Date().toISOString()): SharedOffice {
  const monthAgo = new Date(Date.now() - 31 * 86400000).toISOString();
  return {
    kind: 'careapp-consultorio', version: 1,
    doctor: { name: profile.name, email },
    doctorSyncAt: syncAt,
    settings: sharedSettings(profile),
    patients: patients.map(sharedPatient),
    appointments,
    log: log.filter(e => e.at >= monthAgo), // el médico ya los guardó en su registro
    team: (profile.staff || []).filter(m => m.active).map(m => ({ email: m.email, name: m.name })),
  };
}

/** Pone en los datos del médico lo que cargó la secretaria. */
export function applyToDoctor(patients: Patient[], appointments: Appointment[], s: SharedOffice) {
  let changed = false;
  const byId = new Map(patients.map(p => [p.id, p]));
  const out = [...patients];
  for (const sp of s.patients || []) {
    const p = byId.get(sp.id);
    if (!p) {
      // Paciente nuevo que cargó la secretaria (después de la última pasada del médico).
      if ((sp.createdAt || '') <= (s.doctorSyncAt || '')) continue; // el médico lo borró
      out.push(normalizePatient({ ...sp, history: [], allergies: '', antecedents: '', structuredAntecedents: [], updatedAt: new Date().toISOString() } as unknown as Patient));
      changed = true;
      continue;
    }
    let np = p;
    if ((sp.infoEditedAt || '') > (p.infoEditedAt || '')) {
      np = { ...np, fullName: sp.fullName, gender: sp.gender, birthDate: sp.birthDate, age: sp.age, phone: sp.phone, origin: sp.origin, newborn: sp.newborn ?? np.newborn, infoEditedAt: sp.infoEditedAt };
    }
    const sh = new Map((sp.history || []).map(h => [String(h.id), h]));
    if ([...sh.values()].some(h => { const l = np.history.find(x => String(x.id) === String(h.id)); return l && (h.editedAt || '') > (l.editedAt || '') && h.paidAt !== l.paidAt; })) {
      np = { ...np, history: np.history.map(l => { const h = sh.get(String(l.id)); return h && (h.editedAt || '') > (l.editedAt || '') && h.paidAt !== l.paidAt ? { ...l, paidAt: h.paidAt, editedAt: h.editedAt } : l; }) };
    }
    if (np !== p) { out[out.indexOf(p)] = { ...np, updatedAt: new Date().toISOString() }; changed = true; }
  }
  const appts = mergeById(appointments, s.appointments || []);
  const apptsChanged = JSON.stringify(appts) !== JSON.stringify(appointments);
  return { patients: out, appointments: appts, changed: changed || apptsChanged, patientsChanged: changed, appointmentsChanged: apptsChanged };
}

/** Une la copia de la secretaria con la del archivo (lado de la secretaria). */
export function mergeForSecretary(local: SharedOffice, remote: SharedOffice): SharedOffice {
  const rById = new Map(remote.patients.map(p => [p.id, p]));
  const patients: SharedPatient[] = [];
  for (const r of remote.patients) {
    const l = local.patients.find(x => x.id === r.id);
    if (!l) { patients.push(r); continue; }
    const info = (l.infoEditedAt || '') > (r.infoEditedAt || '') ? l : r;
    patients.push({ ...r, ...pickInfo(info), history: mergeById(r.history, l.history) as SharedConsult[] });
  }
  // Pacientes que cargó la secretaria y el médico todavía no procesó.
  for (const l of local.patients) if (!rById.has(l.id) && (l.createdAt || '') > (remote.doctorSyncAt || '')) patients.push(l);
  return {
    ...remote,
    patients,
    appointments: mergeById(remote.appointments, local.appointments),
    log: mergeById(remote.log || [], local.log || []),
  };
}
const pickInfo = (p: SharedPatient) => ({ fullName: p.fullName, gender: p.gender, birthDate: p.birthDate, age: p.age, phone: p.phone, origin: p.origin, newborn: p.newborn, infoEditedAt: p.infoEditedAt });

/** Lo que la secretaria ve como "pacientes" (con forma de ficha, para reusar Agenda y Cobros). */
export const asPatients = (s: SharedOffice): Patient[] =>
  s.patients.map(p => normalizePatient({ ...p, history: p.history as ConsultationRecord[], allergies: '', antecedents: '', structuredAntecedents: [] } as unknown as Patient));

export const isShared = (x: any): x is SharedOffice => x && x.kind === 'careapp-consultorio' && Array.isArray(x.patients);

// ------------------------------------------------------------------
// Google Drive
// ------------------------------------------------------------------
async function g(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json())?.error?.message || ''; } catch { /* */ }
    const e: any = new Error(r.status === 404 ? 'No se encontró el archivo del consultorio (¿se borró o le quitaron el acceso?).' : `Google Drive respondió ${r.status}${msg ? ': ' + msg : ''}`);
    e.status = r.status;
    throw e;
  }
  return r;
}

export async function createSharedFile(token: string, doctorName: string, content: SharedOffice): Promise<string> {
  const boundary = `careapp${Math.random().toString(36).slice(2)}`;
  const meta = { name: `Vitafolio - Consultorio de ${doctorName} (compartido con secretaria).json`, mimeType: 'application/json', description: 'Agenda, datos básicos de pacientes y cobros. Sin historia clínica. Lo usa Vitafolio: no lo edite a mano.' };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(content)}\r\n--${boundary}--`;
  const r = await g(token, `${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  return (await r.json()).id;
}

export async function readShared(token: string, id: string): Promise<{ data: SharedOffice; modified: string }> {
  const meta = await (await g(token, `${API}/files/${id}?fields=modifiedTime,trashed`)).json();
  if (meta.trashed) throw new Error('El archivo del consultorio está en la papelera de Drive.');
  const data = await (await g(token, `${API}/files/${id}?alt=media`)).json();
  if (!isShared(data)) throw new Error('Ese archivo no es un consultorio de Vitafolio.');
  return { data, modified: meta.modifiedTime };
}

export async function modifiedTime(token: string, id: string): Promise<string> {
  return (await (await g(token, `${API}/files/${id}?fields=modifiedTime`)).json()).modifiedTime;
}

export async function writeShared(token: string, id: string, data: SharedOffice): Promise<void> {
  await g(token, `${UPLOAD}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(data) });
}

export async function shareWith(token: string, id: string, email: string, doctorName: string): Promise<string> {
  const msg = `${doctorName} le dio acceso a la agenda y los cobros del consultorio en Vitafolio. Abra Vitafolio, toque "Soy secretaria" y elija este archivo.`;
  const r = await g(token, `${API}/files/${id}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent(msg)}&fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
  });
  return (await r.json()).id;
}

export async function unshare(token: string, id: string, permissionId: string): Promise<void> {
  try { await g(token, `${API}/files/${id}/permissions/${permissionId}`, { method: 'DELETE' }); }
  catch (e: any) { if (e?.status !== 404) throw e; }
}
