/**
 * Motores de IA elegibles por cada médico en Configuración.
 *
 * - "En la ficha": la app llama directo al motor con la clave del médico y muestra
 *   el resultado ordenado (diagnósticos, estudios, receta) con botones para agregarlo.
 * - "En su página": se copia el caso sin nombre ni C.I. y se abre la página de esa IA.
 *
 * Las claves se guardan solo en este equipo (no se sincronizan ni van en respaldos).
 */
import Anthropic from '@anthropic-ai/sdk';

export type EngineId =
  | 'gemini' | 'claude' | 'chatgpt' | 'servidor' | 'omniroute'
  | 'openevidence' | 'glass' | 'arkangel' | 'consensus';

export interface EngineInfo {
  id: EngineId;
  name: string;
  /** Puede responder dentro de la ficha (con clave, o el servidor del programa). */
  api: boolean;
  /** Página web donde se pega el caso. */
  web?: string;
  defaultModel?: string;
  keyUrl?: string;
  keyNote?: string;
  note: string;
  /** Solo existe en la PC del médico (programa propio instalado ahí). No se ofrece en internet ni en celulares. */
  local?: boolean;
  defaultUrl?: string;
}

export const ENGINES: EngineInfo[] = [
  { id: 'gemini', name: 'Gemini', api: true, web: 'https://gemini.google.com/app', defaultModel: 'gemini-flash-latest',
    keyUrl: 'https://aistudio.google.com/apikey', keyNote: 'Clave gratis con su cuenta de Google (tiene un límite diario).',
    note: 'De Google. Con clave responde dentro de la ficha; sin clave abre su página.' },
  { id: 'claude', name: 'Claude', api: true, web: 'https://claude.ai/new', defaultModel: 'claude-opus-5-5',
    keyUrl: 'https://console.anthropic.com/settings/keys', keyNote: 'Clave de pago por uso (se carga saldo en la cuenta de Anthropic).',
    note: 'De Anthropic. Con clave responde dentro de la ficha; sin clave abre su página.' },
  { id: 'chatgpt', name: 'ChatGPT', api: true, web: 'https://chatgpt.com/', defaultModel: 'gpt-5-mini',
    keyUrl: 'https://platform.openai.com/api-keys', keyNote: 'Clave de pago por uso (se carga saldo en la cuenta de OpenAI).',
    note: 'De OpenAI. Con clave responde dentro de la ficha; sin clave abre su página.' },
  { id: 'servidor', name: 'IA del programa', api: true,
    note: 'Usa la clave configurada en el programa de la PC (archivo .env.local). Solo funciona en la versión de PC.' },
  { id: 'omniroute', name: 'OmniRoute (local)', api: true, local: true, defaultModel: 'Programar', defaultUrl: 'http://localhost:20128/v1',
    keyUrl: 'http://localhost:20128', keyNote: 'La clave se crea en el "Gestor de API" de OmniRoute, en esta PC.',
    note: 'Solo en esta PC / uso personal. Usa el programa OmniRoute instalado en esta computadora (prueba varios modelos en orden). En otra PC, celular o la versión de internet no aparece.' },
  { id: 'openevidence', name: 'OpenEvidence', api: false, web: 'https://www.openevidence.com/', note: 'Respuestas con bibliografía. Gratis con registro médico.' },
  { id: 'glass', name: 'Glass Health', api: false, web: 'https://glass.health/', note: 'Diagnósticos diferenciales y planes. Versión gratuita.' },
  { id: 'arkangel', name: 'Arkangel', api: false, web: 'https://arkangel.ai/', note: 'Asistente clínico en español. Versión gratuita.' },
  { id: 'consensus', name: 'Consensus', api: false, web: 'https://consensus.app/', note: 'Busca y resume estudios científicos.' },
];

export const engineInfo = (id: string) => ENGINES.find(e => e.id === id);

export interface AiPrefs {
  selected: EngineId[];
  keys: Partial<Record<EngineId, string>>;
  models: Partial<Record<EngineId, string>>;
  /** Dirección propia de un motor (solo OmniRoute). */
  urls?: Partial<Record<EngineId, string>>;
}

/** ¿La app está abierta en esta misma PC (programa local o npm run dev)? */
export const isThisPc = () => {
  try { return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname); } catch { return false; }
};

