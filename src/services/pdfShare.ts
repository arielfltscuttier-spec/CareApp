/**
 * PDF de cualquier documento de la app (receta, órdenes, certificados…) y envío por WhatsApp.
 * - El PDF se arma en el propio equipo a partir de la vista previa (no sale a ningún servidor).
 * - Celular o tableta: se abre "Compartir" con el PDF adjunto; el médico elige WhatsApp y el contacto.
 * - PC: se descarga el PDF y se abre el chat de WhatsApp con el número y el mensaje; el médico arrastra el PDF.
 * WhatsApp no permite adjuntar un archivo desde un enlace, por eso en la PC hay que arrastrarlo.
 */

/** Número para WhatsApp: 0981 123 456 → 595981123456 (Paraguay por defecto). */
export function waNumber(phone: string): string {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '595' + d.slice(1);
  else if (d.length === 9 && d.startsWith('9')) d = '595' + d;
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
