// Lógica de la IA clínica (Gemini), compartida por el servidor de la PC (server.mjs)
// y por la versión publicada en internet (functions/api/ai/[action].js).
// No usa nada propio de Node: solo fetch.
const STUDY_TYPE_LIST = [
  'Laboratorio Clínico', 'Ecografía', 'Radiografía (Rayos X)', 'Tomografía (TAC)', 'Resonancia (RMN)',
  'Estudios cardiológicos (ECG, Holter, Eco)', 'Endoscopía digestiva', 'Otros',
];
const PRESENTATION_LIST = ['Comp', 'Cáps', 'Amp', 'Frasco', 'Sobre', 'Gotas', 'Crema', 'Supositorio', 'Inhalador', 'Jarabe', 'Otro'];

const AI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    suspicions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          diagnosis: { type: 'STRING' },
          cie10: { type: 'STRING' },
          probability: { type: 'STRING' },
          kind: { type: 'STRING' },
          rationale: { type: 'STRING' },
        },
        required: ['diagnosis', 'cie10', 'probability', 'kind', 'rationale'],
      },
    },
    redFlags: { type: 'ARRAY', items: { type: 'STRING' } },
    studies: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { type: { type: 'STRING' }, content: { type: 'STRING' }, justification: { type: 'STRING' } },
        required: ['type', 'content', 'justification'],
      },
    },
    medications: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          drug: { type: 'STRING' },
          conc: { type: 'STRING' },
          presentation: { type: 'STRING' },
          qty: { type: 'STRING' },
          dose: { type: 'STRING' },
          freq: { type: 'STRING' },
          duration: { type: 'STRING' },
          route: { type: 'STRING' },
          reason: { type: 'STRING' },
          warning: { type: 'STRING' },
          warningLevel: { type: 'STRING' },
        },
        required: ['drug', 'conc', 'presentation', 'qty', 'dose', 'freq', 'duration', 'route', 'reason', 'warning', 'warningLevel'],
      },
    },
    guidance: { type: 'STRING' },
  },
  required: ['summary', 'suspicions', 'redFlags', 'studies', 'medications', 'guidance'],
};


