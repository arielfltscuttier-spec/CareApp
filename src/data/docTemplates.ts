import { isStanding } from './problemStatus';
import { PLASTIC_GENERAL_RISKS, PLASTIC_PRE, PLASTIC_SURGERIES, INJECTABLE_GENERAL_RISKS, INJECTABLE_PRE, INJECTABLES, SURGICAL_PROTOCOLS } from './plasticSurgery';
/**
 * Documentos automáticos: plantillas de texto que se completan con los datos de la consulta.
 *
 * Formato del texto:
 *   "# Título"      título del documento
 *   "## Sección"    subtítulo
 *   **negrita**
 *   {{campo}}       dato de la consulta o del formulario
 * Un renglón cuyo campo opcional quedó vacío no se imprime.
 * En las plantillas propias, cualquier {{palabra}} desconocida se vuelve un campo para completar.
 */
import type { ConsultationRecord, Patient } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { genderLabel, isoToDisplay, todayStr } from '../utils/format';
import { isPt, tr, trLines } from '../i18n';
import { formatGs, parseGs } from '../config/practice';

export type DocSpecialty = 'todas' | 'clinica' | 'cirugia' | 'plastica' | 'obstetricia' | 'pediatria' | 'cardio' | 'gastro';

export const DOC_SPECIALTIES: Array<[DocSpecialty, string]> = [
  ['todas', 'Para todos'],
  ['clinica', 'Clínica médica'],
  ['cirugia', 'Cirugía / traumatología'],
  ['plastica', 'Cirugía plástica y estética'],
  ['obstetricia', 'Ginecología y obstetricia'],
  ['pediatria', 'Pediatría'],
  ['cardio', 'Cardiología'],
  ['gastro', 'Gastroenterología'],
];

export interface DocField {
  id: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'check';
  options?: string[];
  /** Valor inicial a partir de los datos de la consulta. */
  initial?: (c: DocContext) => string;
  optional?: boolean;
  placeholder?: string;
}

export interface DocTemplate {
  id: string;
  title: string;
  tag: string; // etiqueta del encabezado
  specialty: DocSpecialty;
  description: string;
  fields: DocField[];
  body: string;
  /** Valores calculados (ej. fecha "hasta" a partir de los días). */
  derive?: (v: Record<string, string>, c: DocContext) => Record<string, string>;
  /** Muestra el recuadro con los datos del paciente. */
  patientBox?: boolean;
  /** Otras especialidades que también lo usan (ej. protocolo quirúrgico para gineco). */
  alsoFor?: DocSpecialty[];
}

/** Plantilla propia del médico (se guarda en la configuración y se sincroniza). */
export interface CustomDocTemplate {
  id: string;
  title: string;
  specialty?: DocSpecialty;
  body: string;
  baseId?: string; // si es copia de una plantilla de la app, usa sus campos
  editedAt?: string;
}

export type DocContext = Record<string, string>;

const NUM = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const NUM_PT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS_PT = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUND_PT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function numberWordsPt(n: number): string {
  if (n < 20) return NUM_PT[n];
  if (n < 100) return TENS_PT[Math.floor(n / 10)] + (n % 10 ? ' e ' + NUM_PT[n % 10] : '');
  if (n === 100) return 'cem';
  return HUND_PT[Math.floor(n / 100)] + (n % 100 ? ' e ' + numberWordsPt(n % 100) : '');
}
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (isPt()) return numberWordsPt(n);
  if (n < 30) return NUM[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' y ' + NUM[n % 10] : '');
  if (n === 100) return 'cien';
  const H = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  return H[Math.floor(n / 100)] + (n % 100 ? ' ' + numberWords(n % 100) : '');
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dmyToDate = (s: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
const dmy = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const longDate = (s: string) => { const d = dmyToDate(s); return d ? `${d.getDate()} de ${(isPt() ? MONTHS_PT : MONTHS)[d.getMonth()]} de ${d.getFullYear()}` : s; };
/** "aaaa-mm-dd" (input date) a "dd/mm/aaaa". */
const fromIso = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? isoToDisplay(s) : s);
const isoOf = (s: string) => { const d = dmyToDate(s); return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''; };
const addDays = (s: string, n: number) => { const d = dmyToDate(fromIso(s)); if (!d) return ''; d.setDate(d.getDate() + n); return dmy(d); };

/** Datos disponibles en todas las plantillas. */
export function buildContext(patient: Patient, c: Partial<ConsultationRecord> | null, profile: DoctorProfile, placeName: string): DocContext {
  const date = c?.date || todayStr();
  const age = patientAgeLabel(patient);
  const dx = (c?.diagnoses || []).filter(d => d.name).map(d => (d.code ? `${d.name} (CIE-10 ${d.code})` : d.name));
  const v = c?.vitals;
  const vit = v ? [v.bp_systolic && `PA ${v.bp_systolic}/${v.bp_diastolic} mmHg`, v.pulse && `FC ${v.pulse} lpm`, v.respRate && `FR ${v.respRate} rpm`, v.temp && `T ${v.temp} °C`, v.satO2 && `SpO2 ${v.satO2}%`, v.weight && `Peso ${v.weight} kg`].filter(Boolean).join(', ') : '';
  const ants = (patient.structuredAntecedents || []).filter(isStanding).map(a => [a.name, a.time && `(${a.time})`, a.treatment && a.medication && `en tratamiento con ${a.medication}`].filter(Boolean).join(' '));
  const meds = (c?.medications || []).filter(m => m.drug).map(m => `${m.drug} ${m.conc || ''}: ${[m.dose, m.freq, m.duration && `por ${m.duration}`].filter(Boolean).join(', ')}`.replace(/\s+:/, ':'));
  const studies = [...(c?.studyResults || []), ...(c?.studyRequests || [])].filter(s => s.content);
  const female = patient.gender === 'F';
  return {
    paciente: patient.fullName,
    ci: patient.id,
    edad: age || '—',
    sexo: genderLabel(patient.gender).toLowerCase(),
    el_la: female ? 'la' : 'el',
    paciente_a: female ? 'la paciente' : 'el paciente',
    al_paciente: female ? 'a la paciente' : 'al paciente',
    evaluado_a: female ? 'evaluada' : 'evaluado',
    fecha: date,
    fecha_larga: longDate(date),
    ciudad: (profile.city || '').split(',')[0].trim(),
    lugar: placeName,
    medico: profile.name,
    especialidad: profile.specialty || '',
    registro: profile.license || '',
    motivo: c?.motive || '',
    enfermedad_actual: c?.hpi || '',
    examen: [vit, c?.physicalExam].filter(Boolean).join('. '),
    diagnostico: dx.join('; '),
    antecedentes: ants.join('; ') || 'Sin antecedentes patológicos de relevancia.',
    alergias: patient.allergies || 'No refiere',
    medicacion: meds.join('\n'),
    estudios: studies.map(s => `${s.type}: ${s.content}`).join('\n'),
    indicaciones: c?.goals || '',
    proximo_control: c?.nextVisit ? isoToDisplay(c.nextVisit) : '',
  };
}


const CONSENT_SIGNER: DocField[] = [
  { id: 'representante', label: 'Firma un representante (opcional)', kind: 'text', optional: true, placeholder: 'Nombre del familiar o tutor' },
  { id: 'rep_ci', label: 'C.I. del representante', kind: 'text', optional: true },
  { id: 'vinculo', label: 'Vínculo con el paciente', kind: 'text', optional: true, placeholder: 'ej.: hijo, madre, tutor legal' },
];
const signer = (v: Record<string, string>, c: DocContext) => v.representante?.trim()
  ? { firmante: v.representante.trim(), firmante_ci: v.rep_ci || '____', en_caracter: `en mi carácter de ${v.vinculo || 'representante'} ${c.el_la === 'la' ? 'de la paciente' : 'del paciente'} ${c.paciente} (C.I. N° ${c.ci}), ` }
  : { firmante: c.paciente, firmante_ci: c.ci, en_caracter: '' };
const CONSENT_COMMON = `He tenido la oportunidad de hacer todas las preguntas que consideré necesarias y fueron respondidas a mi satisfacción. Comprendo que la medicina no es una ciencia exacta y que no se me han garantizado resultados.

Sé que puedo **revocar este consentimiento en cualquier momento**, sin que ello afecte la atención que se me brinde, y que puedo solicitar una segunda opinión.

En consecuencia, **doy mi consentimiento** en forma libre y voluntaria.

{{ciudad}}, {{fecha_larga}}.

[[firmas]]`;

// Cirugía plástica, inyectables y protocolos: datos en plasticSurgery.ts
const bullets = (xs: string[]) => xs.map(x => `• ${x}`).join('\n');
const PLASTIC_OPTIONS = Object.values(PLASTIC_SURGERIES).map(s => s.title);
const plasticKey = (title?: string) => Object.keys(PLASTIC_SURGERIES).find(k => PLASTIC_SURGERIES[k].title === title) || '';
const INJECTABLE_OPTIONS = Object.values(INJECTABLES).map(s => s.title);
const injectableKey = (title?: string) => Object.keys(INJECTABLES).find(k => INJECTABLES[k].title === title) || '';
const PROTOCOL_NONE = 'ninguna (escribo la técnica)';
const protocolLabel = (p: { group: string; t: string }) => `${p.group}: ${p.t}`;

