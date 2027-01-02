/** Aviso de alergia por familia, según la lista aprobada por Ariel el 01/01/2027. */
import { describe, expect, it } from 'vitest';
import py from '../public/formulary.json';
import br from '../public/medicamentos-br.json';
import { allergyWarnings } from '../src/utils/allergies';

const level = (allergy: string, drug: string): string => allergyWarnings(allergy, [{ drug }])[0]?.level ?? 'nada';
const check = (rows: [string, string, string][]) => { for (const [a, d, l] of rows) it(`«${a}» con ${d}: ${l}`, () => expect(level(a, d)).toBe(l)); };

describe('familias', () => check([
  ['Penicilina', 'Amoxicilina + Acido clavulanico', 'fuerte'], ['penicilinas', 'Penicilina G benzatinica', 'fuerte'], ['Amoxicilina', 'Cefalexina', 'fuerte'],
  ['Penicilina', 'Ceftriaxona', 'suave'], ['Penicilina', 'Cefazolina', 'suave'], ['Penicilina', 'Meropenem', 'suave'], ['Penicilina', 'Aztreonam', 'nada'], ['Penicilina', 'Azitromicina', 'nada'], ['Penicilina', 'Penicilamina', 'nada'],
  ['Cefalexina', 'Amoxicilina', 'fuerte'], ['Ceftriaxona', 'Amoxicilina', 'suave'], ['Ceftriaxona', 'Cefepima', 'fuerte'], ['Cefalosporinas', 'Imipenem + Cilastatina', 'suave'],
  ['Ibuprofeno', 'Diclofenac', 'fuerte'], ['AINEs', 'Acido acetilsalicilico', 'fuerte'], ['Aspirina', 'AAS 100', 'fuerte'], ['AAS', 'Ibuprofeno', 'fuerte'], ['Ibuprofeno', 'Paracetamol', 'suave'], ['Ibuprofeno', 'Dipirona (metamizol)', 'suave'], ['Diclofenac', 'Celecoxib', 'suave'],
  ['Nimesulida', 'Ibuprofeno', 'suave'], ['Nimesulida', 'Meloxicam', 'suave'], ['Celecoxib', 'Etoricoxib', 'suave'], ['Coxibs', 'Celecoxib', 'fuerte'], ['Paracetamol', 'Diclofenac', 'suave'], ['Paracetamol', 'Paracetamol + Ibuprofeno', 'fuerte'], ['Paracetamol', 'Amoxicilina', 'nada'], ['Celecoxib', 'Furosemida', 'nada'],
  ['Dipirona', 'Butilescopolamina + Dipirona', 'fuerte'], ['Dipirona', 'Novalgina', 'fuerte'], ['Metamizol', 'Ibuprofeno', 'suave'], ['Dipirona', 'Paracetamol', 'nada'],
  ['Sulfas', 'Trimetoprima + Sulfametoxazol', 'fuerte'], ['Bactrim', 'Sulfasalazina', 'fuerte'], ['Sulfa', 'Dapsona', 'suave'],
  ['Sulfa', 'Sulfato ferroso', 'nada'], ['Sulfas', 'Sulfato de magnesio', 'nada'], ['Sulfas', 'Furosemida', 'nada'], ['Sulfas', 'Losartan + Hidroclorotiazida', 'nada'], ['Sulfas', 'Glibenclamida', 'nada'],
  ['Sulfas (Stevens-Johnson)', 'Furosemida', 'suave'], ['Sulfas, anafilaxia', 'Celecoxib', 'suave'], ['Penicilina: anafilaxia; sulfas: rash', 'Furosemida', 'nada'],
  ['Ciprofloxacina', 'Levofloxacina', 'fuerte'], ['Ciprofloxacina', 'Ciproheptadina', 'nada'],
  ['Azitromicina', 'Azitromicina', 'fuerte'], ['Azitromicina', 'Claritromicina', 'suave'], ['Macrólidos', 'Azitromicina', 'fuerte'],
  ['Gentamicina', 'Amikacina', 'fuerte'], ['Gentamicina', 'Estreptomicina', 'suave'],
  ['Fenitoína', 'Carbamazepina', 'fuerte'], ['Carbamazepina', 'Lamotrigina', 'suave'], ['Carbamazepina', 'Acido valproico', 'nada'],
  ['Angioedema por enalapril', 'Ramipril', 'fuerte'], ['Enalapril', 'Sacubitril + Valsartan', 'fuerte'], ['Enalapril', 'Losartan', 'suave'], ['IECA', 'Lisinopril', 'fuerte'],
  ['Tos por enalapril', 'Enalapril', 'nada'], ['Tosse com enalapril', 'Ramipril', 'nada'], ['Enalapril (tos y angioedema)', 'Ramipril', 'fuerte'],
  ['Lidocaína', 'Bupivacaína', 'suave'], ['Lidocaína', 'Benzocaína', 'nada'], ['Benzocaína', 'Procaína', 'fuerte'], ['Benzocaína', 'Procainamida', 'nada'], ['Anestésicos locales', 'Lidocaina', 'fuerte'],
]));

describe('en portugués', () => check([
  ['Penicilina', 'amoxicilina + clavulanato de potássio', 'fuerte'], ['Cetoprofeno', 'Cetorolaco', 'fuerte'], ['Ciprofloxacino', 'Norfloxacino', 'fuerte'], ['Amicacina', 'Gentamicina', 'fuerte'], ['Anti-inflamatórios', 'Naproxeno', 'fuerte'], ['Nega, exceto dipirona', 'Novalgina', 'fuerte'],
]));

describe('cómo está escrita la alergia', () => check([
  ['Niega alergia a penicilina', 'Amoxicilina', 'nada'], ['Niega alergias excepto penicilina', 'Amoxicilina', 'fuerte'], ['Niega, salvo penicilina', 'Amoxicilina', 'fuerte'],
  ['Penicilina (tolera cefalexina)', 'Ceftriaxona', 'suave'], ['Alergia a dipirona; tolera ibuprofeno', 'Ibuprofeno', 'suave'], ['No tolera ibuprofeno', 'Naproxeno', 'fuerte'],
  ['Polvo y penicilina', 'Amoxicilina', 'fuerte'], ['Mariscos', 'Amoxicilina', 'nada'], ['', 'Amoxicilina', 'nada'], ['Niega', 'Amoxicilina', 'nada'], ['Nimesulida', 'Nimesulida 100 mg', 'fuerte'],
]));

it('los fuertes van primero y el texto dice qué hacer con los suaves', () => {
  const w = allergyWarnings('Penicilina', [{ drug: 'Ceftriaxona' }, { drug: 'Amoxicilina' }]);
  expect(w.map(x => x.level)).toEqual(['fuerte', 'suave']); expect(w[1].text).toContain('revisar antes de indicar');
});

it('reconoce los antibióticos de estas familias en los catálogos de Paraguay y Brasil', () => {
  const names = [py, br].flatMap(f => [...JSON.stringify(f).matchAll(/"([^"]{5,80})"/g)].map(m => m[1]));
  const miss = (re: RegExp, allergy: string) => [...new Set(names.filter(n => re.test(n) && level(allergy, n) === 'nada'))];
  expect(names.length).toBeGreaterThan(500);
  expect(miss(/cilina\b/i, 'Penicilinas')).toEqual([]);
  expect(miss(/\bcef[a-z]+/i, 'Cefalosporinas')).toEqual([]);
  expect(miss(/floxacin/i, 'Quinolonas')).toEqual([]);
});
