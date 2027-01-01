import type { OccupationalEvaluation } from './occupational';
import type { Admission, PreopEvaluation, UrgencyRecord } from './hospital';
import type { Baseline, EncounterData } from '../data/baseline';

export interface VitalSigns {
  bp_systolic: string;
  bp_diastolic: string;
  pulse: string;
  respRate?: string;
  temp: string;
  height: string;
  weight: string;
  satO2?: string;
  glycemia?: string;
  abdCircumference?: string;
}

export interface StructuredAntecedent {
  code: string;
  name: string;
  time: string;
  treatment: boolean;
  medication?: string;
  dxDate?: string; // dd/mm/aaaa: fecha en que se hizo el diagnóstico (se completa solo al guardar la consulta)
  adherence?: '' | 'Regular' | 'Irregular'; // ¿cumple regularmente el tratamiento?
  chronic?: boolean; // el médico lo marcó como crónico (true) o agudo (false); sin marcar = según el código CIE-10
  status?: import('../data/problemStatus').ProblemStatus; // estado; sin dato = se deduce (registros viejos)
  auto?: boolean;       // el estado lo puso el programa: se recalcula con las hojas hasta que el médico lo confirme
  statusAt?: string;    // cuándo lo decidió el médico
  resolvedDate?: string; // dd/mm/aaaa
  sources?: ProblemSource[]; // hojas donde figura
}

export type SourceKind = 'consulta' | 'ingreso' | 'evolucion' | 'alta' | 'preoperatorio' | 'laboral';
/** Hoja de la ficha donde figura un problema. */
export interface ProblemSource {
  kind: SourceKind;
  id: string;      // consulta, internación o evaluación
  date: string;    // dd/mm/aaaa
  resolved?: boolean; // esa hoja lo da por resuelto
  gone?: boolean;  // la hoja se borró o ya no lo menciona (se guarda para que el médico decida)
}

export interface Medication {
  drug: string;
  conc: string;
  presentation: string;
  qty: number | string; // cantidad vieja (unidades); desde 12/2026 se usa boxes
  boxes?: string;        // cajas a vender en farmacia
  dose: string;
  freq: string;
  duration: string;
  forDx?: string[]; // diagnósticos que trata (clave dxKey); no sale en la receta impresa
}

export interface StudyRequest {
  id: number;
  type: string;
  content: string;
}

export interface ProcedureCost {
  name: string;
  cost: number;
}

export interface ClinicalDiagnosis {
  code: string;
  name: string;
  chronic?: boolean; // crónico o antecedente importante (queda fijo); sin marcar = según el código
}

export interface ConsultationRecord {
  id: number | string;
  date: string; // dd/mm/aaaa
  motive: string;
  hpi: string;
  physicalExam: string;
  vitals: VitalSigns;
  diagnoses: ClinicalDiagnosis[];
  medications: Medication[];
  studyRequests: StudyRequest[];
  studyResults?: StudyRequest[]; // resultados de estudios cargados en esta consulta
  costTotal: number;
  costs?: { consultation: number; procedures: number };
  goals: string;
  activeAntecedents?: StructuredAntecedent[];
  procedures?: ProcedureCost[];
  nextVisit?: string; // aaaa-mm-dd
  editedAt?: string;
  placeId?: string;        // lugar donde se atendió ('personal' o id del membrete)
  visitType?: 'consulta' | 'control';
  modality?: 'presencial' | 'domicilio' | 'telematica';
  coverageId?: string;     // particular, social, seguro…
  coverageName?: string;
  paysLater?: boolean;     // lo paga el seguro después (planilla de control)
  paidAt?: string;         // aaaa-mm-dd: cuándo pagó el seguro
  research?: EncounterData; // datos para estadística (días de evolución, escalas, laboratorio numérico)
  specialty?: import('../config/specialties').SpecialtyId; // en qué especialidad se atendió (para sus frecuentes)
}