export const CONSENT_TEMPLATES: DocTemplate[] = [
  {
    id: 'consentimiento-internacion', title: 'Consentimiento informado: internación', tag: 'Consentimiento informado', specialty: 'todas', patientBox: true,
    description: 'Motivo, tratamiento previsto, riesgos y alternativas de la internación.',
    fields: [
      { id: 'establecimiento', label: 'Establecimiento', kind: 'text', initial: c => c.lugar },
      { id: 'motivo_int', label: 'Motivo de la internación', kind: 'text', initial: c => c.diagnostico },
      { id: 'plan', label: 'Tratamiento y estudios previstos', kind: 'textarea', placeholder: 'ej.: hidratación y antibióticos endovenosos, laboratorio y radiografía de tórax' },
      { id: 'riesgos', label: 'Riesgos', kind: 'textarea', initial: () => 'Reacciones a medicamentos, flebitis en el sitio de la vía venosa, infecciones adquiridas en el hospital, caídas y empeoramiento de la enfermedad a pesar del tratamiento.' },
      { id: 'alternativas', label: 'Alternativas y riesgo de no internarse', kind: 'textarea', initial: () => 'Tratamiento ambulatorio con controles frecuentes, con mayor riesgo de complicaciones y de demora en detectar un empeoramiento.' },
      ...CONSENT_SIGNER,
    ],
    derive: signer,
    body: `# CONSENTIMIENTO INFORMADO PARA INTERNACIÓN

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara y comprensible la necesidad de internación en **{{establecimiento}}** por **{{motivo_int}}**.

## Tratamiento y estudios previstos
{{plan}}

## Riesgos que me fueron explicados
{{riesgos}}

## Alternativas y riesgo de no internarse
{{alternativas}}

Autorizo al equipo de salud a realizar los estudios, tratamientos y controles que sean necesarios durante la internación, y a tomar las medidas urgentes que surjan para preservar mi vida o mi salud.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-procedimiento', title: 'Consentimiento informado: procedimiento', tag: 'Consentimiento informado', specialty: 'todas', patientBox: true,
    description: 'Procedimiento o cirugía: en qué consiste, beneficios, riesgos, anestesia y alternativas.',
    fields: [
      { id: 'procedimiento', label: 'Procedimiento o cirugía', kind: 'text', placeholder: 'ej.: colecistectomía videolaparoscópica, endoscopía, punción lumbar' },
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'descripcion', label: 'En qué consiste', kind: 'textarea' },
      { id: 'beneficios', label: 'Beneficios esperados', kind: 'textarea' },
      { id: 'anestesia', label: 'Anestesia', kind: 'select', options: ['sin anestesia', 'local', 'sedación', 'regional', 'general'] },
      { id: 'riesgos_frecuentes', label: 'Riesgos frecuentes', kind: 'textarea', initial: () => 'Dolor, sangrado leve, hematoma, infección de la herida o del sitio de punción.' },
      { id: 'riesgos_graves', label: 'Riesgos poco frecuentes pero graves', kind: 'textarea', initial: () => 'Sangrado importante que requiera transfusión, lesión de órganos vecinos, reacciones alérgicas graves, complicaciones de la anestesia, necesidad de otra intervención y, excepcionalmente, la muerte.' },
      { id: 'riesgos_personales', label: 'Riesgos propios del paciente (opcional)', kind: 'textarea', optional: true, initial: c => c.antecedentes.startsWith('Sin antecedentes') ? '' : `Por sus antecedentes (${c.antecedentes}) el riesgo puede ser mayor.` },
      { id: 'alternativas', label: 'Alternativas', kind: 'textarea', optional: true },
      { id: 'no_realizar', label: 'Consecuencias de no realizarlo', kind: 'textarea', optional: true },
      { id: 'muestras', label: 'Autoriza enviar muestras a anatomía patológica', kind: 'check', initial: () => 'si' },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => ({ ...signer(v, c), muestras_texto: v.muestras === 'si' ? 'Autorizo el envío de tejidos o muestras para su estudio y su posterior descarte según las normas vigentes.' : '' }),
    body: `# CONSENTIMIENTO INFORMADO PARA PROCEDIMIENTO

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara y comprensible que, por el diagnóstico de **{{diagnostico}}**, se me propone realizar: **{{procedimiento}}**, con anestesia {{anestesia}}.

## En qué consiste
{{descripcion}}

## Beneficios esperados
{{beneficios}}

## Riesgos frecuentes
{{riesgos_frecuentes}}

## Riesgos poco frecuentes pero graves
{{riesgos_graves}}

## Riesgos propios del paciente
{{riesgos_personales}}

## Alternativas
{{alternativas}}

## Consecuencias de no realizarlo
{{no_realizar}}

Autorizo que, si durante el procedimiento surge una situación imprevista, se realicen las acciones necesarias para resolverla. {{muestras_texto}}

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-tratamiento', title: 'Consentimiento informado: tratamiento', tag: 'Consentimiento informado', specialty: 'todas', patientBox: true,
    description: 'Tratamiento con medicamentos de riesgo (ej.: anticoagulantes, quimioterapia, inmunosupresores, fuera de indicación).',
    fields: [
      { id: 'tratamiento', label: 'Tratamiento', kind: 'textarea', initial: c => c.medicacion },
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'objetivo', label: 'Objetivo del tratamiento', kind: 'textarea' },
      { id: 'duracion', label: 'Duración estimada', kind: 'text', optional: true },
      { id: 'efectos', label: 'Efectos adversos posibles', kind: 'textarea' },
      { id: 'controles', label: 'Controles necesarios', kind: 'textarea', optional: true, placeholder: 'ej.: laboratorio mensual, control de presión' },
      { id: 'alternativas', label: 'Alternativas', kind: 'textarea', optional: true },
      ...CONSENT_SIGNER,
    ],
    derive: signer,
    body: `# CONSENTIMIENTO INFORMADO PARA TRATAMIENTO

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara y comprensible que, por el diagnóstico de **{{diagnostico}}**, se me indica el siguiente tratamiento:

{{tratamiento}}

## Objetivo
{{objetivo}}

**Duración estimada:** {{duracion}}

## Efectos adversos posibles
{{efectos}}

## Controles necesarios
{{controles}}

## Alternativas
{{alternativas}}

Me comprometo a cumplir las indicaciones y los controles, y a consultar ante cualquier efecto no deseado.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-endoscopia', title: 'Consentimiento informado: endoscopía digestiva', tag: 'Consentimiento informado', specialty: 'gastro', patientBox: true,
    description: 'VEDA, colonoscopia, polipectomía, hemostasia o ligadura de várices y CPRE, con sus riesgos propios.',
    fields: [
      { id: 'estudio', label: 'Estudio', kind: 'select', options: ['videoendoscopía digestiva alta (VEDA)', 'videocolonoscopia', 'rectosigmoidoscopia', 'polipectomía / mucosectomía endoscópica', 'hemostasia o ligadura de várices', 'colangiopancreatografía retrógrada endoscópica (CPRE)'] },
      { id: 'diagnostico', label: 'Motivo', kind: 'text', initial: c => c.diagnostico },
      { id: 'sedacion', label: 'Sedación', kind: 'select', options: ['sedación consciente', 'sedación profunda con anestesiólogo', 'sin sedación (anestesia local en la garganta)'] },
      { id: 'riesgos_personales', label: 'Riesgos propios del paciente (opcional)', kind: 'textarea', optional: true, initial: c => c.antecedentes.startsWith('Sin antecedentes') ? '' : `Por sus antecedentes (${c.antecedentes}) el riesgo puede ser mayor.` },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => {
      const s = v.estudio || '';
      const especifico = /CPRE/.test(s)
        ? 'Pancreatitis aguda (la complicación más frecuente de la CPRE), colangitis o infección de la vía biliar, sangrado o perforación por la esfinterotomía, y exposición a rayos X.'
        : /colono|recto|polipect/.test(s)
          ? 'Sangrado (sobre todo tras extirpar pólipos, que puede aparecer hasta 2 semanas después), perforación del colon, dolor e hinchazón por el aire. **Ninguna colonoscopia ve el 100 % del colon:** algunas lesiones pequeñas o planas pueden no verse, más aún si la limpieza no fue buena; en ese caso puede ser necesario repetir el estudio.'
          : /várices|hemostasia/.test(s)
            ? 'Úlceras por las bandas con dolor al tragar, nuevo sangrado, estrechez del esófago y perforación.'
            : 'Dolor de garganta, sangrado tras las biopsias, perforación del esófago, estómago o duodeno (poco frecuente) y aspiración de contenido al pulmón.';
      return { ...signer(v, c), especifico };
    },
    body: `# CONSENTIMIENTO INFORMADO PARA ENDOSCOPÍA DIGESTIVA

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara que, por **{{diagnostico}}**, se me propone realizar: **{{estudio}}**, con {{sedacion}}.

## En qué consiste
Se introduce un tubo flexible con una cámara por la boca o por el ano para ver el interior del tubo digestivo. Durante el estudio se pueden tomar biopsias, extirpar pólipos o detener un sangrado.

## Riesgos generales
Reacciones a la sedación (baja de la presión o de la respiración, aspiración al pulmón), reacciones alérgicas y falla técnica que obligue a repetir el estudio.

## Riesgos propios de este estudio
{{especifico}}

## Riesgos propios del paciente
{{riesgos_personales}}

Estas complicaciones son poco frecuentes, pero pueden requerir internación, transfusión, otra endoscopía o una cirugía de urgencia.

## Alternativas
Estudios radiológicos con contraste, colonografía por tomografía o cápsula endoscópica, según el caso. Ninguna de ellas permite tomar biopsias ni extirpar pólipos en el mismo acto.

Declaro haber informado mis alergias, enfermedades y **los remedios que tomo, en especial anticoagulantes, antiagregantes, semaglutida u otros análogos de GLP-1**, y haber cumplido el ayuno y la preparación indicados. Autorizo la toma de biopsias o la extirpación de pólipos si se encuentran lesiones durante el estudio, y su envío a anatomía patológica.

No debo manejar ni firmar documentos importantes hasta el día siguiente si recibí sedación, y debo volver acompañado/a.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-cirugia-general', title: 'Consentimiento informado: cirugía general', tag: 'Consentimiento informado', specialty: 'cirugia', patientBox: true,
    description: 'Colecistectomía, hernias y eventraciones, apendicectomía, proctología, colon y partes blandas, con conversión a cirugía abierta.',
    fields: [
      { id: 'cirugia', label: 'Cirugía', kind: 'select', options: ['colecistectomía laparoscópica', 'hernioplastia / eventroplastia', 'apendicectomía', 'cirugía proctológica (hemorroides, fístula, fisura)', 'cirugía de colon o intestino delgado', 'resección de tumor o quiste de partes blandas', 'otra'] },
      { id: 'otra', label: 'Si es otra, cuál', kind: 'text', optional: true },
      { id: 'abordaje', label: 'Abordaje', kind: 'select', options: ['laparoscópico', 'abierto (convencional)', 'no corresponde'] },
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'lado', label: 'Lado', kind: 'select', options: ['no corresponde', 'derecho', 'izquierdo', 'bilateral'] },
      { id: 'riesgos_personales', label: 'Riesgos propios del paciente (opcional)', kind: 'textarea', optional: true, initial: c => c.antecedentes.startsWith('Sin antecedentes') ? '' : `Por sus antecedentes (${c.antecedentes}) el riesgo puede ser mayor.` },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => {
      const s = v.cirugia || '';
      const especifico = /colecist/.test(s) ? 'Lesión de la vía biliar principal (poco frecuente pero grave, puede requerir otra cirugía), fuga de bilis, sangrado del lecho del hígado, cálculos que quedan en el colédoco y lesión de otros órganos.'
        : /hernio/.test(s) ? 'Seroma o hematoma, infección de la herida o de la malla (que a veces obliga a retirarla), dolor crónico en la ingle, lesión del cordón espermático o del testículo en hernias inguinales, y que la hernia vuelva a salir.'
        : /apendic/.test(s) ? 'Infección de la herida, absceso dentro del abdomen, falla del cierre del muñón apendicular, íleo (el intestino tarda en moverse) y fístula.'
        : /procto/.test(s) ? 'Dolor posoperatorio, sangrado, retención de orina, infección, estrechez del ano y alteración transitoria o, rara vez, permanente de la continencia (control de gases o materia fecal). Las fístulas pueden volver a aparecer.'
        : /colon/.test(s) ? 'Falla de la unión del intestino (fuga) con peritonitis, necesidad de una ostomía (bolsa) temporal o definitiva, íleo, infección y hernia en la herida.'
        : /partes blandas/.test(s) ? 'Infección, hematoma, cicatriz visible o queloide, que el tumor vuelva a aparecer y que el resultado de la biopsia cambie el tratamiento.'
        : 'Los que se detallan a continuación.';
      return { ...signer(v, c), especifico, cirugia_texto: s === 'otra' ? (v.otra || '________') : s, lado_texto: v.lado && v.lado !== 'no corresponde' ? `, del lado **${v.lado.toUpperCase()}** (marcado en la piel antes de la cirugía, conmigo despierto/a)` : '' };
    },
    body: `# CONSENTIMIENTO INFORMADO PARA CIRUGÍA GENERAL

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara que, por **{{diagnostico}}**, se me propone realizar: **{{cirugia_texto}}**, por vía {{abordaje}}{{lado_texto}}.

## Riesgos generales de toda cirugía
Sangrado que puede requerir transfusión, infección de la herida, trombosis venosa o embolia pulmonar, neumonía, reacciones alérgicas a medicamentos, hernia en la cicatriz y los riesgos de la anestesia (que se explican en un consentimiento aparte). Excepcionalmente, la muerte.

## Riesgos propios de esta cirugía
{{especifico}}

## Riesgos propios del paciente
{{riesgos_personales}}

## Alternativas
Se me explicaron las alternativas, incluido el tratamiento sin cirugía o la vigilancia cuando corresponde, y lo que puede pasar si no me opero.

## Conversión a cirugía abierta
Si la cirugía empieza por laparoscopía, autorizo que se pase a cirugía abierta si aparecen dificultades, adherencias, sangrado o hallazgos imprevistos. Esto no es una complicación sino una decisión para mi seguridad.

Autorizo el envío de los tejidos extraídos a anatomía patológica y que, si surge una situación imprevista durante la operación, se haga lo necesario para resolverla.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-gineco', title: 'Consentimiento informado: procedimiento ginecológico', tag: 'Consentimiento informado', specialty: 'obstetricia', patientBox: true,
    description: 'DIU, implante, colposcopia con biopsia, biopsia de endometrio, cono LEEP, biopsia de vulva o pólipo.',
    fields: [
      { id: 'proc', label: 'Procedimiento', kind: 'select', options: ['inserción de DIU de cobre', 'inserción de DIU hormonal', 'extracción de DIU', 'inserción de implante subdérmico', 'extracción de implante subdérmico', 'colposcopia con biopsia de cuello', 'biopsia de endometrio por aspiración', 'escisión con asa (cono LEEP)', 'biopsia de vulva o vagina / polipectomía cervical'] },
      { id: 'diagnostico', label: 'Indicación', kind: 'text', initial: c => c.diagnostico },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => {
      const s = v.proc || '';
      const especifico = /inserción de DIU/.test(s) ? 'Dolor tipo cólico, desmayo durante la colocación, expulsión del DIU (sobre todo en los primeros meses), perforación del útero (alrededor de 1 en 1.000), infección pélvica en las primeras semanas y, si ocurre un embarazo con el DIU, mayor riesgo de embarazo ectópico. ' + (/cobre/.test(s) ? 'El DIU de cobre puede aumentar el sangrado y los cólicos menstruales.' : 'El DIU hormonal suele cambiar el sangrado (manchados irregulares al principio, luego menos sangrado o ausencia de menstruación).')
        : /extracción de DIU/.test(s) ? 'Dolor, sangrado leve y, rara vez, dificultad para retirarlo que requiera otro procedimiento.'
        : /implante/.test(s) ? 'Dolor, hematoma, infección en el brazo, cambios en el patrón de sangrado (irregular, más o menos frecuente) y, rara vez, dificultad para retirarlo por estar profundo, que puede requerir ecografía o cirugía menor.'
        : /colposcopia/.test(s) ? 'Sangrado leve y flujo por unos días, infección y necesidad de repetir la toma si la muestra no alcanza.'
        : /endometrio/.test(s) ? 'Cólicos, sangrado, desmayo, infección y, rara vez, perforación del útero. Puede ser necesario repetirla si la muestra no alcanza.'
        : /LEEP/.test(s) ? 'Sangrado (a veces hasta 2 semanas después), infección, estrechez del cuello del útero y, en embarazos futuros, mayor riesgo de parto prematuro. Puede quedar enfermedad en los bordes y requerir controles o un nuevo tratamiento.'
        : 'Sangrado leve, dolor, infección y necesidad de repetir la toma si la muestra no alcanza.';
      return { ...signer(v, c), especifico };
    },
    body: `# CONSENTIMIENTO INFORMADO PARA PROCEDIMIENTO GINECOLÓGICO

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara que, por **{{diagnostico}}**, se me propone: **{{proc}}**.

## Riesgos que me fueron explicados
Dolor pélvico o cólicos transitorios, sangrado leve a moderado y reacción vagal (mareo, sudoración, desmayo). Además, en este procedimiento: {{especifico}}

## Alternativas
Se me explicaron las alternativas (vigilancia, otros métodos anticonceptivos o tratamientos con medicamentos) y lo que puede pasar si no lo realizo.

Declaro que, a mi saber, no estoy embarazada (o que se descartó con una prueba), y que informé mis alergias, incluida la alergia al látex, y los remedios que tomo. Autorizo el envío de las muestras a anatomía patológica.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-cirugia-plastica', title: 'Consentimiento informado: cirugía plástica', tag: 'Consentimiento informado', specialty: 'plastica', patientBox: true,
    description: 'Mamas, abdomen, liposucción, lifting, nariz, párpados, orejas, glúteos, brazos, injertos y colgajos: qué es, cómo se hace, riesgos, cuidados, fotos.',
    fields: [
      { id: 'proc', label: 'Cirugía', kind: 'select', options: PLASTIC_OPTIONS },
      { id: 'zona', label: 'Zona / detalle (opcional)', kind: 'text', optional: true, placeholder: 'ej.: abdomen y flancos; implantes redondos 300 cc' },
      { id: 'diagnostico', label: 'Motivo / diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'riesgos_personales', label: 'Riesgos propios del paciente (opcional)', kind: 'textarea', optional: true, initial: c => c.antecedentes.startsWith('Sin antecedentes') ? '' : `Por mis antecedentes (${c.antecedentes}) el riesgo puede ser mayor.` },
      { id: 'fotos', label: 'Uso de fotos para docencia (anónimas)', kind: 'select', options: ['no autorizo', 'autorizo'] },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => {
      const s = PLASTIC_SURGERIES[plasticKey(v.proc)] || Object.values(PLASTIC_SURGERIES)[0];
      return {
        ...signer(v, c), titulo: s.title.toUpperCase(), cirugia: s.title, zona_texto: v.zona?.trim() ? ` (${v.zona.trim()})` : '',
        que_es: s.what, para_quien: s.who || '', como: s.how, limites: s.limits, contra: s.contra,
        riesgos: bullets(s.risks), generales: bullets(PLASTIC_GENERAL_RISKS), alt: s.alt, pre: PLASTIC_PRE, post: s.post, extra: s.extra || '',
        fotos_texto: v.fotos === 'autorizo' ? '☒ **Autorizo** que se usen, sin datos que me identifiquen, con fines docentes o científicos.' : '☒ **No autorizo** que se usen con fines docentes o científicos; quedan solo en mi historia clínica.',
      };
    },
    body: `# CONSENTIMIENTO INFORMADO: {{titulo}}

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara que, por **{{diagnostico}}**, se me propone realizar: **{{cirugia}}**{{zona_texto}}.

## Qué es
{{que_es}}

## Para quién está indicada
{{para_quien}}

## Cómo se hace
{{como}}

## Lo que esta cirugía no hace
{{limites}}

## Cuándo no se recomienda
{{contra}}

## Riesgos propios de esta cirugía
{{riesgos}}

## Riesgos generales de toda cirugía
{{generales}}

## Riesgos propios de mi salud
{{riesgos_personales}}

## Alternativas
{{alt}}

## Antes de la cirugía me comprometo a
{{pre}}

## Después de la cirugía
{{post}}
{{extra}}

## Fotografías
Autorizo que se tomen fotografías antes, durante y después del tratamiento, que forman parte de mi historia clínica. {{fotos_texto}}

## Situaciones imprevistas y presencia de personal
Autorizo que, si surge una situación imprevista durante la cirugía, se haga lo necesario para resolverla, y que los tejidos extraídos se envíen a anatomía patológica si el cirujano lo considera necesario. Acepto la presencia del personal de salud necesario para el procedimiento.

Declaro que informé con la verdad mis enfermedades, alergias, remedios, suplementos y si fumo, y que comprendo que el resultado final puede tardar meses en verse.

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-inyectables', title: 'Consentimiento informado: tratamiento estético inyectable', tag: 'Consentimiento informado', specialty: 'plastica', patientBox: true,
    description: 'Toxina botulínica, ácido hialurónico, bioestimuladores o hilos tensores: qué es, riesgos, cuidados y señales de alarma.',
    fields: [
      { id: 'proc', label: 'Tratamiento', kind: 'select', options: INJECTABLE_OPTIONS },
      { id: 'zona', label: 'Zonas a tratar', kind: 'text', placeholder: 'ej.: frente, entrecejo y patas de gallo' },
      { id: 'producto', label: 'Producto, marca y lote (opcional)', kind: 'text', optional: true },
      { id: 'fotos', label: 'Uso de fotos para docencia (anónimas)', kind: 'select', options: ['no autorizo', 'autorizo'] },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => {
      const s = INJECTABLES[injectableKey(v.proc)] || Object.values(INJECTABLES)[0];
      return {
        ...signer(v, c), titulo: s.title.toUpperCase(), tratamiento: s.title,
        que_es: s.what, como: s.how, limites: s.limits, contra: s.contra, riesgos: bullets([...INJECTABLE_GENERAL_RISKS, ...s.risks]),
        alt: s.alt, pre: INJECTABLE_PRE, post: s.post, alarma: Array.isArray(s.alarm) ? bullets(s.alarm) : s.alarm,
        fotos_texto: v.fotos === 'autorizo' ? '☒ **Autorizo** que se usen, sin datos que me identifiquen, con fines docentes o científicos.' : '☒ **No autorizo** que se usen con fines docentes o científicos.',
      };
    },
    body: `# CONSENTIMIENTO INFORMADO: {{titulo}}

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara el tratamiento con **{{tratamiento}}** en: **{{zona}}**.
**Producto:** {{producto}}

## Qué es
{{que_es}}

## Cómo se hace
{{como}}

## Lo que este tratamiento no hace
{{limites}}

## Cuándo no se recomienda
{{contra}}

## Riesgos que me fueron explicados
{{riesgos}}

## Alternativas
{{alt}}

## Antes del tratamiento
{{pre}}

## Después del tratamiento
{{post}}

## Consultar de inmediato si
{{alarma}}

## Fotografías
Autorizo fotos antes y después, que forman parte de mi historia clínica. {{fotos_texto}}

Declaro que no estoy embarazada ni amamantando, y que informé mis enfermedades, alergias, remedios y tratamientos estéticos anteriores (productos y fechas).

` + CONSENT_COMMON,
  },
  {
    id: 'consentimiento-cesarea', title: 'Consentimiento informado: cesárea', tag: 'Consentimiento informado', specialty: 'obstetricia', patientBox: true,
    description: 'Cesárea programada o de urgencia, con opción de ligadura tubaria.',
    fields: [
      { id: 'tipo', label: 'Tipo', kind: 'select', options: ['programada', 'de urgencia'] },
      { id: 'indicacion', label: 'Indicación', kind: 'text', initial: c => c.diagnostico },
      { id: 'cesareas_previas', label: 'Cesáreas anteriores', kind: 'select', options: ['ninguna', '1', '2', '3 o más'] },
      { id: 'ligadura', label: 'Ligadura tubaria en el mismo acto', kind: 'select', options: ['no', 'sí, la solicito'] },
      ...CONSENT_SIGNER,
    ],
    derive: (v, c) => ({
      ...signer(v, c),
      previas: v.cesareas_previas && v.cesareas_previas !== 'ninguna' ? 'Como tengo cesáreas anteriores, el riesgo de adherencias, lesión de vejiga o intestino, sangrado y **placenta acreta** (placenta adherida que puede obligar a sacar el útero) es mayor.' : '',
      ligadura_texto: /^s/.test(v.ligadura || '') ? 'Solicito además la **ligadura de trompas** en el mismo acto. Sé que es un método **permanente** para no tener más hijos, que existen otros métodos anticonceptivos reversibles y que, aun así, puede fallar (alrededor de 1 en 200), con mayor riesgo de embarazo ectópico si ocurre.' : '',
    }),
    body: `# CONSENTIMIENTO INFORMADO PARA CESÁREA

Yo, **{{firmante}}**, C.I. N° {{firmante_ci}}, {{en_caracter}}declaro que {{medico}} me ha explicado en forma clara que, por **{{indicacion}}**, se me propone una **cesárea {{tipo}}**: una cirugía en la que se abre el abdomen y el útero para hacer nacer al bebé.

## Riesgos para mí
Sangrado que puede requerir transfusión y, rara vez, sacar el útero (histerectomía) para salvar la vida; infección de la herida, del útero o urinaria; trombosis venosa y embolia pulmonar; lesión de la vejiga, de los uréteres o del intestino; adherencias; los riesgos de la anestesia. Excepcionalmente, la muerte.
{{previas}}

## Riesgos para el bebé
Dificultad respiratoria transitoria (más frecuente si nace antes de las 39 semanas sin trabajo de parto) y, rara vez, pequeños cortes en la piel durante la extracción.

## Embarazos futuros
La cicatriz del útero aumenta en próximos embarazos el riesgo de rotura uterina y de placenta previa o acreta. Se recomienda esperar al menos 18 meses antes de un nuevo embarazo.

## Alternativas
Se me explicó la posibilidad de parto vaginal cuando corresponde y por qué en mi caso se recomienda la cesárea.

{{ligadura_texto}}

Autorizo que, si surge una situación imprevista durante la cirugía, se haga lo necesario para cuidar mi vida y la de mi bebé.

` + CONSENT_COMMON,
  },
];

export const BUILTIN_TEMPLATES: DocTemplate[] = [
  {
    id: 'reposo', title: 'Certificado de reposo', tag: 'Certificado médico', specialty: 'todas',
    description: 'Días de reposo, desde y hasta, con o sin diagnóstico.',
    fields: [
      { id: 'dias', label: 'Días de reposo', kind: 'number', initial: () => '2' },
      { id: 'desde', label: 'Desde', kind: 'date', initial: c => isoOf(c.fecha) },
      { id: 'tipo', label: 'Tipo', kind: 'select', options: ['reposo', 'reposo absoluto', 'reposo relativo', 'reposo domiciliario'] },
      { id: 'con_dx', label: 'Mostrar el diagnóstico', kind: 'check', initial: () => 'si' },
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'destino', label: 'Para presentar ante (opcional)', kind: 'text', optional: true, placeholder: 'ej.: su lugar de trabajo' },
    ],
    derive: v => {
      const n = parseInt(v.dias, 10) || 0;
      return {
        dias_letras: numberWords(n),
        desde: fromIso(v.desde),
        hasta: n > 0 ? addDays(v.desde, n - 1) : fromIso(v.desde),
        dx_texto: v.con_dx === 'si' && v.diagnostico ? `, con diagnóstico de ${v.diagnostico}` : '',
      };
    },
    body: `# CERTIFICADO MÉDICO

Certifico que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad}} años, fue {{evaluado_a}} en consulta el día {{fecha}}{{dx_texto}}.

Por tal motivo se indica **{{tipo}} por {{dias}} ({{dias_letras}}) días**, desde el {{desde}} hasta el {{hasta}} inclusive.

A solicitud del interesado y para ser presentado ante {{destino}}.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'constancia', title: 'Constancia de atención', tag: 'Constancia', specialty: 'todas',
    description: 'Asistió a consulta tal día y horario (trabajo, colegio).',
    fields: [
      { id: 'hora_desde', label: 'Desde (hora)', kind: 'time' },
      { id: 'hora_hasta', label: 'Hasta (hora)', kind: 'time' },
      { id: 'acompanante', label: 'Acompañante (opcional)', kind: 'text', optional: true, placeholder: 'ej.: su madre, María López, C.I. 1.234.567' },
      { id: 'destino', label: 'Para presentar ante', kind: 'text', initial: () => 'quien corresponda' },
    ],
    body: `# CONSTANCIA DE ATENCIÓN MÉDICA

Dejo constancia de que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, asistió a consulta médica en {{lugar}} el día {{fecha_larga}}, de {{hora_desde}} a {{hora_hasta}} horas.

Concurrió acompañado/a por {{acompanante}}.

Se expide la presente a solicitud del interesado para ser presentada ante {{destino}}.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'derivacion', title: 'Derivación / interconsulta', tag: 'Interconsulta', specialty: 'todas', patientBox: true,
    description: 'Carta al especialista con el resumen del caso.',
    fields: [
      { id: 'a', label: 'Para (especialidad o colega)', kind: 'text', placeholder: 'ej.: Servicio de Cardiología / Dr. …' },
      { id: 'prioridad', label: 'Prioridad', kind: 'select', options: ['programada', 'preferente', 'urgente'] },
      { id: 'motivo_derivacion', label: 'Motivo de la derivación', kind: 'textarea', placeholder: 'ej.: evaluación y manejo de HTA resistente' },
      { id: 'enfermedad_actual', label: 'Resumen del cuadro', kind: 'textarea', initial: c => [c.motivo, c.enfermedad_actual].filter(Boolean).join('. ') },
      { id: 'examen', label: 'Examen físico', kind: 'textarea', initial: c => c.examen, optional: true },
      { id: 'diagnostico', label: 'Diagnóstico presuntivo', kind: 'text', initial: c => c.diagnostico },
      { id: 'medicacion', label: 'Tratamiento actual', kind: 'textarea', initial: c => c.medicacion, optional: true },
      { id: 'estudios', label: 'Estudios realizados', kind: 'textarea', initial: c => c.estudios, optional: true },
    ],
    body: `# DERIVACIÓN / INTERCONSULTA

**Para:** {{a}}
**Prioridad:** {{prioridad}}

Estimado/a colega: derivo {{al_paciente}} **{{paciente}}**, de {{edad}} años, por **{{motivo_derivacion}}**.

## Resumen del cuadro
{{enfermedad_actual}}

## Antecedentes
{{antecedentes}}
Alergias: {{alergias}}

## Examen físico
{{examen}}

## Diagnóstico presuntivo
{{diagnostico}}

## Tratamiento actual
{{medicacion}}

## Estudios realizados
{{estudios}}

Agradezco su evaluación y contrarreferencia. Saludos cordiales.`,
  },
  {
    id: 'indicaciones', title: 'Indicaciones para el paciente', tag: 'Indicaciones', specialty: 'todas',
    description: 'Tratamiento, cuidados, signos de alarma y control, en lenguaje simple.',
    fields: [
      { id: 'medicacion', label: 'Medicamentos', kind: 'textarea', initial: c => c.medicacion, optional: true },
      { id: 'cuidados', label: 'Cuidados en casa', kind: 'textarea', initial: c => c.indicaciones, placeholder: 'ej.: abundante líquido, dieta liviana, reposo' },
      { id: 'alarma', label: 'Signos de alarma', kind: 'textarea', initial: () => 'Fiebre que no baja con la medicación, dificultad para respirar, dolor de pecho, vómitos que no ceden, desmayo, confusión, sangrado o cualquier empeoramiento.' },
      { id: 'proximo_control', label: 'Próximo control', kind: 'text', initial: c => c.proximo_control, optional: true },
    ],
    body: `# INDICACIONES PARA {{paciente}}

## Diagnóstico
{{diagnostico}}

## Medicamentos (respetar horarios y días)
{{medicacion}}

## Cuidados en casa
{{cuidados}}

## Volver a consultar o acudir a urgencias si presenta
{{alarma}}

**Próximo control:** {{proximo_control}}`,
  },
  {
    id: 'preparacion-endoscopia', title: 'Preparación para endoscopía o colonoscopía', tag: 'Indicaciones', specialty: 'gastro', alsoFor: ['cirugia'], patientBox: true,
    description: 'Ayuno, dieta, preparación del colon en dosis dividida, remedios a suspender, sedación y acompañante.',
    fields: [
      { id: 'estudio', label: 'Estudio', kind: 'select', options: ['colonoscopía', 'endoscopía alta', 'endoscopía alta y colonoscopía'] },
      { id: 'fecha_estudio', label: 'Fecha del estudio', kind: 'date', optional: true },
      { id: 'hora', label: 'Hora', kind: 'time', optional: true },
      { id: 'lugar_estudio', label: 'Lugar', kind: 'text', initial: c => c.lugar, optional: true },
      { id: 'preparado', label: 'Preparación del colon', kind: 'select', options: ['polietilenglicol 4 litros', 'polietilenglicol 2 litros con ascorbato', 'picosulfato de sodio con citrato de magnesio', 'la que le indique su médico'] },
      { id: 'remedios', label: 'Remedios: qué suspender y cuándo (opcional)', kind: 'textarea', optional: true, placeholder: 'ej.: clopidogrel suspender 5 días antes; metformina no tomar el día del estudio' },
    ],
    derive: v => {
      const colon = /colon/.test(v.estudio || '');
      const fecha = v.fecha_estudio ? v.fecha_estudio.split('-').reverse().join('/') : '';
      return {
        estudio_titulo: (v.estudio || 'colonoscopía').toUpperCase(),
        cuando: [fecha && `**Día:** ${fecha}`, v.hora && `**Hora:** ${v.hora}`, v.lugar_estudio && `**Lugar:** ${v.lugar_estudio}`].filter(Boolean).join(' · '),
        dieta: colon ? [
          '• **3 días antes:** no comer semillas, granos, choclo, porotos, frutas con cáscara ni verduras crudas. Puede comer arroz, fideos, papa sin cáscara, pollo, pescado, huevo, pan blanco.',
          '• **El día anterior:** solo líquidos claros todo el día: agua, caldo colado, té, jugos colados sin pulpa, gelatina (no roja ni violeta), bebidas deportivas. Nada de leche.',
        ].join('\n') : '',
        prep: colon ? [
          `• Preparación: **${v.preparado || 'la que le indique su médico'}**, en dos partes:`,
          '• **1ª mitad:** la tarde anterior (alrededor de las 19 h), tomando un vaso cada 10 a 15 minutos.',
          '• **2ª mitad:** el mismo día del estudio, empezando 5 a 6 horas antes y terminando **por lo menos 2 horas antes**.',
          '• Está bien preparado cuando lo que sale es líquido claro, amarillento, sin restos. Si no es así, avise antes del estudio.',
          '• Tomar además abundante agua o líquidos claros. Si tiene náuseas, haga una pausa de 30 minutos y siga más despacio.',
        ].join('\n') : '',
        ayuno: colon ? 'No comer nada sólido desde el día anterior. Líquidos claros permitidos hasta 2 horas antes del estudio; después, nada.' : 'No comer nada desde 8 horas antes del estudio. Agua sola hasta 2 horas antes; después, nada.',
      };
    },
    body: `# PREPARACIÓN PARA {{estudio_titulo}}

{{cuando}}

## Dieta
{{dieta}}

## Preparación del colon
{{prep}}

## Ayuno
{{ayuno}}

## Remedios
• Los remedios de la presión, el corazón o la tiroides se toman igual, con un sorbo de agua.
• **Hierro:** suspender 5 a 7 días antes.
• **Anticoagulantes o antiagregantes** (warfarina, rivaroxabán, apixabán, dabigatrán, clopidogrel, prasugrel, ticagrelor): **no los suspenda por su cuenta**; avise y siga lo que le indique su médico.
• **Diabetes:** el día de líquidos y el del estudio puede bajar el azúcar; no tome las pastillas para la diabetes la mañana del estudio y consulte la dosis de insulina. Mida el azúcar más seguido.
• **Inyecciones semanales para la diabetes o para bajar de peso** (semaglutida, liraglutida, tirzepatida): avise, porque pueden dejar comida en el estómago.
{{remedios}}

## El día del estudio
• Venir **acompañado por un adulto**: por la sedación no puede manejar ni volver solo, ni trabajar o firmar papeles importantes ese día.
• Traer estudios anteriores, la lista de remedios y el documento.
• Sin esmalte de uñas ni joyas. Avise si es alérgico a algún medicamento o al látex, o si puede estar embarazada.`,
  },
  {
    id: 'indicaciones-cirugia', title: 'Indicaciones antes y después de la cirugía', tag: 'Indicaciones', specialty: 'cirugia', alsoFor: ['plastica', 'obstetricia', 'gastro'], patientBox: true,
    description: 'Ayuno, baño, remedios, qué llevar; y después: herida, dolor, actividad, signos de alarma y control.',
    fields: [
      { id: 'momento', label: 'Hoja para', kind: 'select', options: ['antes y después', 'antes de la cirugía', 'después de la cirugía'] },
      { id: 'cirugia', label: 'Cirugía', kind: 'text', placeholder: 'ej.: colecistectomía laparoscópica' },
      { id: 'fecha_cx', label: 'Fecha de la cirugía', kind: 'date', optional: true },
      { id: 'hora_ingreso', label: 'Hora de ingreso', kind: 'time', optional: true },
      { id: 'lugar_cx', label: 'Lugar', kind: 'text', initial: c => c.lugar, optional: true },
      { id: 'remedios', label: 'Remedios: qué suspender y cuándo', kind: 'textarea', optional: true, placeholder: 'Puede copiarlo de la evaluación prequirúrgica ("Agregar a las recomendaciones")' },
      { id: 'dolor', label: 'Para el dolor', kind: 'textarea', optional: true, initial: () => 'Paracetamol 1 g cada 8 horas. Si no alcanza, ________ cada ____ horas.' },
      { id: 'herida', label: 'Cuidados de la herida', kind: 'textarea', initial: () => 'Mantener limpia y seca. Ducharse a partir de las 48 horas, sin frotar, y secar con toques. No bañarse en pileta ni bañera hasta que se lo indiquen. Curación o retiro de puntos: el día del control.' },
      { id: 'actividad', label: 'Actividad', kind: 'textarea', initial: () => 'Caminar desde el primer día, varias veces por día. No levantar peso (más de 5 kg) ni hacer fuerza por 4 semanas. No manejar mientras tome calmantes fuertes.' },
      { id: 'control', label: 'Control', kind: 'text', optional: true, placeholder: 'ej.: martes 10/12 a las 9 h' },
    ],
    derive: v => {
      const m = v.momento || 'antes y después';
      const antes = /antes/.test(m), despues = /despu/.test(m);
      const fecha = v.fecha_cx ? v.fecha_cx.split('-').reverse().join('/') : '';
      return {
        titulo: antes && despues ? 'ANTES Y DESPUÉS DE LA CIRUGÍA' : antes ? 'ANTES DE LA CIRUGÍA' : 'DESPUÉS DE LA CIRUGÍA',
        cuando: antes ? [fecha && `**Día:** ${fecha}`, v.hora_ingreso && `**Hora de ingreso:** ${v.hora_ingreso}`, v.lugar_cx && `**Lugar:** ${v.lugar_cx}`].filter(Boolean).join(' · ') : '',
        antes_txt: antes ? [
          '• **Ayuno:** comida sólida, leche o mate con leche: nada desde 8 horas antes. Agua, té o jugo colado sin pulpa: hasta 2 horas antes. Después, nada.',
          '• **La noche anterior o esa mañana:** bañarse con jabón (o con clorhexidina si se lo indicaron), lavarse bien el pelo y las uñas. No afeitar la zona: si hace falta, se hace en el sanatorio.',
          '• No fumar desde lo antes posible: mejora la cicatrización y los pulmones.',
          '• Sacarse anillos, aros, piercings, esmalte y maquillaje. Dejar las cosas de valor en casa.',
          '• **Traer:** documento, estudios y evaluación prequirúrgica, la lista de remedios (con las cajas), ropa cómoda y, si usa, lentes, audífonos o prótesis dental (con su estuche).',
          '• Venir acompañado por un adulto que pueda quedarse o llevarlo a casa.',
          '• Avisar si tiene fiebre, tos, una infección o si puede estar embarazada antes de la cirugía.',
        ].join('\n') : '',
        remedios_txt: antes ? (v.remedios?.trim() || 'Siga tomando sus remedios habituales, con un sorbo de agua, salvo los que su médico le indique suspender.') : '',
        dolor_txt: despues ? (v.dolor || '').trim() : '',
        herida_txt: despues ? (v.herida || '').trim() : '',
        actividad_txt: despues ? (v.actividad || '').trim() : '',
        control_txt: despues && v.control?.trim() ? `**Control:** ${v.control.trim()}` : '',
        alarma: despues ? [
          '• Fiebre de 38 °C o más, o escalofríos.',
          '• La herida está roja, caliente, muy dolorida, se abre o sale pus o sangre en cantidad.',
          '• Dolor que no calma con los remedios, o la panza se hincha y se pone dura.',
          '• Vómitos que no paran, no puede tomar líquidos u orinar.',
          '• Falta de aire, dolor de pecho, o una pierna hinchada y dolorosa.',
          '• Piel u ojos amarillos.',
        ].join('\n') : '',
      };
    },
    body: `# INDICACIONES {{titulo}}

**Cirugía:** {{cirugia}}
{{cuando}}

## Antes de la cirugía
{{antes_txt}}

## Remedios antes de la cirugía
{{remedios_txt}}

## Después de la cirugía: dolor
{{dolor_txt}}

## Cuidados de la herida
{{herida_txt}}

## Actividad
{{actividad_txt}}

## Ir a la guardia o llamar si tiene
{{alarma}}

{{control_txt}}`,
  },
  {
    id: 'buena-salud', title: 'Certificado de buena salud', tag: 'Certificado médico', specialty: 'todas',
    description: 'Apto para actividad física, escuela, trabajo o carnet.',
    fields: [
      { id: 'apto_para', label: 'Apto para', kind: 'select', options: ['realizar actividad física', 'actividades deportivas competitivas', 'actividades escolares', 'actividades laborales', 'tramitar el carnet de conducir'] },
      { id: 'observaciones', label: 'Observaciones (opcional)', kind: 'textarea', optional: true },
    ],
    body: `# CERTIFICADO DE SALUD

Certifico que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad}} años, fue {{evaluado_a}} el día {{fecha}}, no presentando al examen clínico patología que contraindique **{{apto_para}}**.

