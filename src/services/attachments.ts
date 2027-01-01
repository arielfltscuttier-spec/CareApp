/**
 * Archivos adjuntos (fotos, estudios en PDF).
 * - La ficha del paciente guarda solo los datos del adjunto y una miniatura chica.
 * - El archivo se guarda en el equipo (IndexedDB "careapp-files") y se sube a la carpeta oculta
 *   de la app en el Google Drive del médico, para verlo desde otros equipos.
 * - Las fotos se achican antes de guardar (lado mayor 2000 px) para no llenar el Drive ni el celular.
 */
import { getAccessToken, onToken } from './googleAuth';

const DB = 'careapp-files';
const STORE = 'files';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
export const MAX_BYTES = 20 * 1024 * 1024;

interface FileRow { id: string; blob: Blob; patientId: string; uploaded: boolean; savedAt: string }

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; resolve(r.result); };
      r.onerror = () => { dbp = null; reject(r.error || new Error('No se pudo abrir el almacenamiento de archivos.')); };
    });
  }
  return dbp;
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function store(mode: IDBTransactionMode) { return (await db()).transaction(STORE, mode).objectStore(STORE); }

const getRow = async (id: string) => (await req((await store('readonly')).get(id))) as FileRow | undefined;
const putRow = async (row: FileRow) => { await req((await store('readwrite')).put(row)); };

// ------------------------------------------------------------------
// Preparar el archivo (achicar fotos, miniatura)
// ------------------------------------------------------------------
function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}
function drawScaled(img: HTMLImageElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo comprimir la imagen.'))), 'image/jpeg', q));

// Solo entran imágenes, PDF y documentos. Una página web, un SVG o un programa abiertos desde la app
// podrían ejecutar código con acceso a los pacientes, por eso no se aceptan (ni con otro nombre).
const FILE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
  heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff',
  pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  rtf: 'application/rtf', txt: 'text/plain', csv: 'text/csv',
};
const SAFE_TYPES = new Set(Object.values(FILE_TYPES));
const baseType = (t: string) => t.split(';')[0].trim().toLowerCase().replace('image/jpg', 'image/jpeg');

/** Tipo con el que se guarda el archivo, o '' si no se acepta. Manda la extensión; sin extensión, el tipo que informa el equipo. */
export function allowedType(name: string, type: string): string {
  const t = baseType(type);
  if (/html|svg|xml$|script/.test(t)) return '';
  const ext = /\.([a-z0-9]{1,8})$/i.exec(name.trim())?.[1].toLowerCase() || '';
  if (ext && !/^\d+$/.test(ext)) return Object.hasOwn(FILE_TYPES, ext) ? FILE_TYPES[ext] : '';
  return SAFE_TYPES.has(t) ? t : '';
}

/** Archivos guardados antes de esta regla: si el tipo no está en la lista, se devuelven como descarga y no como página. */
const inert = (b: Blob) => (!b.type || SAFE_TYPES.has(baseType(b.type)) ? b : new Blob([b], { type: 'application/octet-stream' }));

export interface PreparedFile { blob: Blob; name: string; type: string; size: number; thumb?: string }

/** Achica fotos (JPEG, lado mayor 2000 px) y arma una miniatura. Los PDF quedan como están. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const type = allowedType(file.name, file.type);
  if (!type) throw new Error(`"${file.name}" no se puede adjuntar. Se aceptan fotos, PDF, Word, Excel, PowerPoint y texto.`);
  const isImg = /^image\//.test(type);
  if (isImg) {
    try {
      const img = await loadImage(file);
      const big = drawScaled(img, 2000);
      let blob = await toBlob(big, 0.85);
      if (blob.size > file.size && /jpe?g/.test(file.type)) blob = file; // ya era chica
      const thumb = drawScaled(img, 220).toDataURL('image/jpeg', 0.7);
      const name = file.name.replace(/\.(heic|heif|png|webp|bmp|gif|jpe?g)$/i, '') + '.jpg';
      return { blob, name: blob === file ? file.name : name, type: blob.type || 'image/jpeg', size: blob.size, thumb };
    } catch {
      // Formato que el navegador no sabe abrir (p. ej. HEIC en la PC): se guarda tal cual.
    }
  }
  if (file.size > MAX_BYTES) throw new Error(`"${file.name}" pesa ${(file.size / 1048576).toFixed(1)} MB. El máximo es ${MAX_BYTES / 1048576} MB.`);
  return { blob: baseType(file.type) === type ? file : new Blob([file], { type }), name: file.name, type, size: file.size };
}

/** Prepara, guarda (equipo + subida a Drive) y devuelve el registro del adjunto para la ficha. */
export async function attachFile(
  f: File, patientId: string, date: string, extra: { admissionId?: string | number; note?: string } = {},
): Promise<import('../types/clinical').Attachment> {
  const p = await prepareFile(f);
  const id = `adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  await saveFile(id, patientId, p.blob);
  const now = new Date().toISOString();
  return {
    id, name: p.name, type: p.type, size: p.size, thumb: p.thumb,
    kind: /^image\//.test(p.type) ? 'foto' : /pdf/.test(p.type) ? 'estudio' : 'documento',
    note: extra.note || '', date, ...(extra.admissionId != null ? { admissionId: extra.admissionId } : {}), createdAt: now, editedAt: now,
  };
}

// ------------------------------------------------------------------
// Guardar, leer y borrar
// ------------------------------------------------------------------
export async function saveFile(id: string, patientId: string, blob: Blob) {
  await putRow({ id, blob, patientId, uploaded: false, savedAt: new Date().toISOString() });
  void uploadPending();
}

async function findRemote(token: string, id: string): Promise<string | null> {
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name = 'f_${id}'`, fields: 'files(id)', pageSize: '1' });
  const r = await fetch(`${API}/files?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Google Drive respondió ${r.status}`);
  return (await r.json()).files?.[0]?.id || null;
}

