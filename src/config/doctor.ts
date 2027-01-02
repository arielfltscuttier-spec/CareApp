import { createContext, useContext } from 'react';
import { isPt } from '../i18n';
import type { Coverage, PlaceSettings } from './practice';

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

/** Diseño del membrete personal: formas y colores del encabezado y pie. */
export interface LetterStyle {
  id: string;          // diseño (ver LETTER_STYLES); 'sencillo' = línea negra de siempre
  color: string;       // color principal (#rrggbb)
  color2?: string;     // color secundario (sin definir = una versión clara del principal)
  watermark?: boolean; // logo muy suave de fondo en el centro de la hoja
}

/** Secretaria que usa Vitafolio en su propio equipo, con su cuenta de Google. */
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
  letterStyle?: LetterStyle; // diseño del membrete personal (sin definir = sencillo)
  places: Record<string, PlaceSettings>;
  insurers?: Coverage[]; // seguros médicos con sus precios (valen en todos los lugares privados)
  docTemplates?: import('../data/docTemplates').CustomDocTemplate[]; // plantillas de documentos propias
  docSpecialty?: string; // especialidad elegida para filtrar documentos
  staff?: StaffMember[];  // secretarias con acceso al archivo compartido del consultorio
  sharedFileId?: string;  // archivo del consultorio en el Drive del médico (agenda, datos básicos y cobros)
  phrases?: import('../data/consultGuides').SavedPhrase[]; // frases propias para completar la consulta
  calcSpecialties?: string[]; // especialidades elegidas para las calculadoras
  country?: CountryCode;      // país donde atiende (textos legales sugeridos)
  language?: 'es' | 'pt';     // idioma de la pantalla (sin definir = el del equipo)
  currency?: 'PYG' | 'BRL';   // moneda de precios y caja (sin definir = según el país)
  aesthetic?: boolean;        // usa fichas de estética (rellenos, toxina botulínica…)
  lots?: import('../types/packages').ProductLot[]; // lotes de productos con su vencimiento
  specialties?: import('./specialties').SpecialtyId[]; // especialidades elegidas al empezar (sin definir = todavía no eligió)
  researchMode?: boolean;     // hace estudios científicos (sin definir = todavía no se le preguntó)
  researchPlan?: ResearchPlan; // lo básico de su estudio
  legalAccepted?: import('../data/legal').LegalAcceptance; // privacidad y términos: versión, fecha y hora en que los aceptó
}

/** Lo básico de un estudio con los propios pacientes. */
export interface ResearchPlan {
  question?: string;          // pregunta de investigación
  population?: string;        // P: a quiénes
  exposure?: string;          // I/E: intervención o exposición
  comparison?: string;        // C: contra qué
  outcome?: string;           // O: desenlace
  design?: string;            // tipo de estudio
  cie10?: string;             // diagnósticos que entran (CIE-10)
  from?: string; to?: string; // período (aaaa-mm-dd)
  inclusion?: string; exclusion?: string;
  variables?: string[];       // grupos de datos que va a juntar
  ethics?: string[];          // pasos de ética cumplidos
  sample?: string;            // tamaño de muestra buscado
  updatedAt?: string;
}

export type CountryCode = 'PY' | 'BR' | 'OTRO';

/** Textos legales sugeridos para el certificado laboral, por país. El médico puede cambiarlos. */
export const COUNTRY_PRESETS: Record<CountryCode, { label: string; legalHeader: string; legalFooter: string }> = {
  PY: {
    label: 'Paraguay',
    legalHeader: 'REPÚBLICA DEL PARAGUAY • MTESS • IPS • LEY N° 5804/17',
    legalFooter: 'Documento válido según Decreto N° 14390/92 y Ley 5804/17 - Paraguay.',
  },
  BR: {
    label: 'Brasil',
    legalHeader: 'REPÚBLICA FEDERATIVA DO BRASIL • ATESTADO DE SAÚDE OCUPACIONAL (ASO) • NR-7',
    legalFooter: 'Documento emitido conforme a Norma Regulamentadora NR-7 (PCMSO) - Brasil.',
  },
  OTRO: { label: 'Otro país', legalHeader: '', legalFooter: '' },
};

/** Perfil vacío: cada médico completa sus datos en Configuración la primera vez. */
export const DEFAULT_DOCTOR: DoctorProfile = {
  name: '',
  specialty: '',
  occupationalTitle: '',
  license: '',
  city: '',
  address: '',
  phone: '',
  email: '',
  logo: '',
  signature: '',
  stamp: '',
  defaultFee: 0,
  legalHeader: '',
  legalFooter: '',
  places: {},
  letterheads: [],
};

/** ¿Falta completar los datos básicos que salen impresos? */
export function profileIncomplete(p: DoctorProfile): boolean {
  return !String(p.name || '').trim() || !String(p.license || '').trim();
}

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

/**
 * Registro profesional para imprimir. Si el médico ya escribió la sigla ("CRM-SP 123456", "RP 9876")
 * se deja tal cual; si puso solo el número se antepone "Reg. Prof. N°" (o "CRM" en portugués).
 */
export function licenseText(license?: string, short = false): string {
  const l = (license || '').trim();
  if (!l) return '';
  if (/^[A-Za-zÀ-ÿ]{2,}/.test(l)) return l;
  if (isPt()) return `CRM ${l}`;
  return short ? `RM ${l}` : `Reg. Prof. N° ${l}`;
}