Observaciones: {{observaciones}}

Se expide el presente a solicitud del interesado.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'informe', title: 'Informe médico', tag: 'Informe médico', specialty: 'todas', patientBox: true,
    description: 'Para seguros, juzgado o trabajo, con antecedentes, evolución y pronóstico.',
    fields: [
      { id: 'destino', label: 'Dirigido a', kind: 'text', initial: () => 'quien corresponda' },
      { id: 'evolucion', label: 'Historia y evolución', kind: 'textarea', initial: c => [c.motivo, c.enfermedad_actual].filter(Boolean).join('. ') },
      { id: 'examen', label: 'Examen físico', kind: 'textarea', initial: c => c.examen, optional: true },
      { id: 'estudios', label: 'Estudios', kind: 'textarea', initial: c => c.estudios, optional: true },
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico },
      { id: 'medicacion', label: 'Tratamiento', kind: 'textarea', initial: c => c.medicacion, optional: true },
      { id: 'pronostico', label: 'Pronóstico / conclusión', kind: 'textarea', optional: true },
    ],
    body: `# INFORME MÉDICO

A {{destino}}:

Informo que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad}} años, se encuentra en seguimiento en este consultorio.

## Antecedentes
{{antecedentes}}

## Historia y evolución
{{evolucion}}

## Examen físico
{{examen}}

## Estudios
{{estudios}}

## Diagnóstico
{{diagnostico}}

## Tratamiento
{{medicacion}}

## Pronóstico / conclusión
{{pronostico}}

Se expide el presente a solicitud del interesado. {{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'protocolo-quirurgico', title: 'Protocolo quirúrgico', tag: 'Protocolo quirúrgico', specialty: 'cirugia', alsoFor: ['obstetricia', 'gastro', 'plastica'], patientBox: true,
    description: 'Técnica (con pasos habituales de cirugía general, gineco y plástica para completar), hallazgos, equipo, anestesia y material enviado.',
    fields: [
      { id: 'hora_inicio', label: 'Hora de inicio', kind: 'time' },
      { id: 'hora_fin', label: 'Hora de finalización', kind: 'time' },
      { id: 'cirujano', label: 'Cirujano', kind: 'text', initial: c => c.medico },
      { id: 'ayudantes', label: 'Ayudantes', kind: 'text', optional: true },
      { id: 'anestesia', label: 'Anestesia', kind: 'select', options: ['general', 'raquídea', 'peridural', 'regional', 'local', 'sedación'] },
      { id: 'anestesiologo', label: 'Anestesiólogo', kind: 'text', optional: true },
      { id: 'dx_pre', label: 'Diagnóstico preoperatorio', kind: 'text', initial: c => c.diagnostico },
      { id: 'dx_post', label: 'Diagnóstico postoperatorio', kind: 'text', initial: c => c.diagnostico },
      { id: 'plantilla', label: 'Técnica habitual (completa sola los pasos)', kind: 'select', options: [PROTOCOL_NONE, ...SURGICAL_PROTOCOLS.map(protocolLabel)] },
      { id: 'cirugia', label: 'Cirugía realizada (si la dejás vacía, va el nombre de la técnica)', kind: 'text', optional: true },
      { id: 'tecnica', label: 'Técnica / particularidades', kind: 'textarea', optional: true, placeholder: 'Con técnica habitual: solo lo distinto de este caso. Sin técnica: la descripción completa.' },
      { id: 'implantes', label: 'Implantes / prótesis / mallas (marca, tamaño, lote)', kind: 'text', optional: true },
      { id: 'hallazgos', label: 'Hallazgos', kind: 'textarea' },
      { id: 'sangrado', label: 'Sangrado estimado (mL)', kind: 'number', optional: true },
      { id: 'drenajes', label: 'Drenajes', kind: 'text', optional: true, initial: () => 'no' },
      { id: 'anatomia', label: 'Material a anatomía patológica', kind: 'select', options: ['no', 'sí'] },
      { id: 'complicaciones', label: 'Complicaciones', kind: 'text', initial: () => 'ninguna' },
      { id: 'recuento', label: 'Recuento de gasas y compresas correcto', kind: 'check', initial: () => 'si' },
    ],
    derive: v => {
      const p = SURGICAL_PROTOCOLS.find(x => protocolLabel(x) === v.plantilla);
      const own = (v.tecnica || '').trim();
      const tecnica_texto = p ? [`**Posición:** ${p.pos}`, ...p.steps.map((st, i) => `${i + 1}. ${st}`), ...(own ? ['', `**Particularidades:** ${own}`] : [])].join('\n') : (own || '________________');
      return { recuento_texto: v.recuento === 'si' ? 'correcto' : 'NO verificado', tecnica_texto, cirugia_texto: (v.cirugia || '').trim() || p?.t || '________' };
    },
    body: `# PROTOCOLO QUIRÚRGICO

