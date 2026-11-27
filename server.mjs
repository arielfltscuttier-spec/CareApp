// MediGestión PRO — servidor local (solo Node.js, sin dependencias externas)
//
// - Guarda TODOS los datos en un único archivo: data/medigestion_db.json
// - Escritura segura (archivo temporal + copia .bak) y respaldos automáticos en data/backups
// - Escucha solo en esta computadora (127.0.0.1). No es accesible desde la red.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAi } from './ai-core.mjs';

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
// IA clínica (opcional, necesita GEMINI_API_KEY): lógica en ai-core.mjs
// ---------------------------------------------------------------
let FORMULARY = [];
try {
  FORMULARY = JSON.parse(fs.readFileSync(path.join(__dirname, 'formulary.json'), 'utf8'));
} catch (e) {
  console.warn('No se pudo leer formulary.json:', e.message);
}
const { callGemini } = createAi({ key: GEMINI_KEY, model: GEMINI_MODEL, formulary: FORMULARY });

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

// OmniRoute (local): reenvía los pedidos de la app al programa OmniRoute de ESTA PC,
// para que el navegador no los bloquee por CORS. Solo acepta destinos en esta misma computadora.
async function proxyOmniRoute(req, res, pathname) {
  const tag = { 'X-OmniRoute-Proxy': '1' };
  let base;
  try {
    base = new URL(String(req.headers['x-omniroute-base'] || 'http://localhost:20128/v1'));
  } catch {
    return sendJson(res, 400, { error: 'Dirección de OmniRoute inválida.' }, tag);
  }
  if (!['http:', 'https:'].includes(base.protocol) || !LOOPBACK_HOSTS.has(base.hostname.toLowerCase())) {
    return sendJson(res, 400, { error: 'OmniRoute solo se usa en esta PC (dirección localhost).' }, tag);
  }
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido.' }, tag);
  const body = await readBody(req);
  const target = base.href.replace(/\/+$/, '') + pathname.slice('/api/omniroute'.length);
  let up;
  try {
    up = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: String(req.headers.authorization || '') },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5 * 60 * 1000),
    });
  } catch (e) {
    return sendJson(res, 502, { error: 'OmniRoute no está abierto en esta PC.' }, { 'X-OmniRoute-Proxy': 'down' });
  }
  const text = await up.text();
  res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...tag });
  res.end(text);
}

async function handleApi(req, res, pathname) {
  if (pathname.startsWith('/api/omniroute/')) return proxyOmniRoute(req, res, pathname);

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
