// Solo para ADMIN_EMAILS: ver las cuentas y activar pago, de por vida, prueba de nuevo o bloquear.
import { json, emailFromRequest, isAdmin, readRecord, writeRecord, statusOf } from '../../../license-core.mjs';

async function guard(request, env) {
  if (!env.LICENSES) return { res: json(503, { error: 'Falta enlazar el espacio LICENSES en Cloudflare.' }) };
  const email = await emailFromRequest(request);
  if (!email || !isAdmin(env, email)) return { res: json(403, { error: 'Solo el administrador puede ver esto.' }) };
  return { email };
}

export async function onRequestGet({ request, env }) {
  const g = await guard(request, env); if (g.res) return g.res;
  const out = [];
  let cursor;
  do {
    const page = await env.LICENSES.list({ prefix: 'lic:', cursor });
    for (const k of page.keys) {
      const raw = await env.LICENSES.get(k.name);
      try { const rec = JSON.parse(raw); out.push({ ...statusOf(env, rec), start: rec.start, seen: rec.seen, note: rec.note }); } catch { /* ignorar */ }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && out.length < 2000);
  out.sort((a, b) => String(b.start).localeCompare(String(a.start)));
  return json(200, { accounts: out });
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env); if (g.res) return g.res;
  const b = await request.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(400, { error: 'Correo inválido.' });
  const rec = await readRecord(env, email);
  if (b.plan === 'paid') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.until || ''))) return json(400, { error: 'Falta la fecha hasta cuándo pagó.' });
    rec.plan = 'paid'; rec.until = b.until;
  } else if (b.plan === 'lifetime' || b.plan === 'blocked') { rec.plan = b.plan; delete rec.until; }
  else if (b.plan === 'trial') { rec.plan = 'trial'; rec.start = new Date().toISOString(); rec.patients = 0; delete rec.until; }
  else return json(400, { error: 'Plan inválido.' });
  if (typeof b.note === 'string') rec.note = b.note.slice(0, 200);
  rec.changedBy = g.email; rec.changedAt = new Date().toISOString();
  await writeRecord(env, rec);
  return json(200, statusOf(env, rec));
}
