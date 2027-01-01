/**
 * Idioma de la pantalla (español / português) y moneda (guaraníes / reales).
 *
 * Vitafolio está escrita en español. Cuando el médico elige "Português", se carga un diccionario
 * (español → portugués) y la pantalla se traduce sola: cada texto, botón, título y aviso que
 * aparece se busca en el diccionario. Los datos que escribe el médico (nombres, notas) no se tocan
 * porque solo se traducen frases que están tal cual en el diccionario.
 *
 * Para los textos que no van a la pantalla (mensajes de WhatsApp, documentos, Excel) se usa tr().
 */

export type Lang = 'es' | 'pt';
export type Currency = 'PYG' | 'BRL';

const LS_LANG = 'careapp.lang';
const LS_CUR = 'careapp.currency';

const readLS = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const writeLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

let lang: Lang = readLS(LS_LANG) === 'pt' ? 'pt' : 'es';
let currency: Currency = readLS(LS_CUR) === 'BRL' ? 'BRL' : 'PYG';
let country = '';

let exact: Map<string, string> | null = null;
interface Pattern { re: RegExp; out: string; lit: string }
let patterns: Pattern[] = [];

export const getLang = (): Lang => lang;
export const getCurrency = (): Currency => currency;
export const isPt = () => lang === 'pt';
/** País donde atiende el médico ('PY', 'BR'… o vacío si no lo eligió). */
export const getCountry = () => country;
/** Código de idioma para fechas y números del navegador. */
export const appLocale = () => (lang === 'pt' ? 'pt-BR' : 'es-PY');
/** Texto que se agrega al pedido a la IA para que responda en portugués y piense en Brasil. */
export function aiLocaleNote(): string {
  const br = country === 'BR';
  if (lang !== 'pt' && !br) return '';
  const parts: string[] = [];
  if (br) parts.push(lang === 'pt'
    ? 'CONTEXTO: o médico atende no BRASIL. Considere a epidemiologia brasileira e prefira medicamentos disponíveis no Brasil (RENAME / ANVISA); se o catálogo for do Paraguai, use-o só como referência.'
    : 'CONTEXTO: el médico atiende en BRASIL. Considera la epidemiología de Brasil y prefiere medicamentos disponibles en Brasil (RENAME / ANVISA); si el catálogo es de Paraguay, úsalo solo como referencia.');
  if (lang === 'pt') parts.push('IDIOMA: escreva todos os textos livres (resumo, orientações, justificativas, avisos, nomes de diagnósticos, conteúdo dos exames, doses, frequências e durações) em português do Brasil. Mantenha EXATAMENTE os valores fixos que o esquema pede (por exemplo "type", "presentation", "kind", "probability", "warningLevel") tal como estão escritos, e os nomes dos campos JSON sem mudar.');
  return `\n\n${parts.join('\n')}`;
}

/** Meses abreviados ("ene", "feb"… o "jan", "fev"…) para gráficos y tablas. */
const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const monthsShort = () => (lang === 'pt' ? MONTHS_PT : MONTHS_ES);

/** Idioma para el dictado por voz. */
export const speechLang = () => (lang === 'pt' ? 'pt-BR' : 'es-ES');

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(dict: Record<string, string>) {
  exact = new Map();
  patterns = [];
  for (const [es, pt] of Object.entries(dict)) {
    if (!pt) continue;
    const k = norm(es);
    if (/\{\d+\}/.test(k)) {
      // Frase con datos en el medio: "Total {0} consultas" → expresión regular.
      const parts = k.split(/(\{\d+\})/);
      const order: number[] = [];
      const src = parts.map(p => { const m = /^\{(\d+)\}$/.exec(p); if (m) { order.push(Number(m[1])); return '([\\s\\S]*?)'; } return escRe(p); }).join('');
      const lits = parts.filter(p => p && !/^\{\d+\}$/.test(p));
      if (lits.join('').replace(/[^A-Za-zÀ-ÿ]/g, '').length < 3) continue;
      const lit = lits.reduce((a, b) => (b.length > a.length ? b : a), '');
      patterns.push({ lit, re: new RegExp(`^${src}$`), out: pt.replace(/\{(\d+)\}/g, (_m, n) => `\u0000${order.indexOf(Number(n))}\u0000`) });
    } else exact.set(k, pt);
  }
  // Las frases más largas primero (son más específicas).
  patterns.sort((a, b) => b.re.source.length - a.re.source.length);
}

