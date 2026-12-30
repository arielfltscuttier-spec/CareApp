// "IA del programa" en la versión publicada (Cloudflare Pages Functions).
// Usa la misma lógica que el servidor de la PC (ai-core.mjs).
// Variables en Cloudflare (Settings > Variables and secrets):
//   GEMINI_API_KEY  (secreta)  clave de Google AI Studio
//   ALLOWED_EMAILS             Gmail de los médicos que pueden usarla, separados por coma
//   GEMINI_MODEL    (opcional)
//   AI_PER_MINUTE, AI_PER_DAY  (opcionales) límite de pedidos por cuenta, ver ai-limit.mjs
import { createAi, cleanMedia, aiErrorMessage, validStructured } from '../../../ai-core.mjs';
import { aiLimit } from '../../../ai-limit.mjs';
import { json, emailFromRequest, list } from '../../../license-core.mjs';
import formulary from '../../../public/formulary.json';

let ai = null;
let aiKey = '';

export async function onRequestPost({ request, env, params }) {
  const key = String(env.GEMINI_API_KEY || '').trim();
  if (!key) return json(503, { success: false, error: 'La IA del programa todavía no está configurada en la versión de internet. Elija otra IA en Configuración > Motor de IA.' });

  const email = await emailFromRequest(request);
  if (!email) return json(401, { success: false, error: 'Vuelva a entrar con Google para usar la IA del programa.' });
  if (!list(env.ALLOWED_EMAILS).includes(email)) return json(403, { success: false, error: 'Su cuenta no tiene habilitada la IA del programa. Puede usar su propia IA en Configuración > Motor de IA.' });

  if (!ai || aiKey !== key) {
    ai = createAi({ key, model: env.GEMINI_MODEL, formulary });
    aiKey = key;
  }
  let body;
  try { body = await request.json(); } catch { return json(400, { success: false, error: 'Pedido inválido.' }); }
  const action = params.action;
  if (action !== 'clinical-analysis' && action !== 'structured') return json(404, { success: false, error: 'Ruta no encontrada.' });
  const limit = await aiLimit(env, email);
  if (limit) return json(429, { success: false, error: limit });
  try {
    if (action === 'clinical-analysis') {
      const { analysis, model } = await ai.callGemini(body);
      return json(200, { success: true, analysis, source: model });
    }
    const media = cleanMedia(body?.media);
    if (!validStructured(body) || !media) return json(400, { success: false, error: 'Pedido inválido.' });
    const { analysis, model } = await ai.callGemini(body, { prompt: body.prompt, system: body.system, schema: body.schema, raw: true, media });
    return json(200, { success: true, data: analysis, source: model });
  } catch (e) {
    console.error('Fallo de la IA:', e?.message || e); // detalle técnico: solo en los registros de Cloudflare
    return json(502, { success: false, error: aiErrorMessage(e) });
  }
}
