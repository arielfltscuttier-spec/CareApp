/**
 * Certificados, inspecciones y constancias que se arman con la ficha del paciente.
 *
 * REGLAS (no cambiar sin el visto bueno médico):
 *  - La aptitud y el estado de las vacunas nunca vienen marcados: los elige el médico.
 *  - Una ficha sin antecedentes no dice que el paciente no los tenga: no se escribe nada.
 *  - Antecedentes y alergias se muestran al médico, pero solo se imprimen si él lo marca (secreto médico).
 *  - El diagnóstico sale solo como código CIE-10; la descripción se agrega si el médico lo elige (decisión de Ariel, 02/01/2027).
 *    En Brasil no sale nada hasta elegirlo: el código también es diagnóstico y exige pedido del paciente (CFM 2.381/2024). La constancia para el familiar nunca lo lleva.
 *  - Los signos salen de lo medido por el médico en los últimos 30 días y, si no son del día, con su fecha. Lo anotado en casa no se usa.
 */
import type { ConsultationRecord, Patient } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import { displayToIso } from '../data/labs';
import { isoToDisplay, todayStr } from '../utils/format';
import { getCountry, tr } from '../i18n';
import { numberWords } from '../utils/numberWords';
import { isStanding } from './problemStatus';
import { ageMonths } from './vaccines';
import type { DocContext, DocField, DocTemplate } from './docTemplates';

const VITALS_MAX_DAYS = 30;
const has = (x: unknown) => !!String(x ?? '').trim();

interface Row { iso: string; v: { bp_systolic?: string; bp_diastolic?: string; pulse?: string; respRate?: string; satO2?: string; weight?: string; height?: string } }

/** Datos de la ficha que usan los certificados. Lo que no está cargado queda vacío. */
export function certificateContext(p: Patient, c: Partial<ConsultationRecord> | null, date: string): DocContext {
  const iso = displayToIso(date);
  const from = new Date(Date.parse(iso) - VITALS_MAX_DAYS * 86400000).toISOString().slice(0, 10);
  const rows: Row[] = [
    ...(c?.vitals ? [{ iso, v: c.vitals }] : []),
    ...(p.history || []).filter(h => h.vitals).map(h => ({ iso: displayToIso(h.date), v: h.vitals })),
    ...(p.occupationalHistory || []).filter(e => e.vitals && e.status !== 'draft').map(e => ({ iso: displayToIso(e.date), v: e.vitals })),
  ].filter(r => r.iso && r.iso <= iso).sort((a, b) => b.iso.localeCompare(a.iso));
  const last = rows.find(r => r.iso >= from && [r.v.bp_systolic, r.v.pulse, r.v.respRate, r.v.satO2, r.v.weight].some(has));
  const age = parseInt(patientAgeLabel(p), 10);
  // La talla de un adulto no cambia: sirve la última aunque sea vieja. En menores, solo la reciente.
  const height = last?.v.height || (age >= 20 ? rows.find(r => has(r.v.height))?.v.height : '') || '';
  const months = ageMonths(p.birthDate);
  const ants = (p.structuredAntecedents || []).filter(isStanding).map(a => a.name);
  return {
    edad_txt: months !== null && months < 24 ? (months === 1 ? '1 mes' : `${months} meses`) : Number.isFinite(age) ? (age === 1 ? '1 año' : `${age} años`) : '____ años',
    v_pa: has(last?.v.bp_systolic) ? `${last!.v.bp_systolic}/${last!.v.bp_diastolic || '__'}` : '',
    v_fc: last?.v.pulse || '', v_fr: last?.v.respRate || '', v_sat: last?.v.satO2 || '',
    v_peso: last?.v.weight || '', v_talla: height, v_fecha: last ? isoToDisplay(last.iso) : '',
    dx_ficha: (p.structuredAntecedents || []).filter(isStanding).map(a => (a.code ? `${a.name} (CIE-10 ${a.code})` : a.name)).join('\n'),
    estudios_hechos: (c?.studyResults || []).filter(x => x.content).map(x => `${x.type}: ${x.content}`).join('\n'),
    examen_fisico: c?.physicalExam || '',
    antecedentes_ficha: ants.join('; ') || (p.antecedents || '').trim(),
    alergias_ficha: (p.allergies || '').trim(),
  };
}