**Fecha:** {{fecha}} · **Inicio:** {{hora_inicio}} · **Fin:** {{hora_fin}}
**Cirujano:** {{cirujano}}
**Ayudantes:** {{ayudantes}}
**Anestesia:** {{anestesia}}
**Anestesiólogo:** {{anestesiologo}}

**Diagnóstico preoperatorio:** {{dx_pre}}
**Diagnóstico postoperatorio:** {{dx_post}}
**Cirugía realizada:** {{cirugia_texto}}

## Técnica quirúrgica
{{tecnica_texto}}
**Implantes / material:** {{implantes}}

## Hallazgos
{{hallazgos}}

**Sangrado estimado:** {{sangrado}} mL
**Drenajes:** {{drenajes}}
**Material enviado a anatomía patológica:** {{anatomia}}
**Complicaciones:** {{complicaciones}}
**Recuento de gasas y compresas:** {{recuento_texto}}`,
  },
  {
    id: 'embarazo', title: 'Certificado de embarazo', tag: 'Certificado médico', specialty: 'obstetricia',
    description: 'Edad gestacional y fecha probable de parto calculadas por FUM.',
    fields: [
      { id: 'fum', label: 'FUM', kind: 'date' },
      { id: 'por_eco', label: 'Edad gestacional por ecografía (opcional)', kind: 'text', optional: true, placeholder: 'ej.: 12 semanas 3 días (eco del 01/10)' },
      { id: 'destino', label: 'Para presentar ante', kind: 'text', initial: () => 'quien corresponda' },
    ],
    derive: (v, c) => {
      const fum = dmyToDate(fromIso(v.fum));
      const today = dmyToDate(c.fecha);
      if (!fum || !today) return { eg: '____', fpp: '____', fum: fromIso(v.fum) || '____' };
      const days = Math.round((today.getTime() - fum.getTime()) / 86400000);
      const fpp = new Date(fum); fpp.setDate(fpp.getDate() + 280);
      return { eg: `${Math.floor(days / 7)} semanas y ${days % 7} días`, fpp: dmy(fpp), fum: dmy(fum) };
    },
    body: `# CERTIFICADO DE EMBARAZO

