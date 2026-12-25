import { afterEach, describe, expect, it, vi } from 'vitest';
import { statusOf, paidUntilMs } from '../license-core.mjs';
import { paidUntilMs as paidUntilMsApp, effective, blockReason } from '../src/services/license';
import { aiLimit } from '../ai-limit.mjs';
import { handleGet, handlePost } from '../feedback-core.mjs';
import { onRequestPost as ai } from '../functions/api/ai/[action].js';

// Correos inventados: el "pase" de Google simulado es la parte de adelante del correo.
const google = () => vi.stubGlobal('fetch', vi.fn(async (url, o) => {
  if (!String(url).includes('userinfo')) throw new Error(`Llamada inesperada: ${url}`);
  const who = o.headers.Authorization.slice(7);
  return who === 'malo' ? new Response('', { status: 401 }) : Response.json({ email: `${who}@example.com`, email_verified: true });
}));
const kv = () => {
  const m = new Map();
  return {
    m, get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); },
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }),
  };
};
const req = (who, body, url = 'https://x.test/') => new Request(url, { method: body ? 'POST' : 'GET', headers: who ? { Authorization: `Bearer ${who}` } : {}, body: body && JSON.stringify(body) });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('licencias', () => {
  const at = iso => vi.useFakeTimers({ now: new Date(iso) });
  it('lo pagado vale hasta la medianoche de Paraguay, igual en el servidor y en la app', () => {
    expect(paidUntilMs('2027-01-10')).toBe(paidUntilMsApp('2027-01-10'));
    const rec = { email: 'a@example.com', plan: 'paid', until: '2027-01-10' };
    at('2027-01-10T23:59:00-03:00');
    const s = statusOf({}, rec);
    expect(s.active).toBe(true);
    vi.setSystemTime(new Date('2027-01-11T00:00:00-03:00'));
    expect(statusOf({}, rec).active).toBe(false);
    expect(effective(s).active).toBe(false);
  });
  it('prueba: 7 días o 35 pacientes', () => {
    at('2026-12-20T12:00:00-03:00');
    const rec = d => ({ email: 'a@example.com', plan: 'trial', start: new Date(Date.now() - d * 86400000).toISOString(), patients: 3 });
    expect(statusOf({}, rec(6))).toMatchObject({ active: true, daysLeft: 1, canAddPatients: true });
    expect(statusOf({}, rec(7)).active).toBe(false);
    expect(statusOf({}, { ...rec(1), patients: 35 })).toMatchObject({ active: true, canAddPatients: false });
  });
  it('administrador y de por vida nunca vencen; bloqueado no entra', () => {
    const rec = { email: 'a@example.com', plan: 'trial', start: '2020-01-01' };
    expect(statusOf({ LIFETIME_EMAILS: 'A@example.com' }, rec)).toMatchObject({ active: true, plan: 'lifetime' });
    expect(statusOf({ ADMIN_EMAILS: 'a@example.com' }, rec)).toMatchObject({ active: true, admin: true });
    expect(statusOf({}, { ...rec, plan: 'blocked' }).active).toBe(false);
  });
  it('vencida: no deja cargar; sin servidor de licencias queda abierta', () => {
    expect(blockReason({ mode: 'managed', plan: 'paid', active: false, canAddPatients: false }, 3, 3)).not.toBe('');
    expect(blockReason({ mode: 'open', active: true, canAddPatients: true }, 3, 400)).toBe('');
  });
});

describe('IA del programa', () => {
  const env = { GEMINI_API_KEY: 'inventada', ALLOWED_EMAILS: 'ana@example.com' };
  const call = async (who, action = 'structured') => (await ai({ request: req(who, {}), env, params: { action } })).status;
  it('solo cuentas habilitadas', async () => {
    google();
    expect(await call('')).toBe(401);
    expect(await call('malo')).toBe(401);
    expect(await call('otro')).toBe(403);
    expect(await call('ana', 'inventada')).toBe(404);
    expect(await call('ana')).toBe(400); // pasó los controles; el pedido está vacío
  });
  it('límite por minuto y por día, por cuenta', async () => {
    const store = kv(), e = { LICENSES: store, AI_PER_MINUTE: '3', AI_PER_DAY: '4' }, t = Date.parse('2026-12-20T12:00:00-03:00');
    for (let i = 0; i < 3; i++) expect(await aiLimit(e, 'lim@example.com', t)).toBe('');
    expect(await aiLimit(e, 'lim@example.com', t)).toMatch(/minuto/);
    expect(await aiLimit(e, 'otra@example.com', t)).toBe('');
    expect(await aiLimit(e, 'lim@example.com', t + 61000)).toBe('');
    expect(await aiLimit(e, 'lim@example.com', t + 62000)).toMatch(/hoy/);
    expect(await aiLimit(e, 'lim@example.com', t + 86400000)).toBe('');
  });
  it('si el almacenamiento falla no corta la IA', async () => {
    expect(await aiLimit({ LICENSES: { get: () => { throw new Error('caído'); } } }, 'kv@example.com')).toBe('');
  });
});

describe('buzón de mensajes', () => {
  it('cada médico ve solo lo suyo; todo, solo el administrador', async () => {
    google();
    const env = { FEEDBACK: kv(), ADMIN_EMAILS: 'jefe@example.com' };
    const post = (who, b) => handlePost({ request: req(who, b), env });
    const get = async (who, q = '') => { const r = await handleGet({ request: req(who, null, `https://x.test/${q}`), env }); return [r.status, (await r.json()).messages?.length]; };
    expect((await post('ana', { kind: 'mejora', text: 'Una idea' })).status).toBe(200);
    expect((await post('beto', { kind: 'queja', text: 'Un problema' })).status).toBe(200);
    expect((await post('', { kind: 'queja', text: 'Un problema' })).status).toBe(401);
    expect((await post('ana', { kind: 'otra', text: 'Una idea' })).status).toBe(400);
    expect(await get('ana')).toEqual([200, 1]);
    expect((await get('ana', '?all=1'))[0]).toBe(403);
    expect(await get('jefe', '?all=1')).toEqual([200, 2]);
    const id = [...env.FEEDBACK.m.keys()][0];
    expect((await post('ana', { id, reply: 'Hola' })).status).toBe(403);
    expect((await post('jefe', { id, reply: 'Hola', status: 'visto' })).status).toBe(200);
  });
  it('máximo 20 mensajes por día', async () => {
    google();
    const env = { FEEDBACK: kv() };
    const post = () => handlePost({ request: req('caro', { kind: 'consulta', text: 'Hola hola' }), env });
    for (let i = 0; i < 20; i++) expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(429);
  });
});
