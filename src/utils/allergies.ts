/** «Niega alergias», «Ninguna», «Sin alergias conocidas»: dicho así y nada más. Con cualquier otro dato («niega, salvo penicilina») es una alergia. */
const NONE = /^(no|ninguna|ningun[ao]? alergias?|nega|niega|negativo|no refiere|no tiene|no presenta|sin|sem|nenhuma)( (alergias?|conocidas?|conhecidas?|medicamentosas?|a medicamentos))*\.?$/;
export type AllergyState = 'sin cargar' | 'niega' | 'si';
export function allergyState(text?: string): AllergyState {
  const t = (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return !t ? 'sin cargar' : NONE.test(t) ? 'niega' : 'si';
}
