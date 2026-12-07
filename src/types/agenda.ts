/** Turno de la agenda. */
export type AppointmentStatus = 'pendiente' | 'confirmado' | 'atendido' | 'no-vino' | 'cancelado';

export interface Appointment {
  id: string;
  date: string;        // aaaa-mm-dd
  time: string;        // HH:MM; vacío = por orden de llegada
  order?: number;      // número de llegada (modo orden de llegada)
  placeId: string;
  patientId?: string;  // si ya tiene ficha
  name: string;
  phone?: string;
  visitType: 'consulta' | 'control';
  modality?: 'presencial' | 'domicilio' | 'telematica';
  address?: string;    // para visita domiciliaria
  videoLink?: string;  // enlace de la videoconsulta (Meet, Jitsi, Zoom…)
  coverageId?: string;
  notes?: string;
  status: AppointmentStatus;
  remindedAt?: string; // cuándo se le mandó el recordatorio por WhatsApp
  createdAt: string;
  editedAt: string;
  deleted?: boolean;   // borrado (se guarda la marca para que no reaparezca al sincronizar)
}
