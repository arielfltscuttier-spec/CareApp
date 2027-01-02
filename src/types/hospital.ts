import type { Medication, StudyRequest } from './clinical';
import type { AdmissionOutcomes, EncounterData } from '../data/baseline';

/** Una fila Sí/No con observación (antecedentes prequirúrgicos). */
export interface YesNoRow {
  yes: boolean | null; // null = sin responder
  obs: string;
}
/** Una fila Normal/Anormal con observación (examen físico y auxiliares). */
export interface NormalRow {
  abnormal: boolean | null; // null = sin responder; false = normal; true = anormal
  obs: string;
}

export const PREOP_HISTORY_KEYS = [
  ['diabetes', 'Diabetes'],
  ['hta', 'HTA'],
  ['asma', 'Asma'],
  ['alergia', 'Alergia a medicamentos'],
  ['fuma', 'Fuma'],
  ['alcohol', 'Bebe bebidas alcohólicas'],
  ['quirurgicos', 'Antecedentes quirúrgicos'],
  ['acv', 'ACV – evento'],
  ['cardiopatia', 'Cardiopatía isquémica'],
  ['otras', 'Otras'],
] as const;

export const PREOP_EXAM_KEYS = [
  ['snc', 'Sistema Nervioso Central'],
  ['cardio', 'Ap. Cardiovascular'],
  ['resp', 'Ap. Respiratorio'],
  ['abdomen', 'Abdomen'],
  ['otros', 'Otros'],
] as const;

export const PREOP_LAB_KEYS = [
  ['hemograma', 'Hemograma'],
  ['coagulograma', 'Coagulograma'],
  ['quimica', 'Química Sanguínea'],
  ['ecg', 'ECG'],
  ['rx', 'Rx de Tórax'],
  ['eco', 'Ecografía'],
  ['otros', 'Otros'],
] as const;

/** Signos vitales de la evaluación pre-quirúrgica (se completan solos desde la consulta o la internación). */
export interface PreopVitals { pa?: string; pulse?: string; fr?: string; temp?: string; sat?: string; glu?: string; weight?: string; height?: string; bmi?: string }

/** Cuándo y dónde se tomó un signo vital de la evaluación. */
export interface VitalOrigin {
  date: string; // dd/mm/aaaa
  from: 'consulta' | 'ingreso' | 'evolucion' | 'casa' | 'laboral' | 'mano';
  copiedFrom?: string; // la evolución repite sin cambios los signos de ese día: conviene confirmar que se midieron
}

/** Respuestas para STOP-Bang y Caprini. Sin respuesta = falta preguntar. */
export interface RiskAnswers {
  snore?: boolean; tired?: boolean; observed?: boolean; neck?: boolean;
  familyVte?: boolean; hormones?: boolean; fracture?: boolean; iccMonth?: boolean;
  stroke?: '<1' | '1-3' | '>3'; // meses desde el último ACV o AIT
}

export interface PreopEvaluation {
  id: number | string;
  date: string; // dd/mm/aaaa
  bloodGroup: string;
  diagnosis: string;
  procedure: string; // cirugía propuesta (opcional)
  history: Record<string, YesNoRow>;
  historyOtherLabel: string;
  exam: Record<string, NormalRow>;
  examOtherLabel: string;
  labs: Record<string, NormalRow>;
  ecoLabel: string; // "Ecografía ........"
  labsOtherLabel: string;
  asa: '' | 'I' | 'II' | 'III' | 'IV' | 'V';
  rcri: '' | 'I' | 'II' | 'III' | 'IV';
  surgicalRisk: '' | 'Alto' | 'Intermedio' | 'Bajo';
  recommendations: string;
  mets?: '' | '≥ 4 METs' | '< 4 METs' | 'No evaluable'; // capacidad funcional (subir 2 pisos)
  stopBang?: string;   // apnea del sueño (0–8)
  caprini?: string;    // riesgo de trombosis (puntos)
  bleedRisk?: '' | 'Bajo' | 'Alto'; // riesgo de sangrado del procedimiento
  meds?: string[];     // remedios a revisar antes de operar (no es la medicación habitual: no pasa a la ficha)
  medsOrigin?: Record<string, string>; // de dónde salió cada uno
  medsAsk?: string[];  // recetas anteriores: preguntar si los sigue tomando
  vitals?: PreopVitals;          // signos vitales
  vitalsOrigin?: Partial<Record<keyof PreopVitals, VitalOrigin>>; // fecha y lugar de cada uno (las evaluaciones viejas no lo traen)
  asaE?: boolean;      // cirugía de urgencia: agrega la letra E al ASA
  stopBangRisk?: 'bajo' | 'intermedio' | 'alto' | ''; // nivel que corresponde al puntaje escrito
  riskAnswers?: RiskAnswers; // preguntas que la ficha no contesta
  highRiskSurgery?: boolean;     // cirugía de alto riesgo (para el índice de Lee)
  origin?: 'consulta' | 'internacion' | 'ficha'; // desde qué pantalla se hizo
  admissionId?: number | string; // internación en la que se hizo
  consultId?: number | string | null;   // consulta en la que se hizo
  placeId?: string;                     // lugar donde se hizo ('personal' o id del membrete)
  createdAt: string;
  editedAt?: string;
}

