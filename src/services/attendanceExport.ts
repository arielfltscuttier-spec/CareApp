/**
 * Lista de pacientes atendidos (para cobrar a los seguros): nombre, C.I., fecha y si fue en
 * consultorio o internado. NUNCA lleva diagnósticos, motivos ni textos de la historia clínica.
 */
import * as XLSX from 'xlsx';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { ddmmToIso, isoDay, placeName } from '../config/practice';
import { tr } from '../i18n';

export type AttendanceKind = 'consultorio' | 'internado';

/** Una fila por cada día que se atendió al paciente. */
export interface AttendanceRow {
  iso: string;             // aaaa-mm-dd
  patientName: string;
  patientId: string;
  kind: AttendanceKind;
  insurer: string;         // seguro o cobertura tal como se cargó ('' = sin dato)
  place: string;           // consultorio / sanatorio
  detail: string;          // Consulta, Control, Ingreso, Visita, Alta
  amount?: number;         // solo consultorio: monto cargado
}

/** Una fila por internación (con los días que caen dentro del período). */
export interface StayRow {
  patientName: string;
  patientId: string;
  insurer: string;
  place: string;
  room: string;
  registry: string;
  admitIso: string;
  dischargeIso: string;    // '' si sigue internado
  daysInPeriod: number;
  daysTotal: number;
  visits: string[];        // fechas (aaaa-mm-dd) de ingreso, evoluciones y alta dentro del período
}

export interface AttendanceFilter {
  from: string;            // aaaa-mm-dd
  to: string;              // aaaa-mm-dd
  insurer: string;         // 'todos' o clave de insurerKey()
  include: 'ambos' | 'consultorio' | 'internado';
}

export const insurerKey = (name: string | undefined) => (name || '').trim().toLowerCase();
export const NO_INSURER = '__sin__';

const ddmm = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
const addDay = (iso: string, n = 1) => {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return x.toISOString().slice(0, 10);
};
/** Días de internación entre dos fechas (el día del alta no se cuenta; mínimo 1). */
export function stayDays(admitIso: string, endIso: string, from = '', to = '9999-12-31'): number {
  if (!admitIso) return 0;
  const end = endIso && endIso > admitIso ? endIso : addDay(admitIso);
  let n = 0;
  for (let d = admitIso; d < end; d = addDay(d)) if (d >= from && d <= to) n++;
  return n;
}

const matchInsurer = (f: AttendanceFilter, name: string) =>
  f.insurer === 'todos' || (f.insurer === NO_INSURER ? !insurerKey(name) : insurerKey(name) === f.insurer);