Certifico que la Sra. **{{paciente}}**, C.I. N° {{ci}}, de {{edad}} años, cursa un embarazo de **{{eg}}** según FUM ({{fum}}), con fecha probable de parto el **{{fpp}}**.

Edad gestacional por ecografía: {{por_eco}}.

Se expide a solicitud de la interesada para ser presentado ante {{destino}}.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'salud-escolar', title: 'Certificado de salud escolar', tag: 'Certificado médico', specialty: 'pediatria', alsoFor: ['clinica'],
    description: 'Apto escolar y deportivo, con peso, talla y vacunas.',
    fields: [
      { id: 'peso', label: 'Peso (kg)', kind: 'number' },
      { id: 'talla', label: 'Talla (cm)', kind: 'number' },
      { id: 'vacunas', label: 'Vacunas', kind: 'select', options: ['completas para la edad según carnet', 'incompletas (se indica completar)', 'no presenta carnet'] },
      { id: 'agudeza', label: 'Agudeza visual / auditiva', kind: 'text', initial: () => 'sin alteraciones groseras', optional: true },
      { id: 'grado', label: 'Grado / curso', kind: 'text', optional: true },
    ],
    body: `# CERTIFICADO DE SALUD ESCOLAR

Certifico que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad}} años, fue {{evaluado_a}} el día {{fecha}}.

Peso: {{peso}} kg · Talla: {{talla}} cm
Vacunas: {{vacunas}}
Agudeza visual y auditiva: {{agudeza}}

Al examen clínico no presenta patología que contraindique la realización de actividades escolares y de educación física, para el curso {{grado}}.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'apto-cardio', title: 'Evaluación cardiológica (apto)', tag: 'Informe cardiológico', specialty: 'cardio', alsoFor: ['clinica'], patientBox: true,
    description: 'ECG, ecocardiograma y ergometría con conclusión de aptitud.',
    fields: [
      { id: 'motivo_eval', label: 'Motivo', kind: 'select', options: ['evaluación prequirúrgica', 'apto deportivo', 'apto laboral', 'control'] },
      { id: 'examen', label: 'Examen cardiovascular', kind: 'textarea', initial: c => c.examen },
      { id: 'ecg', label: 'ECG', kind: 'text', optional: true, initial: () => 'ritmo sinusal, sin alteraciones agudas' },
      { id: 'eco', label: 'Ecocardiograma', kind: 'text', optional: true },
      { id: 'ergometria', label: 'Ergometría', kind: 'text', optional: true },
      { id: 'conclusion', label: 'Conclusión', kind: 'textarea', initial: () => 'Sin contraindicación cardiológica para lo solicitado.' },
    ],
    body: `# EVALUACIÓN CARDIOLÓGICA

