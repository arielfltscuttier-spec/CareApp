// Licencias de Vitafolio: prueba gratis, cuenta paga y de por vida.
// Se guarda una ficha por Gmail en Cloudflare KV (enlace "LICENSES"). Sin KV la app queda abierta como antes.
// Variables (Cloudflare > Settings > Variables and secrets):
//   LIFETIME_EMAILS  Gmail con licencia de por vida (separados por coma)
//   ADMIN_EMAILS     Gmail que pueden activar cuentas desde Configuración (también son de por vida)
//   TRIAL_DAYS       días de prueba (7)       TRIAL_PATIENTS  pacientes de prueba (35)
//   CONTACT_URL      enlace para contratar (ej. https://wa.me/595…) — opcional
const DAY = 86400000;

export const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

const verified = new Map(); // pase de Google -> { email, until }
export async function emailFromRequest(request) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return '';
  const hit = verified.get(token);
  if (hit && hit.until > Date.now()) return hit.email;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return '';
  const data = await res.json().catch(() => ({}));
  const email = data.email_verified === false ? '' : String(data.email || '').toLowerCase();
  if (verified.size > 500) verified.clear();
  if (email) verified.set(token, { email, until: Date.now() + 10 * 60 * 1000 });
  return email;
}

export const list = v => String(v || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
export const isAdmin = (env, email) => list(env.ADMIN_EMAILS).includes(email);
const key = email => `lic:${email}`;

export async function readRecord(env, email) {
  const raw = await env.LICENSES.get(key(email));
  if (raw) { try { return JSON.parse(raw); } catch { /* ficha dañada: se rehace */ } }
  const rec = { email, plan: 'trial', start: new Date().toISOString(), patients: 0 };
  await env.LICENSES.put(key(email), JSON.stringify(rec));
  return rec;
}
export const writeRecord = (env, rec) => env.LICENSES.put(key(rec.email), JSON.stringify(rec));

/** Fin del día pagado, en hora de Paraguay y São Paulo (UTC-3) y no en la del servidor. */
export const paidUntilMs = until => new Date(`${until}T23:59:59-03:00`).getTime();

/** Lo que la app necesita saber de la cuenta. */
export function statusOf(env, rec) {
  const days = Number(env.TRIAL_DAYS) || 7;
  const limit = Number(env.TRIAL_PATIENTS) || 35;
  const contact = String(env.CONTACT_URL || '').trim() || undefined;
  const admin = isAdmin(env, rec.email);
  const base = { mode: 'managed', email: rec.email, admin, contact, patients: rec.patients || 0 };
  if (admin || list(env.LIFETIME_EMAILS).includes(rec.email) || rec.plan === 'lifetime') return { ...base, plan: 'lifetime', active: true, canAddPatients: true };
  if (rec.plan === 'paid') {
    const ok = !!rec.until && paidUntilMs(rec.until) >= Date.now();
    return { ...base, plan: 'paid', until: rec.until, active: ok, canAddPatients: ok };
  }
  if (rec.plan === 'blocked') return { ...base, plan: 'blocked', active: false, canAddPatients: false };
  const ends = new Date(rec.start).getTime() + days * DAY;
  const msLeft = ends - Date.now();
  const active = msLeft > 0;
  return {
    ...base, plan: 'trial', trialEnds: new Date(ends).toISOString(), daysLeft: Math.max(0, Math.ceil(msLeft / DAY)),
    patientLimit: limit, active, canAddPatients: active && (rec.patients || 0) < limit,
  };
}
