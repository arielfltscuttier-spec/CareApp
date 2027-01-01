/**
 * Estado de un problema o antecedente del paciente y reglas para sugerirlo por su código CIE-10.
 *
 * REGLAS QUE DEBEN REVISAR LOS MÉDICOS DE CADA ESPECIALIDAD: las cuatro listas de códigos de este archivo.
 * Lo que no está en ninguna lista queda «pendiente»: el programa no adivina, pregunta.
 */
import type { StructuredAntecedent } from '../types/clinical';

export type ProblemStatus =
  | 'activo'       // problema crónico o activo
  | 'antecedente'  // hecho importante del pasado (infarto, ACV, cirugía): siempre a la vista, pero no es una enfermedad activa
  | 'agudo'        // episodio: queda en la historia por fecha
  | 'resuelto'
  | 'laboral'      // dato propio del trabajo: no se mezcla con las enfermedades comunes
  | 'pendiente';   // falta que el médico lo confirme

export const STATUS_LABEL: Record<ProblemStatus, string> = {
  activo: 'Crónico / activo', antecedente: 'Antecedente importante', agudo: 'Episodio agudo', resuelto: 'Resuelto', laboral: 'Dato laboral', pendiente: 'Por confirmar',
};

/** Crónicos (lista que ya usaba el programa). */
const CHRONIC = [
  'B18', 'B20', 'B21', 'B22', 'B23', 'B24', 'B57', 'C', 'D56', 'D57', 'D61', 'D66', 'D67', 'D68',
  'E0', 'E10', 'E11', 'E12', 'E13', 'E14', 'E2', 'E3', 'E66', 'E78', 'E79', 'E84',
  'F00', 'F01', 'F02', 'F03', 'F2', 'F31', 'F32', 'F33', 'F41', 'F7', 'F84', 'F90',
  'G20', 'G21', 'G30', 'G31', 'G35', 'G40', 'G43', 'G47.3', 'G6', 'G70', 'G80',
  'H35.3', 'H40', 'H90', 'H91',
  'I05', 'I06', 'I07', 'I08', 'I09', 'I10', 'I11', 'I12', 'I13', 'I15', 'I20', 'I25', 'I27', 'I34', 'I35', 'I36', 'I37', 'I42', 'I48', 'I50', 'I69', 'I70', 'I73', 'I83',
  'J30', 'J41', 'J42', 'J43', 'J44', 'J45', 'J47', 'J84', 'J96.1',
  'K21', 'K50', 'K51', 'K58', 'K70', 'K73', 'K74', 'K75', 'K76', 'K86',
  'L20', 'L40', 'M05', 'M06', 'M08', 'M10', 'M15', 'M16', 'M17', 'M18', 'M19', 'M32', 'M33', 'M34', 'M35', 'M45', 'M79.7', 'M80', 'M81',
  'N18', 'N40', 'Q2', 'Z21', 'Z94', 'Z95', 'Z99.2',
];
/** Hechos importantes aunque ya no estén activos (también los usaba el programa: quedan fijos a la vista). */
const LANDMARK = ['A15', 'A16', 'A17', 'A18', 'A19', 'B90', 'I21', 'I22', 'I26', 'I63', 'I64', 'G45', 'Z85', 'Z86', 'Z87', 'Z88', 'Z90', 'Z92', 'Z96', 'Z98'];
/** Episodios claramente agudos (lista nueva). */
const ACUTE = [
  'A0', 'A38', 'A46', 'A49', 'A90', 'A91', 'A97', 'B01', 'B02', 'B05', 'B06', 'B15', 'B26', 'B34', 'G00', 'H10', 'H60', 'H66.0', 'I30',
  'J0', 'J10', 'J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J18', 'J20', 'J21', 'J22', 'J36', 'K35', 'K37', 'K52', 'K81.0', 'K85',
  'L01', 'L02', 'L03', 'L50.0', 'N10', 'N30.0', 'N39.0', 'E86', 'E87', 'R0', 'R1', 'R2', 'R3', 'R4', 'R50', 'R51', 'R53', 'R55', 'R57', 'R6', 'S', 'T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'U07.1',
];
/** Propios del trabajo (lista nueva). */
const WORK = ['Z56', 'Z57', 'Y96'];

const UNSURE = /\b(sospecha|probable|posible|presuntiv[oa]|descart\w*|en estudio)\b|\?/i;
const WORK_TEXT = /accidente (de|del|en el) trabajo|accidente laboral|enfermedad (profesional|ocupacional)|exposici[oó]n (laboral|ocupacional)/i;
export const RESOLVED_TEXT = /\(\s*resuelt[oa]\s*\)\s*$/i;
export const SURGERY_TEXT = /^cirug[ií]a|^operad[oa]\b/i;

const starts = (code: string | undefined, list: string[]) => { const c = (code || '').trim().toUpperCase(); return !!c && list.some(p => c.startsWith(p)); };
export const isLandmarkCode = (code?: string) => starts(code, LANDMARK);
/** Crónico o hecho importante: queda fijo en los antecedentes. */
export const isChronicCode = (code?: string) => starts(code, CHRONIC) || isLandmarkCode(code);
/** «Sospecha de…», «Probable…», «¿…?»: todavía no es un diagnóstico. */
export const isUnsure = (name: string) => UNSURE.test(name || '');

/** Qué sugiere el código. Nunca decide por lo que no conoce: eso queda pendiente. */
export function classify(code: string | undefined, name: string): ProblemStatus {
  if (isUnsure(name)) return 'pendiente';
  if (starts(code, WORK) || WORK_TEXT.test(name || '')) return 'laboral';
  if (isLandmarkCode(code)) return 'antecedente';
  if (starts(code, CHRONIC)) return 'activo';
  if (starts(code, ACUTE)) return 'agudo';
  if (SURGERY_TEXT.test(name || '')) return 'antecedente';
  return 'pendiente';
}

/** Lo escrito a mano en una lista de antecedentes ya es una afirmación del médico: queda a la vista. */
export function statusByHand(code: string | undefined, name: string): ProblemStatus {
  const c = classify(code, name);
  if (c === 'agudo' || c === 'laboral') return 'antecedente'; // «apendicitis en 2010»: pasó, no está activo
  return c === 'pendiente' && !isUnsure(name) ? 'activo' : c;
}

/** Estado actual. Los registros viejos no lo traen escrito y se deduce igual que siempre. */
export function antStatus(a: StructuredAntecedent): ProblemStatus {
  if (a.status) return a.status;
  const name = a.name || '';
  if (RESOLVED_TEXT.test(name)) return 'resuelto';
  if (a.chronic === true) return isLandmarkCode(a.code) || SURGERY_TEXT.test(name) ? 'antecedente' : 'activo';
  if (a.chronic === false) return 'agudo';
  return a.dxDate ? classify(a.code, name) : statusByHand(a.code, name);
}

/** Queda siempre a la vista en Antecedentes, consulta, internación, preoperatorio, laboral e IA. */
export const isStanding = (a: StructuredAntecedent) => { const s = antStatus(a); return s === 'activo' || s === 'antecedente'; };
/** Para avisos, puntajes y seguimientos: no cuenta lo resuelto, lo propio del trabajo ni lo que falta confirmar. */
export const countsAsDisease = (a: StructuredAntecedent) => !['resuelto', 'laboral', 'pendiente'].includes(antStatus(a));
