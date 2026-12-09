/**
 * Pacientes sin cédula: recién nacidos (RN) y personas que no tienen o no portan documento.
 *
 * "No tiene / no porta": se carga con su nombre y, si hace falta, el de la madre o tutor; la C.I. provisoria es
 * "SD-<C.I. del tutor>" o "SD-<fecha>-<letras>". La ficha avisa que falta el documento hasta que se cargue.
 *
 * El bebé se carga con un nombre provisorio ("RN de María Benítez") o el que ya tenga, y con el nombre y la C.I.
 * de la madre. Como la app identifica a cada paciente por su C.I., se le da una provisoria: "RN-<C.I. de la madre>"
 * (o "RN-<C.I.>-2" si son mellizos). A los 3 meses de la carga la app avisa que hay que poner el nombre y la C.I.
 * propios del bebé; al cambiarlos, la ficha pasa a la C.I. nueva sin perder nada.
 */
import type { Patient } from '../types/clinical';

export interface NewbornInfo {
  kind?: 'rn' | 'sin'; // rn = recién nacido (por defecto); sin = no tiene / no porta documento
  motherName: string;  // madre (RN) o madre/tutor (sin documento; puede quedar vacío)
  motherId?: string;   // C.I. de la madre o tutor
  since: string;       // aaaa-mm-dd: día en que se cargó como RN
  remindAt?: string;   // aaaa-mm-dd: cuándo avisar (3 meses después, o más si el médico lo pospuso)
  doneAt?: string;     // aaaa-mm-dd: ya tiene nombre y C.I. propios
}

export const NEWBORN_MONTHS = 3;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => iso(new Date());

export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1 + months, d);
  return iso(dt);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return iso(new Date(y, m - 1, d + days));
}

/** ¿La C.I. es la provisoria que le dio la app al RN? */
export const isProvisionalId = (id: string) => /^(RN|SD)-/i.test(String(id || ''));

/** Nombre provisorio: "RN de María Benítez". */
export const provisionalName = (motherName: string) => `RN de ${motherName.trim()}`.trim();
export const isProvisionalName = (name: string) => /^RN(\s|$)/i.test(String(name || '').trim());

/** C.I. provisoria única: RN-<C.I. madre>, RN-<C.I. madre>-2 (mellizos)… o RN-<fecha>-<letras> si no hay C.I. de la madre. */
export function provisionalId(motherId: string | undefined, existing: string[], prefix: 'RN' | 'SD' = 'RN'): string {
  const taken = new Set(existing.map(x => x.toLowerCase()));
  const clean = String(motherId || '').replace(/[^0-9A-Za-z.-]/g, '');
  const base = clean ? `${prefix}-${clean}` : `${prefix}-${todayIso().replace(/-/g, '')}`;
  if (clean && !taken.has(base.toLowerCase())) return base;
  for (let i = 2; i < 50; i++) {
    const id = clean ? `${base}-${i}` : `${base}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (!taken.has(id.toLowerCase())) return id;
  }
  return `${base}-${Date.now()}`;
}

/** ¿Al bebé le falta su nombre o su C.I. propia? */
export function newbornPending(p: Patient): boolean {
  const nb = p.newborn;
  if (!nb || nb.doneAt) return false;
  if (nb.kind === 'sin') return isProvisionalId(p.id);
  return isProvisionalId(p.id) || isProvisionalName(p.fullName);
}

/** ¿Ya hay que avisar (pasaron los 3 meses o la fecha pospuesta)? */
export function newbornDue(p: Patient, today = todayIso()): boolean {
  if (!newbornPending(p) || p.newborn!.kind === 'sin') return false;
  const when = p.newborn!.remindAt || addMonths(p.newborn!.since, NEWBORN_MONTHS);
  return when <= today;
}

/** Aviso de lo que le falta al bebé (frase entera, para que se traduzca al portugués). */
export function newbornMissing(p: Patient): string {
  const id = isProvisionalId(p.id), name = isProvisionalName(p.fullName);
  return id && name ? 'Recién nacido: falta el nombre y la C.I. del bebé.' : id ? 'Recién nacido: falta la C.I. del bebé.' : 'Recién nacido: falta el nombre del bebé.';
}

/** "Hija/o de María Benítez (C.I. 1234567)". */
export function motherLabel(nb: NewbornInfo): string {
  if (!nb.motherName && !nb.motherId) return '';
  return `${nb.kind === 'sin' ? 'Madre o tutor' : 'Madre'}: ${nb.motherName || '—'}${nb.motherId ? ` (C.I. ${nb.motherId})` : ''}`;
}