/** ¿Se ofrece este motor aquí? Los motores "local" solo en la PC del médico. */
export const engineAvailableHere = (id: EngineId) => !engineInfo(id)?.local || isThisPc();

const LS_AI = 'careapp_ai_v1';
export const DEFAULT_AI_PREFS: AiPrefs = { selected: ['servidor', 'openevidence', 'glass', 'arkangel', 'consensus'], keys: {}, models: {} };

export function loadAiPrefs(): AiPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_AI) || 'null');
    if (raw && Array.isArray(raw.selected)) {
      return { selected: raw.selected.filter((x: string) => engineInfo(x)), keys: raw.keys || {}, models: raw.models || {}, urls: raw.urls || {} };
    }
  } catch { /* sin datos guardados */ }
  return { ...DEFAULT_AI_PREFS, keys: {}, models: {}, urls: {} };
}

export function saveAiPrefs(p: AiPrefs) {
  try { localStorage.setItem(LS_AI, JSON.stringify(p)); } catch { /* almacenamiento bloqueado */ }
  window.dispatchEvent(new CustomEvent('careapp:ai-prefs'));
}

/** ¿Este motor responde dentro de la ficha con lo configurado? */
export function runsInApp(id: EngineId, prefs: AiPrefs): boolean {
  if (id === 'servidor') return true;
  if (!engineAvailableHere(id)) return false;
  const e = engineInfo(id);
  return !!e?.api && !!prefs.keys[id]?.trim();
}

/** Primer motor elegido que responde dentro de la ficha (para los botones "IA: evaluar…"). */
export const defaultInAppEngine = (prefs = loadAiPrefs()) => prefs.selected.find(id => runsInApp(id, prefs));

// ---------------------------------------------------------------
// Pedido y respuesta (mismo formato que el servidor del programa)
// ---------------------------------------------------------------
export const STUDY_TYPE_LIST = [
  'Laboratorio Clínico', 'Ecografía', 'Radiografía (Rayos X)', 'Tomografía (TAC)', 'Resonancia (RMN)',
  'Estudios cardiológicos (ECG, Holter, Eco)', 'Endoscopía digestiva', 'Otros',
];
export const PRESENTATION_LIST = ['Comp', 'Cáps', 'Amp', 'Frasco', 'Sobre', 'Gotas', 'Crema', 'Supositorio', 'Inhalador', 'Jarabe', 'Otro'];

const str = { type: 'string' };
const obj = (props: Record<string, unknown>) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
/** Esquema JSON estándar (Claude y ChatGPT). */
const JSON_SCHEMA = obj({
  summary: str,
  suspicions: { type: 'array', items: obj({ diagnosis: str, cie10: str, probability: str, kind: str, rationale: str }) },
  redFlags: { type: 'array', items: str },
  studies: { type: 'array', items: obj({ type: str, content: str, justification: str }) },
  medications: { type: 'array', items: obj({ drug: str, conc: str, presentation: str, qty: str, dose: str, freq: str, duration: str, route: str, reason: str, warning: str, warningLevel: str }) },
  guidance: str,
});
/** Mismo esquema en el formato de Google. */
const toGoogle = (s: any): any => {
  const out: any = { type: String(s.type).toUpperCase() };
  if (s.properties) {
    out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toGoogle(v)]));
    out.required = s.required;
  }
  if (s.items) out.items = toGoogle(s.items);
  return out;
};

const strip = (s: unknown) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

interface FormEntry { g: string; forms: Array<{ f: string; c: string[] }> }
let formulary: Promise<FormEntry[]> | null = null;
const loadFormulary = (): Promise<FormEntry[]> => (formulary ??= fetch(`${import.meta.env.BASE_URL}formulary.json`).then(r => (r.ok ? r.json() : [])).catch(() => []));

