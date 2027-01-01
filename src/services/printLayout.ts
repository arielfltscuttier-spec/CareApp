/**
 * Hojas que pasan de una página. En pantalla la hoja es continua; al imprimir, las marcadas con «doc-long»
 * se arman como tabla para que el membrete se repita arriba de cada página (ver print.css).
 */
const MM = 96 / 25.4;
/** Alto útil de una página impresa, con un poco de margen (A4 menos 12 mm arriba y abajo = 273 mm). */
const FIT = 262 * MM;

/** Alto real del contenido de la hoja, sin los márgenes ni el espacio libre que empuja la firma hacia abajo. */
function contentHeight(sheet: HTMLElement): number {
  const st = getComputedStyle(sheet);
  const pad = (parseFloat(st.paddingTop) || 0) + (parseFloat(st.paddingBottom) || 0);
  const box = sheet.getBoundingClientRect();
  const body = sheet.querySelector<HTMLElement>(':scope > .doc-body');
  const last = (body || sheet).lastElementChild;
  if (!last) return 0;
  const end = last.getBoundingClientRect().bottom;
  if (!body) return end - box.top - (parseFloat(st.paddingTop) || 0);
  return box.height - pad - Math.max(0, body.getBoundingClientRect().bottom - end);
}

/** Marca las hojas largas en la vista previa y en la copia que se imprime. Devuelve si hay alguna. */
export function markLongSheets(preview: HTMLElement, printRoot: HTMLElement | null): boolean {
  const copies = printRoot ? Array.from(printRoot.querySelectorAll<HTMLElement>('.doc-sheet')) : [];
  let any = false;
  preview.querySelectorAll<HTMLElement>('.doc-sheet').forEach((s, i) => {
    const long = contentHeight(s) > FIT;
    s.classList.toggle('doc-long', long);
    copies[i]?.classList.toggle('doc-long', long);
    any = any || long;
  });
  return any;
}

/** Tramo vertical que no se debe partir entre dos páginas (un renglón, una imagen, la firma). */
export type Span = [number, number];

/**
 * Dónde cortar la página que empieza en `y` y puede llegar hasta `limit`: se sube el corte hasta que no
 * atraviese ningún tramo. Los tramos que no entran en media página se ignoran (si no, no se avanzaría).
 */
export function pageCut(y: number, limit: number, spans: Span[]): number {
  const min = y + (limit - y) * 0.4;
  let cut = limit;
  for (;;) {
    let next = cut;
    for (const [a, b] of spans) if (a < cut && b > cut && a > min && a < next) next = a;
    if (next === cut) return cut;
    cut = next;
  }
}

/** Renglones, imágenes y bloques que no se parten, en píxeles desde el borde de arriba de la hoja. */
export function unbreakableSpans(sheet: HTMLElement): Span[] {
  const top = sheet.getBoundingClientRect().top;
  const out: Span[] = [];
  const add = (r: DOMRect) => { if (r.height > 0) out.push([r.top - top, r.bottom - top]); };
  const walk = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach(add);
  }
  sheet.querySelectorAll<HTMLElement>('img, tr, .doc-keep, .doc-med, .doc-study, .doc-consult, .doc-footer, .lhs-foot, .oc-sigs, .oc-block, .oc-apt, .fm-row').forEach(e => add(e.getBoundingClientRect()));
  return out;
}
