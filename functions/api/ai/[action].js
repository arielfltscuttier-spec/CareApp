// "IA del programa" en la versión publicada (Cloudflare Pages Functions).
// Usa la misma lógica que el servidor de la PC (ai-core.mjs).
// Variables en Cloudflare (Settings > Variables and secrets):
//   GEMINI_API_KEY  (secreta)  clave de Google AI Studio
//   ALLOWED_EMAILS             Gmail de los médicos que pueden usarla, separados por coma
//   GEMINI_MODEL    (opcional)
import { createAi, cleanMedia } from '../../../ai-core.mjs';
import formulary from '../../../public/formulary.json';

const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

let ai = null;
let aiKey = '';
const verified = new Map(); // pase de Google -> { email, until }

async function emailFromToken(token) {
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

export async function onRequestPost({ request, env, params }) {
  const key = String(env.GEMINI_API_KEY || '').trim();
  if (!key) return json(503, { success: false, error: 'La IA del programa todavía no está configurada en la versión de internet. Elija otra IA en Configuración > Motor de IA.' });

  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const email = token ? await emailFromToken(token) : '';
  if (!email) return json(401, { success: false, error: 'Vuelva a entrar con Google para usar la IA del programa.' });
  const allowed = String(env.ALLOWED_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (!allowed.includes(email)) return json(403, { success: false, error: 'Su cuenta no tiene habilitada la IA del programa. Puede usar su propia IA en Configuración > Motor de IA.' });

  if (!ai || aiKey !== key) {
    ai = createAi({ key, model: env.GEMINI_MODEL, formulary });
    aiKey = key;
  }
  let body;
  try { body = await request.json(); } catch { return json(400, { success: false, error: 'Pedido inválido.' }); }
  const action = params.action;
  try {
    if (action === 'clinical-analysis') {
      const { analysis, model } = await ai.callGemini(body);
      return json(200, { success: true, analysis, source: model });
    }
    if (action === 'structured') {
      const media = cleanMedia(body?.media);
      if (!body || typeof body.prompt !== 'string' || !body.schema || body.prompt.length > 60000 || !media) return json(400, { success: false, error: 'Pedido inválido.' });
      const { analysis, model } = await ai.callGemini(body, { prompt: body.prompt, schema: body.schema, raw: true, media });
      return json(200, { success: true, data: analysis, source: model });
    }
    return json(404, { success: false, error: 'Ruta no encontrada.' });
  } catch (e) {
    return json(502, { success: false, error: `No se pudo obtener respuesta de la IA. ${e?.name === 'AbortError' ? 'Tiempo de espera agotado.' : e?.message || e}` });
  }
}
