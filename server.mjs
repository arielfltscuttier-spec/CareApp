// Vitafolio — servidor local (solo Node.js, sin dependencias externas)
//
// - Muestra la app compilada (dist/) y pasa los pedidos de IA a Gemini con la clave de esta PC.
// - No guarda pacientes: los datos están en el navegador y en el Google Drive del médico.
// - Escucha solo en esta computadora (127.0.0.1). No es accesible desde la red.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAi, cleanMedia, aiErrorMessage, validStructured } from './ai-core.mjs';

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
const DIST_DIR = path.join(__dirname, 'dist');
const MAX_BODY_BYTES = 80 * 1024 * 1024;

const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_KEY_VALID = GEMINI_KEY && !/^MY_|^TU_|^YOUR_/i.test(GEMINI_KEY);
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();

// ---------------------------------------------------------------
// IA clínica (opcional, necesita GEMINI_API_KEY): lógica en ai-core.mjs
// ---------------------------------------------------------------
// El original está en public/; "npm run build" lo copia a dist/, que es lo único que trae la versión de PC.
// En desarrollo, sin haber compilado, se lee de public/.
let FORMULARY = [];
try {
  const built = path.join(DIST_DIR, 'formulary.json');
  const file = fs.existsSync(built) ? built : path.join(DIST_DIR, '..', 'public', 'formulary.json');
  FORMULARY = JSON.parse(fs.readFileSync(file, 'utf8'));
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

/** Las mismas cabeceras de seguridad que la versión publicada (bloque «/*» de _headers). HSTS no: acá se usa http. */
const SECURITY_HEADERS = (() => {
  const out = {};
  try {
    let on = false;
    for (const line of fs.readFileSync(path.join(DIST_DIR, '_headers'), 'utf8').split(/\r?\n/)) {
      if (/^\S/.test(line)) { if (!line.startsWith('#')) on = line.trim() === '/*'; continue; }
      const m = on && /^\s+([\w-]+):\s*(.+)$/.exec(line);
      if (m && m[1] !== 'Strict-Transport-Security') out[m[1]] = m[2].trim();
    }
  } catch { /* versión sin _headers */ }
  return out;
})();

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
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, ai: Boolean(GEMINI_KEY_VALID) });
  }

  if (req.method === 'POST' && pathname === '/api/ai/clinical-analysis') {
    if (!GEMINI_KEY_VALID) {
      return sendJson(res, 503, {
        success: false,
        error: 'La IA no está configurada. Cree el archivo ".env.local" con la línea GEMINI_API_KEY=su_clave.',
      });
    }
    const body = await readBody(req);
    try {
      const { analysis, model } = await callGemini(body);
      return sendJson(res, 200, { success: true, analysis, source: model });
    } catch (e) {
      console.warn('Fallo de la IA:', e.message);
      return sendJson(res, 502, { success: false, error: aiErrorMessage(e) });
    }
  }

  // Pedido con respuesta JSON libre (ej.: ordenar un dictado en los campos de la consulta).
  if (req.method === 'POST' && pathname === '/api/ai/structured') {
    if (!GEMINI_KEY_VALID) {
      return sendJson(res, 503, { success: false, error: 'La IA no está configurada. Cree el archivo ".env.local" con la línea GEMINI_API_KEY=su_clave.' });
    }
    const body = await readBody(req);
    const media = cleanMedia(body?.media);
    if (!validStructured(body) || !media) return sendJson(res, 400, { success: false, error: 'Pedido inválido.' });
    try {
      const { analysis, model } = await callGemini(body, { prompt: body.prompt, system: body.system, schema: body.schema, raw: true, media });
      return sendJson(res, 200, { success: true, data: analysis, source: model });
    } catch (e) {
      console.warn('Fallo de la IA:', e.message);
      return sendJson(res, 502, { success: false, error: aiErrorMessage(e) });
    }
  }

  return sendJson(res, 404, { error: 'Ruta no encontrada.' });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>La aplicación todavía no fue compilada.</h2><p>Cierre esta ventana y abra <b>INICIAR-CareApp.bat</b>, o ejecute <code>npm run build</code>.</p>');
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
    ...SECURITY_HEADERS,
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
    console.error(`\n✖ El puerto ${PORT} ya está en uso. Probablemente Vitafolio ya está abierto en otra ventana negra.`);
    console.error('  Abra http://localhost:' + PORT + ' en el navegador, o cierre la otra ventana e intente de nuevo.\n');
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('==============================================');
  console.log(' Vitafolio funcionando');
  console.log(` Abra en el navegador:  http://localhost:${PORT}`);
  console.log(` IA clínica:            ${GEMINI_KEY_VALID ? 'activada (' + GEMINI_MODEL + ')' : 'no configurada (opcional)'}`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(HOST)) {
    console.log(' ⚠ ATENCIÓN: el servidor está abierto a la red local (HOST=' + HOST + ').');
  }
  console.log(' NO cierre esta ventana mientras usa el programa.');
  console.log('==============================================');
});
