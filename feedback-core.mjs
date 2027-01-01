// Mensajes de los médicos (consultas, mejoras y quejas) al administrador de Vitafolio.
// Se guardan en Cloudflare KV: enlace "FEEDBACK" o, si no existe, el mismo "LICENSES".
// Cada médico ve solo los suyos; la lista completa es solo para ADMIN_EMAILS.
import { json, emailFromRequest, isAdmin } from './license-core.mjs';

const KINDS = ['mejora', 'queja', 'consulta'];
const STATUSES = ['nuevo', 'visto', 'en-curso', 'hecho'];
const MAX_TEXT = 3000;
const MAX_PER_DAY = 20;
const PREFIX = 'msg:';

const store = env => env.FEEDBACK || env.LICENSES;
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const contactOf = env => String(env.CONTACT_URL || '').trim() || undefined;

async function listAll(kv, prefix, max) {
  const keys = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    keys.push(...page.keys.map(k => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && keys.length < 5000);
  // La clave termina en la fecha: las más nuevas primero, sin mezclar por correo.
  const when = k => k.slice(k.lastIndexOf(':') + 1);
  keys.sort((a, b) => when(b).localeCompare(when(a)));
  const raws = await Promise.all(keys.slice(0, max).map(k => kv.get(k)));
  const out = [];
  for (const raw of raws) { try { if (raw) out.push(JSON.parse(raw)); } catch { /* mensaje dañado: se saltea */ } }
  return out;
}

/** GET: mis mensajes. GET ?all=1: todos (solo administrador). */
export async function handleGet({ request, env }) {
  const kv = store(env);
  const contact = contactOf(env);
  if (!kv) return json(200, { enabled: false, admin: false, contact, messages: [] });
  const email = await emailFromRequest(request);
  if (!email) return json(401, { error: 'Vuelva a entrar con Google.' });
  const admin = isAdmin(env, email);
  if (new URL(request.url).searchParams.get('all')) {
    if (!admin) return json(403, { error: 'Solo el administrador puede ver esto.' });
    return json(200, { enabled: true, admin, contact, messages: await listAll(kv, PREFIX, 500) });
  }
  return json(200, { enabled: true, admin, contact, messages: await listAll(kv, `${PREFIX}${email}:`, 100) });
}

/** POST { kind, text }: manda un mensaje. POST { id, status?, reply? }: respuesta (solo administrador). */
export async function handlePost({ request, env }) {
  const kv = store(env);
  if (!kv) return json(503, { error: 'El buzón todavía no está encendido.' });
  const email = await emailFromRequest(request);
  if (!email) return json(401, { error: 'Vuelva a entrar con Google.' });
  const b = (await request.json().catch(() => null)) || {};

  if (b.id !== undefined) {
    if (!isAdmin(env, email)) return json(403, { error: 'Solo el administrador puede ver esto.' });
    const id = String(b.id);
    const raw = id.startsWith(PREFIX) ? await kv.get(id) : null;
    if (!raw) return json(404, { error: 'No se encontró el mensaje.' });
    const msg = JSON.parse(raw);
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) return json(400, { error: 'Pedido inválido.' });
      msg.status = b.status;
    }
    if (typeof b.reply === 'string') {
      msg.reply = clip(b.reply, MAX_TEXT);
      msg.repliedAt = msg.reply ? new Date().toISOString() : undefined;
    }
    await kv.put(id, JSON.stringify(msg));
    return json(200, { message: msg });
  }

  const text = clip(b.text, MAX_TEXT);
  if (!KINDS.includes(b.kind) || text.length < 3) return json(400, { error: 'Escriba su mensaje.' });
  const at = new Date().toISOString();
  const mine = await kv.list({ prefix: `${PREFIX}${email}:` });
  const today = mine.keys.filter(k => k.name.includes(`:${at.slice(0, 10).replace(/-/g, '')}`)).length;
  if (today >= MAX_PER_DAY) return json(429, { error: 'Ya mandó muchos mensajes hoy. Pruebe mañana.' });
  // Fecha sin signos + azar, para que dos mensajes del mismo instante no se pisen.
  const id = `${PREFIX}${email}:${at.replace(/\D/g, '')}${crypto.randomUUID().slice(0, 6)}`;
  const msg = { id, email, kind: b.kind, text, at, status: 'nuevo', name: clip(b.name, 120), specialty: clip(b.specialty, 120), device: clip(b.device, 60) };
  await kv.put(id, JSON.stringify(msg));
  return json(200, { message: msg });
}