**Motivo:** {{motivo_eval}}

## Antecedentes
{{antecedentes}}

## Examen cardiovascular
{{examen}}

**ECG:** {{ecg}}
**Ecocardiograma:** {{eco}}
**Ergometría:** {{ergometria}}

## Conclusión
{{conclusion}}`,
  },
  {
    id: 'presupuesto', title: 'Presupuesto', tag: 'Presupuesto', specialty: 'plastica', alsoFor: ['todas'], patientBox: true,
    description: 'Procedimientos con su precio, total, qué incluye, forma de pago y validez. Para imprimir o mandar por WhatsApp.',
    fields: [
      { id: 'items', label: 'Procedimientos y precios (uno por renglón)', kind: 'textarea', placeholder: 'Toxina botulínica, 3 zonas: 1.500.000\nRelleno de labios 1 ml: 2.000.000' },
      { id: 'descuento', label: 'Descuento (opcional)', kind: 'text', optional: true, placeholder: 'ej.: 200.000 o 10%' },
      { id: 'incluye', label: 'Incluye (opcional)', kind: 'textarea', optional: true, placeholder: 'ej.: control a los 15 días y retoque si hace falta' },
      { id: 'no_incluye', label: 'No incluye (opcional)', kind: 'textarea', optional: true, placeholder: 'ej.: análisis prequirúrgicos, prenda de compresión' },
      { id: 'pago', label: 'Forma de pago (opcional)', kind: 'text', optional: true, placeholder: 'ej.: 50% al reservar y el resto el día del procedimiento' },
      { id: 'validez', label: 'Válido por', kind: 'select', options: ['15 días', '30 días', '60 días', '90 días'] },
    ],
    derive: v => {
      const rows = (v.items || '').split('\n').map(x => x.trim()).filter(Boolean);
      const amount = (x: string) => { const m = /[:\-–]\s*([^:\-–]*\d[\d.,]*)\s*$/.exec(x) || /(\d[\d.,]{2,})\s*$/.exec(x); return m ? parseGs(m[1]) : 0; };
      const sum = rows.reduce((a, x) => a + amount(x), 0);
      const d = (v.descuento || '').trim();
      const off = /%/.test(d) ? Math.round(sum * (parseFloat(d.replace(',', '.')) || 0) / 100) : parseGs(d);
      return {
        lista: rows.map(x => `• ${x}`).join('\n'),
        subtotal_texto: off && sum ? `Subtotal: ${formatGs(sum)} · Descuento: ${formatGs(off)}` : '',
        total_texto: sum ? `**TOTAL: ${formatGs(Math.max(0, sum - off))}**` : '',
      };
    },
    body: `# PRESUPUESTO