/** Seguros que aparecen en las consultas e internaciones (para el filtro). */
export function listInsurers(patients: Patient[]): Array<[string, string]> {
  const m = new Map<string, string>();
  let none = false;
  for (const p of patients) {
    for (const h of p.history || []) { const k = insurerKey(h.coverageName); if (k) { if (!m.has(k)) m.set(k, h.coverageName!.trim()); } else none = true; }
    for (const a of p.admissions || []) { const k = insurerKey(a.insurance); if (k) { if (!m.has(k)) m.set(k, a.insurance.trim()); } else none = true; }
  }
  const out = [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  if (none) out.push([NO_INSURER, 'Sin seguro cargado']);
  return out;
}

export function buildAttendance(patients: Patient[], profile: DoctorProfile, f: AttendanceFilter) {
  const rows: AttendanceRow[] = [];
  const stays: StayRow[] = [];
  const today = isoDay();
  const inRange = (iso: string) => !!iso && iso >= f.from && iso <= f.to;

  for (const p of patients) {
    if (f.include !== 'internado') {
      for (const h of p.history || []) {
        const iso = ddmmToIso(h.date);
        if (!inRange(iso) || !matchInsurer(f, h.coverageName || '')) continue;
        const mod = h.modality === 'domicilio' ? ' (domicilio)' : h.modality === 'telematica' ? ' (telemática)' : '';
        rows.push({
          iso, patientName: p.fullName, patientId: p.id, kind: 'consultorio',
          insurer: (h.coverageName || '').trim(), place: placeName(profile, h.placeId),
          detail: (h.visitType === 'control' ? 'Control' : 'Consulta') + mod, amount: Number(h.costTotal) || 0,
        });
      }
    }
    if (f.include !== 'consultorio') {
      for (const a of p.admissions || []) {
        if (!matchInsurer(f, a.insurance)) continue;
        const admitIso = ddmmToIso(a.date);
        if (!admitIso) continue;
        const dischargeIso = a.status === 'discharged' && a.discharge?.date ? ddmmToIso(a.discharge.date) : '';
        const lastIso = dischargeIso || today;
        if (admitIso > f.to || lastIso < f.from) continue; // la internación no toca el período
        const visits = new Map<string, string>();
        visits.set(admitIso, 'Día de ingreso');
        for (const e of a.evolutions || []) { const d = ddmmToIso(e.date); if (d && !visits.has(d)) visits.set(d, 'Visita'); }
        if (dischargeIso) visits.set(dischargeIso, dischargeIso === admitIso ? 'Ingreso y alta el mismo día' : 'Alta');
        const inPeriod = [...visits.keys()].filter(inRange).sort();
        const place = (a.sanatorium || '').trim();
        const insurer = (a.insurance || '').trim();
        for (const d of inPeriod) rows.push({ iso: d, patientName: p.fullName, patientId: p.id, kind: 'internado', insurer, place, detail: visits.get(d)! });
        stays.push({
          patientName: p.fullName, patientId: p.id, insurer, place, room: a.room || '', registry: a.registry || '',
          admitIso, dischargeIso,
          daysInPeriod: stayDays(admitIso, dischargeIso || addDay(today), f.from, f.to),
          daysTotal: stayDays(admitIso, dischargeIso || addDay(today)),
          visits: inPeriod,
        });
      }
    }
  }
  rows.sort((a, b) => a.iso.localeCompare(b.iso) || a.patientName.localeCompare(b.patientName));
  stays.sort((a, b) => a.admitIso.localeCompare(b.admitIso) || a.patientName.localeCompare(b.patientName));
  return { rows, stays };
}

const kindLabel = (k: AttendanceKind) => (k === 'consultorio' ? 'Consultorio' : 'Internado');

export function attendanceWorkbook(rows: AttendanceRow[], stays: StayRow[]) {
  const T = tr;
  const wb = XLSX.utils.book_new();
  const sheet = (data: Record<string, string | number>[], cols: number[], name: string) => {
    const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ [T('Sin datos')]: '' }]);
    ws['!cols'] = cols.map(wch => ({ wch }));
    if (data.length && ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws, T(name).slice(0, 31));
  };

  sheet(rows.map(r => ({
    [T('Fecha')]: ddmm(r.iso),
    [T('Paciente')]: r.patientName,
    [T('C.I.')]: r.patientId,
    [T('Tipo de atención')]: T(kindLabel(r.kind)),
    [T('Seguro')]: r.insurer || T('Sin seguro cargado'),
    [T('Lugar')]: T(r.place),
    [T('Detalle')]: T(r.detail),
  })), [11, 32, 13, 13, 20, 28, 18], 'Todas las atenciones');

  const cons = rows.filter(r => r.kind === 'consultorio');
  sheet(cons.map(r => ({
    [T('Fecha')]: ddmm(r.iso),
    [T('Paciente')]: r.patientName,
    [T('C.I.')]: r.patientId,
    [T('Seguro')]: r.insurer || T('Sin seguro cargado'),
    [T('Lugar')]: T(r.place),
    [T('Tipo')]: T(r.detail),
    [T('Monto')]: r.amount || 0,
  })), [11, 32, 13, 20, 28, 18, 12], 'Consultorio');

  sheet(stays.map(s => ({
    [T('Paciente')]: s.patientName,
    [T('C.I.')]: s.patientId,
    [T('Seguro')]: s.insurer || T('Sin seguro cargado'),
    [T('Sanatorio')]: s.place,
    [T('Habitación')]: s.room,
    [T('N° de registro')]: s.registry,
    [T('Fecha de ingreso')]: ddmm(s.admitIso),
    [T('Fecha de alta')]: s.dischargeIso ? ddmm(s.dischargeIso) : T('Sigue internado'),
    [T('Días en el período')]: s.daysInPeriod,
    [T('Días totales')]: s.daysTotal,
    [T('Fechas de visita en el período')]: s.visits.map(ddmm).join(', '),
  })), [32, 13, 20, 26, 10, 14, 15, 15, 12, 10, 40], 'Internados');

  // Resumen por seguro
  const sum = new Map<string, { name: string; cons: number; consPatients: Set<string>; stays: number; days: number }>();
  const get = (name: string) => {
    const k = insurerKey(name) || NO_INSURER;
    if (!sum.has(k)) sum.set(k, { name: name || T('Sin seguro cargado'), cons: 0, consPatients: new Set(), stays: 0, days: 0 });
    return sum.get(k)!;
  };
  for (const r of cons) { const x = get(r.insurer); x.cons++; x.consPatients.add(r.patientId); }
  for (const s of stays) { const x = get(s.insurer); x.stays++; x.days += s.daysInPeriod; }
  sheet([...sum.values()].sort((a, b) => a.name.localeCompare(b.name)).map(x => ({
    [T('Seguro')]: x.name,
    [T('Consultas')]: x.cons,
    [T('Pacientes de consultorio')]: x.consPatients.size,
    [T('Internaciones')]: x.stays,
    [T('Días de internación en el período')]: x.days,
  })), [24, 11, 14, 13, 18], 'Resumen por seguro');

  return wb;
}

export function downloadAttendance(rows: AttendanceRow[], stays: StayRow[], f: AttendanceFilter, insurerName: string) {
  const wb = attendanceWorkbook(rows, stays);
  const label = [f.from, f.to, insurerName].filter(Boolean).join('_').replace(/[^\w\-áéíóúñÁÉÍÓÚÑçãõâêô ]/g, '').replace(/\s+/g, '-');
  XLSX.writeFile(wb, `${tr('Pacientes_atendidos')}_${label}.xlsx`);
}
