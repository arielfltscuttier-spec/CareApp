import { takingNow } from '../utils/problems';
import type { ConsultationRecord, Medication, Patient } from '../types/clinical';

/**
 * Plan para la casa: lo que el paciente tiene que hacer entre una consulta y otra
 * (tomar sus remedios a horario, medirse, cumplir las indicaciones) y lo que anotó.
 *
 * La hoja impresa "Mi plan de salud" tiene una parte "Mi control en casa" que el paciente llena.
 * Al volver, el médico le saca una foto: la IA la lee y queda en `Patient.homeLog`,
 * marcado como "En casa" (los valores aparecen en los signos por fecha de la ficha).
 */

/** Un día anotado por el paciente en su casa. */
export interface HomeLogEntry {
  id: string;
  date: string;                 // aaaa-mm-dd
  time?: string;                // hh:mm de la toma (si la anotó)
  values: { pas?: string; pad?: string; pulse?: string; capglu?: string; weight?: string };
  /** Indicaciones del día: true = cumplió, false = no cumplió. */
  done: { task: string; ok: boolean }[];
  note?: string;
  /** Hoja semanal "Cómo me siento con el tratamiento": molestias de 0 (nada) a 3 (fuerte), hambre, ánimo y dosis. */
  feel?: { symptoms: { name: string; level: number }[]; hunger?: string; mood?: string; dose?: string };
  source: 'foto' | 'mano';
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

/** Lo que se usa de la consulta de hoy (puede ser el borrador sin guardar). */
export type PlanConsult = Pick<Partial<ConsultationRecord>, 'medications' | 'goals' | 'nextVisit' | 'diagnoses' | 'placeId'>;

const byIdDesc = (p: Patient) => [...(p.history || [])].sort((a, b) => Number(b.id) - Number(a.id));

/**
 * Remedios del plan: los de la consulta de hoy (aunque no esté guardada); si no recetó nada,
 * lo que el paciente toma ahora (recetas que siguen vigentes y medicación habitual). Una receta que ya terminó no entra.
 */
export function planMeds(p: Patient, consult?: PlanConsult | null): Medication[] {
  const ok = (l?: Medication[]) => (l || []).filter(m => (m.drug || '').trim());
  const today = ok(consult?.medications);
  if (today.length) return today;
  return takingNow(p).meds;
}
/** Recetas terminadas que no entraron en el plan (vacío si hoy se recetó algo). */
export const planEnded = (p: Patient, consult?: PlanConsult | null) => ((consult?.medications || []).some(m => (m.drug || '').trim()) ? [] : takingNow(p).ended);

/** Indicaciones generales del plan (texto de la consulta de hoy o de la última). */
export function planGoalsText(p: Patient, consult?: PlanConsult | null): string {
  if (consult?.goals?.trim()) return consult.goals.trim();
  return byIdDesc(p).find(h => h.goals?.trim())?.goals?.trim() || '';
}

/** Fecha de esas indicaciones cuando no son de la consulta de hoy («reposo 3 días» solo se entiende con su fecha). */
export const planGoalsDate = (p: Patient, consult?: PlanConsult | null): string => (consult?.goals?.trim() ? '' : byIdDesc(p).find(h => h.goals?.trim())?.date || '');

/** No es una toma fija de todos los días (semanal, cada 48 horas, lunes y viernes, si hay dolor…): se muestra lo que escribió el médico. */
const NOT_DAILY = /semana|mensual|mensal|quincen|(al|por|cada|ao)\s*m[eê]s\b|cada\s*(?!1\b)\d+\s*d[ií]as|(?:cada|\d\s*\/)\s*(?:2[5-9]|[3-9]\d|\d{3,})\s*h|d[ií]as? alternad?os|d[ií]a por medio|dia sim|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|segunda|ter[cç]a|quarta|quinta|sexta|(^|\s)si\s|(^|\s)se (a |o )?(dor|febre|houver|tiver|necess|sentir|precis|ficar|estiver|aparecer|apresentar|doer|press)|(cu|qu)ando (haya|tenga|duela|sienta|dor|houver|tiver|sentir|doer)|seg[uú]n|necesi|necess|a demanda|sob demanda|condicional|\bsos\b|\bprn\b|en caso de|em caso de/;

/** De "cada 8 horas" / "2 veces al día" / "a la noche" a los momentos del día (mañana, mediodía, tarde, noche). */
export function doseSlots(freq: string): boolean[] | null {
  const f = (freq || '').toLowerCase();
  if (NOT_DAILY.test(f)) return null; // 1 vez por semana: se anota el día, no la hora
  const night = /noche|acostar|noite|deitar/.test(f), morning = /mañana|ayunas|desayuno|manhã|jejum|café/.test(f);
  const h = /cada\s*(\d+)\s*h|a cada\s*(\d+)\s*h|(\d+)\s*\/\s*(\d+)\s*h/.exec(f);
  const every = h ? Number(h[1] || h[2] || h[4]) : 0;
  const times = /(\d+)\s*(vez|veces|vezes)/.exec(f)?.[1] || (/una vez|1 vez|uma vez|diari|por d[ií]a|ao dia|por dia/.test(f) ? '1' : '');
  const n = every ? Math.round(24 / every) : times ? Number(times) : 0;
  if (n === 1) return night && !morning ? [false, false, false, true] : [true, false, false, false];
  if (n === 2) return [true, false, false, true];
  if (n === 3) return [true, false, true, true];
  if (n >= 4) return [true, true, true, true];
  if (night || morning) return [morning, false, false, night];
  return null;
}

/** Horas sugeridas de toma ("8:00 · 20:00"). Vacío si la frecuencia no dice cuántas veces. */
export function doseHours(freq: string): string[] {
  const f = (freq || '').toLowerCase();
  if (NOT_DAILY.test(f)) return [];
  const h = /cada\s*(\d+)\s*h|\d+\s*\/\s*(\d+)\s*h/.exec(f); // «8/8h» es cada 8 horas
  const every = h ? Number(h[1] || h[2]) : 0;
  const fmt = (x: number) => `${x % 24 === 0 ? 24 : x % 24}:00`;
  if (every >= 2 && every <= 24 && 24 % every === 0) {
    const start = every <= 6 ? 6 : 8;
    return Array.from({ length: 24 / every }, (_, i) => fmt(start + i * every));
  }
  const s = doseSlots(freq);
  if (!s) return [];
  const at = [8, 13, 18, 21];
  const n = s.filter(Boolean).length;
  if (n === 2 && s[0] && s[3]) return ['8:00', '20:00'];
  if (n === 3) return ['8:00', '14:00', '20:00'];
  if (n === 4) return ['8:00', '12:00', '16:00', '20:00'];
  return s.map((on, i) => (on ? fmt(at[i]) : '')).filter(Boolean);
}

/** Frases cortas de las indicaciones generales, para marcar cada día si las cumplió. */
function goalTasks(text: string): string[] {
  return text.split(/\n|(?<=\.)\s+|;/).map(s => s.replace(/^[\s•\-*\d.)]+/, '').replace(/\.$/, '').trim())
    .filter(s => s.length >= 4 && s.length <= 70 && !/alarma|consultar de inmediato|guardia|urgencia/i.test(s))
    .slice(0, 4);
}