Para **{{paciente}}**, según lo conversado en la consulta.

## Procedimientos
{{lista}}

{{subtotal_texto}}
{{total_texto}}

## Incluye
{{incluye}}

## No incluye
{{no_incluye}}

## Forma de pago
{{pago}}

Este presupuesto es válido por **{{validez}}** desde el {{fecha_larga}}. Los precios pueden cambiar si cambia el plan de tratamiento después de la evaluación.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'cuidados-procedimiento', title: 'Cuidados después del procedimiento', tag: 'Cuidados en casa', specialty: 'plastica', patientBox: true,
    description: 'Hoja corta para el paciente: qué hacer en casa, cuándo consultar de urgencia y el próximo control (inyectables y cirugías).',
    fields: [
      { id: 'proc', label: 'Procedimiento', kind: 'select', options: [...INJECTABLE_OPTIONS, ...PLASTIC_OPTIONS] },
      { id: 'zona', label: 'Zona / detalle (opcional)', kind: 'text', optional: true },
      { id: 'fecha_proc', label: 'Fecha del procedimiento', kind: 'date', initial: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; } },
      { id: 'control', label: 'Próximo control (opcional)', kind: 'text', optional: true, initial: c => c.proximo_control || '', placeholder: 'ej.: en 15 días' },
      { id: 'extra', label: 'Indicaciones propias (opcional)', kind: 'textarea', optional: true, placeholder: 'ej.: paracetamol 1 g cada 8 h si hay dolor' },
      { id: 'telefono', label: 'Teléfono para urgencias (opcional)', kind: 'text', optional: true },
    ],
    derive: v => {
      const inj = INJECTABLES[injectableKey(v.proc)];
      const sur = PLASTIC_SURGERIES[plasticKey(v.proc)];
      const s = inj || sur || Object.values(INJECTABLES)[0];
      const alarm = inj ? (Array.isArray(inj.alarm) ? bullets(inj.alarm) : inj.alarm) : bullets([
        'Fiebre de 38 °C o más, o escalofríos.',
        'Dolor que aumenta y no calma con los remedios indicados.',
        'Sangrado que empapa el apósito, o hinchazón grande y dura de un solo lado.',
        'Herida roja, caliente, con pus o mal olor, o que se abre.',
        'Falta de aire, dolor en el pecho, o una pierna hinchada y dolorosa.',
      ]);
      return {
        titulo: s.title.toUpperCase(), tratamiento: `${s.title}${v.zona?.trim() ? ` (${v.zona.trim()})` : ''}`,
        fecha_texto: v.fecha_proc ? isoToDisplay(v.fecha_proc) : '', post_texto: s.post, alarma_texto: alarm,
        tel_texto: v.telefono?.trim() ? ` al ${v.telefono.trim()}` : '',
      };
    },
    body: `# CUIDADOS DESPUÉS DE: {{titulo}}

**Procedimiento:** {{tratamiento}}
**Fecha:** {{fecha_texto}}

## Qué hacer en casa
{{post_texto}}
{{extra}}

## Consulte de inmediato si
{{alarma_texto}}

## Próximo control
{{control}}

Ante cualquier duda, comuníquese con {{medico}}{{tel_texto}}.`,
  },
  ...CONSENT_TEMPLATES,
];

