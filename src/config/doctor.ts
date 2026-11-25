import { createContext, useContext } from 'react';
import type { PlaceSettings } from './practice';
import { LOGO_CLINIC_CENTER, LOGO_HDPF, LOGO_MSPBS_BANNER } from '../data/defaultLogos';

/** Membrete de una institución (sanatorio, hospital). El membrete "Personal" es el del propio médico. */
export interface Letterhead {
  id: string;
  name: string;      // nombre en la lista de selección
  title: string;     // título grande del encabezado (puede quedar vacío)
  lines: string;     // líneas de texto debajo (una por renglón)
  logo: string;      // logo izquierdo (data URL)
  logoRight: string; // logo derecho (data URL)
  signature?: string; // firma para usar en este lugar (si falta, se usa la personal)
}

/** Secretaria que usa CareApp en su propio equipo, con su cuenta de Google. */
export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'secretaria';
  active: boolean;
  permissionId?: string; // permiso de Drive sobre el archivo compartido (para poder quitarlo)
  createdAt: string;
}

export interface DoctorProfile {
  name: string;
  specialty: string;
  occupationalTitle: string;
  license: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  logo: string;       // imagen en base64 (data URL), opcional
  signature: string;  // firma en base64 (data URL), opcional
  stamp: string;      // sello personal (foto del sello físico), sale en todos los lugares
  defaultFee: number; // arancel de consulta por defecto (Gs.)
  legalHeader: string; // línea legal en la cabecera del certificado laboral
  legalFooter: string; // línea legal al pie del certificado laboral
  letterheads: Letterhead[];
  places: Record<string, PlaceSettings>;
  docTemplates?: import('../data/docTemplates').CustomDocTemplate[]; // plantillas de documentos propias
  docSpecialty?: string; // especialidad elegida para filtrar documentos
  staff?: StaffMember[];  // secretarias con acceso al archivo compartido del consultorio
  sharedFileId?: string;  // archivo del consultorio en el Drive del médico (agenda, datos básicos y cobros)
  calcSpecialties?: string[]; // especialidades elegidas para las calculadoras // atención y precios por lugar (id del membrete o 'personal')
}

export const DEFAULT_DOCTOR: DoctorProfile = {
  name: 'Dr. Felix Ariel Fleitas Cuttier',
  specialty: 'Especialista en Medicina Interna',
  occupationalTitle: 'Medicina Interna & Salud Ocupacional',
  license: '10.010',
  city: 'Ciudad del Este, Alto Paraná, Paraguay',
  address: '',
  phone: '',
  email: '',
  logo: '',
  signature: '',
  stamp: '',
  defaultFee: 150000,
  legalHeader: 'REPÚBLICA DEL PARAGUAY • MTESS • IPS • LEY N° 5804/17',
  legalFooter: 'Documento válido según Decreto N° 14390/92 y Ley 5804/17 - Paraguay.',
  places: {},
  letterheads: [
    { id: 'clinic-center', name: 'Sanatorio Clinic Center', title: 'SANATORIO CLINIC CENTER', lines: '', logo: '', logoRight: LOGO_CLINIC_CENTER },
    { id: 'hdpf', name: 'Hospital Distrital de Presidente Franco', title: '', lines: '', logo: LOGO_MSPBS_BANNER, logoRight: LOGO_HDPF },
  ],
};

export function mergeDoctor(partial?: Partial<DoctorProfile> | null): DoctorProfile {
  const merged = { ...DEFAULT_DOCTOR, ...(partial || {}) };
  if (!Array.isArray(merged.letterheads)) merged.letterheads = DEFAULT_DOCTOR.letterheads;
  if (!merged.places || typeof merged.places !== 'object') merged.places = {};
  return merged;
}

/** Membrete elegido al imprimir (null = el personal del médico). */
export const LetterheadContext = createContext<Letterhead | null>(null);
export const useLetterhead = (): Letterhead | null => useContext(LetterheadContext);

export const DoctorContext = createContext<DoctorProfile>(DEFAULT_DOCTOR);
export const useDoctor = (): DoctorProfile => useContext(DoctorContext);