function checkAvailability(m: any, index: Map<string, FormEntry>) {
  const key = strip(m.drug).replace(/\s*\+\s*/g, '+').replace(/\s*\(.*?\)\s*/g, '');
  let entry = index.get(key);
  if (!entry && key.includes('+')) {
    const parts = key.split('+').sort().join('+');
    for (const [k, v] of index) if (k.includes('+') && k.split('+').sort().join('+') === parts) { entry = v; break; }
  }
  if (!entry) for (const [k, v] of index) if (k.startsWith(key + ' ') || key.startsWith(k + ' ') || k.replace(/\s*\(.*?\)\s*/g, '') === key) { entry = v; break; }
  if (!entry) return { inCatalog: false, drug: '', note: 'No figura en el catálogo: verificar que exista en Paraguay.' };
  const form = entry.forms.find(f => strip(f.f) === strip(m.presentation));
  if (!form) return { inCatalog: true, drug: entry.g, note: `Presentación no habitual para este fármaco (habituales: ${entry.forms.map(f => f.f).join(', ')}). Verificar.` };
  const conc = strip(m.conc).replace(/\s+/g, '');
  if (!form.c.some(c => strip(c).replace(/\s+/g, '') === conc)) return { inCatalog: true, drug: entry.g, note: `Concentración no habitual (habituales: ${form.c.join(', ')}). Verificar.` };
  return { inCatalog: true, drug: entry.g, note: '' };
}

async function normalizeAnalysis(a: any) {
  const list = await loadFormulary();
  const index = new Map<string, FormEntry>(list.map(e => [strip(e.g).replace(/\s*\+\s*/g, '+'), e]));
  const arr = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  const level = (w: unknown) => {
    const s = strip(w);
    return s.startsWith('contra') ? 'contraindicated' : s.startsWith('prec') || s.startsWith('caut') ? 'caution' : 'none';
  };
  return {
    summary: String(a?.summary || ''),
    suspicions: arr(a?.suspicions).map(s => ({ ...s, cie10: String(s.cie10 || '').trim(), kind: strip(s.kind).startsWith('dif') ? 'differential' : 'principal' })),
    redFlags: arr(a?.redFlags).map(String),
    studies: arr(a?.studies).map(s => ({ ...s, type: STUDY_TYPE_LIST.includes(s.type) ? s.type : 'Otros' })),
    medications: arr(a?.medications).map(m => {
      const chk = list.length ? checkAvailability(m, index) : { inCatalog: true, drug: '', note: '' };
      return {
        ...m,
        drug: chk.drug || m.drug,
        presentation: PRESENTATION_LIST.includes(m.presentation) ? m.presentation : (PRESENTATION_LIST.find(p => strip(p) === strip(m.presentation)) || 'Otro'),
        warningLevel: level(m.warningLevel),
        inCatalog: chk.inCatalog,
        availabilityNote: chk.note,
      };
    }),
    guidance: String(a?.guidance || ''),
  };
}

