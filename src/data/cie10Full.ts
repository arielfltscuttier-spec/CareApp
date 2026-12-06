import { useEffect, useState } from 'react';
import type { Cie10Entry } from '../types/clinical';
import { isPt, loadCidPt } from '../i18n';

/**
 * CIE-10 completa (OMS, unos 14.000 códigos) en public/cie10.json.
 * Se carga una sola vez, recién cuando se usa el buscador, y queda en memoria.
 */

let cache: Cie10Entry[] | null = null;
let loading: Promise<Cie10Entry[]> | null = null;
/** Lista en portugués (nombre DATASUS; el español queda para buscar también). */
let cachePt: Cie10Entry[] | null = null;

function loadPt(): Promise<Cie10Entry[]> {
  if (cachePt) return Promise.resolve(cachePt);
  return Promise.all([loadEs(), loadCidPt()]).then(([es, pt]) => {
    if (!pt.size) return es;
    cachePt = es.map(e => { const name = pt.get(e.code); return name ? { code: e.code, name, alt: e.name } : e; });
    return cachePt;
  });
}

export function loadCie10Full(): Promise<Cie10Entry[]> {
  return isPt() ? loadPt() : loadEs();
}

function loadEs(): Promise<Cie10Entry[]> {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL || '/'}cie10.json`)
      .then(r => {
        if (!r.ok) throw new Error(`No se pudo cargar la CIE-10 (${r.status}).`);
        return r.json();
      })
      .then((rows: [string, string][]) => {
        cache = rows.map(([code, name]) => ({ code, name }));
        return cache;
      })
      .catch(e => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

/** Devuelve la CIE-10 completa cuando termina de cargar (lista vacía mientras tanto o si falla). */
export function useCie10Full(): Cie10Entry[] {
  const ready = isPt() ? cachePt : cache;
  const [list, setList] = useState<Cie10Entry[]>(ready || []);
  useEffect(() => {
    if (ready) return;
    let alive = true;
    loadCie10Full()
      .then(l => alive && setList(l))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

const strip = (s: string) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const compactCode = (s: string) => strip(s).replace(/[^a-z0-9]/g, '');

/**
 * Busca por código (con o sin punto: "J18.9" o "J189") o por palabras del nombre
 * en cualquier orden ("neumonia bacteriana"). Primero los diagnósticos frecuentes
 * y los que el médico ya usó; después la CIE-10 completa.
 */
export function searchCie10(query: string, preferred: Cie10Entry[], full: Cie10Entry[], limit = 10): Cie10Entry[] {
  const q = strip(query.trim());
  if (q.length < 2) return [];
  const qCode = compactCode(q);
  const looksLikeCode = /^[a-z]\d/.test(qCode);
  const words = q.split(/\s+/).filter(Boolean);

  const scored: Array<{ e: Cie10Entry; score: number }> = [];
  const seen = new Set<string>();
  const consider = (e: Cie10Entry, bonus: number) => {
    const key = `${e.code}|${strip(e.name)}`;
    if (seen.has(key)) return;
    const code = compactCode(e.code);
    const name = strip(e.name);
    const alt = e.alt ? strip(e.alt) : '';
    let score = -1;
    if (looksLikeCode && code === qCode) score = 100;
    else if (looksLikeCode && code.startsWith(qCode)) score = 80 - (code.length - qCode.length);
    else if (words.every(w => name.includes(w)) || (alt && words.every(w => alt.includes(w)))) {
      score = 40;
      if (name.startsWith(words[0])) score += 15;
      score -= Math.min(name.length, 120) / 20; // nombres más cortos = más generales
    }
    if (score < 0) return;
    seen.add(key);
    scored.push({ e, score: score + bonus });
  };
  for (const e of preferred) consider(e, 30);
  // En portugués la lista completa trae otro nombre para el mismo código: no repetir el código.
  const pt = isPt();
  const codes = pt ? new Set(scored.map(s => s.e.code)) : null;
  for (const e of full) if (!codes || !codes.has(e.code)) consider(e, 0);
  scored.sort((a, b) => b.score - a.score || a.e.code.localeCompare(b.e.code));
  return scored.slice(0, limit).map(s => s.e);
}
