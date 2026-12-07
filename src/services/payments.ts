/**
 * Lo que el médico cobra (o tiene que cobrar) por cada atención: consultas, internaciones y
 * cirugías, particulares o por seguro. Lo usan "Cobros" (marcar lo cobrado) y el Excel de pagos.
 */
import type { Patient } from '../types/clinical';
import type { Admission } from '../types/hospital';
import type { DoctorProfile } from '../config/doctor';
import { ddmmToIso, findInsurer, isoDay, placeName } from '../config/practice';

export type PayKind = 'consulta' | 'internacion' | 'cirugia';

export interface PayItem {
  key: string;          // kind|paciente|id
  kind: PayKind;
  patient: Patient;
  id: string;
  iso: string;          // fecha de referencia (consulta, alta o ingreso, cirugía)
  coverage: string;     // 'Particular', nombre del seguro o ''
  place: string;        // consultorio o sanatorio
  detail: string;       // Consulta, Control, 5 días de internación, Colecistectomía (Cirujano)…
  amount: number;
  paidAt?: string;      // aaaa-mm-dd
  atVisit: boolean;     // se cobró en el momento (particular en consultorio)
}

const addDay = (iso: string, n = 1) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Días de internación para cobrar (el día del alta no se cuenta; mínimo 1; si sigue, hasta hoy). */
export function admissionDays(a: Admission): number {
  const admit = ddmmToIso(a.date);
  if (!admit) return 0;
  const end = a.status === 'discharged' && a.discharge?.date ? ddmmToIso(a.discharge.date) : addDay(isoDay());
  let n = 0;
  for (let d = admit; d < (end > admit ? end : addDay(admit)); d = addDay(d)) n++;
  return Math.max(1, n);
}

/** Honorario de la internación: el cargado a mano, o días × precio por día del seguro. */
export function admissionFee(profile: DoctorProfile, a: Admission): number {
  if (typeof a.fee === 'number' && a.fee > 0) return a.fee;
  const ins = findInsurer(profile, a.insurance);
  return ins?.inpatientDay ? admissionDays(a) * ins.inpatientDay : 0;
}

export function payItems(patients: Patient[], profile: DoctorProfile): PayItem[] {
  const out: PayItem[] = [];
  for (const p of patients) {
    for (const h of p.history || []) {
      const iso = ddmmToIso(h.date);
      if (!iso) continue;
      const mod = h.modality === 'domicilio' ? ' (domicilio)' : h.modality === 'telematica' ? ' (telemática)' : '';
      out.push({
        key: `consulta|${p.id}|${h.id}`, kind: 'consulta', patient: p, id: String(h.id), iso,
        coverage: (h.coverageName || '').trim(), place: placeName(profile, h.placeId),
        detail: (h.visitType === 'control' ? 'Control' : 'Consulta') + mod,
        amount: Number(h.costTotal) || 0, paidAt: h.paidAt, atVisit: !h.paysLater,
      });
    }
    for (const a of p.admissions || []) {
      const admit = ddmmToIso(a.date);
      if (!admit) continue;
      const out_ = a.status === 'discharged' && a.discharge?.date ? ddmmToIso(a.discharge.date) : '';
      const days = admissionDays(a);
      out.push({
        key: `internacion|${p.id}|${a.id}`, kind: 'internacion', patient: p, id: String(a.id), iso: out_ || admit,
        coverage: (a.insurance || '').trim(), place: (a.sanatorium || '').trim(),
        detail: `${days} ${days === 1 ? 'día' : 'días'} de internación${out_ ? '' : ' (sigue internado)'}`,
        amount: admissionFee(profile, a), paidAt: a.paidAt, atVisit: false,
      });
    }
    for (const s of p.surgeries || []) {
      if (s.deleted || !s.date) continue;
      out.push({
        key: `cirugia|${p.id}|${s.id}`, kind: 'cirugia', patient: p, id: s.id, iso: s.date,
        coverage: (s.coverage || '').trim(), place: (s.place || '').trim(),
        detail: `${s.procedure || 'Cirugía'} (${s.role})`, amount: Number(s.amount) || 0, paidAt: s.paidAt, atVisit: false,
      });
    }
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso) || a.patient.fullName.localeCompare(b.patient.fullName));
}

/** Marca como cobradas (o pendientes, con paidAt vacío) las atenciones elegidas. */
export function markPaid(patients: Patient[], keys: Set<string>, paidAt: string | undefined): Patient[] {
  const now = new Date().toISOString();
  return patients.map(p => {
    const k = (kind: PayKind, id: string | number) => keys.has(`${kind}|${p.id}|${id}`);
    const touch = (p.history || []).some(h => k('consulta', h.id)) || (p.admissions || []).some(a => k('internacion', a.id)) || (p.surgeries || []).some(s => k('cirugia', s.id));
    if (!touch) return p;
    return {
      ...p,
      updatedAt: now,
      history: (p.history || []).map(h => (k('consulta', h.id) ? { ...h, paidAt, editedAt: now } : h)),
      admissions: p.admissions?.map(a => (k('internacion', a.id) ? { ...a, paidAt, editedAt: now } : a)),
      surgeries: p.surgeries?.map(s => (k('cirugia', s.id) ? { ...s, paidAt, editedAt: now } : s)),
    };
  });
}

/** Cambia el honorario de una internación (0 = volver a calcularlo con el precio por día del seguro). */
export function setAdmissionFee(patients: Patient[], patientId: string, admissionId: string, fee: number): Patient[] {
  const now = new Date().toISOString();
  return patients.map(p => p.id !== patientId ? p : {
    ...p, updatedAt: now,
    admissions: p.admissions?.map(a => (String(a.id) === admissionId ? { ...a, fee: fee > 0 ? fee : undefined, editedAt: now } : a)),
  });
}

export const KIND_LABEL: Record<PayKind, string> = { consulta: 'Consultorio', internacion: 'Internación', cirugia: 'Cirugía' };

/** Estado del cobro en palabras. */
export function payState(i: PayItem): string {
  const d = (iso: string) => iso.split('-').reverse().join('/');
  if (i.atVisit) return 'Cobrado en la consulta';
  return i.paidAt ? `Cobrado ${d(i.paidAt)}` : 'Pendiente';
}