/** Foto o archivo adjunto (el archivo en sí se guarda aparte: en el equipo y en el Drive del médico). */
export interface Attachment {
  id: string;
  name: string;          // nombre del archivo
  type: string;          // image/jpeg, application/pdf…
  size: number;          // bytes (ya comprimido)
  kind: 'foto' | 'estudio' | 'documento' | 'otro';
  note?: string;         // descripción breve: "Rx tórax", "lesión pierna izquierda"…
  date: string;          // dd/mm/aaaa
  thumb?: string;        // miniatura chica (data URL) para ver la lista sin bajar el archivo
  admissionId?: string | number;
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

export interface Patient {
  id: string; // C.I. o identificador único
  fullName: string;
  gender: 'M' | 'F' | 'O';
  birthDate?: string; // aaaa-mm-dd
  age: number | string;
  phone: string;
  origin: string;
  allergies: string;
  antecedents: string;
  structuredAntecedents: StructuredAntecedent[];
  history: ConsultationRecord[];
  occupationalHistory?: OccupationalEvaluation[];
  admissions?: Admission[];
  preopEvaluations?: PreopEvaluation[];
  urgencies?: UrgencyRecord[];
  bloodGroup?: string;
  baseline?: Baseline; // ficha basal para estadística (compartida entre consulta, internación y prequirúrgico)
  attachments?: Attachment[]; // fotos y estudios adjuntos (solo los datos; el archivo va aparte)
  aesthetic?: import('./aesthetic').AestheticRecord[]; // fichas de estética (rellenos, toxina…)
  surgeries?: import('./surgery').Surgery[]; // cirugías en las que participó (para cobrar honorarios)
  labResults?: import('../data/labs').LabResult[]; // laboratorios cargados con su fecha de toma
  pendingDone?: string[];  // estudios pedidos que el médico marcó como «ya llegó» (consulta:estudio)
  targets?: import('../data/labs').PatientTargets; // metas propias del paciente (PA, HbA1c, LDL...)
  specForms?: import('../data/specialtyForms').SpecRecord[]; // fichas por especialidad (pediatría, gineco, cirugía, gastro)
  followups?: import('../data/programs').FollowUp[]; // controles por enfermedad (diabetes, EPOC, ICC...)
  homeLog?: import('../data/homePlan').HomeLogEntry[]; // lo que el paciente anotó en su casa (presión, azúcar, remedios tomados…)
  programs?: { on?: string[]; off?: string[] }; // seguimientos agregados o quitados a mano
  antecedentsBackfilled?: boolean; // ya se pasaron los diagnósticos anteriores a la lista de antecedentes
  problemSync?: string[]; // diagnósticos de las hojas que ya se pasaron a antecedentes (para no repetirlos ni traer de vuelta lo que el médico quitó)
  createdAt?: string;
  updatedAt?: string;
  contactedAt?: string; // aaaa-mm-dd: se le escribió para que vuelva ("Pacientes para reactivar")
  source?: string;       // cómo conoció al médico (Instagram, recomendación…)
  packages?: import('./packages').SessionPackage[]; // paquetes de sesiones vendidos
  intakes?: import('../data/intake').IntakeRecord[]; // fichas previas que llenó el paciente
  reviews?: import('../data/booking').PatientReview[]; // opiniones del paciente sobre la consulta
  newborn?: import('../data/newborn').NewbornInfo; // recién nacido cargado sin C.I. propia (pediatría)
  infoEditedAt?: string; // última vez que se cambiaron los datos personales (nombre, teléfono…), para unir con la secretaria
}

export interface Cie10Entry {
  code: string;
  name: string;
  /** Otro nombre para buscar (en portugués: el nombre en español). */
  alt?: string;
}

/** Calcula la edad exacta a partir de aaaa-mm-dd (sin errores de zona horaria). */
export function calculateAgeFromBirthDate(birthDateStr?: string, today: Date = new Date()): number | string {
  if (!birthDateStr) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDateStr);
  if (!m) return '';
  const by = Number(m[1]);
  const bm = Number(m[2]);
  const bd = Number(m[3]);
  let age = today.getFullYear() - by;
  const monthDiff = today.getMonth() + 1 - bm;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < bd)) age--;
  return age >= 0 && age < 130 ? age : '';
}

/** Edad en años como número (o null si no se sabe). */
export function patientAgeYears(p: { birthDate?: string; age?: number | string }): number | null {
  const n = parseInt(patientAgeLabel(p), 10);
  return Number.isFinite(n) ? n : null;
}

/** Edad para mostrar: calculada si hay fecha de nacimiento, si no la cargada a mano, si no vacío. */
export function patientAgeLabel(p: { birthDate?: string; age?: number | string }): string {
  const calc = calculateAgeFromBirthDate(p.birthDate);
  if (calc !== '') return String(calc);
  if (p.age !== undefined && p.age !== null && String(p.age).trim() !== '') return String(p.age);
  return '';
}