/** Palabras {{...}} del texto. */
export const placeholders = (body: string) => [...new Set([...body.matchAll(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)].map(m => m[1]))];

/** Plantilla lista para usar (propia o de la app). */
export function resolveTemplate(t: DocTemplate | CustomDocTemplate, ctx: DocContext): DocTemplate {
  if ('fields' in t) return t;
  const base = t.baseId ? BUILTIN_TEMPLATES.find(b => b.id === t.baseId) : undefined;
  const known = new Set([...Object.keys(ctx), ...(base?.fields.map(f => f.id) || []), 'dias_letras', 'hasta', 'dx_texto', 'eg', 'fpp', 'recuento_texto', 'firmante', 'firmante_ci', 'en_caracter', 'muestras_texto']);
  const extra: DocField[] = placeholders(t.body).filter(p => !known.has(p)).map(p => ({ id: p, label: p.replace(/_/g, ' ').replace(/^./, s => s.toUpperCase()), kind: 'textarea', optional: true }));
  return {
    id: t.id, title: t.title, tag: base?.tag || t.title, specialty: t.specialty || 'todas', description: 'Plantilla propia',
    fields: [...(base?.fields || []), ...extra], body: t.body, derive: base?.derive, patientBox: base?.patientBox,
  };
}

export function initialValues(t: DocTemplate, ctx: DocContext): Record<string, string> {
  const v: Record<string, string> = {};
  for (const f of t.fields) v[f.id] = f.initial ? f.initial(ctx) : f.kind === 'select' ? f.options?.[0] || '' : '';
  return v;
}

export interface RenderedLine { kind: 'title' | 'h' | 'p' | 'signs'; text: string }

/** Completa el texto. Los renglones con un campo opcional vacío se omiten; un campo obligatorio vacío queda como "____". */
export function renderTemplate(t: DocTemplate, ctx: DocContext, values: Record<string, string>): RenderedLine[] {
  const derived = t.derive ? t.derive(values, ctx) : {};
  const all: Record<string, string> = { ...ctx, ...values, ...derived };
  const optional = new Set(t.fields.filter(f => f.optional).map(f => f.id));
  const out: RenderedLine[] = [];
  const blocks = t.body.split(/\n{2,}/);
  for (const block of blocks) {
    const lines: string[] = [];
    let heading: RenderedLine | null = null;
    for (const line of block.split('\n')) {
      // En portugués se traduce el renglón de la plantilla (con sus {{campos}}) y cada dato que se completa.
      const raw = isPt() ? tr(line) : line;
      const names = placeholders(raw);
      if (names.some(n => optional.has(n) && !String(all[n] ?? '').trim())) continue;
      const text = raw.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, n) => { if (n in derived) return trLines(String(derived[n] ?? '')); const val = trLines(String(all[n] ?? '').trim()); return val || '____'; });
      if (!text.trim() && names.length) continue; // valor calculado vacío: la línea no va
      if (text.trim() === '[[firmas]]') { if (lines.length) { out.push({ kind: 'p', text: lines.join('\n') }); lines.length = 0; } out.push({ kind: 'signs', text: `${all.firmante || ''}|${all.firmante_ci || ''}` }); continue; }
      if (/^#\s/.test(text)) out.push({ kind: 'title', text: text.replace(/^#\s+/, '') });
      else if (/^##\s/.test(text)) heading = { kind: 'h', text: text.replace(/^##\s+/, '') };
      else lines.push(text);
    }
    // una sección sin contenido no se imprime
    if (heading && lines.length) out.push(heading);
    if (lines.length) out.push({ kind: 'p', text: lines.join('\n') });
  }
  return out;
}
