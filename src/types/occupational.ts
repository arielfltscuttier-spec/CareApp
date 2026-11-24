export type ExamType = 'Ingreso / Preempleo' | 'Periódico Anual' | 'Reubicación de Puesto' | 'Egreso / Retiro' | 'Retorno post-incapacidad';

export type AptitudeStatus = 'APTO' | 'APTO CON RESTRICCIONES' | 'NO APTO';

export interface OccupationalRiskFactors {
  fisicos: boolean;        // Ruido, vibraciones, calor, radiaciones
  quimicos: boolean;       // Polvos, vapores, solventes, humos
  biologicos: boolean;     // Virus, bacterias, fluidos
  ergonomicos: boolean;    // Cargas pesadas, movimientos repetitivos, bipedestación prolongada
  psicosociales: boolean;  // Turnos rotativos, alta carga mental, nocturnidad
  observacionesRiesgo?: string;
}

export interface OccupationalAntecedents {
  basePathologies: string[];
  regularMedication: string;
  surgicalTrauma: string;
  declaredWorkAccidents: string;
  declaredOccupationalDiseases: string;
}

export interface OccupationalPhysicalExam {
  normalityDefault: boolean; // true si se usó "Cargar todo normal"
  cabezaCuello: string;
  agudezaVisualOD: string;   // Ej: 20/20
  agudezaVisualOI: string;   // Ej: 20/20
  conLentes: boolean;
  audicionOtoscopia: string;
  cardiovascular: string;
  respiratorio: string;
  abdomenParedes: string;
  columnaOsteomuscular: string;
  extremidadesVarices: string;
  sistemaNervioso: string;
  pielFaneras: string;
  hallazgosPatologicos?: string;
}

export interface OccupationalStudies {
  hemograma: string;
  perfilLipidico: string;
  orinaSimple: string;
  ecgResultado: string;
  evaluacionVisual: string;
  audiometria: string;
  espirometria: string;
  estudiosExtrasAportados: string;
  otrosEstudios?: string;
}

export interface CompanyPreset {
  id: string;
  name: string;
  ruc: string;
  workShift: string;
  commonPositions?: string[];
  riskFactors?: OccupationalRiskFactors;
}

export interface OccupationalEvaluation {
  id: string | number;
  patientId: string;       // Cédula del trabajador
  date: string;            // dd/mm/aaaa — fecha del examen (no cambia al re-guardar)
  status?: 'draft' | 'completed';
  lastEditedAt?: string;
  companyName: string;
  companyRuc: string;
  jobPosition: string;
  seniority: string;
  workShift: string;
  examType: ExamType;
  riskFactors: OccupationalRiskFactors;
  antecedents: OccupationalAntecedents;
  vitals: {
    bp_systolic: string;
    bp_diastolic: string;
    pulse: string;
    weight: string;
    height: string;
    bmi: string;
  };
  physicalExam: OccupationalPhysicalExam;
  studies: OccupationalStudies;
  aptitude: AptitudeStatus | ''; // '' mientras es borrador sin dictamen
  restrictionsDetail?: string;
  employerRecommendations: string;
  workerRecommendations: string;
  evaluatorDoctor: {
    name: string;
    specialty: string;
    licenseNumber: string;
  };
  workerNotificationSigned: boolean;
  createdAt: string;
}