export interface EvolutionVitals {
  pa: string; pulse: string; fr: string; so2: string; o2req: string; temp: string; hgt: string; diuresis: string; catarsis: string;
}
export interface EvolutionSystems {
  respiratorio: string; cardiovascular: string; abdomen: string; genitourinario: string; osteoarticular: string; piel: string; nervioso: string;
}
export const EVOLUTION_SYSTEM_KEYS = [
  ['respiratorio', 'Aparato respiratorio'],
  ['cardiovascular', 'Aparato cardiovascular'],
  ['abdomen', 'Abdomen'],
  ['genitourinario', 'Genitourinario'],
  ['osteoarticular', 'Osteoartromuscular'],
  ['piel', 'Piel y faneras'],
  ['nervioso', 'Sistema nervioso'],
] as const;

/** Indicaciones médicas del día (modelo del sanatorio): medicación, hidratación y medidas generales. */
export interface OrderMed { id: number | string; drug: string; dose: string; route: string; freq: string; note: string; dilution?: string; rate?: string } // dilution/rate: medicación especial en infusión
export interface OrderHydration { id: number | string; solution: string; volume: string; rate: string; note: string }
export interface DayOrders {
  meds: OrderMed[];
  hydration: OrderHydration[];
  general: string[]; // dieta, reposo, controles, etc.
}
export const emptyOrders = (): DayOrders => ({ meds: [], hydration: [], general: [] });

/** Antecedente patológico previo: enfermedad, tratamiento que recibe o recibió y desde cuándo. */
export interface PastHistoryRow { id: number | string; condition: string; treatment: string; since: string; code?: string; dxDate?: string; adherence?: '' | 'Regular' | 'Irregular' }

/** Historia clínica de ingreso (día 0). Incluye lo que antes era la ficha de urgencias. */
export interface AdmissionEntry {
  motive: string;
  hpi: string; // enfermedad actual
  antecedents: string; // antecedentes de la enfermedad actual
  pathHistory: PastHistoryRow[]; // antecedentes patológicos previos
  pathOther: string; // otros antecedentes (alergias, quirúrgicos, hábitos, etc.)
  state: '' | 'Regular' | 'Moderado' | 'Grave';
  vitals: { pa: string; pulse: string; fr: string; temp: string; so2: string; hgt: string; weight: string };
  exam: string; // estado general e inspección
  systems: EvolutionSystems; // examen físico por aparatos y sistemas
  diagnoses: string[];
  labs: string;
  imaging: string;
  consults: string; // interconsultas
  pendingStudies: string; // estudios solicitados en el ingreso
  plan: string;
  research?: EncounterData; // datos para estadística del ingreso
}
export const emptyEntry = (): AdmissionEntry => ({
  motive: '', hpi: '', antecedents: '', pathHistory: [], pathOther: '', state: '',
  vitals: { pa: '', pulse: '', fr: '', temp: '', so2: '', hgt: '', weight: '' },
  exam: '', systems: { respiratorio: '', cardiovascular: '', abdomen: '', genitourinario: '', osteoarticular: '', piel: '', nervioso: '' },
  diagnoses: [], labs: '', imaging: '', consults: '', pendingStudies: '', plan: '',
});

/** Evolución médica diaria (modelo de evolución del médico). */
export interface Evolution {
  id: number | string;
  date: string; // dd/mm/aaaa
  time: string;
  dde: string; // días de enfermedad
  immunization: string;
  diagnoses: string[]; // diagnóstico de sala, en orden de gravedad
  corticoids: string;
  antibiotics: string;
  evolution: string;
  vitals: EvolutionVitals;
  systems: EvolutionSystems;
  labs: string;
  imaging: string;
  plan: string;
  orders?: DayOrders; // indicaciones del día
}