async function buildPrompt(mode: 'consult' | 'admission', patient: { gender: string; age: string }, dossier: string) {
  const list = await loadFormulary();
  const catalog = list.map(e => `${e.g} [${e.forms.map(f => `${f.f}: ${f.c.join(', ')}`).join(' | ')}]`).join('\n');
  const today = new Date().toLocaleDateString('es-PY', { day: '2-digit', month: 'long', year: 'numeric' });
  const g = strip(patient.gender);
  const sex = g.startsWith('m') ? 'masculino' : g.startsWith('f') ? 'femenino' : 'no especificado';
  const header = `Paciente: sexo ${sex}, edad ${patient.age || 'no especificada'} años. Fecha de hoy: ${today} (Paraguay).`;
  const task = mode === 'admission'
    ? 'Evalúa TODA la internación de este paciente (ingreso, cada evolución diaria, signos vitales, laboratorios, imágenes, indicaciones vigentes y antecedentes). Analiza la tendencia clínica (mejoría, estancamiento, deterioro), la respuesta al tratamiento actual, si los diagnósticos están bien ordenados por gravedad, qué falta (estudios pendientes, profilaxis de tromboembolismo y gastroprotección si corresponden, ajustes de antibióticos según evolución, hidratación, dieta, controles) y qué conviene indicar hoy.'
    : 'Evalúa esta consulta ambulatoria con TODOS los datos cargados (motivo, enfermedad actual, examen físico, signos vitales, antecedentes con su tiempo, tratamiento y cumplimiento, diagnósticos y receta ya cargados, estudios y resultados, consultas anteriores y recurrencias).';
  return `Eres un médico internista consultor que trabaja en Paraguay y asesora a otro médico, que tomará la decisión final. ${task}

${header}

REGLAS
1. Sospechas diagnósticas: devuelve entre 1 y 3 de tipo "principal" y hasta 4 de tipo "diferencial" (campo "kind"), cada una con código CIE-10 correcto (ej. "J03.9"), probabilidad ("Alta", "Media" o "Baja") y una justificación breve. Si ya hay diagnósticos cargados, tenlos en cuenta y no los repitas salvo que los cuestiones.
2. Contexto local: considera la epidemiología de Paraguay y la época del año (dengue, chikungunya, zika, leptospirosis, fiebre amarilla, influenza y otros virus respiratorios, COVID-19, tuberculosis, Chagas, leishmaniasis, parasitosis, intoxicaciones, etc.) cuando el cuadro lo justifique.
3. Estudios: solo los que aporten decisión. Cada uno con "type" exactamente uno de: ${STUDY_TYPE_LIST.join(' | ')}; y "content" con el detalle concreto listo para pedir (ej. "Hemograma, PCR, glucemia, urea, creatinina, GOT, GPT"). No repitas estudios ya solicitados; si hay resultados cargados, interprétalos.
4. Medicación sugerida: usa SIEMPRE nombre genérico (principio activo), nunca marcas. Elige SOLO medicamentos y presentaciones del CATÁLOGO de abajo (lo que existe en Paraguay); respeta forma y concentración del catálogo. Si el catálogo no tiene una opción adecuada, no la inventes: omítela y menciónalo en "guidance". Para asociaciones fijas usa el nombre con " + " tal como figura en el catálogo.
   Cada medicamento con dosis CONCRETA ajustada a edad, peso si consta, función renal/hepática, embarazo y comorbilidades: "dose" (ej. "1 comp"), "freq" (ej. "cada 12 horas"), "duration" (ej. "7 días"; en internación puede ser "hasta nueva evaluación"), "qty" (unidades a dispensar, solo el número; en internación puede ir vacío) y "route" (VO, EV, IM, SC, SNG, NBZ, etc.). "presentation" exactamente una de: ${PRESENTATION_LIST.join(' | ')}.
   En "warning" escribe contraindicaciones, interacciones con la medicación actual, alergias del paciente y precauciones que apliquen (una línea); "warningLevel" = "ninguna", "precaucion" o "contraindicado". Si hay alergia o contraindicación absoluta, NO lo sugieras.
5. Banderas rojas: lista breve de signos de alarma que obliguen a derivar o internar.
6. "summary": la impresión clínica en 1 o 2 líneas. "guidance": orientación terapéutica y de seguimiento breve (no medicamentos con dosis, esos van en "medications").
7. Todo es una SUGERENCIA para un médico: NO expliques qué es cada enfermedad ni repitas los datos del caso. Sé concreto y breve: "summary" máximo 2 líneas; cada justificación máximo 15 palabras; "guidance" máximo 4 viñetas cortas y accionables (qué cambiar, qué controlar y cuándo). Ten en cuenta para qué diagnóstico es cada medicamento que ya toma, las metas que fijó el médico y los seguimientos por enfermedad (GOLD, ESC, ADA…). Responde en español, en JSON con el esquema indicado.

CATÁLOGO DE MEDICAMENTOS DISPONIBLES EN PARAGUAY (genérico [forma: concentraciones])
${catalog}

DATOS CLÍNICOS
${String(dossier || '').slice(0, 60000)}`;
}

// ---------------------------------------------------------------
// Llamadas a cada motor
// ---------------------------------------------------------------
async function callGemini(key: string, model: string, prompt: string, schema: any = JSON_SCHEMA) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: toGoogle(schema), temperature: 0.2, maxOutputTokens: 16384 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 400 && /api key/i.test(msg)) throw new Error('Google no aceptó la clave. Revísela en Configuración > Motor de IA.');
    if (res.status === 429) throw new Error('Se alcanzó el límite de su clave de Google por ahora (el plan gratis tiene un tope diario). Pruebe más tarde o use otra IA.');
    if (res.status === 503) throw new Error('Google está saturado en este momento. Pruebe de nuevo en un minuto.');
    throw new Error(`Gemini respondió: ${msg}`);
  }
  const text = (data?.candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || '').join('');
  if (!text) throw new Error('Gemini no devolvió contenido. Pruebe de nuevo.');
  return JSON.parse(text);
}

