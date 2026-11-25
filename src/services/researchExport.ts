/**
 * Base de datos anónima para estudios científicos: una fila por consulta y otra hoja con una fila por internación.
 * Nunca incluye nombre, C.I., teléfono, dirección ni textos libres (pueden contener datos personales).
 * Cada paciente sale con un código (PAC-001, PAC-002…).
 */
import * as XLSX from 'xlsx';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { placeSettings } from '../config/practice';
import { COMORBIDITIES, LAB_FIELDS, bmi, charlsonIndex, conditionValue, num, packYears, qsofa, stayDays } from '../data/baseline';
import type { EncounterData, Tri } from '../data/baseline';
import { calculateAgeFromBirthDate } from '../types/clinical';

export interface ResearchFilter {
  from?: string;   // aaaa-mm-dd
  to?: string;     // aaaa-mm-dd
  cie10?: string;  // prefijo de código, ej. "J18" o "E11,E14"
}

const iso = (dmy: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(dmy || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const tri = (v: Tri | undefined) => (v === true ? 1 : v === false ? 0 : '');
const n = (v: unknown) => { const x = num(v); return x === null ? '' : x; };
const SEX: Record<string, string> = { M: 'M', F: 'F', O: 'Otro' };

function ageAt(p: Patient, dateIso: string): number | '' {
  if (p.birthDate && dateIso) {
    const a = calculateAgeFromBirthDate(p.birthDate, new Date(dateIso + 'T12:00:00'));
    if (a !== '') return Number(a);
  }
  return n(p.age) as number | '';
}

function inRange(dateIso: string, f: ResearchFilter) {
  if (!dateIso) return false;
  if (f.from && dateIso < f.from) return false;
  if (f.to && dateIso > f.to) return false;
  return true;
}

const codesOf = (f: ResearchFilter) => String(f.cie10 || '').split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
const matchCodes = (codes: string[], prefixes: string[]) => !prefixes.length || codes.some(c => prefixes.some(p => c.toUpperCase().startsWith(p)));
/** Código CIE-10 al inicio de un texto ("J18.9 - Neumonía"). */
const codeIn = (s: string) => (/^\s*([A-Z]\d{2}(?:\.\d{1,2})?)\b/i.exec(s || '')?.[1] || '').toUpperCase();

function baselineCols(p: Patient, age: number | '') {
  const b = p.baseline || {};
  const ants = p.structuredAntecedents || [];
  const row: Record<string, unknown> = {
    departamento: b.department || '',
    zona: b.area || '',
    nivel_educativo: b.education || '',
    ocupacion: b.occupation || '',
  };
  for (const c of COMORBIDITIES) row[`ant_${c.key}`] = tri(conditionValue(b, c.key, ants));
  const ch = charlsonIndex(b, ants, age === '' ? null : age);
  row.charlson = ch.total;
  row.tabaco = b.smoking || '';
  row.paquetes_anio = packYears(b) ?? '';
  row.alcohol = b.alcohol || '';
  row.actividad_fisica = b.activity || '';
  row.otras_drogas = tri(b.drugs);
  return row;
}

function encounterCols(r: EncounterData | undefined) {
  const row: Record<string, unknown> = {
    dias_evolucion: n(r?.symptomDays),
    eva_dolor: n(r?.eva),
    glasgow: n(r?.glasgow),
  };
  for (const [k] of LAB_FIELDS) row[`lab_${k}`] = n(r?.labs?.[k]);
  return row;
}

export function buildResearchWorkbook(patients: Patient[], profile: DoctorProfile, f: ResearchFilter) {
  const prefixes = codesOf(f);
  // Código estable dentro del archivo: pacientes ordenados por fecha de alta en el sistema.
  const ordered = [...patients].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || a.id.localeCompare(b.id));
  const codeOf = new Map(ordered.map((p, i) => [p.id, `PAC-${String(i + 1).padStart(3, '0')}`]));

  const consults: Record<string, unknown>[] = [];
  const admissions: Record<string, unknown>[] = [];

  for (const p of ordered) {
    for (const c of p.history || []) {
      const d = iso(c.date);
      if (!inRange(d, f)) continue;
      const codes = (c.diagnoses || []).map(x => x.code || '').filter(Boolean);
      if (!matchCodes(codes, prefixes)) continue;
      const age = ageAt(p, d);
      const v = c.vitals || ({} as any);
      const ps = placeSettings(profile, c.placeId);
      const row: Record<string, unknown> = {
        codigo: codeOf.get(p.id), fecha: d, edad: age, sexo: SEX[p.gender] || '',
        ...baselineCols(p, age),
        tipo_consulta: c.visitType || '', modalidad: c.modality || '', ambito: ps.kind, cobertura: c.coverageName || '',
        peso_kg: n(v.weight), talla: n(v.height), imc: bmi(v.weight, v.height) ?? '',
        pas: n(v.bp_systolic), pad: n(v.bp_diastolic), fc: n(v.pulse), fr: n(v.respRate), temp: n(v.temp), spo2: n(v.satO2), glucemia_capilar: n(v.glycemia), circ_abdominal: n(v.abdCircumference),
        ...encounterCols(c.research),
        qsofa: qsofa(v.respRate, v.bp_systolic, c.research?.glasgow) ?? '',
      };
      (c.diagnoses || []).slice(0, 5).forEach((x, i) => { row[`dx${i + 1}_cie10`] = x.code || ''; row[`dx${i + 1}`] = x.name || ''; });
      row.n_medicamentos = (c.medications || []).length;
      row.medicamentos = (c.medications || []).map(m => m.drug).filter(Boolean).join('; ');
      row.n_estudios = (c.studyRequests || []).length;
      consults.push(row);
    }

    for (const a of p.admissions || []) {
      const d = iso(a.date);
      if (!inRange(d, f)) continue;
      const dx = [...(a.entry?.diagnoses?.length ? a.entry.diagnoses : a.diagnoses), ...(a.discharge?.diagnoses || [])];
      if (!matchCodes(dx.map(codeIn).filter(Boolean), prefixes)) continue;
      const age = ageAt(p, d);
      const ev = a.entry?.vitals;
      const [pas, pad] = String(ev?.pa || '').split('/');
      const out = a.discharge?.outcomes;
      const row: Record<string, unknown> = {
        codigo: codeOf.get(p.id), fecha_ingreso: d, edad: age, sexo: SEX[p.gender] || '',
        ...baselineCols(p, age),
        estado_ingreso: a.entry?.state || '',
        peso_kg: n(ev?.weight), talla: n(a.entry?.research?.height), imc: bmi(ev?.weight, a.entry?.research?.height) ?? '',
        pas: n(pas), pad: n(pad), fc: n(ev?.pulse), fr: n(ev?.fr), temp: n(ev?.temp), spo2: n(ev?.so2), glucemia_capilar: n(ev?.hgt),
        ...encounterCols(a.entry?.research),
        qsofa: qsofa(ev?.fr, pas, a.entry?.research?.glasgow) ?? '',
      };
      (a.entry?.diagnoses?.length ? a.entry.diagnoses : a.diagnoses).slice(0, 5).forEach((x, i) => { row[`dx_ingreso${i + 1}_cie10`] = codeIn(x); row[`dx_ingreso${i + 1}`] = x; });
      row.dias_estadia = stayDays(a.date, a.discharge?.date) ?? '';
      row.alta = a.status === 'discharged' ? 1 : 0;
      row.condicion_alta = a.discharge?.condition || '';
      row.obito = a.discharge?.condition ? (a.discharge.condition === 'Fallecimiento' ? 1 : 0) : '';
      row.terapia_intensiva = tri(out?.icu);
      row.arm = tri(out?.ventilation);
      row.complicaciones = tri(out?.complications);
      row.complicaciones_cuales = out?.complications ? out?.complicationsText || '' : '';
      (a.discharge?.diagnoses || []).slice(0, 5).forEach((x, i) => { row[`dx_egreso${i + 1}_cie10`] = codeIn(x); row[`dx_egreso${i + 1}`] = x; });
      admissions.push(row);
    }
  }

  const dict: [string, string][] = [
    ['codigo', 'Código anónimo del paciente dentro de este archivo (PAC-001…). No hay nombre, C.I. ni teléfono.'],
    ['edad', 'Edad en años cumplidos a la fecha de la consulta o del ingreso.'],
    ['sexo', 'M = masculino, F = femenino.'],
    ['ant_*', 'Enfermedades de base: 1 = Sí, 0 = No, vacío = sin dato. Sí también cuando figura en los antecedentes con su CIE-10.'],
    ...COMORBIDITIES.map(c => [`ant_${c.key}`, `${c.label} (CIE-10 ${c.code}; Charlson ${c.charlson} punto${c.charlson === 1 ? '' : 's'})`] as [string, string]),
    ['charlson', 'Índice de comorbilidad de Charlson con puntos por edad (50–59: 1, 60–69: 2, 70–79: 3, ≥80: 4).'],
    ['tabaco', 'nunca / ex / activo.'],
    ['paquetes_anio', '(cigarrillos por día / 20) × años fumando.'],
    ['alcohol', 'no / ocasional / riesgo.'],
    ['actividad_fisica', 'sedentario / ocasional / regular (≥150 min por semana).'],
    ['imc', 'Peso (kg) / talla (m)².'],
    ['pas, pad', 'Presión arterial sistólica y diastólica (mmHg), en columnas separadas.'],
    ['dias_evolucion', 'Días desde el inicio de los síntomas hasta la consulta o ingreso.'],
    ['eva_dolor', 'Escala visual analógica de dolor, 0 a 10.'],
    ['qsofa', 'FR ≥ 22, PAS ≤ 100 y Glasgow < 15 (1 punto cada uno). Vacío si falta un dato.'],
    ...LAB_FIELDS.map(([k, l, u]) => [`lab_${k}`, `${l} (${u})`] as [string, string]),
    ['ambito', 'privado / publico, según el lugar de atención.'],
    ['dias_estadia', 'Días entre el ingreso y el alta (o hasta hoy si sigue internado).'],
    ['terapia_intensiva, arm, complicaciones', '1 = Sí, 0 = No, vacío = sin dato.'],
    ['obito', '1 = falleció, 0 = egresó vivo, vacío = sin alta.'],
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(consults.length ? consults : [{ aviso: 'Sin consultas en el período o con ese CIE-10' }]), 'Consultas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(admissions.length ? admissions : [{ aviso: 'Sin internaciones en el período o con ese CIE-10' }]), 'Internaciones');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Variable', 'Definición'], ...dict]), 'Diccionario');
  return { wb, consults: consults.length, admissions: admissions.length, patients: new Set([...consults, ...admissions].map(r => r.codigo)).size };
}

export function downloadResearchWorkbook(patients: Patient[], profile: DoctorProfile, f: ResearchFilter) {
  const r = buildResearchWorkbook(patients, profile, f);
  const label = [f.from, f.to].filter(Boolean).join('_a_') || 'todo';
  XLSX.writeFile(r.wb, `Base_estudio_${label}${f.cie10 ? '_' + codesOf(f).join('-') : ''}.xlsx`);
  return r;
}
