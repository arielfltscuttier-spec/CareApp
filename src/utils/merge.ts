import type { Patient, StructuredAntecedent } from '../types/clinical';
import type { Admission } from '../types/hospital';

/**
 * Une dos versiones del mismo paciente que cambiaron en equipos distintos
 * (por ejemplo, una consulta cargada en la PC y otra en el celular).
 * Los datos de la ficha se toman de la versión más nueva; las listas
 * (consultas, internaciones, etc.) se unen por id para no perder nada.
 */

const LIST_FIELDS = ['history', 'occupationalHistory', 'admissions', 'preopEvaluations', 'urgencies', 'attachments', 'aesthetic', 'labResults', 'followups', 'specForms', 'surgeries', 'packages', 'intakes', 'reviews', 'homeLog'] as const;

function stamp(item: any): string {
  return String(item?.editedAt || item?.lastEditedAt || item?.createdAt || '');
}

function itemKey(item: any): string {
  return item?.id !== undefined && item?.id !== null ? `id:${item.id}` : `json:${JSON.stringify(item)}`;
}

/** Une dos listas por id. Si un elemento está en las dos, gana el editado más tarde (empate: `preferred`). */
export function mergeById<T>(preferred: T[] = [], other: T[] = []): T[] {
  const out: T[] = [];
  const index = new Map<string, number>();
  for (const item of preferred) {
    index.set(itemKey(item), out.length);
    out.push(item);
  }
  for (const item of other) {
    const k = itemKey(item);
    const at = index.get(k);
    if (at === undefined) {
      index.set(k, out.length);
      out.push(item);
    } else if (stamp(item) > stamp(out[at])) {
      out[at] = item;
    }
  }
  return out;
}

function antecedentKey(a: any): string {
  return String(a?.code || a?.name || JSON.stringify(a)).toLowerCase();
}

export function mergePatient(a: Patient, b: Patient): Patient {
  const aNewer = String(a.updatedAt || '') >= String(b.updatedAt || '');
  const newer = aNewer ? a : b;
  const older = aNewer ? b : a;
  const merged: any = { ...older, ...newer };
  for (const f of LIST_FIELDS) {
    merged[f] = mergeById((newer as any)[f] || [], (older as any)[f] || []);
  }
  // Los pendientes de una internación se unen uno por uno: marcar uno en el celular no depende de quién editó la internación.
  merged.admissions = (merged.admissions as Admission[]).map(x => {
    const n = newer.admissions?.find(y => y.id === x.id)?.tasks, o = older.admissions?.find(y => y.id === x.id)?.tasks;
    return n?.length || o?.length ? { ...x, tasks: mergeById(n, o) } : x;
  });
  const seen = new Set<string>();
  merged.structuredAntecedents = [...(newer.structuredAntecedents || []), ...(older.structuredAntecedents || [])].filter(x => {
    const k = antecedentKey(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // El estado que el médico decidió más tarde manda, aunque lo haya puesto en el otro equipo.
  merged.structuredAntecedents = (merged.structuredAntecedents as StructuredAntecedent[]).map(x => {
    const o = (older.structuredAntecedents || []).find(y => antecedentKey(y) === antecedentKey(x));
    if (!o || String(o.statusAt || '') <= String(x.statusAt || '')) return x;
    const { auto, ...rest } = x;
    return { ...rest, status: o.status, statusAt: o.statusAt, chronic: o.chronic, resolvedDate: o.resolvedDate };
  });
  if (a.problemSync || b.problemSync) merged.problemSync = [...new Set([...(a.problemSync || []), ...(b.problemSync || [])])].sort();
  const ba = String(a.baseline?.updatedAt || ''), bb = String(b.baseline?.updatedAt || '');
  if (a.baseline || b.baseline) merged.baseline = ba >= bb ? (a.baseline || b.baseline) : (b.baseline || a.baseline);
  return merged as Patient;
}
