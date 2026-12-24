import type { AestheticRecord, TouchUp } from '../types/aesthetic';

const parts = (iso: string) => iso.split('-').map(Number);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDaysIso = (date: string, n: number) => { const [y, m, d] = parts(date); return iso(new Date(Date.UTC(y, m - 1, d + n))); };
/** Suma meses sin pasarse de mes: 31/08 + 6 = 28/02. */
export const addMonthsIso = (date: string, n: number) => {
  const [y, m, d] = parts(date);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
};

/** Día en que se aplicó: el de la toxina, si no el del relleno, si no el de la ficha. */
export const appliedOn = (r: AestheticRecord) => r.toxinDate || r.fillerDate || r.date;
export const touchUpsOf = (r: AestheticRecord): TouchUp[] => (r.touchUps || []).filter(t => t.date).sort((a, b) => a.date.localeCompare(b.date));

/** Desde qué día se cuenta la próxima aplicación: el último retoque hecho o, si no hubo, la aplicación. */
export function countFrom(r: AestheticRecord): { date: string; touchUp: boolean } {
  const done = touchUpsOf(r).filter(t => t.done && t.date >= appliedOn(r)).pop();
  return done ? { date: done.date, touchUp: true } : { date: appliedOn(r), touchUp: false };
}

/** Fecha de la próxima aplicación, o vacío si no se indicó. */
export const nextApplication = (r: AestheticRecord): string => r.nextDate || (r.nextMonths ? addMonthsIso(countFrom(r).date, r.nextMonths) : '');
