import type { Patient, ConsultationRecord, VitalSigns, StructuredAntecedent, ClinicalDiagnosis, Medication, StudyRequest } from '../types/clinical';
import { EVOLUTION_SYSTEM_KEYS } from '../types/hospital';
import type { Admission, DayOrders, EvolutionSystems } from '../types/hospital';
import { ddi } from './format';
import { recurrences, treatmentDays } from './episodes';

// Los textos que se arman acá se envían a la IA. NUNCA incluyen nombre, cédula ni teléfono del paciente.

const line = (label: string, v?: string | number | null) => (v !== undefined && v !== null && String(v).trim() ? `${label}: ${String(v).trim()}\n` : '');

export function antecedentsText(ants: StructuredAntecedent[], free?: string): string {
  const list = (ants || []).filter(a => a.name);
  const out = list.map(a => {
    const bits = [a.code ? `CIE-10 ${a.code}` : '', a.time ? `evolución ${a.time}` : '', a.dxDate ? `diagnosticado ${a.dxDate}` : '',
      a.treatment ? `en tratamiento${a.medication ? ': ' + a.medication : ''}${a.adherence ? ` (cumplimiento ${a.adherence.toLowerCase()})` : ''}` : ''].filter(Boolean);
    return `- ${a.name}${bits.length ? ' (' + bits.join('; ') + ')' : ''}`;
  }).join('\n');
  return (out || '- Sin antecedentes estructurados') + (free && free.trim() ? `\nOtros antecedentes (texto libre): ${free.trim()}` : '');
}

function vitalsText(v: Partial<VitalSigns> | undefined): string {
  if (!v) return '';
  const bp = v.bp_systolic || v.bp_diastolic ? `${v.bp_systolic || '--'}/${v.bp_diastolic || '--'} mmHg` : '';
  const parts = [bp && `PA ${bp}`, v.pulse && `FC ${v.pulse} lpm`, v.respRate && `FR ${v.respRate} rpm`, v.temp && `Temp ${v.temp} °C`, v.satO2 && `SatO2 ${v.satO2} %`,
    v.glycemia && `Glucemia ${v.glycemia} mg/dL`, v.weight && `Peso ${v.weight} kg`, v.height && `Talla ${v.height} cm`, v.abdCircumference && `Circ. abdominal ${v.abdCircumference} cm`].filter(Boolean);
  return parts.join(' | ');
}
const dxText = (d: ClinicalDiagnosis[]) => d.map(x => `${x.code ? x.code + ' - ' : ''}${x.name}`).join('; ');
const medsText = (m: Medication[]) => m.filter(x => x.drug.trim()).map(x => `${x.drug} ${x.conc} (${x.presentation}) ${x.dose} ${x.freq}${x.duration ? ' x ' + x.duration : ''}`.replace(/\s+/g, ' ').trim()).join('; ');
const studiesText = (s: StudyRequest[]) => (s || []).filter(x => x.content?.trim()).map(x => `${x.type}: ${x.content}`).join(' | ');

interface DraftLike {
  id: number | string | null; date: string; motive: string; hpi: string; physicalExam: string; vitals: VitalSigns;
  diagnoses: ClinicalDiagnosis[]; medications: Medication[]; studyRequests: StudyRequest[]; studyResults: StudyRequest[];
  goals: string; activeAntecedents: StructuredAntecedent[];
}

/** Todo lo cargado en la consulta actual + el resumen de las consultas anteriores. */
export function buildConsultDossier(patient: Patient, d: DraftLike): string {
  let t = '';
  t += `== CONSULTA ACTUAL (${d.date}) ==\n`;
  t += line('Motivo de consulta', d.motive);
  t += line('Enfermedad actual', d.hpi);
  t += line('Signos vitales', vitalsText(d.vitals));
  t += line('Examen físico', d.physicalExam);
  t += line('Diagnósticos ya cargados hoy', dxText(d.diagnoses));
  t += line('Medicación ya recetada hoy', medsText(d.medications));
  t += line('Estudios ya solicitados hoy', studiesText(d.studyRequests));
  t += line('Resultados de estudios cargados', studiesText(d.studyResults));
  t += line('Indicaciones ya escritas', d.goals);
  t += `\n== ALERGIAS ==\n${patient.allergies?.trim() || 'No refiere / no registradas'}\n`;
  t += `\n== ANTECEDENTES ACTIVOS ==\n${antecedentsText(d.activeAntecedents, patient.antecedents)}\n`;
  const recs = recurrences(patient.history || [], d.diagnoses, d.date, d.id);
  if (recs.length) {
    t += '\n== RECURRENCIAS (mismo diagnóstico en los últimos 12 meses) ==\n';
    recs.forEach(r => { t += `- ${r.name}: ${r.total}ª vez; episodios previos: ${r.previous.map(e => `${e.date}${e.days ? ` (tratamiento ${e.days} días)` : ''}`).join(', ')}\n`; });
  }
  const prev = (patient.history || []).filter(h => h.id !== d.id).slice(0, 6);
  if (prev.length) {
    t += '\n== CONSULTAS ANTERIORES (de la más reciente a la más antigua) ==\n';
    prev.forEach((h: ConsultationRecord) => {
      t += `[${h.date}] Motivo: ${h.motive || '—'}`;
      if (h.hpi) t += ` | Enfermedad actual: ${h.hpi.slice(0, 400)}`;
      const vt = vitalsText(h.vitals); if (vt) t += ` | Signos vitales: ${vt}`;
      if (h.physicalExam) t += ` | Examen: ${h.physicalExam.slice(0, 300)}`;
      if (h.diagnoses?.length) t += ` | Diagnósticos: ${dxText(h.diagnoses)}`;
      const ms = medsText(h.medications || []); if (ms) t += ` | Tratamiento${treatmentDays(h.medications) ? ` (${treatmentDays(h.medications)} días)` : ''}: ${ms}`;
      const ss = studiesText(h.studyRequests || []); if (ss) t += ` | Estudios solicitados: ${ss}`;
      const rs = studiesText(h.studyResults || []); if (rs) t += ` | Resultados: ${rs}`;
      if (h.goals) t += ` | Indicaciones: ${h.goals.slice(0, 200)}`;
      t += '\n';
    });
  }
  return t;
}

