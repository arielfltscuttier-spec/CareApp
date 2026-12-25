import { getCountry, isPt } from '../i18n';
import { getAccessToken } from './googleAuth';
/**
 * PDF de cualquier documento de la app (receta, órdenes, certificados…) y envío por WhatsApp.
 * - El PDF se arma en el propio equipo a partir de la vista previa (no sale a ningún servidor).
 * - Forma recomendada (celular y PC): el PDF se guarda en el Google Drive del médico con un enlace
 *   y se abre el chat del paciente con el mensaje y el enlace ya escritos: solo hay que pulsar enviar.
 * - "Mandar el archivo": celular → "Compartir" con el PDF adjunto (hay que elegir WhatsApp y el contacto);
 *   PC → se descarga el PDF y se abre el chat; el médico lo arrastra.
 * WhatsApp no permite adjuntar un archivo a un chat desde una página web, por eso existen las dos formas.
 */

/**
 * Número para WhatsApp con código de país.
 * Paraguay: 0981 123 456 → 595981123456. Brasil: (11) 98888-7777 → 5511988887777.
 * Si el número ya trae el código (+595, +55) se deja. Médico en Brasil: por defecto 55.
 */
export function waNumber(phone: string): string {
  const raw = String(phone || '').trim();
  let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) return d.slice(2);
  if (raw.startsWith('+')) return d;
  const br = getCountry() === 'BR' || (!getCountry() && isPt());
  // Celular paraguayo: 09xx xxx xxx (10 dígitos) o 9xx xxx xxx (9 dígitos).
  if (d.length === 10 && d.startsWith('09')) return '595' + d.slice(1);
  if (d.length === 9 && d.startsWith('9') && !br) return '595' + d;
  if (d.startsWith('595') && d.length >= 11) return d;
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) return d;
  // Brasil: DDD + número (10 u 11 dígitos), a veces con 0 adelante (0 11 9xxxx-xxxx).
  if (d.startsWith('0') && (d.length === 11 || d.length === 12)) d = d.slice(1);
  if (d.length === 10 || d.length === 11) return br || d[2] === '9' ? '55' + d : '595' + d.slice(d.startsWith('0') ? 1 : 0);
  if (d.startsWith('0')) return '595' + d.slice(1);
  return d;
}

export const waLink = (phone: string, text: string) => {
  const n = waNumber(phone);
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

/** Convierte las hojas A4 (.doc-sheet) que hay dentro de `root` en un PDF. */
/** Corta la página en una franja blanca (sin partir un renglón por la mitad); busca hasta ~2 renglones más arriba. */
function cleanCut(ctx: CanvasRenderingContext2D | null, width: number, y: number, h: number): number {
  if (!ctx) return h;
  const look = Math.min(160, h - 40);
  if (look <= 0) return h;
  try {
    const data = ctx.getImageData(0, y + h - look, width, look).data;
    for (let row = look - 1; row >= 0; row--) {
      let white = true;
      for (let x = 0; x < width; x += 3) {
        const i = (row * width + x) * 4;
        if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) { white = false; break; }
      }
      if (white) return h - (look - 1 - row);
    }
  } catch { /* lienzo protegido: se corta donde cae */ }
  return h;
}

export async function pdfFromSheets(root: HTMLElement): Promise<Blob> {
  const sheets = Array.from(root.querySelectorAll<HTMLElement>('.doc-sheet'));
  if (!sheets.length) throw new Error('No hay ningún documento para convertir.');
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const W = 210, H = 297;
  let first = true;
  for (const sheet of sheets) {
    const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    // Altura de una hoja A4 en píxeles del lienzo. Un documento largo se corta en varias hojas.
    const pagePx = Math.floor((canvas.width * H) / W);
    const ratio = canvas.width / Math.max(1, sheet.getBoundingClientRect().width);
    // Hojas largas: el membrete (encabezado) se repite arriba de cada página, y se deja margen abajo.
    let headPx = 0;
    let padPx = 0;
    if (canvas.height > pagePx + 4) {
      const head = sheet.querySelector<HTMLElement>(':scope > .doc-head, :scope > .doc-body > .doc-head');
      if (head) headPx = Math.ceil((head.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top) * ratio);
      if (headPx > pagePx * 0.4) headPx = 0;
      padPx = Math.round((parseFloat(getComputedStyle(sheet).paddingBottom) || 0) * ratio);
    }
    const ctx = canvas.getContext('2d');
    let y = 0;
    let page = 0;
    while (y < canvas.height - 4) {
      const top = page > 0 ? headPx : 0;
      let h = Math.min(pagePx - top, canvas.height - y);
      if (y + h < canvas.height) {
        h = Math.max(40, pagePx - top - padPx);
        h = cleanCut(ctx, canvas.width, y, h);
      }
      const part = document.createElement('canvas');
      part.width = canvas.width;
      part.height = top + h;
      const g = part.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, part.width, part.height);
      if (top) g.drawImage(canvas, 0, 0, canvas.width, top, 0, 0, canvas.width, top);
      g.drawImage(canvas, 0, y, canvas.width, h, 0, top, canvas.width, h);
      if (!first) pdf.addPage();
      first = false;
      pdf.addImage(part.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, W, (part.height * W) / canvas.width);
      y += h;
      page++;
    }
  }
  return pdf.output('blob');
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Celular o tableta (pantalla táctil). */
export const isTouchDevice = () => {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; }
};

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Envía el PDF. En pantallas táctiles usa "Compartir" del sistema (adjunta el archivo).
 * Si no se puede, descarga el PDF y abre el chat de WhatsApp con el mensaje.
 * `chatWindow` es una pestaña abierta de antemano (los navegadores bloquean ventanas abiertas después de una espera).
 */
