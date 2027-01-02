import type { ClinicalDiagnosis, ConsultationRecord, Medication, Patient, StructuredAntecedent } from '../types/clinical';
import { patientAgeYears } from '../types/clinical';
import type { SpecialtyId } from '../config/specialties';
import { displayToIso } from '../data/labs';
import { allergyWarnings } from './allergies';
import { sameDrug } from './drugName';
import { dxIsChronic, dxKey, isStandingAntecedent } from './episodes';
import { lastPrescriptions } from './problems';

const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Lo que el médico más usa (dos veces o más). Si atiende en varias especialidades, primero lo usado en la de hoy;
 * las consultas viejas, que no guardaban la especialidad, cuentan igual para todas.
 */
export function frequentItems(patients: Patient[], specialty?: SpecialtyId, max = 8): { dx: ClinicalDiagnosis[]; meds: Medication[] } {
  const dx = new Map<string, { v: ClinicalDiagnosis; n: number; here: number }>();
  const md = new Map<string, { v: Medication; n: number; here: number; at: string }>();
  for (const p of patients) for (const h of p.history || []) {
    const here = specialty && h.specialty === specialty ? 1 : 0;
    for (const d of h.diagnoses || []) {
      const k = `${d.code}|${norm(d.name)}`, c = dx.get(k);
      dx.set(k, { v: { code: d.code, name: d.name }, n: (c?.n || 0) + 1, here: (c?.here || 0) + here });
    }
    for (const m of h.medications || []) {
      if (!m.drug?.trim()) continue;
      const k = `${norm(m.drug)}|${norm(m.conc || '')}`, c = md.get(k), at = String(h.editedAt || '');
      md.set(k, { v: !c || at > c.at ? m : c.v, n: (c?.n || 0) + 1, here: (c?.here || 0) + here, at: !c || at > c.at ? at : c.at });
    }
  }
  const top = <T,>(m: Map<string, { v: T; n: number; here: number }>) => [...m.values()].filter(x => x.n >= 2).sort((a, b) => b.here - a.here || b.n - a.n).slice(0, max).map(x => x.v);
  return { dx: top(dx), meds: top(md) };
}

export type CopyItem = { id: string; /** Viene marcado: sigue vigente o es crónico. */ on: boolean; text: string; note?: string; danger?: boolean } & (
  | { kind: 'dx'; value: ClinicalDiagnosis }
  | { kind: 'med'; value: Medication }
  | { kind: 'goals'; value: string }
  | { kind: 'height'; value: string });

interface DraftLike { id: number | string | null; diagnoses: ClinicalDiagnosis[]; medications: Medication[]; goals: string; vitals: { height: string }; activeAntecedents: StructuredAntecedent[] }

/** La última consulta de este paciente, sin contar la que está abierta. */
export const lastVisit = (p: Patient, exceptId: number | string | null): ConsultationRecord | undefined =>
  [...(p.history || [])].filter(h => h.id !== exceptId).sort((a, b) => displayToIso(b.date).localeCompare(displayToIso(a.date)))[0];

/**
 * Lo que tiene sentido traer de la atención anterior. El motivo, el relato, los signos y el examen no se ofrecen:
 * son de aquel día. Nada pasa a la consulta hasta que el médico confirma la lista.
 */
export function copyFromPrevious(p: Patient, d: DraftLike, onDmy?: string): { date: string; items: CopyItem[] } {
  const last = lastVisit(p, d.id);
  const items: CopyItem[] = [];
  for (const x of last?.diagnoses || []) {
    if (d.diagnoses.some(y => dxKey(y) === dxKey(x))) continue;
    const on = dxIsChronic(x);
    items.push({ kind: 'dx', id: `dx|${dxKey(x)}`, on, value: { ...x }, text: [x.code, x.name].filter(Boolean).join(' - '), note: on ? undefined : 'Fue un episodio agudo' });
  }
  const without = { ...p, history: (p.history || []).filter(h => h.id !== d.id) };
  const seen: { m: Medication; from: string }[] = [];
  lastPrescriptions(without, onDmy).forEach((r, i) => {
    const m = r.med;
    const twin = (x: Medication) => sameDrug(x.drug, m.drug) && norm(x.conc) === norm(m.conc);
    // Dos líneas iguales dentro de la misma receta son a propósito (p. ej. dos horarios); entre receta y alta, es la misma.
    if (d.medications.some(twin) || seen.some(x => x.from !== r.from && twin(x.m))) return;
    seen.push({ m, from: r.from });
    const other = d.medications.find(x => x.drug.trim() && sameDrug(x.drug, m.drug));
    const allergy = allergyWarnings(p.allergies, [m])[0];
    const forDx = (m.forDx || []).length ? m.forDx : d.activeAntecedents
      .filter(a => isStandingAntecedent(a) && a.treatment && (a.medication || '').split(/\s*;\s*/).some(t => t && sameDrug(t, m.drug)))
      .map(a => dxKey({ code: a.code, name: a.name }));
    items.push({
      kind: 'med', id: `med|${i}`, on: r.kind === 'vigente' && allergy?.level !== 'fuerte' && !other, danger: allergy?.level === 'fuerte',
      value: { ...JSON.parse(JSON.stringify(m)), boxes: m.boxes || '1', forDx: forDx?.length ? forDx : undefined },
      text: [m.drug, m.conc, [m.dose, m.freq, m.duration].filter(Boolean).join(', ')].filter(Boolean).join(' '),
      note: allergy ? `Alergia: ${allergy.text}` : other ? `Ya está en la receta de hoy: ${[other.drug, other.conc].filter(Boolean).join(' ')}` : r.kind === 'anterior' ? `Ya terminó (receta del ${r.date})` : r.kind === 'temporal' ? `Tratamiento corto del ${r.date}` : r.from === 'alta' ? `Indicado en el alta del ${r.date}` : r.date !== last?.date ? `Receta del ${r.date}` : undefined,
    });
  });
  const years = patientAgeYears(p);
  const height = [...(p.history || [])].filter(h => h.id !== d.id && String(h.vitals?.height || '').trim()).sort((a, b) => displayToIso(b.date).localeCompare(displayToIso(a.date)))[0]?.vitals.height;
  if (height && !d.vitals.height.trim() && years !== null && years >= 20) items.push({ kind: 'height', id: 'height', on: true, value: height, text: `Talla ${height} cm` });
  if (last?.goals?.trim() && !d.goals.includes(last.goals.trim())) items.push({ kind: 'goals', id: 'goals', on: false, value: last.goals.trim(), text: last.goals.trim() });
  return { date: last?.date || '', items };
}