/** Devuelve el archivo: del equipo, o lo baja de Drive (y lo deja guardado). */
export async function getFile(id: string, patientId: string): Promise<Blob> {
  const row = await getRow(id);
  if (row) return inert(row.blob);
  let token: string;
  try { token = await getAccessToken(false); } catch { throw new Error('El archivo está en otro equipo. Conéctese con Google (arriba a la derecha) para bajarlo de Drive.'); }
  const remote = await findRemote(token, id);
  if (!remote) throw new Error('El archivo todavía no llegó a Drive desde el equipo donde se adjuntó. Abra Vitafolio en ese equipo con internet.');
  const r = await fetch(`${API}/files/${remote}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`No se pudo bajar el archivo de Drive (${r.status}).`);
  const blob = inert(await r.blob());
  await putRow({ id, blob, patientId, uploaded: true, savedAt: new Date().toISOString() });
  return blob;
}

/** Borra el archivo del equipo y de Drive (la ficha conserva la marca de borrado para los otros equipos). */
export async function removeFile(id: string) {
  try { await req((await store('readwrite')).delete(id)); } catch { /* ya no estaba */ }
  try {
    const token = await getAccessToken(false);
    const remote = await findRemote(token, id);
    if (remote) await fetch(`${API}/files/${remote}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  } catch { /* sin conexión: queda en Drive, oculto */ }
}

/** ¿Está el archivo en este equipo y ya subido a Drive? */
export async function fileState(id: string): Promise<'local' | 'subido' | 'remoto'> {
  const row = await getRow(id).catch(() => undefined);
  return !row ? 'remoto' : row.uploaded ? 'subido' : 'local';
}

/** Archivos de este equipo que todavía no llegaron a Drive. */
export async function filesNotUploaded(): Promise<number> {
  return ((await req((await store('readonly')).getAll())) as FileRow[]).filter(r => !r.uploaded).length;
}

// ------------------------------------------------------------------
// Subida a Drive en segundo plano
// ------------------------------------------------------------------
let running = false;
let again = false;
export async function uploadPending(): Promise<number> {
  if (running) { again = true; return 0; }
  running = true;
  again = false;
  let done = 0;
  try {
    let token: string;
    try { token = await getAccessToken(false); } catch { return 0; }
    const rows = ((await req((await store('readonly')).getAll())) as FileRow[]).filter(r => !r.uploaded);
    for (const row of rows) {
      const exists = await findRemote(token, row.id);
      if (!exists) {
        const boundary = `careapp${Math.random().toString(36).slice(2)}`;
        const meta = { name: `f_${row.id}`, parents: ['appDataFolder'], mimeType: row.blob.type || 'application/octet-stream', appProperties: { patientId: row.patientId, attachment: '1' } };
        const body = new Blob([
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
          `--${boundary}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, row.blob, `\r\n--${boundary}--`,
        ]);
        const r = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
        if (!r.ok) break; // se reintenta más tarde
      }
      await putRow({ ...row, uploaded: true });
      done++;
      window.dispatchEvent(new CustomEvent('careapp:files-uploaded'));
    }
  } catch { /* sin internet: se reintenta más tarde */ }
  finally {
    running = false;
    if (again) setTimeout(() => void uploadPending(), 500);
  }
  return done;
}

let started = false;
/** Sube los archivos pendientes al conectarse, al volver internet y cada 2 minutos. */
export function startAttachmentUploader() {
  if (started) return;
  started = true;
  window.addEventListener('online', () => void uploadPending());
  onToken(() => void uploadPending());
  setInterval(() => void uploadPending(), 120000);
  setTimeout(() => void uploadPending(), 5000);
}
