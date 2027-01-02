import { isPt } from '../i18n';

/** Números en letras (0 a 999), en el idioma elegido. */
const NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const NUM_PT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS_PT = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUND_PT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function numberWordsPt(n: number): string {
  if (n < 20) return NUM_PT[n];
  if (n < 100) return TENS_PT[Math.floor(n / 10)] + (n % 10 ? ' e ' + NUM_PT[n % 10] : '');
  if (n === 100) return 'cem';
  return HUND_PT[Math.floor(n / 100)] + (n % 100 ? ' e ' + numberWordsPt(n % 100) : '');
}
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (isPt()) return numberWordsPt(n);
  if (n < 30) return NUM[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' y ' + NUM[n % 10] : '');
  if (n === 100) return 'cien';
  const H = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  return H[Math.floor(n / 100)] + (n % 100 ? ' ' + numberWords(n % 100) : '');
}
