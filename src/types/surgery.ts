/**
 * Cirugía en la que participó el médico, para controlar sus honorarios con el sanatorio o el seguro.
 * No guarda la descripción quirúrgica (esa va en el protocolo); solo lo necesario para cobrar.
 */
export type SurgeryRole = 'Cirujano' | 'Ayudante' | 'Anestesiólogo' | 'Instrumentador' | 'Otro';
export const SURGERY_ROLES: SurgeryRole[] = ['Cirujano', 'Ayudante', 'Anestesiólogo', 'Instrumentador', 'Otro'];

export interface Surgery {
  id: string;
  date: string;          // aaaa-mm-dd
  procedure: string;     // nombre de la cirugía
  place: string;         // sanatorio / hospital
  coverage: string;      // 'Particular' o nombre del seguro
  role: SurgeryRole;
  amount: number;        // honorario del médico
  paidAt?: string;       // aaaa-mm-dd en que se cobró
  notes?: string;
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}
