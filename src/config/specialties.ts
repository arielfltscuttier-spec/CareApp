import type { DoctorProfile } from './doctor';
import type { Specialty as CalcSpecialty } from '../data/calculators';
import type { DocSpecialty } from '../data/docTemplates';
import { tr } from '../i18n';

/** Especialidades que el médico elige al empezar. Cada una decide qué fichas ve en el paciente. */
export type SpecialtyId =
  | 'clinica' | 'general' | 'cardio' | 'estetica' | 'plastica'
  | 'pediatria' | 'gineco' | 'cirugia' | 'gastro' | 'otra';

/** Paneles de la ficha del paciente que dependen de la especialidad. */
export type FichaPanel = 'labs' | 'programs' | 'aesthetic' | 'spec';

export interface SpecialtyInfo {
  id: SpecialtyId;
  label: string;
  emoji: string;
  desc: string;          // qué le agrega a la ficha (en palabras simples)
  panels: FichaPanel[];
  soon?: string;         // lo que todavía se está preparando para esta especialidad
  calc: CalcSpecialty[]; // calculadoras que conviene mostrar
  doc: DocSpecialty;     // documentos que conviene mostrar primero
}

export const SPECIALTY_LIST: SpecialtyInfo[] = [
  { id: 'clinica', label: 'Clínica médica', emoji: '🩺', desc: 'Laboratorio y signos por fecha, metas y seguimiento por enfermedad (diabetes, EPOC, insuficiencia cardíaca…).', panels: ['labs', 'programs'], calc: ['clinica', 'uti'], doc: 'clinica' },
  { id: 'general', label: 'Medicina general / familiar', emoji: '👨‍⚕️', desc: 'Lo mismo que clínica: laboratorio, metas y seguimiento de crónicos.', panels: ['labs', 'programs'], calc: ['general', 'clinica'], doc: 'clinica' },
  { id: 'cardio', label: 'Cardiología', emoji: '❤️', desc: 'Laboratorio, metas y seguimiento de insuficiencia cardíaca, fibrilación auricular y presión.', panels: ['labs', 'programs'], calc: ['cardio', 'clinica'], doc: 'cardio' },
  { id: 'estetica', label: 'Medicina estética', emoji: '✨', desc: 'Ficha estética: rellenos, toxina, presupuesto, consentimiento y la cara para marcar a mano.', panels: ['aesthetic'], soon: 'Otros procedimientos estéticos', calc: ['general'], doc: 'plastica' },
  { id: 'plastica', label: 'Cirugía plástica', emoji: '💉', desc: 'Ficha estética, laboratorio, riesgo antes de operar (ASA, Caprini, remedios a suspender), consentimientos de 13 cirugías e inyectables, y protocolo con los pasos de cada técnica.', panels: ['aesthetic', 'labs', 'spec'], calc: ['general'], doc: 'plastica' },
  { id: 'pediatria', label: 'Pediatría', emoji: '🧸', desc: 'Vacunas PY o BR con atrasos, hitos del desarrollo, datos del nacimiento y tamizajes, laboratorio.', panels: ['labs', 'spec'], soon: 'Curvas de crecimiento OMS', calc: ['general'], doc: 'pediatria' },
  { id: 'gineco', label: 'Ginecología y obstetricia', emoji: '🤰', desc: 'Ficha ginecológica con tamizaje, embarazo con semanas y fecha de parto, controles prenatales y serologías.', panels: ['labs', 'spec'], calc: ['obstetricia'], doc: 'obstetricia' },
  { id: 'cirugia', label: 'Cirugía general / traumatología', emoji: '🦴', desc: 'Historia quirúrgica, riesgo antes de operar (ASA, Lee, Caprini, remedios a suspender) y consentimiento de cirugía general.', panels: ['labs', 'spec'], calc: ['general', 'uti'], doc: 'cirugia' },
  { id: 'gastro', label: 'Gastroenterología / endoscopía', emoji: '🔬', desc: 'Historia digestiva con señales de alarma, informe endoscópico, biopsias con aviso si falta el resultado, y consentimiento.', panels: ['labs', 'programs', 'spec'], calc: ['gastro', 'clinica'], doc: 'gastro' },
  { id: 'otra', label: 'Otra especialidad', emoji: '📋', desc: 'Ficha completa de clínica (laboratorio, metas y seguimiento) mientras preparamos la suya.', panels: ['labs', 'programs'], calc: ['general'], doc: 'todas' },
];

export const specialtyInfo = (id: string) => SPECIALTY_LIST.find(s => s.id === id);

/** Especialidades del médico. Si todavía no eligió, se comporta como antes (todo a la vista). */
export function doctorSpecialties(p: DoctorProfile): SpecialtyId[] {
  return (p.specialties || []).filter(id => specialtyInfo(id)) as SpecialtyId[];
}

/** ¿Este panel de la ficha va para este médico? */
export function showsPanel(p: DoctorProfile, panel: FichaPanel): boolean {
  const list = doctorSpecialties(p);
  if (!list.length) return panel === 'aesthetic' ? !!p.aesthetic : true; // médicos que aún no eligieron: como antes
  return list.some(id => specialtyInfo(id)!.panels.includes(panel));
}

/** Sugerencia inicial a partir de lo que el médico ya tenía cargado. */
export function guessSpecialties(p: DoctorProfile): SpecialtyId[] {
  const out: SpecialtyId[] = [];
  const t = (p.specialty || '').toLowerCase();
  if (/cl[ií]nic|interna/.test(t)) out.push('clinica');
  if (/familiar|general/.test(t) && !/cirug/.test(t)) out.push('general');
  if (/cardio/.test(t)) out.push('cardio');
  if (/pediatr/.test(t)) out.push('pediatria');
  if (/gine|obst/.test(t)) out.push('gineco');
  if (/gastro|endosc/.test(t)) out.push('gastro');
  if (/pl[aá]stic/.test(t)) out.push('plastica');
  else if (/cirug|trauma/.test(t)) out.push('cirugia');
  if ((p.aesthetic || /est[eé]tic/.test(t)) && !out.includes('plastica')) out.push('estetica');
  return out;
}

/** Aplica la elección al perfil: fichas, calculadoras y documentos siguen a la especialidad. */
export function applySpecialties(p: DoctorProfile, ids: SpecialtyId[]): DoctorProfile {
  const infos = ids.map(specialtyInfo).filter(Boolean) as SpecialtyInfo[];
  const calc = Array.from(new Set(infos.flatMap(s => s.calc)));
  const main = infos[0];
  return {
    ...p,
    specialties: ids,
    aesthetic: infos.some(s => s.panels.includes('aesthetic')),
    calcSpecialties: calc.length ? calc : p.calcSpecialties,
    docSpecialty: main ? main.doc : p.docSpecialty,
    specialty: String(p.specialty || '').trim() ? p.specialty : infos.filter(s => s.id !== 'otra').map(s => tr(s.label)).join(' · '),
  };
}
