import type { SpecialtyId } from '../config/specialties';
import { tr } from '../i18n';

/** Campos de la consulta que aceptan guías y frases guardadas. */
export type PhraseField = 'hpi' | 'physicalExam' | 'goals';

/** Frase propia del médico (se guarda en su perfil y va con él a todos sus equipos). */
export interface SavedPhrase { id: string; field: PhraseField; text: string; /** Especialidad en la que la guardó: ahí sale primero. */ specialty?: SpecialtyId }

/**
 * PROPUESTA PARA REVISIÓN MÉDICA. Guías para no olvidar nada: son solo los títulos, sin ningún hallazgo escrito.
 * A propósito no dicen «normal»: lo que no se examinó no debe quedar como examinado. El título que queda vacío no se guarda.
 */
const HPI = ['Inicio', 'Evolución', 'Síntomas acompañantes', 'Qué tomó hasta ahora'];
const EXAM = ['Estado general', 'Cabeza y cuello', 'Respiratorio', 'Cardiovascular', 'Abdomen', 'Extremidades', 'Neurológico', 'Piel'];
const GOALS = ['Cuidados', 'Alimentación', 'Actividad', 'Volver antes si'];

const BY_SPECIALTY: Partial<Record<SpecialtyId, { hpi?: string[]; physicalExam?: string[] }>> = {
  cardio: {
    hpi: ['Dolor de pecho', 'Falta de aire', 'Palpitaciones', 'Desmayo', 'Hinchazón de piernas', 'Qué tomó hasta ahora'],
    physicalExam: ['Estado general', 'Ingurgitación yugular', 'Ruidos cardíacos', 'Soplos', 'Pulmones', 'Pulsos', 'Edemas'],
  },
  pediatria: {
    hpi: ['Inicio', 'Fiebre', 'Alimentación', 'Orina y catarsis', 'Contacto con enfermos', 'Qué tomó hasta ahora'],
    physicalExam: ['Estado general', 'Hidratación', 'Fontanela', 'Oídos', 'Garganta', 'Respiratorio', 'Cardiovascular', 'Abdomen', 'Piel', 'Genitales'],
  },
  gineco: {
    hpi: ['Fecha de última menstruación', 'Sangrado', 'Flujo', 'Dolor', 'Anticonceptivo', 'Movimientos fetales'],
    physicalExam: ['Estado general', 'Mamas', 'Abdomen', 'Altura uterina', 'Latidos fetales', 'Especuloscopía', 'Tacto', 'Edemas'],
  },
  cirugia: {
    hpi: ['Inicio', 'Mecanismo del golpe o caída', 'Dolor', 'Qué tomó hasta ahora'],
    physicalExam: ['Estado general', 'Abdomen', 'Herida', 'Zona afectada', 'Movilidad', 'Sensibilidad', 'Pulsos'],
  },
  gastro: {
    hpi: ['Dolor abdominal', 'Náuseas o vómitos', 'Catarsis', 'Sangrado', 'Pérdida de peso', 'Dificultad para tragar', 'Qué tomó hasta ahora'],
    physicalExam: ['Estado general', 'Piel y mucosas', 'Abdomen', 'Hígado y bazo', 'Ruidos intestinales', 'Tacto rectal'],
  },
  estetica: {
    hpi: ['Qué desea mejorar', 'Tratamientos anteriores', 'Reacciones anteriores'],
    physicalExam: ['Zona a tratar', 'Calidad de la piel', 'Asimetrías', 'Cicatrices'],
  },
  plastica: {
    hpi: ['Qué desea mejorar', 'Cirugías anteriores', 'Tabaco', 'Reacciones anteriores'],
    physicalExam: ['Zona a tratar', 'Calidad de la piel', 'Asimetrías', 'Cicatrices', 'Medidas'],
  },
};

export function guideLabels(field: PhraseField, specialty?: SpecialtyId): string[] {
  if (field === 'goals') return GOALS;
  return (specialty && BY_SPECIALTY[specialty]?.[field]) || (field === 'hpi' ? HPI : EXAM);
}

/** La guía lista para completar, un título por renglón. */
export const guideText = (field: PhraseField, specialty?: SpecialtyId): string => guideLabels(field, specialty).map(l => `${tr(l)}: `).join('\n');

const ALL = [...new Set([...HPI, ...EXAM, ...GOALS, ...Object.values(BY_SPECIALTY).flatMap(g => [...(g?.hpi || []), ...(g?.physicalExam || [])])])];

/** Saca los títulos de guía que quedaron sin completar. Un título seguido de texto en el renglón de abajo se respeta. */
export function dropEmptyGuides(text: string): string {
  const titles = new Set(ALL.flatMap(l => [`${l}:`, `${tr(l)}:`]));
  const lines = (text || '').split('\n');
  const title = (l?: string) => l !== undefined && titles.has(l.trim());
  if (!lines.some(title)) return text || '';
  const startsGuide = (l: string) => [...titles].some(t => l.trim().startsWith(t));
  return lines.filter((l, i) => {
    if (!title(l)) return true;
    const next = lines.slice(i + 1).find(x => x.trim());
    return next !== undefined && !startsGuide(next);
  }).join('\n').trim();
}

/** Agrega al final, en renglón aparte, sin tocar lo que ya estaba escrito. */
export const appendText = (prev: string, add: string): string => (!add.trim() ? prev : prev.trim() ? `${prev.replace(/\s+$/, '')}\n${add}` : add);