export const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Crea las funciones de IA para una clave de Google (Gemini) y un catálogo de medicamentos. */
export function createAi({ key, model: defaultModel = 'gemini-3.8-flash', formulary = [], log = console }) {
  const GEMINI_KEY = String(key || '').trim();
  const GEMINI_MODEL = String(defaultModel || 'gemini-3.8-flash').trim();
  const FORMULARY = Array.isArray(formulary) ? formulary : [];
// ----- Catálogo orientativo de medicamentos genéricos disponibles en Paraguay -----
const FORMULARY_INDEX = new Map(FORMULARY.map(e => [strip(e.g).replace(/\s*\+\s*/g, '+'), e]));
const FORMULARY_TEXT = FORMULARY.map(e => `${e.g} [${e.forms.map(f => `${f.f}: ${f.c.join(', ')}`).join(' | ')}]`).join('\n');

function checkAvailability(m) {
  const key = strip(m.drug).replace(/\s*\+\s*/g, '+').replace(/\s*\(.*?\)\s*/g, '');
  let entry = FORMULARY_INDEX.get(key);
  if (!entry) {
    // combinaciones en otro orden: A+B = B+A
    if (key.includes('+')) {
      const parts = key.split('+').sort().join('+');
      for (const [k, v] of FORMULARY_INDEX) if (k.includes('+') && k.split('+').sort().join('+') === parts) { entry = v; break; }
    }
  }
  if (!entry) {
    for (const [k, v] of FORMULARY_INDEX) if (k.startsWith(key + ' ') || key.startsWith(k + ' ') || k.replace(/\s*\(.*?\)\s*/g, '') === key) { entry = v; break; }
  }
  if (!entry) return { inCatalog: false, note: 'No figura en el catálogo: verificar que exista en Paraguay.' };
  const form = entry.forms.find(f => strip(f.f) === strip(m.presentation));
  if (!form) return { inCatalog: true, drug: entry.g, note: `Presentación no habitual para este fármaco (habituales: ${entry.forms.map(f => f.f).join(', ')}). Verificar.` };
  const conc = strip(m.conc).replace(/\s+/g, '');
  const okConc = form.c.some(c => strip(c).replace(/\s+/g, '') === conc);
  if (!okConc) return { inCatalog: true, drug: entry.g, note: `Concentración no habitual (habituales: ${form.c.join(', ')}). Verificar.` };
  return { inCatalog: true, drug: entry.g, note: '' };
}

function normalizeAnalysis(a) {
  const arr = x => (Array.isArray(x) ? x : []);
  const out = {
    summary: String(a.summary || ''),
    suspicions: arr(a.suspicions).map(s => ({ ...s, cie10: String(s.cie10 || '').trim() })),
    redFlags: arr(a.redFlags).map(String),
    studies: arr(a.studies).map(s => ({ ...s, type: STUDY_TYPE_LIST.includes(s.type) ? s.type : 'Otros' })),
    medications: arr(a.medications).map(m => {
      const chk = checkAvailability(m);
      return { ...m, drug: chk.drug || m.drug, presentation: PRESENTATION_LIST.includes(m.presentation) ? m.presentation : (PRESENTATION_LIST.find(p => strip(p) === strip(m.presentation)) || 'Otro'), inCatalog: chk.inCatalog, availabilityNote: chk.note };
    }),
    guidance: String(a.guidance || ''),
  };
  return out;
}

function buildClinicalPrompt(b) {
  const p = b.patient || {};
  const mode = b.mode === 'admission' ? 'admission' : 'consult';
  const today = new Date().toLocaleDateString('es-PY', { day: '2-digit', month: 'long', year: 'numeric' });
  // Privacidad: solo sexo y edad. NO se envía nombre, cédula ni teléfono del paciente.
  const header = `Paciente: sexo ${p.gender === 'M' ? 'masculino' : p.gender === 'F' ? 'femenino' : 'no especificado'}, edad ${p.age || 'no especificada'} años. Fecha de hoy: ${today} (Paraguay).`;
  const task =
    mode === 'admission'
      ? `Evalúa TODA la internación de este paciente (ingreso, cada evolución diaria, signos vitales, laboratorios, imágenes, indicaciones vigentes y antecedentes). Analiza la tendencia clínica (mejoría, estancamiento, deterioro), la respuesta al tratamiento actual, si los diagnósticos están bien ordenados por gravedad, qué falta (estudios pendientes, profilaxis de tromboembolismo y gastroprotección si corresponden, ajustes de antibióticos según evolución, hidratación, dieta, controles) y qué conviene indicar hoy.`
      : `Evalúa esta consulta ambulatoria con TODOS los datos cargados (motivo, enfermedad actual, examen físico, signos vitales, antecedentes con su tiempo, tratamiento y cumplimiento, diagnósticos y receta ya cargados, estudios y resultados, consultas anteriores y recurrencias).`;
  return `Eres un médico internista consultor que trabaja en Paraguay y asesora a otro médico, que tomará la decisión final. ${task}

${header}

REGLAS
1. Sospechas diagnósticas: devuelve entre 1 y 3 de tipo "principal" y hasta 4 de tipo "diferencial", cada una con código CIE-10 correcto (ej. "J03.9"), probabilidad ("Alta", "Media" o "Baja") y una justificación breve. Si ya hay diagnósticos cargados, tenlos en cuenta y no los repitas salvo que los cuestiones.
2. Contexto local: considera la epidemiología de Paraguay y la época del año (dengue, chikungunya, zika, leptospirosis, fiebre amarilla, influenza y otros virus respiratorios, COVID-19, tuberculosis, Chagas, leishmaniasis, parasitosis, intoxicaciones, etc.) cuando el cuadro lo justifique.
3. Estudios: solo los que aporten decisión. Cada uno con "type" exactamente uno de: ${STUDY_TYPE_LIST.join(' | ')}; y "content" con el detalle concreto listo para pedir (ej. "Hemograma, PCR, glucemia, urea, creatinina, GOT, GPT"). No repitas estudios ya solicitados; si hay resultados cargados, interprétalos.
4. Medicación sugerida: usa SIEMPRE nombre genérico (principio activo), nunca marcas. Elige SOLO medicamentos y presentaciones del CATÁLOGO de abajo (lo que existe en Paraguay); respeta forma y concentración del catálogo. Si el catálogo no tiene una opción adecuada, no la inventes: omítela y menciónalo en "guidance". Para asociaciones fijas usa el nombre con " + " tal como figura en el catálogo (ej. "Perindopril + Amlodipina", concentración "10 mg/5 mg"); si no hay asociación adecuada, sugiere los fármacos por separado.
   Cada medicamento con dosis CONCRETA ajustada a edad, peso si consta, función renal/hepática, embarazo y comorbilidades: "dose" (ej. "1 comp"), "freq" (ej. "cada 12 horas"), "duration" (ej. "7 días"; en internación puede ser "hasta nueva evaluación"), "qty" (unidades a dispensar, solo el número; en internación puede ir vacío) y "route" (VO, EV, IM, SC, SNG, NBZ, etc.). "presentation" exactamente una de: ${PRESENTATION_LIST.join(' | ')}.
   En "warning" escribe contraindicaciones, interacciones con la medicación actual, alergias del paciente y precauciones que apliquen (una línea); "warningLevel" = "ninguna", "precaucion" o "contraindicado". Si hay alergia o contraindicación absoluta, NO lo sugieras.
5. Banderas rojas: lista breve de signos de alarma que obliguen a derivar o internar.
6. "summary": la impresión clínica en 1 o 2 líneas. "guidance": orientación terapéutica y de seguimiento breve (no medicamentos con dosis, esos van en "medications").
7. Todo es una SUGERENCIA para un médico: NO expliques qué es cada enfermedad ni repitas los datos del caso. Sé concreto y breve: "summary" máximo 2 líneas; cada justificación máximo 15 palabras; "guidance" máximo 4 viñetas cortas y accionables (qué cambiar, qué controlar y cuándo). Ten en cuenta para qué diagnóstico es cada medicamento que ya toma, las metas que fijó el médico y los seguimientos por enfermedad (GOLD, ESC, ADA…). Responde en español, en JSON con el esquema indicado.

CATÁLOGO DE MEDICAMENTOS DISPONIBLES EN PARAGUAY (genérico [forma: concentraciones])
${FORMULARY_TEXT}

DATOS CLÍNICOS
${String(b.dossier || '').slice(0, 60000)}`;
}

// ----- Modelos: se usa el "pro" más nuevo disponible en la clave; si Google está saturado, se pasa al siguiente -----
let modelCache = { at: 0, list: [], ttl: 0 };
async function candidateModels() {
  if (modelCache.list.length && Date.now() - modelCache.at < modelCache.ttl) return modelCache.list;
  let names = [];
  let listed = false;
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': GEMINI_KEY } });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      listed = true;
      names = (data.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => String(m.name || '').replace(/^models\//, ''));
    } else log.warn('Google no listó los modelos:', data?.error?.message || res.status);
  } catch (e) {
    log.warn('No se pudo listar los modelos de Google:', e.message);
  }
  const bad = /(image|tts|live|audio|vision|embedding|customtools|computer|robot|thinking-exp|lite|nano|learnlm|gemma)/;
  const ver = n => parseFloat((/^gemini-([\d.]+)-/.exec(n) || [])[1] || '0');
  const rank = (a, b) => ver(b) - ver(a) || (/preview|exp/.test(a) ? 1 : 0) - (/preview|exp/.test(b) ? 1 : 0) || a.localeCompare(b);
  const pros = names.filter(n => /^gemini-[\d.]+-pro/.test(n) && !bad.test(n)).sort(rank).slice(0, 3);
  const flashes = names.filter(n => /^gemini-[\d.]+-flash/.test(n) && !bad.test(n)).sort(rank).slice(0, 2);
  const chain = [...pros];
  if (!listed || names.includes('gemini-pro-latest')) chain.push('gemini-pro-latest');
  for (const m of [GEMINI_MODEL, ...flashes]) if (!chain.includes(m)) chain.push(m);
  if (!listed || names.includes('gemini-flash-latest')) if (!chain.includes('gemini-flash-latest')) chain.push('gemini-flash-latest');
  // si no se encontró ningún "pro" o falló el listado, se vuelve a consultar pronto
  modelCache = { at: Date.now(), names, list: chain, ttl: pros.length ? 6 * 3600 * 1000 : 5 * 60 * 1000 };
  log.log('Modelos de IA en orden de uso:', chain.join(' > '), pros.length ? '' : '(ATENCION: su clave no muestra modelos "pro")');
  if (!pros.length) log.log('Modelos disponibles en su clave:', names.join(', ') || '(ninguno / no se pudo listar)');
  return chain;
}

async function callGemini(body, opts = {}) {
  const models = await candidateModels();
  let lastErr;
  const tried = [];
  const errs = {};
  // Google a veces responde "alta demanda" (503/429): se prueba cada modelo y, si todos están saturados, se espera y se repite (hasta 5 vueltas).
  for (let round = 0; round < 5; round++) {
    let anyRetryable = false;
    for (const model of models) {
      try {
        const analysis = await callGeminiOnce(body, model, opts);
        return { analysis, model };
      } catch (e) {
        lastErr = e;
        log.warn(`[IA] ronda ${round + 1} ${model}: ${e.status || ''} ${String(e.message).slice(0, 160)}`);
        errs[model] = `${e.status || e.name}`;
        if (e.fatalQuota) {
          const freeTier = /free.?tier/i.test(e.message);
          throw new Error(freeTier
            ? 'Su clave de Google está en el plan GRATUITO (límite de 20 consultas por día, ya agotado). Para usar los modelos pro hay que activar la facturación (Cloud Billing) del proyecto de esa clave en Google AI Studio (aistudio.google.com/apikey > Configurar facturación), o crear la clave en un proyecto con facturación. La suscripción Google AI Pro/Gemini de la app no cubre la API.'
            : 'Se agotó la cuota de su clave de Google. Revise el plan y la facturación en aistudio.google.com/apikey. ' + String(e.message).slice(0, 200));
        }
        if (!tried.includes(model)) tried.push(model);
        if (e.notFound) { modelCache = { at: 0, list: [], ttl: 0 }; continue; }
        if (e.retryable) anyRetryable = true;
      }
    }
    if (!anyRetryable) break;
    await new Promise(r => setTimeout(r, 5000 + round * 5000));
  }
  const err = new Error(`${lastErr?.message || 'Sin modelos disponibles.'} [resultado por modelo: ${tried.map(m => m + '=' + errs[m]).join(', ')}]${modelCache.names && !modelCache.names.some(n => /-pro/.test(n)) ? ` [su clave solo lista: ${modelCache.names.slice(0, 12).join(', ') || 'nada'}]` : ''}`);
  throw err;
}

async function callGeminiOnce(body, model, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 170000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: opts.prompt || buildClinicalPrompt(body) }, ...(opts.media || []).map(m => ({ inline_data: { mime_type: m.mime, data: m.data } }))] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: opts.schema || AI_SCHEMA, temperature: 0.2, maxOutputTokens: 16384 },
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      const err = new Error(`Google respondió (${model}): ${msg}`);
      err.status = res.status;
      err.fatalQuota = res.status === 429 && /per ?day|PerDay|free_tier|FreeTier|billing/i.test(msg);
      err.retryable = [429, 500, 503, 504].includes(res.status);
      err.notFound = res.status === 404;
      throw err;
    }
    const text = data?.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
    if (!text) {
      const err = new Error(`La IA no devolvió contenido (${model}).`);
      err.retryable = true;
      throw err;
    }
    return opts.raw ? JSON.parse(text) : normalizeAnalysis(JSON.parse(text));
  } finally {
    clearTimeout(timer);
  }
}

  return { callGemini };
}

/** Fotos, PDF o audio que acompañan un pedido (base64). Máx. 6 archivos y ~18 MB en total. */
export function cleanMedia(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > 6) return null;
  let total = 0;
  const out = [];
  for (const m of list) {
    if (!m || typeof m.data !== 'string' || typeof m.mime !== 'string') return null;
    if (!/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf|audio\/(webm|ogg|mp4|mpeg|mp3|wav|aac|x-m4a|m4a))(;.*)?$/i.test(m.mime)) return null;
    total += m.data.length;
    out.push({ mime: m.mime.split(';')[0].toLowerCase(), data: m.data });
  }
  return total > 25_000_000 ? null : out;
}