async function callClaude(key: string, model: string, prompt: string, schema: any = JSON_SCHEMA) {
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const base = {
    model,
    max_tokens: 16000,
    output_config: { effort: 'medium' as const, format: { type: 'json_schema' as const, schema } },
    messages: [{ role: 'user' as const, content: prompt }],
  };
  let msg;
  try {
    // Si el modelo elegido declina, el servicio reintenta solo con su modelo de respaldo.
    msg = await client.beta.messages.stream({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage();
  } catch (e: any) {
    if (e?.status === 400 && /fallback/i.test(String(e?.message))) msg = await client.beta.messages.stream(base).finalMessage();
    else if (e?.status === 401) throw new Error('Anthropic no aceptó la clave. Revísela en Configuración > Motor de IA.');
    else if (e?.status === 402 || /credit|balance/i.test(String(e?.message))) throw new Error('La cuenta de Anthropic no tiene saldo. Cargue crédito en console.anthropic.com.');
    else if (e?.status === 429 || e?.status === 529) throw new Error('Claude está saturado o se alcanzó el límite de su cuenta. Pruebe de nuevo en un minuto.');
    else throw new Error(`Claude respondió: ${String(e?.message || e).slice(0, 200)}`);
  }
  if (msg.stop_reason === 'refusal') throw new Error('Claude no quiso responder este caso. Pruebe con otra IA.');
  const text = msg.content.map((b: any) => (b.type === 'text' ? b.text : '')).join('');
  if (!text) throw new Error('Claude no devolvió contenido. Pruebe de nuevo.');
  return JSON.parse(text);
}

async function callChatGpt(key: string, model: string, prompt: string, schema: any = JSON_SCHEMA, name = 'analisis_clinico') {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) throw new Error('OpenAI no aceptó la clave. Revísela en Configuración > Motor de IA.');
    if (res.status === 429) throw new Error('Se alcanzó el límite o no hay saldo en su cuenta de OpenAI.');
    throw new Error(`ChatGPT respondió: ${msg}`);
  }
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('ChatGPT no devolvió contenido. Pruebe de nuevo.');
  return JSON.parse(text);
}

// ---------------------------------------------------------------
// OmniRoute (local): programa del médico en esta PC, formato OpenAI.
// Primero se llama directo; si el navegador lo bloquea (CORS), se pasa por el
// servidor local de CareApp (/api/omniroute), que solo reenvía a esta misma PC.
// ---------------------------------------------------------------
const OMNI_DOWN = 'OmniRoute no está abierto en esta PC. Ábralo (debe verse en http://localhost:20128) y pruebe de nuevo.';
let omniViaProxy = false;

const omniBase = (url?: string) => (url?.trim() || engineInfo('omniroute')?.defaultUrl || '').replace(/\/+$/, '');

async function omniFetch(base: string, path: string, key: string, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  const init = { method: 'POST', headers, body: JSON.stringify(body) };
  if (!omniViaProxy) {
    try { return await fetch(base + path, init); }
    catch { /* cerrado, o bloqueado por CORS: se intenta por el servidor local */ }
  }
  let res: Response;
  try {
    res = await fetch('/api/omniroute' + path, { ...init, headers: { ...headers, 'X-OmniRoute-Base': base } });
  } catch {
    throw new Error(OMNI_DOWN);
  }
  if (res.status === 404 && !res.headers.get('x-omniroute-proxy')) {
    throw new Error('No se pudo llegar a OmniRoute. Abra CareApp con INICIAR-CareApp.bat (o active CORS en OmniRoute) y pruebe de nuevo.');
  }
  if (res.status === 502 && res.headers.get('x-omniroute-proxy') === 'down') throw new Error(OMNI_DOWN);
  omniViaProxy = true;
  return res;
}

/** Saca el JSON aunque el modelo lo envuelva en ```json … ``` o agregue texto. */
function parseLooseJson(text: string) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { /* sigue */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  return JSON.parse(t);
}

function omniError(status: number, data: any): Error {
  const msg = String(data?.error?.message || data?.error || data?.message || '').slice(0, 200);
  if (status === 401 || status === 403) return new Error('OmniRoute: clave incorrecta. Revise la clave (Gestor de API de OmniRoute) en Configuración > Motor de IA.');
  if (status === 404 || /model.*not found|unknown model|no such model|combo.*not found/i.test(msg)) return new Error(`OmniRoute no tiene el modelo o combo indicado. Revise el nombre en Configuración > Motor de IA.${msg ? ` (${msg})` : ''}`);
  if (status === 429 || status >= 500 || /all .*(models|providers|accounts).*fail|exhaust|no (eligible|available)/i.test(msg)) {
    return new Error(`OmniRoute: todos los modelos fallaron o están sin cupo por ahora. Pruebe en un rato o use otra IA.${msg ? ` (${msg})` : ''}`);
  }
  return new Error(`OmniRoute respondió: ${msg || `error ${status}`}`);
}