export async function sendPdfWhatsApp(opts: { blob: Blob; fileName: string; phone: string; text: string; preferShare: boolean; chatWindow?: Window | null }): Promise<ShareResult> {
  const { blob, fileName, phone, text, preferShare, chatWindow } = opts;
  const file = new File([blob], fileName, { type: 'application/pdf' });
  if (preferShare && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, title: fileName.replace(/\.pdf$/i, '') });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
      // otro error: seguir con la descarga
    }
  }
  downloadBlob(blob, fileName);
  const url = waLink(phone, text);
  if (chatWindow && !chatWindow.closed) chatWindow.location.href = url;
  else window.open(url, '_blank', 'noopener');
  return 'downloaded';
}

// ------------------------------------------------------------------
// Envío con enlace: el PDF queda en el Google Drive del médico
// ------------------------------------------------------------------
const DRIVE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3';
const LS_FOLDER = 'careapp_sent_docs_folder';
export const SENT_FOLDER_NAME = 'Vitafolio - Documentos enviados';

async function drive(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json())?.error?.message || ''; } catch { /* */ }
    const e: any = new Error(`Google Drive respondió ${r.status}${msg ? ': ' + msg : ''}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}

/** Carpeta "Vitafolio - Documentos enviados" en el Drive del médico (se crea una sola vez). */
async function sentFolder(token: string, fresh = false): Promise<string> {
  let id = '';
  try { id = fresh ? '' : localStorage.getItem(LS_FOLDER) || ''; } catch { /* */ }
  if (id) return id;
  const f = await drive(token, `${DRIVE}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: SENT_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  try { localStorage.setItem(LS_FOLDER, f.id); } catch { /* */ }
  return f.id;
}

async function uploadTo(token: string, folder: string, blob: Blob, fileName: string) {
  const meta = { name: fileName, mimeType: 'application/pdf', parents: [folder] };
  const body = new FormData();
  body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  body.append('file', blob, fileName);
  return drive(token, `${DRIVE_UP}/files?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', body });
}

/**
 * Sube el PDF a la carpeta "Vitafolio - Documentos enviados" del Drive del médico y lo deja
 * visible para quien tenga el enlace (el paciente). Devuelve el enlace para mandar por WhatsApp.
 * `interactive`: si no hay permiso de Google vigente, abre la ventana de Google (solo desde un clic).
 */
export async function uploadPdfLink(blob: Blob, fileName: string, interactive: boolean): Promise<string> {
  const token = await getAccessToken(interactive);
  let f: { id: string; webViewLink?: string };
  try {
    f = await uploadTo(token, await sentFolder(token), blob, fileName);
  } catch (e) {
    // La carpeta se borró: se crea de nuevo.
    if ((e as any)?.status !== 404) throw e;
    f = await uploadTo(token, await sentFolder(token, true), blob, fileName);
  }
  await drive(token, `${DRIVE}/files/${f.id}/permissions?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  });
  return f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
}

/** Mensaje de WhatsApp con el enlace del documento al final. */
export const textWithLink = (text: string, link: string) => `${(text || '').trim()}\n${link}`.trim();

/** Copia el mensaje para pegarlo en WhatsApp (debe llamarse durante el clic). */
export function copyText(text: string): boolean {
  try {
    if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).catch(() => undefined); return true; }
  } catch { /* */ }
  return false;
}
