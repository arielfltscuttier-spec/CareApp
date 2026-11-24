const pad2 = (n: number) => String(n).padStart(2, '0');

/** Fecha de hoy como dd/mm/aaaa (independiente del idioma del navegador). */
export function todayStr(d: Date = new Date()): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function timeStr(d: Date = new Date()): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** aaaa-mm-dd -> dd/mm/aaaa (si no tiene ese formato lo devuelve igual). */
export function isoToDisplay(iso?: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Nombre de archivo seguro (sin tildes ni símbolos). */
export function safeFileName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function genderLabel(g: string | undefined): string {
  return g === 'M' ? 'Masculino' : g === 'F' ? 'Femenino' : 'Otro';
}

/** Imprime cambiando el título de la página (Chrome lo usa como nombre del PDF). */
export function printWithTitle(title: string): void {
  const previous = document.title;
  document.title = title;
  const restore = () => {
    document.title = previous;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  // Si el navegador no dispara afterprint, restaurar igualmente.
  setTimeout(restore, 1500);
}

/** Lee una imagen, la reduce y la devuelve como data URL PNG. */
export function fileToResizedDataUrl(file: File, maxSize = 600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Su navegador no puede procesar imágenes.'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** dd/mm/aaaa -> Date (mediodía local) o null. */
export function parseDmy(s?: string): Date | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((s || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12, 0, 0);
  return isNaN(d.getTime()) ? null : d;
}

/** Días transcurridos entre dos fechas dd/mm/aaaa (to - from). null si alguna es inválida. */
export function daysBetweenDmy(from?: string, to?: string): number | null {
  const a = parseDmy(from), b = parseDmy(to);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** Día de internación (el día del ingreso cuenta como día 1). */
export function admissionDay(admissionDate?: string, onDate?: string): number | null {
  const d = daysBetweenDmy(admissionDate, onDate);
  return d === null || d < 0 ? null : d + 1;
}

/** DDI: días de internación. El día del ingreso es el día 0; el día 1 es el siguiente (cuando se completa el primer ciclo de tratamiento). */
export function ddi(admissionDate?: string, onDate?: string): number | null {
  const d = daysBetweenDmy(admissionDate, onDate);
  return d === null || d < 0 ? null : d;
}

/** dd/mm/aaaa -> aaaa-mm-dd (para <input type="date">). */
export function dmyToIso(s?: string): string {
  const d = parseDmy(s);
  if (!d) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