/** La última consulta de hoy, para que el certificado tome su examen. Si hoy no hubo consulta, null. */
export const todayConsult = (p: Patient): ConsultationRecord | null =>
  [...(p.history || [])].filter(h => h.date === todayStr()).sort((a, b) => Number(b.id) - Number(a.id))[0] || null;

const APT = ['(elegir)', 'Apto', 'Apto con observaciones', 'No apto'];
const aptitude: DocField = { id: 'aptitud', label: 'Conclusión', kind: 'select', options: APT };
const signFields = (showIf?: string): DocField[] => [
  { id: 'pa', label: 'Presión (mmHg)', kind: 'text', half: true, showIf, initial: c => c.v_pa },
  { id: 'fc', label: 'Pulso (por minuto)', kind: 'text', half: true, showIf, initial: c => c.v_fc },
  { id: 'fr', label: 'Respiración (por minuto)', kind: 'text', half: true, showIf, initial: c => c.v_fr },
  { id: 'sat', label: 'Saturación (%)', kind: 'text', half: true, showIf, initial: c => c.v_sat },
  { id: 'peso', label: 'Peso (kg)', kind: 'number', half: true, showIf, initial: c => c.v_peso },
  { id: 'talla', label: 'Talla (cm)', kind: 'number', half: true, showIf, initial: c => c.v_talla },
  { id: 'fecha_signos', label: 'Fecha en que se midieron', kind: 'date', showIf, optional: true, initial: c => displayToIso(c.v_fecha || c.fecha) },
];
const chartFields: DocField[] = [
  { id: 'con_ant', label: 'Imprimir antecedentes y alergias', kind: 'check' },
  { id: 'antecedentes_c', label: 'Antecedentes', kind: 'textarea', showIf: 'con_ant', optional: true, initial: c => c.antecedentes_ficha },
  { id: 'alergias_c', label: 'Alergias', kind: 'text', showIf: 'con_ant', optional: true, initial: c => c.alergias_ficha },
];
const destino: DocField = { id: 'destino', label: 'Para presentar ante', kind: 'text', initial: () => 'quien corresponda' };
const vacunas: DocField = { id: 'vacunas', label: 'Vacunas', kind: 'select', options: ['(no poner)', 'completas para la edad según carnet', 'incompletas (se indica completar)', 'no presenta carnet'] };
const OMIT = ['signos', 'antecedentes_c', 'alergias_c', 'vacunas', 'medidos', 'situacion'];

/** Partes comunes a los tres certificados. */
function common(v: Record<string, string>, c: DocContext, alwaysSigns = false): Record<string, string> {
  const show = alwaysSigns || v.con_signos === 'si';
  const measured = v.fecha_signos ? isoToDisplay(v.fecha_signos) : '';
  const other = measured && measured !== c.fecha ? measured : '';
  const parts = [v.pa && `PA ${v.pa} mmHg`, v.fc && `FC ${v.fc} ${tr('lpm')}`, v.fr && `FR ${v.fr} rpm`, v.sat && `SpO2 ${v.sat} %`, v.peso && `${tr('Peso')} ${v.peso} kg`, v.talla && `${tr('Talla')} ${v.talla} cm`].filter(Boolean);
  return {
    aptitud: APT.indexOf(v.aptitud) > 0 ? v.aptitud.toUpperCase() : '________',
    signos: show ? parts.join(' · ') : '',
    medidos: show && parts.length ? other : '',
    antecedentes_c: v.con_ant === 'si' ? v.antecedentes_c || '' : '',
    alergias_c: v.con_ant === 'si' ? v.alergias_c || '' : '',
    vacunas: !v.vacunas || v.vacunas.startsWith('(') ? '' : v.vacunas,
  };
}

