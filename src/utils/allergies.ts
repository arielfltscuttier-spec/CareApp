import type { Medication } from '../types/clinical';

/** «Niega alergias», «Ninguna», «Sin alergias conocidas»: dicho así y nada más. Con cualquier otro dato («niega, salvo penicilina») es una alergia. */
const NONE = /^(no|ninguna|ningun[ao]? alergias?|nega|niega|negativo|no refiere|no tiene|no presenta|sin|sem|nenhuma)( (alergias?|conocidas?|conhecidas?|medicamentosas?|a medicamentos))*\.?$/;
export type AllergyState = 'sin cargar' | 'niega' | 'si';
export function allergyState(text?: string): AllergyState {
  const t = (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return !t ? 'sin cargar' : NONE.test(t) ? 'niega' : 'si';
}

const plain = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Remedios de la lista cuyo nombre coincide con una alergia cargada. Compara nombres; no conoce familias (penicilina ↔ amoxicilina). */
export function allergyConflicts(allergies: string, meds: Medication[]): string[] {
  const tokens = plain(allergies).split(/[,;\n/+]| y /).map(s => s.trim()).filter(s => s.length >= 4 && !/^(ninguna|niega|no refiere|sin alergias?)/.test(s));
  if (!tokens.length) return [];
  const out: string[] = [];
  meds.forEach(m => {
    const d = plain(m.drug);
    if (!d) return;
    tokens.forEach(a => {
      if (d.includes(a) || a.includes(d)) out.push(`${m.drug} ↔ alergia a "${a}"`);
    });
  });
  return out;
}