/** Traduce una frase si está en el diccionario (si no, la devuelve igual). */
export function tr(s: string): string {
  if (lang !== 'pt' || !exact || !s) return s;
  const k = norm(s);
  if (!k) return s;
  const hit = exact.get(k);
  if (hit !== undefined) return keepSpaces(s, hit);
  if (!/[A-Za-zÀ-ÿ]/.test(k)) return s;
  // "Edad:" se busca también como "Edad" (con los dos puntos agregados después).
  if (k.length > 1 && k.endsWith(':')) {
    const base = exact.get(k.slice(0, -1).trimEnd());
    if (base !== undefined) return keepSpaces(s, base + ':');
  }
  for (const p of patterns) {
    if (k.indexOf(p.lit) < 0) continue;
    const m = p.re.exec(k);
    if (m) {
      const vals = m.slice(1).map(v => tr(v));
      return keepSpaces(s, p.out.replace(/\u0000(\d+)\u0000/g, (_x, i) => vals[Number(i)] ?? ''));
    }
  }
  // Casillas o viñetas delante ("☐ Dolor de pecho", "• Fiebre"): se traduce lo que sigue.
  const bm = /^([☐☑✔✓•]\s*)([\s\S]+)$/.exec(k);
  if (bm) { const rest = tr(bm[2]); if (rest !== bm[2]) return keepSpaces(s, bm[1] + rest); }
  // Listas con puntos medios ("Pediatría · Clínica médica") o barras ("Dx 1 | Dx 2"): se traduce cada parte.
  for (const sep of [' · ', ' | ']) {
    if (k.indexOf(sep) > 0) {
      const parts = k.split(sep);
      const out = parts.map(x => tr(x));
      if (out.some((x, i) => x !== parts[i])) return keepSpaces(s, out.join(sep));
    }
  }
  // Diagnósticos con código delante: "I10 - Hipertensión…", "[I10] Hipertensión…", "I10 Hipertensión…".
  const cm = /^(\[?)([A-Z]\d{2}(?:\.\d{1,2})?)(\]?)(\s+-\s+|\s+(?=[A-Za-zÀ-ÿ]))(\S[\s\S]*)$/.exec(k);
  if (cm && (cm[1] === '[') === (cm[3] === ']')) {
    const rest = tr(cm[5]);
    if (rest !== cm[5]) return keepSpaces(s, `${cm[1]}${cm[2]}${cm[3]}${cm[4]}${rest}`);
  }
  // Listas separadas por coma ("Pediatría, Clínica médica"): se traduce cada parte.
  if (k.indexOf(', ') > 0) {
    // Corta solo en las comas que no están dentro de paréntesis.
    const parts: string[] = [];
    let depth = 0, start = 0;
    for (let i = 0; i < k.length; i++) {
      const ch = k[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0 && k[i + 1] === ' ') { parts.push(k.slice(start, i)); start = i + 2; }
    }
    parts.push(k.slice(start));
    // Si las comas están solo dentro de paréntesis queda una sola parte: no volver a traducir lo mismo.
    if (parts.length < 2) return s;
    const out = parts.map(x => tr(x));
    if (out.some((x, i) => x !== parts[i])) return keepSpaces(s, out.join(', '));
  }
  return s;
}

/** Igual que tr() pero renglón por renglón (respeta viñetas "• "). */
export function trLines(s: string): string {
  if (lang !== 'pt' || !s) return s;
  return s.split('\n').map(line => {
    const m = /^(\s*(?:[•\-*]\s+|\d+[.)]\s+)?)(.*)$/.exec(line)!;
    return m[1] + tr(m[2]);
  }).join('\n');
}

const keepSpaces = (orig: string, t: string) => {
  const lead = /^\s*/.exec(orig)![0];
  const trail = /\s*$/.exec(orig)![0];
  return lead + t + trail;
};

/** Cambia "Gs." por "R$" en un texto cuando la moneda es reales. */
export function money(s: string): string {
  if (currency !== 'BRL' || !s || s.indexOf('Gs') < 0) return s;
  return s.replace(/\bGs\.(?=\s|\)|$|\d)/g, 'R$').replace(/\(Gs\)/g, '(R$)');
}

// ---------------------------------------------------------------------------
// Traducción de la pantalla
// ---------------------------------------------------------------------------

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
/** Texto original de cada nodo traducido (para volver al español sin recargar). */
const original = new WeakMap<Node, string>();
const shown = new WeakMap<Node, string>();
const attrOriginal = new WeakMap<Element, Record<string, string>>();
let observer: MutationObserver | null = null;

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT', 'svg', 'SVG']);
function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName)) return true;
    if (e.getAttribute('translate') === 'no' || e.hasAttribute('data-notr') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

const active = () => lang === 'pt' || currency === 'BRL';
// Textos de varios renglones (lista de diagnósticos en las hojas): si no está entero, renglón por renglón.
const convert = (s: string) => { const t = tr(s); return money(t === s && /\n|^\s*[•\-*]\s/.test(s) ? trLines(s) : t); };

function doText(n: Text) {
  const cur = n.nodeValue || '';
  if (shown.get(n) === cur) return; // ya lo pusimos nosotros
  if (!/[A-Za-zÀ-ÿ]/.test(cur)) return;
  if (skipped(n.parentElement)) return;
  const out = convert(cur);
  original.set(n, cur);
  if (out !== cur) { shown.set(n, out); n.nodeValue = out; } else shown.delete(n);
}

function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || !/[A-Za-zÀ-ÿ]/.test(v)) continue;
    const store = attrOriginal.get(el) || {};
    if (store['@' + a] === v) continue; // ya traducido
    const out = convert(v);
    if (out !== v) { store[a] = v; store['@' + a] = out; attrOriginal.set(el, store); el.setAttribute(a, out); }
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { doText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (skipped(el)) return;
    doAttrs(el);
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else doAttrs(n as Element);
  }
}

