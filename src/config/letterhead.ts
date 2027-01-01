/**
 * Qué membrete le corresponde a un documento.
 * El id de un lugar de trabajo y el id de su membrete son el mismo dato ('personal' = el del propio médico),
 * así que una consulta o una internación con `placeId` se relaciona directamente, sin adivinar por el nombre.
 */
import type { DoctorProfile, Letterhead } from './doctor';
import { PERSONAL_PLACE, todayWorkplace } from './practice';
import type { Admission, PreopEvaluation } from '../types/hospital';
import type { Patient } from '../types/clinical';

/** Lugar de donde sale un documento. */
export interface PlaceRef {
  placeId?: string | null;
  /** Nombre escrito a mano (internaciones cargadas antes de guardar el lugar). */
  placeName?: string;
  /** El documento se emite hoy y no viene de una consulta anterior: usa el lugar elegido en «¿Dónde trabajas hoy?». */
  today?: boolean;
}

/** lugar = dato guardado; hoy = lugar de trabajo de hoy; nombre = nombre idéntico; desconocido / borrado = hay que elegir. */
export type PlaceStatus = 'lugar' | 'hoy' | 'nombre' | 'desconocido' | 'borrado';
export interface ResolvedLetterhead { id: string; status: PlaceStatus }

const plain = (s?: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Membrete cuyo nombre o título es idéntico al escrito (sin contar mayúsculas ni tildes). Si hay dos iguales, ninguno. */
export function letterheadByName(profile: DoctorProfile, name?: string): string | undefined {
  const n = plain(name);
  if (!n) return undefined;
  const hits = (profile.letterheads || []).filter(l => plain(l.name) === n || plain(l.title) === n);
  return hits.length === 1 ? hits[0].id : undefined;
}

const exists = (profile: DoctorProfile, id: string) => id === PERSONAL_PLACE || (profile.letterheads || []).some(l => l.id === id);

/** Membrete que corresponde. Si no se puede saber, el personal con un estado que obliga a avisar; nunca el último usado. */
export function resolveLetterhead(profile: DoctorProfile, ref?: PlaceRef | null): ResolvedLetterhead {
  const id = ref?.placeId || '';
  if (id && exists(profile, id)) return { id, status: ref?.today ? 'hoy' : 'lugar' };
  const byName = letterheadByName(profile, ref?.placeName);
  if (byName) return { id: byName, status: 'nombre' };
  return { id: PERSONAL_PLACE, status: id ? 'borrado' : 'desconocido' };
}

export const todayRef = (): PlaceRef => ({ placeId: todayWorkplace(), today: true });
export const admissionRef = (a: Pick<Admission, 'placeId' | 'sanatorium'>): PlaceRef => ({ placeId: a.placeId, placeName: a.sanatorium });

/** Evaluación pre-quirúrgica: lugar propio, el de su internación o el de la consulta en que se hizo. */
export function preopRef(p: Pick<Patient, 'admissions' | 'history'>, e: Pick<PreopEvaluation, 'placeId' | 'admissionId' | 'consultId'>): PlaceRef {
  if (e.placeId) return { placeId: e.placeId };
  const a = e.admissionId != null ? (p.admissions || []).find(x => x.id === e.admissionId) : undefined;
  if (a) return admissionRef(a);
  const h = e.consultId != null ? (p.history || []).find(x => x.id === e.consultId) : undefined;
  return { placeId: h?.placeId };
}

/** Deja fijo el membrete elegido en una evaluación pre-quirúrgica. */
export const withPreopPlace = (p: Patient, id: PreopEvaluation['id'], placeId: string): Patient => {
  const now = new Date().toISOString();
  return { ...p, updatedAt: now, preopEvaluations: (p.preopEvaluations || []).map(e => (e.id === id ? { ...e, placeId, editedAt: now } : e)) };
};

/** Lo que le falta a un membrete institucional. `blank`: saldría una hoja sin nada que identifique al lugar. */
export function letterheadGaps(l: Letterhead | null | undefined): { blank: boolean; missing: string[] } {
  if (!l) return { blank: false, missing: [] };
  const has = (s?: string) => !!(s || '').trim();
  const blank = !has(l.title) && !has(l.logo) && !has(l.logoRight);
  return { blank, missing: [...(blank ? ['título o logo'] : []), ...(has(l.lines) ? [] : ['dirección o teléfono'])] };
}

// ---------- internación: nombre escrito y membrete ----------
type AdmPlace = Pick<Admission, 'sanatorium' | 'placeId'>;

/** El médico escribe el sanatorio: se enlaza solo si es idéntico a un membrete; si no, hay que elegirlo. */
export const typeSanatorium = (profile: DoctorProfile, sanatorium: string): AdmPlace => ({ sanatorium, placeId: letterheadByName(profile, sanatorium) });

/** El médico elige el membrete: completa el nombre del sanatorio si estaba vacío o era el de otro membrete. */
export function pickAdmissionPlace(profile: DoctorProfile, a: AdmPlace, placeId: string): AdmPlace {
  const l = (profile.letterheads || []).find(x => x.id === placeId);
  const replace = !a.sanatorium.trim() || !!letterheadByName(profile, a.sanatorium);
  return { placeId: placeId || undefined, sanatorium: l && replace ? l.name : a.sanatorium };
}

/** Lugar de una internación nueva cuando se sabe con certeza: la institución donde el médico atiende (consulta u hoy). */
export function institutionPlace(profile: DoctorProfile, placeId?: string | null): AdmPlace | null {
  const l = placeId ? (profile.letterheads || []).find(x => x.id === placeId) : undefined;
  return l ? { placeId: l.id, sanatorium: l.name } : null;
}
