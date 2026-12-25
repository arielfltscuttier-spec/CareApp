/**
 * Licencia de Vitafolio: prueba gratis (7 días o 35 pacientes), cuenta paga o de por vida.
 * La decide el servidor (functions/api/license). Sin servidor (PC, desarrollo) la app queda abierta.
 */
import { getAccessToken } from './googleAuth';

export interface LicenseStatus {
  mode: 'open' | 'managed';
  plan?: 'trial' | 'paid' | 'lifetime' | 'blocked';
  active: boolean;
  canAddPatients: boolean;
  email?: string;
  admin?: boolean;
  contact?: string;
  patients?: number;
  patientLimit?: number;
  daysLeft?: number;
  trialEnds?: string;
  until?: string;
}

export interface AdminAccount extends LicenseStatus { start?: string; seen?: string; note?: string }

export const OPEN: LicenseStatus = { mode: 'open', active: true, canAddPatients: true };
const LS = 'careapp_license';

/** Última respuesta guardada (sirve sin internet). */
export function cachedLicense(email: string): LicenseStatus | null {
  try {
    const x = JSON.parse(localStorage.getItem(LS) || 'null');
    return x && x.email === email ? x : null;
  } catch { return null; }
}

async function headers() {
  const t = await getAccessToken(false);
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` };
}

/** Pide el estado y avisa cuántos pacientes tiene el médico. null = no se pudo preguntar. */
export async function fetchLicense(patients: number): Promise<LicenseStatus | null> {
  try {
    const res = await fetch('/api/license', { method: 'POST', headers: await headers(), body: JSON.stringify({ patients }) });
    if (res.status === 404 || res.status === 405) return OPEN; // sin servidor de licencias
    if (!res.ok) return null;
    const ct = res.headers.get('Content-Type') || '';
    if (!ct.includes('json')) return OPEN; // servidor de desarrollo
    const s = (await res.json()) as LicenseStatus;
    try { if (s.mode === 'managed') localStorage.setItem(LS, JSON.stringify(s)); else localStorage.removeItem(LS); } catch { /* ignorar */ }
    return s;
  } catch { return null; }
}

export async function adminList(): Promise<AdminAccount[]> {
  const res = await fetch('/api/license/admin', { headers: await headers() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data.accounts || [];
}

export async function adminSet(email: string, plan: 'paid' | 'lifetime' | 'trial' | 'blocked', until?: string, note?: string): Promise<void> {
  const res = await fetch('/api/license/admin', { method: 'POST', headers: await headers(), body: JSON.stringify({ email, plan, until, note }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
}

/** Pacientes que cuentan para la prueba. */
export const countPatients = (list: unknown[]) => list.length;

/** Fin del día pagado, en hora de Paraguay y São Paulo (UTC-3): igual que el servidor (license-core.mjs). */
export const paidUntilMs = (until: string) => Date.parse(`${until}T23:59:59-03:00`);

/** Corrige el estado con el reloj: la prueba o el pago pueden vencer con la app abierta. */
export function effective(s: LicenseStatus | null): LicenseStatus | null {
  if (!s || s.mode !== 'managed' || !s.active) return s;
  const now = Date.now();
  if (s.plan === 'trial' && s.trialEnds && Date.parse(s.trialEnds) <= now) return { ...s, active: false, canAddPatients: false, daysLeft: 0 };
  if (s.plan === 'paid' && s.until && paidUntilMs(s.until) < now) return { ...s, active: false, canAddPatients: false };
  return s;
}

/** ¿Se puede guardar este cambio? Devuelve el motivo si no. */
export function blockReason(raw: LicenseStatus | null, before: number, after: number): string {
  const s = effective(raw);
  if (!s || s.mode !== 'managed') return '';
  if (!s.active) return s.plan === 'trial'
    ? 'Terminó su prueba gratis. Puede ver, imprimir y bajar sus datos; para seguir cargando, contrate Vitafolio.'
    : s.plan === 'paid' ? 'Su suscripción venció. Puede ver, imprimir y bajar sus datos; renuévela para seguir cargando.'
    : 'Su cuenta está suspendida. Puede ver, imprimir y bajar sus datos.';
  if (after > before && (!s.canAddPatients || (s.plan === 'trial' && s.patientLimit && after > s.patientLimit)))
    return `La prueba gratis permite hasta ${s.patientLimit} pacientes. Puede seguir atendiendo a los que ya cargó; para agregar más, contrate Vitafolio.`;
  return '';
}

// Estado vigente (lo fija App) para que los botones de "nuevo" avisen antes de que el médico escriba.
let current: LicenseStatus | null = null;
export const setCurrentLicense = (s: LicenseStatus | null) => { current = s; };
/** Motivo para no empezar algo nuevo ('' = se puede). `adding` = va a crear un paciente. */
export const licenseGate = (patients: number, adding = false) => blockReason(current, patients, adding ? patients + 1 : patients);
