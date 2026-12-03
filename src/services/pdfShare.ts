import { getCountry, isPt } from '../i18n';
/**
 * PDF de cualquier documento de la app (receta, órdenes, certificados…) y envío por WhatsApp.
 * - El PDF se arma en el propio equipo a partir de la vista previa (no sale a ningún servidor).
 * - Celular o tableta: se abre "Compartir" con el PDF adjunto; el médico elige WhatsApp y el contacto.
 * - PC: se descarga el PDF y se abre el chat de WhatsApp con el número y el mensaje; el médico arrastra el PDF.
 * WhatsApp no permite adjuntar un archivo desde un enlace, por eso en la PC hay que arrastrarlo.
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
    for (let y = 0; y < canvas.height - 4; y += pagePx) {
      const h = Math.min(pagePx, canvas.height - y);
      const part = document.createElement('canvas');
      part.width = canvas.width;
      part.height = h;
      const g = part.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, part.width, h);
      g.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (!first) pdf.addPage();
      first = false;
      pdf.addImage(part.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, W, (h * W) / canvas.width);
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