async function callOmniRoute(base: string, key: string, model: string, prompt: string, schema: any = JSON_SCHEMA, name = 'analisis_clinico') {
  const messages = [{ role: 'user', content: prompt }];
  let res = await omniFetch(base, '/chat/completions', key, {
    model, messages, temperature: 0.2,
    response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
  });
  let data: any = await res.json().catch(() => ({}));
  // Algunos modelos del combo no aceptan el esquema estricto: se pide JSON simple con el esquema en el texto.
  if (res.status === 400 && /response_format|json_schema|schema/i.test(JSON.stringify(data))) {
    res = await omniFetch(base, '/chat/completions', key, {
      model, temperature: 0.2, response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: `${prompt}\n\nResponde SOLO con un objeto JSON que cumpla este esquema:\n${JSON.stringify(schema)}` }],
    });
    data = await res.json().catch(() => ({}));
  }
  if (!res.ok) throw omniError(res.status, data);
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('OmniRoute no devolvió contenido. Pruebe de nuevo.');
  return parseLooseJson(text);
}

/** Encabezados para la "IA del programa". En la versión de internet se manda el pase de Google del médico para comprobar quién es. */
async function serverHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { getAccessToken } = await import('./googleAuth');
    const t = await getAccessToken(false);
    if (t) h.Authorization = `Bearer ${t}`;
  } catch { /* sin sesión de Google: la PC no la necesita */ }
  return h;
}

async function callServer(mode: string, patient: { gender: string; age: string }, dossier: string) {
  let res: Response;
  try {
    res = await fetch('/api/ai/clinical-analysis', {
      method: 'POST', headers: await serverHeaders(),
      body: JSON.stringify({ mode, patient: { gender: patient.gender, age: patient.age }, dossier }),
    });
  } catch {
    throw new Error('No se pudo conectar con la IA del programa (revise su conexión a internet).');
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.success && data.analysis) return { analysis: data.analysis, source: data.source as string | undefined };
  if (res.status === 404) throw new Error('La IA del programa no está disponible aquí. Elija otra IA en Configuración > Motor de IA.');
  throw new Error(data.error || `Error ${res.status} al consultar la IA.`);
}

export interface EngineResult { analysis: any; source: string }

/** Consulta el motor elegido. Solo viaja sexo, edad y el texto clínico (sin nombre, C.I. ni teléfono). */
export async function askEngine(id: EngineId, mode: 'consult' | 'admission', patient: { gender: string; age: string }, dossier: string, prefs = loadAiPrefs()): Promise<EngineResult> {
  const info = engineInfo(id);
  if (!info) throw new Error('Motor de IA desconocido.');
  if (!engineAvailableHere(id)) throw new Error(`${info.name} solo funciona en la PC donde está instalado. Elija otra IA.`);
  if (id === 'servidor') {
    const r = await callServer(mode, patient, dossier);
    return { analysis: r.analysis, source: r.source ? `IA del programa (${r.source})` : 'IA del programa' };
  }
  const key = prefs.keys[id]?.trim();
  if (!key) throw new Error(`Falta la clave de ${info.name}. Cárguela en Configuración > Motor de IA.`);
  const model = prefs.models[id]?.trim() || info.defaultModel || '';
  const prompt = await buildPrompt(mode, patient, dossier);
  let raw: any;
  try {
    raw = id === 'gemini' ? await callGemini(key, model, prompt)
      : id === 'claude' ? await callClaude(key, model, prompt)
      : id === 'omniroute' ? await callOmniRoute(omniBase(prefs.urls?.omniroute), key, model, prompt)
      : await callChatGpt(key, model, prompt);
  } catch (e: any) {
    if (e instanceof SyntaxError) throw new Error(`${info.name} devolvió una respuesta incompleta. Pruebe de nuevo.`);
    if (e instanceof TypeError) throw new Error(`No se pudo conectar con ${info.name} (revise su conexión a internet).`);
    throw e;
  }
  return { analysis: await normalizeAnalysis(raw), source: `${info.name} · ${model}` };
}

