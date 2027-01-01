/** Nombre de un remedio sin su concentración ni su posología, para compararlo o mostrarlo solo. */
const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const STRENGTH = /(?<![\p{L}\d])\d+(?:[.,/]\d+)*\s*(?:mg|mcg|µg|ug|gr|g|ml|ui|u|meq|%)(?:\s*\/\s*(?:\d+(?:[.,]\d+)?\s*)?(?:mg|g|ml|h|hora|dosis|gota|dose))?(?![\p{L}\d])/giu;
const NUM = '(?:\\d+(?:[.,/]\\d+)?|[½¼¾]|un|una|uma|medio|media|meio|meia)';
/** Donde empieza la posología: «1 comprimido», «cada 12 horas», «a la noche», «x 7 días»… */
const HOW = new RegExp(`[\\s,;(]+(?:${NUM}\\s*(?:comp|c[aá]ps|tab|gota|ve[cz]|aplic|puff|inhal|ampolla|ampola|sobre|unidad|unidade|cda|cucharad)|a?\\s*cada\\s|\\d+\\s*/\\s*\\d+\\s*h|por la |por las |a la |a las |antes de|despu[eé]s de|de noche|[aà] noite|pela manh|en ayunas|em jejum|si\\s|se (?:dor|febre|houver|tiver|necess|sentir|precis)|en caso de|em caso de|cuando |quando |a demanda|sob demanda|seg[uú]n |sos\\b|prn\\b|al d[ií]a|ao dia|por d[ií]a|diari|semanal|x\\s*\\d+\\s*(?:d[ií]a|semana|mes)).*$`, 'iu');

/** «Losartán 50 mg 1 comprimido cada 12 horas» → «Losartán». Si no queda nada, el texto original. */
export function drugName(text: string): string {
  const t = String(text || '').trim();
  const out = t.replace(HOW, '').replace(STRENGTH, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,;)])/g, '$1').replace(/^[\s,;+\-–]+|[\s,;:+\-–]+$/g, '').trim();
  return out || t;
}

/** Lo que dice el texto después del nombre y la concentración («1 comprimido cada 12 horas»). */
export const drugHow = (text: string): string => (HOW.exec(String(text || '').trim())?.[0] || '').replace(/^[\s,;(]+/, '').trim();

/**
 * ¿Es el mismo remedio? Compara el nombre completo: «Losartán» y «losartan 50 mg» sí; «Insulina NPH» e «Insulina glargina»,
 * o «Ácido fólico» y «Ácido acetilsalicílico», no.
 */
export function sameDrug(a: string, b: string): boolean {
  const words = (x: string) => norm(drugName(x)).split(' ').filter(w => w && !/^\d+$/.test(w));
  const x = words(a), y = words(b);
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.length > 0 && s.every((w, i) => l[i] === w);
}
