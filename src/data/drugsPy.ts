import { useEffect, useState } from 'react';
import { BASE_DRUGS } from './catalogs';

/**
 * Medicamentos disponibles en Paraguay: Vademécum institucional del IPS (2025)
 * y Lista de Medicamentos Esenciales del MSPBS, unidos por principio activo.
 * Archivo public/medicamentos.json: [nombre, [[concentración, presentación], …], fuentes ('I' IPS, 'L' LME)].
 */
export interface PyDrug {
  name: string;
  forms: Array<{ conc: string; pres: string }>;
  source: string;
}

let cache: PyDrug[] | null = null;
let loading: Promise<PyDrug[]> | null = null;

export function loadPyDrugs(): Promise<PyDrug[]> {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    loading = fetch(`${import.meta.env.BASE_URL || '/'}medicamentos.json`)
      .then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((rows: [string, [string, string][], string][]) => {
        cache = rows.map(([name, forms, source]) => ({ name, forms: forms.map(([conc, pres]) => ({ conc, pres })), source }));
        return cache;
      })
      .catch(e => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s*\+\s*/g, '+').trim();

/** Lista de medicamentos (los de uso frecuente primero, después los de Paraguay). */
export function usePyDrugs(): { names: string[]; find: (name: string) => PyDrug | undefined } {
  const [list, setList] = useState<PyDrug[]>(cache || []);
  useEffect(() => {
    if (cache) return;
    let alive = true;
    loadPyDrugs().then(l => alive && setList(l)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const seen = new Set(BASE_DRUGS.map(norm));
  const names = [...BASE_DRUGS, ...list.map(d => d.name).filter(n => !seen.has(norm(n)))];
  const byKey = new Map(list.map(d => [norm(d.name), d]));
  return { names, find: (name: string) => byKey.get(norm(name)) };
}