/**
 * Pedido con respuesta JSON de forma libre (por ejemplo, ordenar un dictado en los campos de la consulta).
 * `schema` va en formato JSON Schema estándar; para Google se convierte solo.
 */
export async function askStructured(id: EngineId, prompt: string, schema: any, name: string, prefs = loadAiPrefs()): Promise<{ data: any; source: string }> {
  const info = engineInfo(id);
  if (!info) throw new Error('Motor de IA desconocido.');
  if (!engineAvailableHere(id)) throw new Error(`${info.name} solo funciona en la PC donde está instalado. Elija otra IA.`);
  if (id === 'servidor') {
    let res: Response;
    try {
      res = await fetch('/api/ai/structured', { method: 'POST', headers: await serverHeaders(), body: JSON.stringify({ prompt, schema: toGoogle(schema) }) });
    } catch {
      throw new Error('No se pudo conectar con la IA del programa (revise su conexión a internet).');
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.data) return { data: data.data, source: data.source ? `IA del programa (${data.source})` : 'IA del programa' };
    if (res.status === 404) throw new Error('La IA del programa no está disponible aquí (o el programa no está actualizado). Elija otra IA en Configuración > Motor de IA.');
    throw new Error(data.error || `Error ${res.status} al consultar la IA.`);
  }
  const key = prefs.keys[id]?.trim();
  if (!key) throw new Error(`Falta la clave de ${info.name}. Cárguela en Configuración > Motor de IA.`);
  const model = prefs.models[id]?.trim() || info.defaultModel || '';
  try {
    const data = id === 'gemini' ? await callGemini(key, model, prompt, schema)
      : id === 'claude' ? await callClaude(key, model, prompt, schema)
      : id === 'omniroute' ? await callOmniRoute(omniBase(prefs.urls?.omniroute), key, model, prompt, schema, name)
      : await callChatGpt(key, model, prompt, schema, name);
    return { data, source: `${info.name} · ${model}` };
  } catch (e: any) {
    if (e instanceof SyntaxError) throw new Error(`${info.name} devolvió una respuesta incompleta. Pruebe de nuevo.`);
    if (e instanceof TypeError) throw new Error(`No se pudo conectar con ${info.name} (revise su conexión a internet).`);
    throw e;
  }
}

/** Prueba corta de la clave, sin enviar datos de pacientes. */
export async function testEngine(id: EngineId, key: string, model?: string, baseUrl?: string): Promise<string> {
  const info = engineInfo(id);
  const m = model?.trim() || info?.defaultModel || '';
  const k = key.trim();
  if (!k) throw new Error('Pegue primero la clave.');
  try {
    if (id === 'gemini') {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}`, { headers: { 'x-goog-api-key': k } });
      if (!res.ok) throw new Error(res.status === 404 ? `El modelo "${m}" no existe en su clave.` : 'Google no aceptó la clave.');
    } else if (id === 'claude') {
      const client = new Anthropic({ apiKey: k, dangerouslyAllowBrowser: true });
      try { await client.models.retrieve(m); }
      catch (e: any) { throw new Error(e?.status === 404 ? `El modelo "${m}" no existe.` : 'Anthropic no aceptó la clave.'); }
    } else if (id === 'chatgpt') {
      const res = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(m)}`, { headers: { Authorization: `Bearer ${k}` } });
      if (!res.ok) throw new Error(res.status === 404 ? `El modelo "${m}" no existe en su cuenta.` : 'OpenAI no aceptó la clave.');
    } else if (id === 'omniroute') {
      // Pregunta mínima (sin datos de pacientes) para comprobar clave, combo y que algún modelo responda.
      const res = await omniFetch(omniBase(baseUrl), '/chat/completions', k, { model: m, max_tokens: 5, messages: [{ role: 'user', content: 'Responda solo: OK' }] });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) throw omniError(res.status, data);
      const used = data?.model && data.model !== m ? `, respondió ${data.model}` : '';
      return `OmniRoute conectado (${m}${used}).`;
    }
  } catch (e: any) {
    if (e instanceof TypeError) throw new Error('No se pudo conectar (revise su conexión a internet).');
    throw e;
  }
  return `${info?.name} conectado (${m}).`;
}