const INTRO = 'Certifico que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad_txt}}, fue {{evaluado_a}} el día {{fecha}}.';
const CLOSING = `El presente certificado refleja el estado de salud al momento del examen.`;
const ISSUED = `Se expide a solicitud del interesado, para ser presentado ante {{destino}}.

{{ciudad}}, {{fecha_larga}}.`;
const DX_AUTH = 'El diagnóstico se incluye con autorización del paciente.';
const DX_MODES = ['Solo código CIE-10', 'Código CIE-10 y descripción', 'No poner'];
const DX_MODE: DocField = { id: 'modo_dx', label: 'Cómo sale el diagnóstico', kind: 'select', options: DX_MODES, initial: () => DX_MODES[getCountry() === 'BR' ? 2 : 0] };
/** Códigos CIE-10 de un texto como «Asma (CIE-10 J45.9); J06.9 Resfrío», y lo que quedó sin código. */
function dxCodes(text?: string): { codes: string[]; rest: string[] } {
  const codes: string[] = [], rest: string[] = [];
  for (const x of (text || '').split(/[;\n]/).map(y => y.trim()).filter(Boolean)) {
    const m = /\(CIE-10 ([^)]+)\)/i.exec(x) || /^(?:CIE-10\s+)?([A-Z]\d{2}(?:\.?\d{1,2})?)(?=$|[\s\-–:,])/i.exec(x);
    if (m) codes.push(m[1].toUpperCase()); else rest.push(x);
  }
  return { codes: [...new Set(codes)], rest };
}
/** El diagnóstico como va en la hoja, según lo que eligió el médico. Vacío si no va. */
function dxShown(text: string | undefined, mode: string | undefined): string {
  if (mode === DX_MODES[1]) return (text || '').trim();
  const { codes } = dxCodes(text);
  return mode === DX_MODES[0] && codes.length ? `${tr('CIE-10')} ${codes.join(', ')}` : '';
}
const dxAuth = (shown: string) => (shown && getCountry() === 'BR' ? tr(DX_AUTH) : '');
const fromChart = (c: DocContext) => c.dx_ficha.split('\n').filter(Boolean);
const visitKind: DocField = { id: 'atencion', label: 'Asistió a', kind: 'select', options: ['consulta médica', 'control médico', 'un estudio', 'un procedimiento', 'internación'] };
const hours: DocField[] = [
  { id: 'hora_desde', label: 'Desde (hora)', kind: 'time', half: true },
  { id: 'hora_hasta', label: 'Hasta (hora)', kind: 'time', half: true },
];
/** Días en letras y fecha final (el primer día cuenta). */
function period(v: Record<string, string>): Record<string, string> {
  const n = parseInt(v.dias, 10) || 0;
  const t = Date.parse(v.desde || '');
  return {
    dias_letras: numberWords(n), desde: v.desde ? isoToDisplay(v.desde) : '____',
    hasta: Number.isFinite(t) && n > 0 ? isoToDisplay(new Date(t + (n - 1) * 86400000).toISOString().slice(0, 10)) : '____',
    dias_txt: n > 0 ? `${n} (${numberWords(n)}) ${tr(n === 1 ? 'día' : 'días')}` : '____',
  };
}
const SIGNS = `Signos vitales: {{signos}}
Signos medidos el {{medidos}}`;
const CHART = `Antecedentes: {{antecedentes_c}}
Alergias: {{alergias_c}}`;