/** Lo que el paciente marca cada día con ✔ o ✘: sus remedios y las indicaciones. */
export function homeTasks(p: Patient, consult?: PlanConsult | null): string[] {
  const meds = planMeds(p, consult).slice(0, 8).map(m => `Tomé ${m.drug.trim()}${m.conc ? ` ${m.conc.trim()}` : ''}`);
  const goals = goalTasks(planGoalsText(p, consult));
  const habits = goals.length ? goals : ['Caminé o me moví 30 minutos', 'Comí con poca sal y poca azúcar'];
  return [...meds, ...habits].slice(0, 12);
}

/** Valores por fecha (promedio del día) para sumarlos a los signos de la ficha. */
export function homeVitalsByDate(p: Patient): { date: string; vals: Record<string, number> }[] {
  const by = new Map<string, Record<string, number[]>>();
  for (const e of p.homeLog || []) {
    if (e.deleted || !e.date) continue;
    const day = by.get(e.date) || {};
    for (const [k, raw] of Object.entries(e.values || {})) {
      const n = parseFloat(String(raw ?? '').replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0) continue;
      (day[k] ||= []).push(n);
    }
    by.set(e.date, day);
  }
  return [...by.entries()].map(([date, d]) => ({
    date,
    vals: Object.fromEntries(Object.entries(d).map(([k, l]) => [k, Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10])),
  }));
}

/** Resumen de cumplimiento: por indicación, cuántos días cumplió de los anotados. */
export function adherenceSummary(entries: HomeLogEntry[]): { task: string; ok: number; total: number }[] {
  const m = new Map<string, { ok: number; total: number }>();
  for (const e of entries) {
    if (e.deleted) continue;
    for (const d of e.done || []) {
      const x = m.get(d.task) || { ok: 0, total: 0 };
      x.total++; if (d.ok) x.ok++;
      m.set(d.task, x);
    }
  }
  return [...m.entries()].map(([task, x]) => ({ task, ...x }));
}

/** Parte la presión escrita "130/80" en máxima y mínima. */
export function splitBp(s: string): { pas?: string; pad?: string } {
  const m = /(\d{2,3})\s*[/\\x\-–]\s*(\d{2,3})/.exec(String(s || ''));
  return m ? { pas: m[1], pad: m[2] } : {};
}

/** Consejos generales que ya lleva «Mi plan de salud». */
export const GENERAL_TIPS = [
  'Tomar los remedios todos los días, aunque me sienta bien.',
  'Comer con poca sal: menos de 1 cucharadita (5 g) por día en total.',
  'Caminar o moverme 30 minutos, 5 días por semana.',
  'No fumar.',
  'No tomar antiinflamatorios (ibuprofeno, diclofenac) sin preguntar.',
];
