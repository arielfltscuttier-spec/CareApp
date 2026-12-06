import { isPt } from '../i18n';
import { useEffect, useState } from 'react';
import { BASE_DRUGS } from './catalogs';
import { useDoctor } from '../config/doctor';

/**
 * Medicamentos disponibles en Paraguay: Vademécum institucional del IPS (2025)
 * y Lista de Medicamentos Esenciales del MSPBS, unidos por principio activo.
 * Brasil: RENAME 2024 (fuente 'R').
 * Archivo public/medicamentos.json: [nombre, [[concentración, presentación], …], fuentes ('I' IPS, 'L' LME)].
 */
export interface PyDrug {
  name: string;
  forms: Array<{ conc: string; pres: string }>;
  source: string;
}

const caches: Record<string, PyDrug[]> = {};
const loadings: Record<string, Promise<PyDrug[]>> = {};

/** Paraguay: public/medicamentos.json. Brasil (RENAME 2024, Ministério da Saúde): public/medicamentos-br.json. */
function loadList(file: string): Promise<PyDrug[]> {
  if (caches[file]) return Promise.resolve(caches[file]);
  if (!loadings[file]) {
    loadings[file] = fetch(`${import.meta.env.BASE_URL || '/'}${file}`)
      .then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((rows: [string, [string, string][], string][]) => {
        caches[file] = rows.map(([name, forms, source]) => ({ name, forms: forms.map(([conc, pres]) => ({ conc, pres })), source }));
        return caches[file];
      })
      .catch(e => {
        delete loadings[file];
        throw e;
      });
  }
  return loadings[file];
}

export const loadPyDrugs = () => loadList('medicamentos.json');

const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\+\s*/g, '+').trim();

/**
 * Lista de medicamentos: los de uso frecuente primero, después los del país.
 * Médico en Brasil: primero la RENAME (nombres en portugués) y después la de Paraguay (por si atiende en los dos).
 * Médico en Paraguay u otro país: solo la de Paraguay.
 */
export function usePyDrugs(): { names: string[]; find: (name: string) => PyDrug | undefined } {
  const country = useDoctor().country;
  const files = country === 'BR' || (!country && isPt()) ? ['medicamentos-br.json', 'medicamentos.json'] : ['medicamentos.json'];
  const key = files.join('|');
  const [lists, setLists] = useState<PyDrug[][]>(() => files.map(f => caches[f] || []));
  useEffect(() => {
    let alive = true;
    setLists(files.map(f => caches[f] || []));
    files.forEach((f, i) => {
      if (caches[f]) return;
      loadList(f).then(l => alive && setLists(prev => prev.map((x, k) => (k === i ? l : x)))).catch(() => undefined);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const seen = new Set(BASE_DRUGS.map(norm));
  const names = [...BASE_DRUGS];
  const byKey = new Map<string, PyDrug>();
  for (const list of lists)
    for (const d of list) {
      const k = norm(d.name);
      if (!byKey.has(k)) byKey.set(k, d);
      if (!seen.has(k)) { seen.add(k); names.push(d.name); }
    }
  return { names, find: (name: string) => byKey.get(norm(name)) };
}