export const CERTIFICATES: DocTemplate[] = [
  {
    id: 'buena-salud', title: 'Certificado de salud', tag: 'Certificado médico', specialty: 'todas', group: 'certificado', short: 'Salud', omitEmpty: OMIT,
    description: 'Piscina, deportes, carnet u otro uso. No lleva datos del trabajo.',
    fields: [
      { id: 'apto_para', label: 'Para', kind: 'select', options: ['usar la piscina', 'practicar deportes', 'realizar actividad física', 'actividades deportivas competitivas', 'actividades escolares', 'actividades laborales', 'tramitar el carnet de conducir', 'otro uso'] },
      { id: 'otro_uso', label: 'Otro uso (si no está en la lista)', kind: 'text', optional: true, placeholder: 'ej.: participar del campamento' },
      aptitude,
      { id: 'observaciones', label: 'Observaciones (opcional)', kind: 'textarea', optional: true },
      { id: 'validez', label: 'Validez (opcional)', kind: 'text', optional: true, placeholder: 'ej.: 6 meses' },
      destino,
      { id: 'con_signos', label: 'Imprimir signos vitales', kind: 'check' },
      ...signFields('con_signos'),
      ...chartFields,
    ],
    derive: (v, c) => ({ ...common(v, c), apto_para: v.otro_uso?.trim() || (v.apto_para === 'otro uso' ? '________' : v.apto_para) }),
    body: `# CERTIFICADO DE SALUD

${INTRO}

Al examen clínico se encuentra **{{aptitud}}** para **{{apto_para}}**.

${SIGNS}

${CHART}

Observaciones: {{observaciones}}

Validez: {{validez}}

${CLOSING}

${ISSUED}`,
  },
  {
    id: 'inspeccion-salud', title: 'Inspección médica de buena salud', tag: 'Inspección médica', specialty: 'todas', group: 'certificado', short: 'Buena salud', omitEmpty: OMIT,
    description: 'Examen clínico general con signos, examen físico y conclusión.',
    fields: [
      { id: 'estado', label: 'Conclusión', kind: 'select', options: ['(elegir)', 'Buen estado de salud al examen clínico', 'Buen estado de salud, con observaciones', 'Requiere estudios o control antes de certificar'] },
      { id: 'examen_c', label: 'Examen físico', kind: 'textarea', optional: true, initial: c => c.examen_fisico, placeholder: 'ej.: piel y mucosas, corazón, pulmones, abdomen, columna' },
      ...signFields(),
      vacunas,
      { id: 'observaciones', label: 'Observaciones (opcional)', kind: 'textarea', optional: true },
      destino,
      ...chartFields,
    ],
    derive: (v, c) => ({ ...common(v, c, true), estado: !v.estado || v.estado.startsWith('(') ? '________' : v.estado }),
    body: `# INSPECCIÓN MÉDICA DE BUENA SALUD

${INTRO}

## Examen clínico
${SIGNS}
{{examen_c}}
Vacunas: {{vacunas}}

${CHART}

**Conclusión:** {{estado}}.

Observaciones: {{observaciones}}

${CLOSING}

${ISSUED}`,
  },
  {
    id: 'salud-escolar', title: 'Inspección médica para colegios', tag: 'Inspección médica escolar', specialty: 'todas', group: 'certificado', short: 'Colegios', omitEmpty: OMIT,
    description: 'Control anual para educación física: aptitud y signos en reposo y después del ejercicio.',
    fields: [
      aptitude,
      { id: 'observaciones', label: 'Observaciones', kind: 'textarea', optional: true },
      { id: 'institucion', label: 'Colegio o escuela (opcional)', kind: 'text', optional: true },
      { id: 'grado', label: 'Grado / curso', kind: 'text', optional: true },
      ...signFields(),
      { id: 'pa2', label: 'Presión después del ejercicio', kind: 'text', half: true, optional: true },
      { id: 'fc2', label: 'Pulso después del ejercicio', kind: 'text', half: true, optional: true },
      { id: 'fr2', label: 'Respiración después del ejercicio', kind: 'text', half: true, optional: true },
      { id: 'sat2', label: 'Saturación después del ejercicio', kind: 'text', half: true, optional: true },
      vacunas,
      { id: 'agudeza', label: 'Agudeza visual / auditiva', kind: 'text', optional: true },
      { id: 'recomendaciones', label: 'Recomendaciones (opcional)', kind: 'textarea', optional: true },
      ...chartFields,
    ],
    derive: (v, c) => {
      const box = (o: string) => (v.aptitud === o ? '☒' : '☐');
      return {
        ...common(v, c, true), c1: box(APT[1]), c2: box(APT[2]), c3: box(APT[3]),
        tabla: [['', 'En reposo', 'Después del ejercicio'], ['Presión arterial (mmHg)', v.pa, v.pa2], ['Frecuencia cardíaca (por minuto)', v.fc, v.fc2], ['Frecuencia respiratoria (por minuto)', v.fr, v.fr2], ['Saturación de oxígeno (%)', v.sat, v.sat2]].map(r => r.map(x => x || '').join('|')).join('\n'),
      };
    },
    body: `# CERTIFICACIÓN MÉDICA PARA LA ACTIVIDAD FÍSICA PEDAGÓGICA, RECREATIVA Y DEPORTIVA

Certifico que **{{paciente}}**, C.I. N° {{ci}}, de {{edad_txt}}, en el examen clínico del día {{fecha}} se encuentra:

{{c1}} **APTO**     {{c2}} **APTO CON OBSERVACIONES**     {{c3}} **NO APTO**

para efectuar actividad física formativa y deportiva recreativa según edad y sexo, en condiciones aceptables, bajo la supervisión del profesor de Educación Física o entrenador.

Institución: {{institucion}}
Grado / curso: {{grado}}

## Observaciones
{{observaciones}}
${CHART}

## Examen
Peso: {{peso}} kg · Talla: {{talla}} cm
[[tabla]]
Signos medidos el {{medidos}}
Vacunas: {{vacunas}}
Agudeza visual y auditiva: {{agudeza}}

## Recomendaciones
{{recomendaciones}}

El presente certificado deja constancia solo del estado actual y no es pronóstico vital.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'enfermedad', title: 'Certificado de enfermedad', tag: 'Certificado médico', specialty: 'todas', group: 'certificado', short: 'Enfermedad', omitEmpty: OMIT,
    description: 'Certifica un diagnóstico, con su estado y tratamiento si hace falta.',
    fields: [
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'textarea', initial: c => c.diagnostico, choices: fromChart },
      DX_MODE,
      { id: 'desde_cuando', label: 'Desde cuándo (opcional)', kind: 'text', optional: true, placeholder: 'ej.: 2019' },
      { id: 'situacion', label: 'Estado', kind: 'select', options: ['(no poner)', 'en tratamiento y control', 'en estudio', 'en recuperación', 'estable'] },
      { id: 'con_med', label: 'Imprimir el tratamiento', kind: 'check' },
      { id: 'medicacion', label: 'Tratamiento', kind: 'textarea', showIf: 'con_med', optional: true, initial: c => c.medicacion },
      { id: 'recomendaciones', label: 'Recomendaciones (opcional)', kind: 'textarea', optional: true },
      destino,
    ],
    derive: v => ({
      diagnostico: dxShown(v.diagnostico, v.modo_dx) || '________', dx_aut: dxAuth(dxShown(v.diagnostico, v.modo_dx)),
      situacion: !v.situacion || v.situacion.startsWith('(') ? '' : v.situacion, medicacion: v.con_med === 'si' ? v.medicacion || '' : '',
    }),
    body: `# CERTIFICADO MÉDICO

${INTRO}

Diagnóstico: **{{diagnostico}}**
Desde: {{desde_cuando}}
Estado actual: {{situacion}}

## Tratamiento
{{medicacion}}

## Recomendaciones
{{recomendaciones}}

{{dx_aut}}

${ISSUED}`,
  },
  {
    id: 'posee', title: 'Constancia de poseer o no poseer una enfermedad', tag: 'Constancia médica', specialty: 'todas', group: 'certificado', short: 'Posee / no posee',
    description: 'Dice si el paciente tiene o no una enfermedad y en qué se basa.',
    fields: [
      { id: 'tipo', label: 'El paciente', kind: 'select', options: ['(elegir)', 'Posee', 'No posee'] },
      { id: 'enfermedad', label: 'Enfermedad', kind: 'text', placeholder: 'ej.: enfermedad infectocontagiosa', choices: fromChart },
      DX_MODE,
      { id: 'base', label: 'Según', kind: 'select', options: ['el examen clínico', 'el examen clínico y los estudios presentados', 'los datos de la historia clínica'] },
      { id: 'estudios_c', label: 'Estudios y fecha (opcional)', kind: 'textarea', optional: true, initial: c => c.estudios_hechos, placeholder: 'ej.: VDRL no reactivo, 02/01/2027' },
      destino,
    ],
    derive: v => {
      const yes = v.tipo === 'Posee', shown = yes ? dxShown(v.enfermedad, v.modo_dx) : (v.enfermedad || '').trim();
      return { posee: yes ? 'posee diagnóstico de' : v.tipo === 'No posee' ? 'no presenta evidencia de' : '________', enfermedad: shown || '________', dx_aut: yes ? dxAuth(shown) : '' };
    },
    body: `# CONSTANCIA MÉDICA

${INTRO}

Según {{base}}, a la fecha {{posee}} **{{enfermedad}}**.

Estudios: {{estudios_c}}

{{dx_aut}}

${ISSUED}`,
  },
  {
    id: 'constancia', title: 'Constancia de atención médica', tag: 'Constancia', specialty: 'todas', group: 'certificado', short: 'Atención médica',
    description: 'Asistió tal día y horario, para permiso del trabajo o del colegio. No lleva diagnóstico.',
    fields: [
      visitKind, ...hours,
      { id: 'acompanante', label: 'Acompañante (opcional)', kind: 'text', optional: true, placeholder: 'ej.: su madre, María López, C.I. 1.234.567' },
      destino,
    ],
    body: `# CONSTANCIA DE ATENCIÓN MÉDICA

Dejo constancia de que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, asistió a {{atencion}} en {{lugar}} el día {{fecha_larga}}, de {{hora_desde}} a {{hora_hasta}} horas.

Concurrió con: {{acompanante}}.

${ISSUED}`,
  },
  {
    id: 'reposo', title: 'Certificado de reposo', tag: 'Certificado médico', specialty: 'todas', group: 'certificado', short: 'Reposo',
    description: 'Días de reposo, desde y hasta, con o sin diagnóstico.',
    fields: [
      { id: 'dias', label: 'Días de reposo', kind: 'number', half: true, initial: () => '2' },
      { id: 'desde', label: 'Desde', kind: 'date', half: true, initial: c => displayToIso(c.fecha) },
      { id: 'tipo', label: 'Tipo', kind: 'select', options: ['reposo', 'reposo absoluto', 'reposo relativo', 'reposo domiciliario'] },
      DX_MODE,
      { id: 'diagnostico', label: 'Diagnóstico', kind: 'text', initial: c => c.diagnostico, choices: fromChart },
      { ...destino, optional: true, label: 'Para presentar ante (opcional)', initial: undefined, placeholder: 'ej.: su lugar de trabajo' },
    ],
    derive: v => {
      const shown = dxShown(v.diagnostico, v.modo_dx);
      return { ...period(v), dx_texto: shown ? `, ${tr('con diagnóstico')} ${shown}` : '', dx_aut: dxAuth(shown) };
    },
    body: `# CERTIFICADO MÉDICO

Certifico que {{paciente_a}} **{{paciente}}**, C.I. N° {{ci}}, de {{edad_txt}}, fue {{evaluado_a}} en consulta el día {{fecha}}{{dx_texto}}.

Por tal motivo se indica **{{tipo}} por {{dias_txt}}**, desde el {{desde}} hasta el {{hasta}} inclusive.

{{dx_aut}}

A solicitud del interesado y para ser presentado ante {{destino}}.

{{ciudad}}, {{fecha_larga}}.`,
  },
  {
    id: 'acompanamiento', title: 'Constancia de acompañamiento a familiar', tag: 'Constancia', specialty: 'todas', group: 'certificado', short: 'Acompañante',
    description: 'Para el familiar que acompañó o cuida al paciente. No lleva diagnóstico.',
    fields: [
      { id: 'familiar', label: 'Nombre del familiar', kind: 'text' },
      { id: 'fam_ci', label: 'C.I. del familiar', kind: 'text', half: true },
      { id: 'vinculo', label: 'Vínculo con el paciente', kind: 'text', half: true, placeholder: 'ej.: hijo, madre, tutor legal' },
      visitKind, ...hours,
      { id: 'con_dias', label: 'Indicar días de cuidado del paciente', kind: 'check' },
      { id: 'dias', label: 'Días', kind: 'number', half: true, showIf: 'con_dias', optional: true },
      { id: 'desde', label: 'Desde', kind: 'date', half: true, showIf: 'con_dias', initial: c => displayToIso(c.fecha) },
      destino,
    ],
    omitEmpty: ['dias_txt'],
    derive: v => { const p = period(v); return { ...p, dias_txt: v.con_dias === 'si' ? p.dias_txt || '____' : '' }; },
    body: `# CONSTANCIA DE ACOMPAÑAMIENTO A FAMILIAR

Dejo constancia de que **{{familiar}}**, C.I. N° {{fam_ci}}, acompañó {{al_paciente}} **{{paciente}}**, C.I. N° {{ci}}, a {{atencion}} en {{lugar}} el día {{fecha_larga}}, de {{hora_desde}} a {{hora_hasta}} horas.

Vínculo con el paciente: {{vinculo}}.

El paciente necesita el cuidado de su familiar por {{dias_txt}}, desde el {{desde}} hasta el {{hasta}} inclusive.

${ISSUED}`,
  },
];

const plain = (x?: string) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Avisos para el médico antes de firmar (no se imprimen). */
export function certificateWarnings(t: DocTemplate, v: Record<string, string>, c: DocContext, examined: boolean): string[] {
  if (!CERTIFICATES.some(x => x.id === t.id)) return [];
  const out: string[] = [];
  const verdict = v.aptitud ?? v.estado ?? (t.id === 'posee' ? v.tipo : undefined);
  if (verdict !== undefined && (!verdict || verdict.startsWith('('))) out.push('Falta elegir la conclusión.');
  if (/con observaciones$/.test(verdict || '') && !has(v.observaciones)) out.push('Eligió «con observaciones»: escriba cuáles.');
  if (v.apto_para === 'otro uso' && !has(v.otro_uso)) out.push('Falta escribir para qué es el certificado.');
  const dxField = t.id === 'posee' ? (v.tipo === 'Posee' ? v.enfermedad : '') : t.fields.includes(DX_MODE) ? v.diagnostico : '';
  if (v.modo_dx === DX_MODES[0] && has(dxField) && dxCodes(dxField).rest.length) out.push(`Sin código CIE-10, no sale en la hoja: ${dxCodes(dxField).rest.join('; ')}`);
  if (t.id === 'enfermedad' && !dxShown(v.diagnostico, v.modo_dx)) out.push('El diagnóstico queda en blanco en la hoja.');
  if (t.id === 'posee' && v.tipo === 'No posee') {
    const word = plain(v.enfermedad).replace(/\(.*/, '').trim();
    const found = word.length > 3 ? fromChart(c).filter(x => plain(x).includes(word)) : [];
    if (found.length) out.push(`La ficha dice lo contrario: ${found.join('; ')}`);
    if (!has(v.estudios_c)) out.push('Para decir «no posee», anote el estudio que lo respalda y su fecha, si corresponde.');
  }
  if (t.id === 'reposo' && v.desde && v.desde < displayToIso(c.fecha)) out.push('El reposo empieza antes de la consulta: confirme la fecha.');
  const attendance = t.id === 'constancia' || t.id === 'acompanamiento';
  if (!examined && attendance) out.push('No hay una atención de esta fecha en la ficha: confirme el día.');
  if (!examined && !attendance) out.push('No hay un examen de esta fecha en la ficha. Examine al paciente antes de firmar.');
  if (!t.fields.some(f => f.id === 'con_ant')) return out;
  const signsOn = !t.fields.some(f => f.id === 'con_signos') || v.con_signos === 'si';
  const measured = v.fecha_signos ? isoToDisplay(v.fecha_signos) : '';
  if (signsOn && measured && measured !== c.fecha && [v.pa, v.fc, v.fr, v.sat, v.peso].some(has)) out.push(`Signos del ${measured}: mídalos de nuevo o deje esa fecha.`);
  if (c.antecedentes_ficha) out.push(`Antecedentes en la ficha: ${c.antecedentes_ficha}`);
  if (c.alergias_ficha) out.push(`Alergias en la ficha: ${c.alergias_ficha}`);
  return out;
}
