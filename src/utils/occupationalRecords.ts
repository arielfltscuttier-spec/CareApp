/** Accidentes de trabajo, enfermedades profesionales y restricciones: listas separadas y el texto que sale en las hojas. */
import type { OccupationalAntecedents, OccupationalEvaluation, WorkAccident, WorkDisease, WorkRestriction } from '../types/occupational';
import { isoToDisplay } from './format';
import { tr } from '../i18n';

const t = (s?: string) => (s || '').trim();
export const newRowId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
export const emptyAccident = (): WorkAccident => ({ id: newRowId(), date: '', company: '', injury: '', sequel: '', notified: null });
export const emptyDisease = (): WorkDisease => ({ id: newRowId(), disease: '', agent: '', exposure: '', state: '', notified: null });

const notifiedText = (n: boolean | null) => (n === null || n === undefined ? '' : tr(n ? 'notificado' : 'sin notificar'));
const row = (main: string, rest: (string | false)[]) => { const r = rest.filter(Boolean).join(', '); return r ? `${main} (${r})` : main; };

export const accidentText = (a: WorkAccident) => row(t(a.injury) || tr('Accidente de trabajo'), [a.date && isoToDisplay(a.date), t(a.company), t(a.sequel) && `${tr('secuela')}: ${t(a.sequel)}`, notifiedText(a.notified)]);
export const diseaseText = (d: WorkDisease) => row(t(d.disease) || tr('Enfermedad sin especificar'), [d.state && tr(d.state), t(d.agent) && `${tr('agente')}: ${t(d.agent)}`, t(d.exposure) && `${tr('exposición')}: ${t(d.exposure)}`, notifiedText(d.notified)]);
const accidentUsed = (a: WorkAccident) => !!(t(a.injury) || a.date || t(a.company) || t(a.sequel));
const diseaseUsed = (d: WorkDisease) => !!(t(d.disease) || t(d.agent) || t(d.exposure));

/** Evaluaciones viejas: el texto libre pasa a ser la primera fila, sin inventar los datos que faltan. */
export function withRows(a: OccupationalAntecedents): OccupationalAntecedents {
  return {
    ...a,
    accidents: a.accidents || (t(a.declaredWorkAccidents) ? [{ ...emptyAccident(), injury: t(a.declaredWorkAccidents) }] : []),
    diseases: a.diseases || (t(a.declaredOccupationalDiseases) ? [{ ...emptyDisease(), disease: t(a.declaredOccupationalDiseases) }] : []),
  };
}
/** Al guardar: quita filas vacías y escribe el resumen que usan las demás pantallas y hojas. */
export function withTexts(a: OccupationalAntecedents): OccupationalAntecedents {
  const accidents = (a.accidents || []).filter(accidentUsed), diseases = (a.diseases || []).filter(diseaseUsed);
  return { ...a, accidents, diseases, declaredWorkAccidents: accidents.map(accidentText).join('; '), declaredOccupationalDiseases: diseases.map(diseaseText).join('; ') };
}

export const restrictionText = (r: WorkRestriction) => {
  const s = t(r.text).replace(/[.\s]+$/, '');
  if (r.kind === 'permanente') return `${s} (${tr('permanente')}).`;
  if (r.kind === 'temporal') return `${s} ${tr('hasta nueva evaluación médica')}${r.until ? ` (${tr('revisar el')} ${isoToDisplay(r.until)})` : ''}.`;
  return `${s}.`;
};
export const restrictionsText = (l: WorkRestriction[]) => l.filter(r => t(r.text)).map(r => `• ${restrictionText(r)}`).join('\n');
/** Evaluaciones viejas: cada renglón del texto es una restricción, sin tipo. */
export const restrictionsOf = (e: Pick<OccupationalEvaluation, 'restrictions' | 'restrictionsDetail'>): WorkRestriction[] =>
  e.restrictions || t(e.restrictionsDetail).split(/\n+/).map(x => t(x.replace(/^\s*•\s*/, ''))).filter(Boolean).map(text => ({ id: newRowId(), text, kind: '' }));
/** Agrega las sugeridas que no estén. Entran como temporales: que sea permanente lo decide el médico. */
export function addRestrictions(list: WorkRestriction[], texts: string[]): WorkRestriction[] {
  const key = (s: string) => t(s).toLowerCase().replace(/[.\s]+$/, '');
  return [...list, ...texts.filter(x => !list.some(r => key(r.text) === key(x))).map(text => ({ id: newRowId(), text, kind: 'temporal' as const, until: '' }))];
}
