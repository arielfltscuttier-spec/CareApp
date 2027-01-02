import { ALLERGY_FAMILIES, NON_ANTIBIOTIC_SULFAS } from '../data/allergyFamilies';

/** «Niega alergias», «Ninguna», «Sin alergias conocidas»: dicho así y nada más. Con cualquier otro dato («niega, salvo penicilina») es una alergia. */
const NONE = /^(no|ninguna|ningun[ao]? alergias?|nega|niega|negativo|no refiere|no tiene|no presenta|sin|sem|nenhuma)( (alergias?|conocidas?|conhecidas?|medicamentosas?|a medicamentos))*\.?$/;
export type AllergyState = 'sin cargar' | 'niega' | 'si';
export function allergyState(text?: string): AllergyState {
  const t = (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return !t ? 'sin cargar' : NONE.test(t) ? 'niega' : 'si';
}

const plain = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = (s: string) => ` ${plain(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;
const has = (text: string, list: string[]) => list.some(w => text.includes(` ${w.replace('$', ' ')}`));

const DENIES = /^(ninguna|niega|nega|no refiere|no presenta|no tiene|no (es )?alergic|sin alergias?|sem alergias?|nao (e )?alergic|nao tem|nao refere)/;
const EXCEPT = /\b(?:salvo|excepto|exceto|menos|pero|mas|solo|so a)\b/;
const SEVERE = ['anafila', 'shock', 'choque', 'stevens', 'ssj$', 'sjs$', 'necrolisis', 'necrolise', 'net$', 'lyell', 'dress$'];
const REACTION = ['alerg', 'angioedema', 'edema', 'anafila', 'urticaria', 'rash', 'hincha', 'incha'];

/** Parte lo escrito en «Alergias» en cada cosa a la que SÍ es alérgico: saca lo que niega y lo que tolera. */
function allergens(text: string): { said: string; severe: boolean }[] {
  return plain(text).replace(/\([^)]*\btolera[^)]*\)/g, x => (/\b(no|nao) tolera/.test(x) ? x : ' ')).replace(/\([^)]*\)/g, x => ` ${x.slice(1, -1).replace(/[,;/+.\n]| y | e /g, ' ')} `).split(/[;\n]|\.(?=\s|$)/).flatMap(clause => {
    const severe = has(words(clause), SEVERE);
    return clause.split(/[,/+]| y | e /).map(s => {
      let said = s.trim();
      if (DENIES.test(said)) { const x = EXCEPT.exec(said); said = x ? said.slice(x.index + x[0].length).trim() : ''; }
      said = said.replace(/(?<!\b(?:no|nao) )\btolera(?:n|ba|va|m)?\b(?! mal).*$/, '').trim();
      return { said, severe };
    }).filter(x => x.said.length >= 3);
  });
}

export interface AllergyWarning {
  /** Fuerte: el mismo remedio, su familia o cruce frecuente. Suave: riesgo bajo o dudoso, a revisar. Ninguno impide recetar. */
  level: 'fuerte' | 'suave';
  text: string;
}

/**
 * Avisos de alergia de una lista de remedios, los fuertes primero. Compara el nombre y las familias aprobadas
 * (src/data/allergyFamilies.ts). Que no haya aviso no significa que el remedio sea seguro.
 */
export function allergyWarnings(allergies: string, meds: { drug: string }[]): AllergyWarning[] {
  const list = allergens(allergies);
  const out = new Map<string, AllergyWarning>();
  for (const m of meds) {
    const d = plain(m.drug).trim(), dw = words(m.drug);
    if (!d) continue;
    for (const { said, severe } of list) {
      const aw = words(said);
      const fams = ALLERGY_FAMILIES.map(f => ({ f, whole: has(aw, f.className), one: has(aw, f.members) })).filter(x => x.whole || x.one);
      // La tos por un IECA es un efecto adverso, no una alergia.
      if (fams.some(x => x.f.id === 'ieca') && has(aw, ['tos$', 'tosse$']) && !has(aw, REACTION)) continue;
      // «Sulfa» no es «sulfato ferroso»: el nombre de una familia se compara por familia, no por letras.
      const byName = said.length >= 4 ? (!fams.some(x => x.whole) && d.includes(said)) || said.includes(d) : said === d;
      const strong = byName || fams.some(({ f, whole }) => has(dw, f.strong) || (whole && has(dw, f.members)));
      const soft = !strong && (fams.some(({ f }) => has(dw, f.soft)) || (severe && fams.some(x => x.f.id === 'sulfas') && has(dw, NON_ANTIBIOTIC_SULFAS)));
      if (!strong && !soft) continue;
      const pair = `${m.drug} ↔ alergia a "${said}"`;
      out.set(pair, { level: strong ? 'fuerte' : 'suave', text: byName ? pair : strong ? `${pair}. Puede dar reacción cruzada.` : `${pair}. Riesgo bajo o dudoso: revisar antes de indicar.` });
    }
  }
  const all = [...out.values()];
  return [...all.filter(x => x.level === 'fuerte'), ...all.filter(x => x.level === 'suave')];
}
