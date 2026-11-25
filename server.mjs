// MediGestión PRO — servidor local (solo Node.js, sin dependencias externas)
//
// - Guarda TODOS los datos en un único archivo: data/medigestion_db.json
// - Escritura segura (archivo temporal + copia .bak) y respaldos automáticos en data/backups
// - Escucha solo en esta computadora (127.0.0.1). No es accesible desde la red.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------
// Configuración (.env.local / .env opcionales)
// ---------------------------------------------------------------
function loadEnvFile(file) {
  try {
    if (!fs.existsSync(file)) return;
    for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch (e) {
    console.warn(`No se pudo leer ${file}:`, e.message);
  }
}
loadEnvFile(path.join(__dirname, '.env.local'));
loadEnvFile(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'medigestion_db.json');
const BAK_FILE = DB_FILE + '.bak';
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DIST_DIR = path.join(__dirname, 'dist');
const MAX_BODY_BYTES = 80 * 1024 * 1024;

const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_KEY_VALID = GEMINI_KEY && !/^MY_|^TU_|^YOUR_/i.test(GEMINI_KEY);
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();

// ---------------------------------------------------------------
// Base de datos en archivo
// ---------------------------------------------------------------
const pad2 = n => String(n).padStart(2, '0');
const dateStamp = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const timeStamp = (d = new Date()) => `${dateStamp(d)}_${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;

function emptyDb() {
  return { version: 2, revision: 0, updatedAt: new Date().toISOString(), patients: [], companies: [], settings: {} };
}

/** Acepta el formato nuevo y el formato viejo ({patients: []} o un arreglo directo). */
function migrate(parsed) {
  if (Array.isArray(parsed)) parsed = { patients: parsed };
  if (!parsed || typeof parsed !== 'object') throw new Error('Formato inválido');
  const patients = Array.isArray(parsed.patients) ? parsed.patients : [];
  return {
    version: 2,
    revision: Number.isFinite(Number(parsed.revision)) && Number(parsed.revision) > 0 ? Number(parsed.revision) : patients.length ? 1 : 0,
    updatedAt: parsed.updatedAt && typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    patients,
    companies: Array.isArray(parsed.companies) ? parsed.companies : [],
    settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
  };
}

function tryReadDb(file) {
  try {
    return migrate(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function listBackups(prefix) {
  try {
    return fs
      .readdirSync(BACKUP_DIR)
      .filter(f => f.startsWith(prefix) && f.endsWith('.json'))
      .sort();
  } catch {
    return [];
  }
}

function loadDbFromDisk() {
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    const db = tryReadDb(DB_FILE);
    if (db) return db;
    // Archivo dañado: apartarlo (nunca se borra) y recuperar del respaldo.
    const damaged = `${DB_FILE}.danado-${timeStamp()}`;
    try {
      fs.renameSync(DB_FILE, damaged);
      console.error(`⚠ La base de datos estaba dañada. Se guardó una copia en: ${damaged}`);
    } catch (e) {
      console.error('No se pudo apartar el archivo dañado:', e.message);
    }
  }
  const bak = fs.existsSync(BAK_FILE) ? tryReadDb(BAK_FILE) : null;
  if (bak) {
    console.warn('↺ Se recuperaron los datos desde la copia .bak');
    return bak;
  }
  const candidates = [...listBackups('auto-'), ...listBackups('db-'), ...listBackups('pre-restore-')].sort().reverse();
  for (const f of candidates) {
    const db = tryReadDb(path.join(BACKUP_DIR, f));
    if (db) {
      console.warn(`↺ Se recuperaron los datos desde el respaldo ${f}`);
      return db;
    }
  }
  if (fs.existsSync(DB_FILE + '.danado') || fs.readdirSync(DATA_DIR).some(f => f.includes('.danado-'))) {
    throw new Error('La base de datos está dañada y no hay ningún respaldo válido. No se sobrescribió nada: revise la carpeta "data".');
  }
  return emptyDb();
}

let db = emptyDb();
let dbError = null;
try {
  db = loadDbFromDisk();
} catch (e) {
  dbError = e.message;
  console.error('✖', e.message);
}

function pruneBackups(prefix, keep) {
  const files = listBackups(prefix);
  for (const f of files.slice(0, Math.max(0, files.length - keep))) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, f));
    } catch {
      /* ignorar */
    }
  }
}

let lastAutoBackupAt = 0;
function takeBackupsBeforeWrite() {
  if (!fs.existsSync(DB_FILE)) return;
  try {
    const daily = path.join(BACKUP_DIR, `db-${dateStamp()}.json`);
    if (!fs.existsSync(daily)) {
      fs.copyFileSync(DB_FILE, daily);
      pruneBackups('db-', 120);
    }
    if (Date.now() - lastAutoBackupAt > 10 * 60 * 1000) {
      fs.copyFileSync(DB_FILE, path.join(BACKUP_DIR, `auto-${timeStamp()}.json`));
      lastAutoBackupAt = Date.now();
      pruneBackups('auto-', 40);
    }
  } catch (e) {
    console.warn('No se pudo crear el respaldo automático:', e.message);
  }
}

function persist(next) {
  ensureDirs();
  takeBackupsBeforeWrite();
  const tmp = DB_FILE + '.tmp';
  const json = JSON.stringify(next);
  fs.writeFileSync(tmp, json, 'utf8');
  JSON.parse(fs.readFileSync(tmp, 'utf8')); // verificación: lo escrito se puede volver a leer
  if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, BAK_FILE);
  fs.renameSync(tmp, DB_FILE);
  db = next;
}

function validateCollections(body) {
  if (!body || typeof body !== 'object') return 'Datos inválidos.';
  if (!Array.isArray(body.patients)) return 'Falta la lista de pacientes.';
  if (!Array.isArray(body.companies)) return 'Falta la lista de empresas.';
  const seen = new Set();
  for (const p of body.patients) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id.trim()) return 'Hay un paciente sin cédula/identificador.';
    const key = p.id.trim();
    if (seen.has(key)) return `Cédula duplicada: ${key}`;
    seen.add(key);
  }
  return null;
}

// ---------------------------------------------------------------
// IA clínica (opcional, necesita GEMINI_API_KEY)
// ---------------------------------------------------------------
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

// ----- Catálogo orientativo de medicamentos genéricos disponibles en Paraguay -----
const strip = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
let FORMULARY = [];
try {
  FORMULARY = JSON.parse(fs.readFileSync(path.join(__dirname, 'formulary.json'), 'utf8'));
} catch (e) {
  console.warn('No se pudo leer formulary.json:', e.message);
}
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
6. "summary": 2 a 3 líneas con la impresión clínica. "guidance": orientación terapéutica y de seguimiento breve (no medicamentos con dosis, esos van en "medications").
7. Todo es una SUGERENCIA para el médico tratante. Sé conciso. Responde en español, en JSON con el esquema indicado.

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
    } else console.warn('Google no listó los modelos:', data?.error?.message || res.status);
  } catch (e) {
    console.warn('No se pudo listar los modelos de Google:', e.message);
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
  console.log('Modelos de IA en orden de uso:', chain.join(' > '), pros.length ? '' : '(ATENCION: su clave no muestra modelos "pro")');
  if (!pros.length) console.log('Modelos disponibles en su clave:', names.join(', ') || '(ninguno / no se pudo listar)');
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
        console.warn(`[IA] ronda ${round + 1} ${model}: ${e.status || ''} ${String(e.message).slice(0, 160)}`);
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
        contents: [{ role: 'user', parts: [{ text: opts.prompt || buildClinicalPrompt(body) }] }],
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

// ---------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('El envío es demasiado grande.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('JSON inválido.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
function hostAllowed(req) {
  if (!['127.0.0.1', 'localhost', '::1'].includes(HOST)) return true; // el usuario eligió abrirlo a la red
  const raw = String(req.headers.host || '');
  const name = raw.startsWith('[') ? raw.slice(0, raw.indexOf(']') + 1) : raw.split(':')[0];
  return LOOPBACK_HOSTS.has(name.toLowerCase());
}

async function handleApi(req, res, pathname) {
  if (dbError && pathname !== '/api/health') {
    return sendJson(res, 500, { error: dbError });
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: !dbError, error: dbError, revision: db.revision, patients: db.patients.length, ai: Boolean(GEMINI_KEY_VALID) });
  }

  if (req.method === 'GET' && pathname === '/api/db') {
    return sendJson(res, 200, { revision: db.revision, patients: db.patients, companies: db.companies, settings: db.settings, ai: Boolean(GEMINI_KEY_VALID) });
  }

  if (req.method === 'PUT' && pathname === '/api/db') {
    const body = await readBody(req);
    const problem = validateCollections(body);
    if (problem) return sendJson(res, 400, { error: problem });
    if (Number(body.baseRevision) !== db.revision) {
      return sendJson(res, 409, {
        error: 'Los datos fueron modificados desde otra ventana. Recargue la página.',
        current: { revision: db.revision, patients: db.patients, companies: db.companies, settings: db.settings },
      });
    }
    const lost = db.patients.length - body.patients.length;
    if (lost > 1 && body.confirmBulk !== true) {
      return sendJson(res, 422, { error: `Operación rechazada por seguridad: se perderían ${lost} pacientes de una sola vez.` });
    }
    try {
      const next = {
        version: 2,
        revision: db.revision + 1,
        updatedAt: new Date().toISOString(),
        patients: body.patients,
        companies: body.companies,
        settings: body.settings && typeof body.settings === 'object' ? body.settings : {},
      };
      persist(next);
      return sendJson(res, 200, { ok: true, revision: db.revision });
    } catch (e) {
      console.error('Error guardando la base de datos:', e);
      return sendJson(res, 500, { error: `No se pudo guardar en el disco: ${e.message}` });
    }
  }

  if (req.method === 'GET' && pathname === '/api/backup') {
    const name = `MediGestion_respaldo_${dateStamp()}.json`;
    return sendJson(
      res,
      200,
      { ...db, exportedAt: new Date().toISOString() },
      { 'Content-Disposition': `attachment; filename="${name}"` }
    );
  }

  if (req.method === 'POST' && pathname === '/api/restore') {
    const body = await readBody(req);
    const problem = validateCollections({ companies: [], ...body });
    if (problem) return sendJson(res, 400, { error: `El archivo no es un respaldo válido: ${problem}` });
    try {
      ensureDirs();
      if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, path.join(BACKUP_DIR, `pre-restore-${timeStamp()}.json`));
      pruneBackups('pre-restore-', 30);
      const next = {
        version: 2,
        revision: db.revision + 1,
        updatedAt: new Date().toISOString(),
        patients: body.patients,
        companies: Array.isArray(body.companies) ? body.companies : [],
        settings: body.settings && typeof body.settings === 'object' ? body.settings : {},
      };
      persist(next);
      return sendJson(res, 200, { revision: db.revision, patients: db.patients, companies: db.companies, settings: db.settings });
    } catch (e) {
      return sendJson(res, 500, { error: `No se pudo restaurar: ${e.message}` });
    }
  }

  if (req.method === 'POST' && pathname === '/api/ai/clinical-analysis') {
    if (!GEMINI_KEY_VALID) {
      return sendJson(res, 503, {
        success: false,
        error: 'La IA no está configurada. Cree el archivo ".env.local" con la línea GEMINI_API_KEY=su_clave (vea el LEEME).',
      });
    }
    const body = await readBody(req);
    try {
      const { analysis, model } = await callGemini(body);
      return sendJson(res, 200, { success: true, analysis, source: model });
    } catch (e) {
      console.warn('Fallo de la IA:', e.message);
      return sendJson(res, 502, { success: false, error: `No se pudo obtener respuesta de la IA. ${e.name === 'AbortError' ? 'Tiempo de espera agotado.' : e.message}` });
    }
  }

  // Pedido con respuesta JSON libre (ej.: ordenar un dictado en los campos de la consulta).
  if (req.method === 'POST' && pathname === '/api/ai/structured') {
    if (!GEMINI_KEY_VALID) {
      return sendJson(res, 503, { success: false, error: 'La IA no está configurada. Cree el archivo ".env.local" con la línea GEMINI_API_KEY=su_clave (vea el LEEME).' });
    }
    const body = await readBody(req);
    if (!body || typeof body.prompt !== 'string' || !body.schema || body.prompt.length > 60000) return sendJson(res, 400, { success: false, error: 'Pedido inválido.' });
    try {
      const { analysis, model } = await callGemini(body, { prompt: body.prompt, schema: body.schema, raw: true });
      return sendJson(res, 200, { success: true, data: analysis, source: model });
    } catch (e) {
      console.warn('Fallo de la IA:', e.message);
      return sendJson(res, 502, { success: false, error: `No se pudo obtener respuesta de la IA. ${e.name === 'AbortError' ? 'Tiempo de espera agotado.' : e.message}` });
    }
  }

  return sendJson(res, 404, { error: 'Ruta no encontrada.' });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>La aplicación todavía no fue compilada.</h2><p>Cierre esta ventana y abra <b>INICIAR.bat</b>, o ejecute <code>npm run build</code>.</p>');
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  let filePath = path.normalize(path.join(DIST_DIR, rel));
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html'); // la app es de una sola página
  }
  const ext = path.extname(filePath).toLowerCase();
  const isAsset = filePath.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (!hostAllowed(req)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Acceso no permitido.');
      return;
    }
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end();
      return;
    }
    serveStatic(req, res, pathname);
  } catch (e) {
    const status = e.status || 500;
    if (!res.headersSent) sendJson(res, status, { error: e.message || 'Error interno.' });
    else res.end();
    if (status >= 500) console.error(e);
  }
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n✖ El puerto ${PORT} ya está en uso. Probablemente MediGestión ya está abierto en otra ventana negra.`);
    console.error('  Abra http://localhost:' + PORT + ' en el navegador, o cierre la otra ventana e intente de nuevo.\n');
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('==============================================');
  console.log(' CareApp funcionando');
  console.log(` Abra en el navegador:  http://localhost:${PORT}`);
  console.log(` Datos guardados en:    ${DB_FILE}`);
  console.log(` Pacientes cargados:    ${db.patients.length}`);
  console.log(` IA clínica:            ${GEMINI_KEY_VALID ? 'activada (' + GEMINI_MODEL + ')' : 'no configurada (opcional)'}`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(HOST)) {
    console.log(' ⚠ ATENCIÓN: el servidor está abierto a la red local (HOST=' + HOST + ').');
  }
  console.log(' NO cierre esta ventana mientras usa el programa.');
  console.log('==============================================');
});