const sysText = (s?: Partial<EvolutionSystems>) => (s ? EVOLUTION_SYSTEM_KEYS.filter(([k]) => (s[k] || '').trim()).map(([k, l]) => `${l}: ${s[k]}`).join(' | ') : '');
const ordersText = (o?: DayOrders) => {
  if (!o) return '';
  const m = (o.meds || []).filter(x => x.drug.trim()).map(x => `${x.drug} ${x.dose} ${x.route} ${x.freq}${x.dilution ? ` (dilución: ${x.dilution}${x.rate ? ', ' + x.rate : ''})` : ''}`.replace(/\s+/g, ' ').trim()).join('; ');
  const h = (o.hydration || []).filter(x => x.solution.trim()).map(x => `${x.solution} ${x.volume} ${x.rate}`.replace(/\s+/g, ' ').trim()).join('; ');
  const g = (o.general || []).filter(Boolean).join('; ');
  return [m && `Medicación: ${m}`, h && `Hidratación: ${h}`, g && `Medidas generales: ${g}`].filter(Boolean).join(' || ');
};

/** TODA la internación: ingreso, evoluciones día por día (signos, examen, laboratorio, imágenes), indicaciones, diagnósticos y antecedentes. */
export function buildAdmissionDossier(patient: Patient, a: Admission): string {
  let t = '';
  t += `== INTERNACIÓN: ingreso ${a.date} ${a.time || ''} ==\n`;
  t += line('Motivo de internación', a.reason);
  t += line('Diagnósticos de ingreso', (a.diagnoses || []).join('; '));
  t += `\n== ALERGIAS ==\n${patient.allergies?.trim() || 'No refiere / no registradas'}\n`;
  const en = a.entry;
  t += `\n== ANTECEDENTES ==\n${antecedentsText(patient.structuredAntecedents || [], en?.pathOther || patient.antecedents)}\n`;
  if (en) {
    t += '\n== HISTORIA CLÍNICA DE INGRESO (día 0) ==\n';
    t += line('Estado al ingreso', en.state);
    t += line('Motivo', en.motive);
    t += line('Enfermedad actual', en.hpi);
    t += line('Antecedentes de la enfermedad actual', en.antecedents);
    const v = en.vitals;
    t += line('Signos vitales', [v.pa && `PA ${v.pa}`, v.pulse && `FC ${v.pulse}`, v.fr && `FR ${v.fr}`, v.temp && `Temp ${v.temp}`, v.so2 && `SatO2 ${v.so2}`, v.hgt && `HGT ${v.hgt}`, v.weight && `Peso ${v.weight} kg`].filter(Boolean).join(' | '));
    t += line('Estado general / cabeza y cuello', en.exam);
    t += line('Examen por aparatos', sysText(en.systems));
    t += line('Diagnósticos', (en.diagnoses || []).join('; '));
    t += line('Laboratorio', en.labs);
    t += line('Imágenes', en.imaging);
    t += line('Interconsultas', en.consults);
    t += line('Estudios solicitados', en.pendingStudies);
    t += line('Plan', en.plan);
  }
  if (a.entryOrders) t += line('Indicaciones del día de ingreso', ordersText(a.entryOrders));
  const evs = [...(a.evolutions || [])].sort((x, y) => (ddi(a.date, x.date) ?? 0) - (ddi(a.date, y.date) ?? 0));
  evs.forEach(e => {
    t += `\n== EVOLUCIÓN ${e.date} ${e.time || ''} (día de internación ${ddi(a.date, e.date) ?? '?'}) ==\n`;
    t += line('Días de enfermedad', e.dde);
    t += line('Diagnósticos de sala (de más a menos grave)', (e.diagnoses || []).join('; '));
    const v = e.vitals;
    t += line('Signos vitales', [v.pa && `PA ${v.pa}`, v.pulse && `FC ${v.pulse}`, v.fr && `FR ${v.fr}`, v.so2 && `SatO2 ${v.so2}`, v.o2req && `O2 ${v.o2req}`, v.temp && `Temp ${v.temp}`, v.hgt && `HGT ${v.hgt}`, v.diuresis && `Diuresis ${v.diuresis}`, v.catarsis && `Catarsis ${v.catarsis}`].filter(Boolean).join(' | '));
    t += line('Examen por aparatos', sysText(e.systems));
    t += line('Evolución', e.evolution);
    t += line('Laboratorio', e.labs);
    t += line('Imágenes', e.imaging);
    t += line('Corticoides', e.corticoids);
    t += line('Antibióticos', e.antibiotics);
    t += line('Inmunizaciones', e.immunization);
    t += line('Plan', e.plan);
    t += line('Indicaciones del día', ordersText(e.orders));
  });
  return t;
}
