import type { Patient } from '../types/clinical';
import { interactionAlerts, renalAlerts, type DrugAlert } from '../data/interactions';
import { collectLabColumns } from '../data/labs';
import { allergyWarnings, type AllergyWarning } from './allergies';
import { sameDrug } from './drugName';
import { takingNow } from './problems';

/**
 * Los avisos de una lista de remedios, iguales en la consulta y en internación: alergia, interacciones (entre sí y con lo
 * que ya toma) y ajuste por riñón con la última filtración cargada.
 * `skip` saca lo que se está escribiendo, para no compararlo consigo mismo; `also` suma otros remedios con los que comparar.
 */
export function rxAlerts(patient: Patient, drugs: string[], opts: { skipVisit?: number | string | null; skipDischarge?: number | string; also?: string[] } = {}): { allergy: AllergyWarning[]; drug: DrugAlert[]; count: number } {
  const list = drugs.filter(d => (d || '').trim());
  if (!list.length) return { allergy: [], drug: [], count: 0 };
  const taking = takingNow({
    ...patient,
    history: (patient.history || []).filter(h => h.id !== opts.skipVisit),
    admissions: (patient.admissions || []).map(a => (a.id === opts.skipDischarge ? { ...a, discharge: undefined } : a)),
  }).meds.map(m => m.drug);
  const current = [...new Set([...(opts.also || []), ...taking])].filter(c => c && !list.some(d => sameDrug(d, c)));
  const egfr = collectLabColumns(patient).map(c => c.values.egfr).filter((x): x is number => x !== undefined).at(-1) ?? null;
  const allergy = allergyWarnings(patient.allergies, list.map(drug => ({ drug })));
  const drug = [...interactionAlerts(list, current), ...renalAlerts(list, egfr)];
  return { allergy, drug, count: allergy.length + drug.length };
}
