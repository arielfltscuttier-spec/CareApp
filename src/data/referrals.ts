import type { SpecialtyId } from '../config/specialties';

/**
 * Derivación / interconsulta a otra especialidad.
 * Cada destino trae motivos típicos para marcar, los análisis que conviene mandar
 * y qué le pedimos que conteste en la contrarreferencia.
 */
export interface ReferralTarget {
  id: string;
  label: string;
  reasons: string[];
  labs: string[];          // claves de ALL_DEFS (laboratorio y signos)
  answer: string[];        // filas de la contrarreferencia además de las comunes
  from?: SpecialtyId[];    // especialidades del médico que ya cubren este destino (no se ofrece)
}

export const REFERRAL_TARGETS: ReferralTarget[] = [
  { id: 'clinica', label: 'Clínica médica', from: ['clinica', 'general'],
    reasons: ['Control de crónicos (HTA, diabetes, dislipemia)', 'Evaluación antes de operar', 'Varias enfermedades y muchos remedios', 'Síntomas sin diagnóstico claro', 'Alteración de laboratorio'],
    labs: ['hb', 'glu', 'hba1c', 'creat', 'egfr', 'k', 'ldl', 'tsh'], answer: ['Metas (PA, glucosa, colesterol)'] },
  { id: 'cardio', label: 'Cardiología', from: ['cardio'],
    reasons: ['Dolor de pecho', 'Falta de aire o insuficiencia cardíaca', 'Palpitaciones / arritmia / fibrilación auricular', 'Soplo', 'Síncope (desmayo)', 'HTA difícil de controlar', 'Evaluación antes de operar', 'ECG alterado'],
    labs: ['hb', 'creat', 'egfr', 'k', 'ldl', 'hba1c', 'ntprobnp', 'tsh'], answer: ['Estudios hechos (ECG, eco, ergometría, Holter)', 'Riesgo para cirugía (si se pidió)'] },
  { id: 'nefro', label: 'Nefrología',
    reasons: ['Filtración < 30', 'Albuminuria ≥ 300 mg/g o proteinuria ≥ 500', 'Caída rápida de la filtración', 'KFRE 5 años ≥ 3–5 %', 'Hematuria glomerular', 'HTA resistente', 'Potasio alterado', 'Litiasis a repetición', 'Falla renal aguda'],
    labs: ['creat', 'egfr', 'acr', 'upcr', 'prot24', 'k', 'hco3', 'hb', 'hba1c'], answer: ['Metas (PA, potasio, otras)'] },
  { id: 'endocrino', label: 'Endocrinología',
    reasons: ['Diabetes que no llega a la meta', 'Inicio de insulina', 'Tiroides: nódulo, hipo o hipertiroidismo', 'Obesidad', 'Osteoporosis', 'Calcio o PTH alterados', 'Sospecha de problema suprarrenal o hipofisario'],
    labs: ['glu', 'hba1c', 'tsh', 't4l', 'atpo', 'ca', 'pth', 'vitd', 'creat', 'ldl'], answer: ['Metas (HbA1c, peso, otras)'] },
  { id: 'gastro', label: 'Gastroenterología', from: ['gastro'],
    reasons: ['Endoscopía alta', 'Colonoscopía', 'Sangrado digestivo', 'Anemia sin causa clara', 'Pérdida de peso', 'Dificultad para tragar', 'Reflujo que no mejora', 'Hígado: transaminasas altas o hígado graso', 'Diarrea crónica', 'Tamizaje de cáncer de colon'],
    labs: ['hb', 'plt', 'inr', 'got', 'gpt', 'alb', 'b12', 'pcr'], answer: ['Estudios o procedimientos hechos'] },
  { id: 'neumo', label: 'Neumología',
    reasons: ['EPOC', 'Asma que no se controla', 'Tos de más de 8 semanas', 'Nódulo pulmonar', 'Sospecha de apnea del sueño', 'Falta de aire sin causa', 'Evaluación antes de operar'],
    labs: ['hb', 'eos', 'sat', 'pcr'], answer: ['Espirometría / estudios hechos', 'Inhaladores y técnica'] },
  { id: 'neuro', label: 'Neurología',
    reasons: ['Dolor de cabeza con señales de alarma', 'Convulsiones', 'Pérdida de memoria', 'Temblor / Parkinson', 'ACV o AIT', 'Hormigueos o debilidad', 'Mareos que no mejoran'],
    labs: ['glu', 'hba1c', 'b12', 'tsh', 'na'], answer: ['Estudios hechos (imágenes, EEG)'] },
  { id: 'reuma', label: 'Reumatología',
    reasons: ['Artritis (articulaciones hinchadas)', 'Sospecha de lupus u otra autoinmune', 'Gota a repetición', 'Dolor de espalda inflamatorio', 'Osteoporosis', 'VSG o PCR altas sin causa'],
    labs: ['hb', 'wbc', 'plt', 'vsg', 'pcr', 'uric', 'creat', 'got', 'gpt'], answer: ['Estudios hechos (anticuerpos, imágenes)'] },
  { id: 'hemato', label: 'Hematología',
    reasons: ['Anemia sin causa clara', 'Plaquetas bajas o altas', 'Glóbulos blancos alterados', 'Ganglios grandes', 'Trombosis a repetición', 'Sangrados sin causa', 'Anticoagulación difícil'],
    labs: ['hb', 'wbc', 'plt', 'inr', 'b12', 'vsg', 'creat'], answer: ['Estudios hechos'] },
  { id: 'onco', label: 'Oncología',
    reasons: ['Biopsia con cáncer', 'Imagen sospechosa', 'Control después del tratamiento'],
    labs: ['hb', 'wbc', 'plt', 'creat', 'got', 'gpt', 'alb'], answer: ['Estadio y plan de tratamiento'] },
  { id: 'infecto', label: 'Infectología',
    reasons: ['VIH / hepatitis B o C', 'Fiebre prolongada sin causa', 'Infección que no responde', 'Vacunas especiales / viajes', 'Tuberculosis'],
    labs: ['hb', 'wbc', 'pcr', 'got', 'gpt', 'creat'], answer: ['Tratamiento indicado y duración'] },
  { id: 'cirugia', label: 'Cirugía general', from: ['cirugia'],
    reasons: ['Hernia', 'Vesícula (colecistitis / litiasis)', 'Bulto o nódulo para extirpar', 'Dolor abdominal para evaluar', 'Proctología (hemorroides, fisura, fístula)', 'Tiroides para operar'],
    labs: ['hb', 'plt', 'inr', 'glu', 'creat', 'k'], answer: ['¿Se opera? Fecha y técnica prevista', 'Evaluación prequirúrgica pedida'] },
  { id: 'trauma', label: 'Traumatología', from: ['cirugia'],
    reasons: ['Dolor de rodilla / cadera', 'Dolor de hombro', 'Lumbalgia que no mejora', 'Fractura o secuela', 'Osteoporosis con fractura'],
    labs: ['hb', 'vitd', 'ca', 'pcr'], answer: ['¿Se opera? Fecha y técnica prevista', 'Kinesiología / ejercicios'] },
  { id: 'gineco', label: 'Ginecología y obstetricia', from: ['gineco'],
    reasons: ['Embarazo', 'Sangrado anormal', 'PAP o VPH alterado', 'Nódulo de mama', 'Anticoncepción', 'Menopausia', 'Dolor pélvico'],
    labs: ['hb', 'glu', 'tsh'], answer: ['Estudios hechos (eco, PAP, mamografía)'] },
  { id: 'uro', label: 'Urología',
    reasons: ['PSA alto o próstata', 'Sangre en la orina', 'Cálculos renales', 'Pérdida de orina', 'Infecciones urinarias a repetición', 'Disfunción eréctil'],
    labs: ['creat', 'egfr', 'hb'], answer: ['Estudios hechos'] },
  { id: 'dermato', label: 'Dermatología',
    reasons: ['Lunar que cambió', 'Lesión que no cura', 'Psoriasis', 'Dermatitis que no mejora', 'Acné severo', 'Caída del pelo'],
    labs: [], answer: ['Biopsia / tratamiento indicado'] },
  { id: 'oftalmo', label: 'Oftalmología',
    reasons: ['Fondo de ojo por diabetes', 'Fondo de ojo por HTA', 'Pérdida de visión', 'Glaucoma', 'Cataratas', 'Ojo rojo que no mejora'],
    labs: ['hba1c'], answer: ['Hallazgos del fondo de ojo', 'Próximo control oftalmológico'] },
  { id: 'orl', label: 'Otorrinolaringología',
    reasons: ['Pérdida de audición', 'Sinusitis a repetición', 'Ronquidos / apnea', 'Vértigo', 'Ronquera de más de 3 semanas'],
    labs: [], answer: ['Estudios hechos (audiometría, endoscopía)'] },
  { id: 'psiq', label: 'Psiquiatría / psicología',
    reasons: ['Depresión', 'Ansiedad', 'Riesgo de suicidio (derivar el mismo día)', 'Consumo de alcohol o drogas', 'Insomnio que no mejora', 'Trastorno de la conducta alimentaria'],
    labs: ['tsh', 'b12'], answer: ['Tratamiento indicado'] },
  { id: 'nutri', label: 'Nutrición',
    reasons: ['Obesidad', 'Diabetes', 'Enfermedad renal (dieta)', 'Desnutrición', 'Dislipemia', 'Embarazo'],
    labs: ['glu', 'hba1c', 'ldl', 'tg', 'alb', 'creat'], answer: ['Plan de alimentación'] },
  { id: 'pediatria', label: 'Pediatría', from: ['pediatria'],
    reasons: ['Control del niño sano', 'Vacunas atrasadas', 'Retraso del crecimiento o del desarrollo', 'Enfermedad aguda'],
    labs: ['hb'], answer: ['Indicaciones'] },
  { id: 'plastica', label: 'Cirugía plástica', from: ['plastica'],
    reasons: ['Reconstrucción (mama, cicatrices, quemaduras)', 'Procedimiento estético', 'Lesión de piel para extirpar'],
    labs: ['hb', 'plt', 'inr', 'glu'], answer: ['Procedimiento previsto'] },
  { id: 'kine', label: 'Kinesiología / rehabilitación',
    reasons: ['Rehabilitación después de una cirugía', 'Dolor de espalda', 'Secuela de ACV', 'Rehabilitación respiratoria'],
    labs: [], answer: ['Sesiones indicadas'] },
  { id: 'otra', label: 'Otra especialidad', reasons: [], labs: ['hb', 'glu', 'creat'], answer: [] },
];

/** Destinos que tiene sentido ofrecer: todos menos los que el médico ya cubre. */
export function referralTargetsFor(mine: SpecialtyId[]): ReferralTarget[] {
  return REFERRAL_TARGETS.filter(t => !(t.from || []).some(s => mine.includes(s)));
}