export type DischargeCondition = 'Mejoría' | 'Curación' | 'Alta a pedido' | 'Traslado' | 'Fallecimiento' | '';

export interface DischargeInfo {
  date: string; // dd/mm/aaaa
  time: string;
  condition: DischargeCondition;
  diagnoses: string[];
  summary: string; // epicrisis / resumen de evolución
  indications: string; // indicaciones de alta
  restDays: string;
  medications: Medication[];
  studyRequests: StudyRequest[]; // órdenes de estudios y laboratorio al alta
  followUp: string;
  wantsStudies?: boolean; // ¿solicitará estudios o métodos diagnósticos posteriores?
  certificateNote: string; // texto extra para la constancia (ej. "medicación antibiótica IV ambulatoria")
  outcomes?: AdmissionOutcomes; // UTI, respirador, complicaciones (para estadística)
}

/** Pendiente de la internación (estudio a recuperar, interconsulta, control). */
export interface InpatientTask {
  id: number | string; // los leídos de la historia usan «día|texto», igual en todos los equipos
  text: string;
  date: string; // dd/mm/aaaa en que se pidió
  from?: string; // «Ingreso» o «Plan» si salió de la historia
  doneOn?: string; // dd/mm/aaaa en que el médico lo dio por hecho
  deleted?: boolean;
  editedAt?: string;
}

export interface Admission {
  id: number | string;
  date: string; // fecha de ingreso dd/mm/aaaa
  time: string;
  sanatorium: string; // nombre del sanatorio / servicio
  placeId?: string; // membrete de ese lugar ('personal' o id del membrete); sin dato = el médico lo elige al imprimir
  room: string;
  insurance: string;
  registry: string; // N° de registro / historia
  familyContact: string;
  reason: string;
  diagnoses: string[]; // diagnósticos de ingreso
  evolutions: Evolution[];
  entry?: AdmissionEntry; // historia clínica de ingreso (día 1)
  entryOrders?: DayOrders; // indicaciones del día de ingreso
  tasks?: InpatientTask[]; // pendientes agregados o ya marcados (ver utils/inpatientBoard)
  status: 'active' | 'discharged';
  discharge?: DischargeInfo;
  fee?: number; // honorario de la internación (si no se carga: días × precio por día del seguro)
  paidAt?: string; // aaaa-mm-dd en que se cobró la internación
  createdAt: string;
  editedAt?: string;
}

export interface UrgencyRecord {
  id: number | string;
  date: string;
  time: string;
  insurance: string;
  motive: string;
  vitals: { pa: string; so2: string; pulse: string; temp: string; hgt: string };
  state: '' | 'Regular' | 'Moderado' | 'Grave';
  anamnesis: string;
  exam: string;
  diagnosis: string;
  plan: string;
  labs: string;
  imaging: string;
  consult: string;
  treatment: string;
  createdAt: string;
  editedAt?: string;
}

/** Textos de examen físico normal para "prellenar" (el médico modifica solo lo patológico). */
export const NORMAL_EXAM_GENERAL = 'Paciente en buen estado general, vigil, colaborador, eupneico en aire ambiente, hidratado, afebril. Cabeza y cuello sin alteraciones, sin adenopatías.';
export const NORMAL_EXAM: Record<keyof EvolutionSystems, string> = {
  respiratorio: 'Tórax simétrico, normoexpansible. Murmullo vesicular conservado en ambos campos pulmonares, sin ruidos agregados.',
  cardiovascular: 'R1 y R2 normofonéticos, rítmicos, sin soplos ni galope. Pulsos periféricos presentes y simétricos. Sin ingurgitación yugular ni edemas.',
  abdomen: 'Plano, blando, depresible, indoloro a la palpación superficial y profunda. Ruidos hidroaéreos presentes. Sin visceromegalias ni signos de irritación peritoneal.',
  genitourinario: 'Diuresis espontánea conservada. Puño percusión lumbar negativa bilateral.',
  osteoarticular: 'Sin deformidades ni limitación funcional. Fuerza y tono muscular conservados.',
  piel: 'Piel y mucosas normocoloreadas e hidratadas, sin lesiones. Llenado capilar menor a 2 segundos.',
  nervioso: 'Lúcido, orientado en tiempo, espacio y persona. Glasgow 15/15. Pares craneales sin alteraciones. Sin foco motor ni signos meníngeos.',
};