function startObserver() {
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver(list => {
    if (!active()) return;
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target as Text);
      else if (m.type === 'attributes') doAttrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

/** Vuelve a poner el texto original (al pasar de portugués a español). */
function restore() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const o = original.get(n);
      if (o !== undefined && shown.get(n) === n.nodeValue) { n.nodeValue = o; }
      shown.delete(n);
    } else {
      const el = n as Element;
      const st = attrOriginal.get(el);
      if (st) { for (const a of ATTRS) if (st[a] !== undefined && el.getAttribute(a) === st['@' + a]) el.setAttribute(a, st[a]); attrOriginal.delete(el); }
    }
  }
}

// Avisos del navegador (alert / confirm / prompt) también traducidos.
let dialogsPatched = false;
function patchDialogs() {
  if (dialogsPatched || typeof window === 'undefined') return;
  dialogsPatched = true;
  const a = window.alert.bind(window), c = window.confirm.bind(window), p = window.prompt.bind(window);
  // Los avisos de varios renglones se traducen renglón por renglón.
  const msg = (m: string) => { const t = tr(m); return money(t === m && m.indexOf('\n') >= 0 ? trLines(m) : t); };
  window.alert = (m?: unknown) => a(typeof m === 'string' ? msg(m) : m);
  window.confirm = (m?: string) => c(typeof m === 'string' ? msg(m) : m);
  window.prompt = (m?: string, d?: string) => p(typeof m === 'string' ? msg(m) : m, d);
}

let loading: Promise<void> | null = null;
async function loadDict() {
  if (exact) return;
  if (!loading) loading = import('./pt.json').then(mod => compile((mod as { default: Record<string, string> }).default));
  await loading;
}

// ---------------------------------------------------------------------------
// CID-10 en portugués (DATASUS). Se carga solo en portugués: sirve para buscar diagnósticos
// en portugués y para mostrar en portugués los diagnósticos que quedaron guardados en español.
// ---------------------------------------------------------------------------
let cidPt: Map<string, string> | null = null;
let cidLoading: Promise<Map<string, string>> | null = null;
const base = () => (import.meta.env.BASE_URL || '/');
const getJson = (f: string) => fetch(`${base()}${f}`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });

/** Nombres CID-10 en portugués por código (vacío si no se pudo cargar). */
export function loadCidPt(): Promise<Map<string, string>> {
  if (cidPt) return Promise.resolve(cidPt);
  if (!cidLoading) {
    cidLoading = Promise.all([getJson('cid10-pt.json'), getJson('cie10.json'), loadDict()])
      .then(([pt, es]: [[string, string][], [string, string][], void]) => {
        const map = new Map(pt);
        cidPt = map;
        // Nombre en español → portugués, para lo que ya está guardado (no pisa el diccionario propio).
        if (exact) for (const [code, name] of es) { const t = map.get(code); const k = norm(name); if (t && k && !exact.has(k)) exact.set(k, t); }
        if (active() && typeof document !== 'undefined') walk(document.body);
        listeners.forEach(f => f());
        return map;
      })
      .catch(() => { cidLoading = null; return new Map<string, string>(); });
  }
  return cidLoading;
}
/** Nombre en portugués de un código CID-10, si ya está cargado. */
export const cidPtName = (code: string): string | undefined => (lang === 'pt' && cidPt ? cidPt.get(code) : undefined);

const listeners = new Set<() => void>();
/** Para que React se vuelva a dibujar al cambiar idioma o moneda. */
export function onLocaleChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Aplica idioma y moneda (al iniciar y cada vez que el médico los cambia). */
export async function setLocale(next: { lang?: Lang; currency?: Currency; country?: string }) {
  const prevLang = lang;
  if (next.country !== undefined) country = next.country;
  if (next.lang) { lang = next.lang; writeLS(LS_LANG, lang); }
  if (next.currency) { currency = next.currency; writeLS(LS_CUR, currency); }
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'es';
  if (lang === 'pt') { await loadDict(); void loadCidPt(); }
  patchDialogs();
  if (prevLang === 'pt' && lang === 'es') restore();
  if (active()) { startObserver(); walk(document.body); document.title = convert(document.title); }
  listeners.forEach(f => f());
}

/** Se llama una vez al abrir la app. */
export function initLocale() {
  if (typeof document === 'undefined') return;
  void setLocale({});
}
