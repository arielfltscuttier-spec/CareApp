import { getCurrency } from '../i18n';
/**
 * Cómo trabaja el médico en cada lugar: si cobra o no (público), sus coberturas
 * (particular, social, cada seguro) con precio de consulta y de control, y sus horarios.
 */
import type { DoctorProfile } from './doctor';

export type PlaceKind = 'privado' | 'publico';
export type VisitType = 'consulta' | 'control';
export type Modality = 'presencial' | 'domicilio' | 'telematica';
export const MODALITIES: Array<[Modality, string]> = [['presencial', 'Presencial'], ['domicilio', 'Domicilio'], ['telematica', 'Telemática']];
export const modalityLabel = (m?: Modality) => (MODALITIES.find(x => x[0] === m) || MODALITIES[0])[1];

export interface Coverage {
  id: string;
  name: string;       // Particular, Social, nombre del seguro o prepaga
  consult: number;    // Gs.
  control: number;    // Gs.
  home?: number;      // visita domiciliaria (0 o vacío = igual que la consulta)
  tele?: number;      // consulta telemática (0 o vacío = igual que la consulta)
  paysLater: boolean; // lo paga el seguro después: entra en la planilla de control
  inpatientDay?: number; // honorario por día de internación (seguros)
}

export interface WorkSchedule {
  id: string;
  days: number[];        // 0 = domingo … 6 = sábado
  from: string;          // HH:MM
  to: string;            // HH:MM
  mode: 'hora' | 'llegada'; // turnos con hora fija u orden de llegada
  slotMinutes: number;   // duración de cada turno (modo hora)
}

export interface PlaceSettings {
  kind: PlaceKind;
  coverages: Coverage[];
  schedules: WorkSchedule[];
}

export const PERSONAL_PLACE = 'personal';
export const SS_WORKPLACE = 'careapp_workplace_today';
export const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const DAY_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function newId(prefix = 'x'): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function defaultPlaceSettings(profile: DoctorProfile, placeId: string): PlaceSettings {
  const name = placeName(profile, placeId);
  const looksPublic = placeId !== PERSONAL_PLACE && /hospital|ministerio|mspbs|puesto de salud|usf|centro de salud/i.test(name);
  return {
    kind: looksPublic ? 'publico' : 'privado',
    coverages: looksPublic ? [] : [{ id: 'particular', name: 'Particular', consult: profile.defaultFee || 0, control: profile.defaultFee || 0, paysLater: false }],
    schedules: [],
  };
}

const sameName = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

/**
 * Ajustes de un lugar. En los lugares privados se suman los seguros cargados en Configuración
 * (salvo que ese lugar ya tenga uno con el mismo nombre y su propio precio).
 * withInsurers = false devuelve solo lo propio del lugar (para editarlo).
 */
export function placeSettings(profile: DoctorProfile, placeId: string | null | undefined, withInsurers = true): PlaceSettings {
  const id = placeId || PERSONAL_PLACE;
  const s = profile.places?.[id];
  const base = defaultPlaceSettings(profile, id);
  const own: PlaceSettings = !s ? base : {
    kind: s.kind === 'publico' ? 'publico' : 'privado',
    coverages: Array.isArray(s.coverages) ? s.coverages : base.coverages,
    schedules: Array.isArray(s.schedules) ? s.schedules : [],
  };
  if (!withInsurers || own.kind === 'publico') return own;
  const extra = (profile.insurers || []).filter(i => i.name.trim() && !own.coverages.some(c => sameName(c.name, i.name)));
  return extra.length ? { ...own, coverages: [...own.coverages, ...extra] } : own;
}

/** Busca el precio por día de internación de un seguro por su nombre (Configuración o algún lugar). */
export function findInsurer(profile: DoctorProfile, name: string | undefined): Coverage | undefined {
  if (!name?.trim()) return undefined;
  const all = [...(profile.insurers || []), ...Object.values(profile.places || {}).flatMap(p => p?.coverages || [])];
  return all.find(c => sameName(c.name, name) && c.inpatientDay) || all.find(c => sameName(c.name, name));
}

export function placeName(profile: DoctorProfile, placeId: string | null | undefined): string {
  if (!placeId || placeId === PERSONAL_PLACE) return 'Consultorio particular';
  return profile.letterheads.find(l => l.id === placeId)?.name || 'Lugar sin nombre';
}

export function listPlaces(profile: DoctorProfile): Array<{ id: string; name: string }> {
  return [{ id: PERSONAL_PLACE, name: 'Consultorio particular' }, ...profile.letterheads.map(l => ({ id: l.id, name: l.name }))];
}

export function coverageFee(c: Coverage | undefined, type: VisitType, modality: Modality = 'presencial'): number {
  if (!c) return 0;
  const base = type === 'control' ? c.control : c.consult;
  if (modality === 'domicilio' && c.home) return c.home;
  if (modality === 'telematica' && c.tele) return c.tele;
  return base;
}

/** Lugar elegido hoy en "¿Dónde trabajas hoy?". */
export function todayWorkplace(): string {
  try {
    return sessionStorage.getItem(SS_WORKPLACE) || PERSONAL_PLACE;
  } catch {
    return PERSONAL_PLACE;
  }
}

export function formatGs(n: number | undefined | null): string {
  return getCurrency() === 'BRL' ? `R$ ${moneyNumber(n)}` : `Gs. ${moneyNumber(n)}`;
}

/** Monto sin símbolo: guaraníes sin decimales (150.000); reales con centavos si los hay (87,50). */
export function moneyNumber(n: number | undefined | null): string {
  const x = Number(n) || 0;
  if (getCurrency() !== 'BRL') return Math.round(x).toLocaleString('es-PY');
  const cents = Math.round(x * 100) % 100 !== 0;
  return x.toLocaleString('pt-BR', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
}

/**
 * Lee un monto escrito por el médico. Guaraníes: solo dígitos ("150.000" → 150000).
 * Reales: admite centavos con coma ("87,50" → 87.5; "1.250,90" → 1250.9) o con punto ("87.50").
 */
export function parseGs(s: string | number): number {
  if (typeof s === 'number') return Number.isFinite(s) ? s : 0;
  const t = String(s ?? '').trim();
  if (getCurrency() !== 'BRL') return Number(t.replace(/\D/g, '')) || 0;
  let d = t.replace(/[^\d.,]/g, '');
  if (d.includes(',')) d = d.replace(/\./g, '').replace(',', '.');
  else if (!/\.\d{1,2}$/.test(d)) d = d.replace(/\./g, '');
  const v = Math.round((parseFloat(d) || 0) * 100) / 100;
  return v;
}

/** Mientras escribe: reformatea los miles, pero deja la coma y los centavos que va escribiendo (reales). */
export function typingMoney(raw: string): string {
  if (getCurrency() === 'BRL' && /[,.]\d{0,2}$/.test(raw.trim()) && /,/.test(raw)) {
    const [int, dec] = raw.replace(/[^\d,]/g, '').split(',');
    const n = Number(int || '0');
    return `${n.toLocaleString('pt-BR')},${(dec || '').slice(0, 2)}`;
  }
  const n = parseGs(raw);
  return n ? moneyNumber(n) : '';
}

export function minutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** aaaa-mm-dd en hora local. */
export function isoDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dateFromIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** dd/mm/aaaa (formato de las consultas) → aaaa-mm-dd. */
export function ddmmToIso(s: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
