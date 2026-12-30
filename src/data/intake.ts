/**
 * Ficha previa: el paciente completa sus datos y antecedentes desde su celular (o en la tablet del consultorio).
 *
 * Sin servidor: el médico le manda por WhatsApp un enlace (#previa=…) con su nombre y su número.
 * El paciente llena la ficha en su celular y, al terminar, se abre WhatsApp con un mensaje para el médico
 * que trae otro enlace (#llego=…) con las respuestas comprimidas. Al tocarlo, Vitafolio las muestra para revisar
 * y cargar en la ficha. Los datos viajan dentro del mensaje de WhatsApp (cifrado), no pasan por ningún servidor
 * (lo que va después de # no se manda a la página).
 */
import type { Patient, StructuredAntecedent } from '../types/clinical';
import { calculateAgeFromBirthDate } from '../types/clinical';

export interface IntakeAnswers {
  name: string;
  ci: string;
  birth: string;           // aaaa-mm-dd
  gender: 'F' | 'M' | 'O' | '';
  phone: string;
  email: string;
  address: string;
  motive: string;
  allergies: string;       // vacío + noAllergies = "Niega alergias"
  noAllergies?: boolean;
  meds: string;
  conditions: string[];    // claves de CONDITIONS
  otherConditions: string;
  surgeries: string;
  smoker: 'si' | 'no' | 'ex' | '';
  pregnant: 'si' | 'no' | '';
  source: string;
  accept: boolean;         // declara que es verdad y acepta que el médico guarde sus datos
  consent?: boolean;       // autoriza el uso de sus datos de salud (casilla aparte, nunca marcada de antemano)
  consentAt?: string;      // ISO: cuándo tocó «Terminar» con la casilla marcada
  consentVersion?: string; // versión del aviso de privacidad que tenía delante
  sign?: string;           // firma en pantalla (solo en la tablet del consultorio)
  booking?: import('./booking').BookingRequest; // turno pedido desde el enlace de turnos
}

export interface IntakeRecord extends IntakeAnswers {
  id: string;
  receivedAt: string;      // ISO
  via: 'whatsapp' | 'tablet';
  editedAt: string;
}

/** Enfermedades para marcar: [clave, texto, código CIE-10 que se agrega a los antecedentes]. */
export const CONDITIONS: Array<[string, string, string]> = [
  ['hta', 'Presión alta', 'I10'],
  ['dm', 'Diabetes', 'E11.9'],
  ['col', 'Colesterol alto', 'E78.5'],
  ['corazon', 'Enfermedad del corazón', 'I51.9'],
  ['asma', 'Asma o bronquitis crónica', 'J45.9'],
  ['tiroides', 'Problemas de tiroides', 'E07.9'],
  ['renal', 'Enfermedad de los riñones', 'N18.9'],
  ['higado', 'Hepatitis o hígado graso', 'K76.9'],
  ['coag', 'Problemas de coagulación', 'D68.9'],
  ['epilepsia', 'Epilepsia o convulsiones', 'G40.9'],
  ['animo', 'Depresión o ansiedad', 'F41.9'],
  ['cancer', 'Cáncer (actual o pasado)', 'Z85.9'],
];

/** Cómo conoció al médico (también se usa en la ficha del paciente y en Estadísticas). */
export const PATIENT_SOURCES = [
  'Instagram', 'Facebook', 'TikTok', 'Google', 'Recomendación de un paciente', 'Familiar o amigo', 'Otro médico', 'Seguro médico', 'Pasó por el lugar', 'Otro',
];

export interface IntakeInvite { d: string; w: string; l: 'es' | 'pt'; n?: string }

export const emptyAnswers = (seed: Partial<IntakeAnswers> = {}): IntakeAnswers => ({
  name: '', ci: '', birth: '', gender: '', phone: '', email: '', address: '', motive: '', allergies: '', meds: '', conditions: [],
  otherConditions: '', surgeries: '', smoker: '', pregnant: '', source: '', accept: false, ...seed,
});

// ------------------------------------------------------------------
// Texto ↔ enlace (JSON comprimido en base64url)
// ------------------------------------------------------------------
const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
};
const pipe = async (bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>) =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());

export async function encodeData(obj: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== 'undefined') {
    try { return 'z' + b64url(await pipe(raw, new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>)); } catch { /* sin compresión */ }
  }
  return 'j' + b64url(raw);
}

/** Versión sin comprimir y al instante (para enlaces cortos que se arman al tocar un botón). */
export const encodeSync = (obj: unknown) => 'j' + b64url(new TextEncoder().encode(JSON.stringify(obj)));

export async function decodeData<T>(s: string): Promise<T> {
  const kind = s[0], body = fromB64url(s.slice(1));
  const bytes = kind === 'z' ? await pipe(body, new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>) : body;
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

const base = () => `${window.location.origin}/`;
export const inviteLink = async (inv: IntakeInvite) => `${base()}#previa=${await encodeData(inv)}`;
export const answersLink = async (a: IntakeAnswers) => {
  const { sign: _sign, ...rest } = a; // la firma no entra en el mensaje (muy larga)
  const slim = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== '' && v !== false && !(Array.isArray(v) && !v.length)));
  return `${base()}#llego=${await encodeData(slim)}`;
};

/** Lee el enlace con el que se abrió la app. */
export function hashParam(name: 'previa' | 'llego' | 'turnos' | 'opinion' | 'opino'): string | null {
  const m = new RegExp(`[#&]${name}=([A-Za-z0-9_-]+)`).exec(window.location.hash || '');
  return m ? m[1] : null;
}

// ------------------------------------------------------------------
// Pasar las respuestas a la ficha
// ------------------------------------------------------------------

const norm = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const digits = (s: string) => (s || '').replace(/\D/g, '');

/** Paciente que coincide (por C.I., o por nombre y fecha de nacimiento / nombre igual). */
export function findMatch(list: Patient[], a: IntakeAnswers): Patient | null {
  const ci = digits(a.ci);
  if (ci) { const p = list.find(x => digits(x.id) === ci); if (p) return p; }
  const n = norm(a.name);
  if (!n) return null;
  return list.find(x => norm(x.fullName) === n && (!a.birth || !x.birthDate || x.birthDate === a.birth)) || null;
}

const allergyText = (a: IntakeAnswers) => a.noAllergies && !a.allergies.trim() ? 'Niega alergias' : a.allergies.trim();
export function conditionLabels(a: IntakeAnswers): string[] {
  return [...a.conditions.map(k => CONDITIONS.find(c => c[0] === k)?.[1] || k), ...(a.otherConditions.trim() ? [a.otherConditions.trim()] : [])];
}
const smokerText = (s: IntakeAnswers['smoker']) => (s === 'si' ? 'Fuma' : s === 'ex' ? 'Ex fumador/a' : s === 'no' ? 'No fuma' : '');

function antecedentsText(a: IntakeAnswers): string {
  return [
    a.meds.trim() && `Medicación habitual (según el paciente): ${a.meds.trim()}`,
    a.surgeries.trim() && `Cirugías: ${a.surgeries.trim()}`,
    smokerText(a.smoker),
    a.pregnant === 'si' ? 'Embarazada o amamantando (según la paciente)' : '',
  ].filter(Boolean).join('. ');
}

function newAntecedents(a: IntakeAnswers, current: StructuredAntecedent[]): StructuredAntecedent[] {
  const have = new Set(current.map(x => (x.code || '').slice(0, 3)));
  return a.conditions.map(k => CONDITIONS.find(c => c[0] === k)).filter((c): c is [string, string, string] => !!c && !have.has(c[2].slice(0, 3)))
    .map(c => ({ code: c[2], name: c[1], time: '', treatment: false }));
}

export interface ApplyResult { patient: Patient; changes: string[] }

/** Une las respuestas con un paciente existente (solo completa lo que falta) o arma uno nuevo. */
export function applyIntake(rec: IntakeRecord, existing: Patient | null, takenIds: string[]): ApplyResult {
  const now = new Date().toISOString();
  const a = rec;
  const changes: string[] = [];
  if (!existing) {
    let id = digits(a.ci) ? a.ci.trim() : `P${Date.now().toString(36).toUpperCase()}`;
    if (takenIds.includes(id)) id = `${id}-${Date.now().toString(36).slice(-3)}`;
    const p: Patient = {
      id, fullName: a.name.trim(), gender: (a.gender || 'O') as Patient['gender'], birthDate: a.birth || undefined, age: a.birth ? calculateAgeFromBirthDate(a.birth) : '',
      phone: a.phone.trim(), origin: a.address.trim(), allergies: allergyText(a), antecedents: antecedentsText(a),
      structuredAntecedents: newAntecedents(a, []), history: [], source: a.source || undefined, intakes: [rec], createdAt: now, updatedAt: now, infoEditedAt: now,
    };
    return { patient: p, changes: ['Paciente nuevo creado con la ficha previa'] };
  }
  const p: Patient = { ...existing, intakes: [...(existing.intakes || []), rec], updatedAt: now };
  const fill = <K extends keyof Patient>(k: K, v: Patient[K], label: string) => {
    if (v && !String(p[k] ?? '').trim()) { p[k] = v; changes.push(label); }
  };
  fill('phone', a.phone.trim(), 'teléfono');
  fill('birthDate', a.birth || undefined, 'fecha de nacimiento');
  if (a.birth && changes.includes('fecha de nacimiento')) p.age = calculateAgeFromBirthDate(a.birth);
  fill('origin', a.address.trim(), 'dirección');
  fill('source', a.source || undefined, 'cómo nos conoció');
  const al = allergyText(a);
  if (al && norm(al) !== norm(p.allergies || '')) {
    if (!String(p.allergies || '').trim() || /^niega/i.test(p.allergies)) p.allergies = al;
    else if (!/^niega/i.test(al)) p.allergies = `${p.allergies}; ${al} (según el paciente)`;
    changes.push('alergias');
  }
  const ants = newAntecedents(a, p.structuredAntecedents || []);
  if (ants.length) { p.structuredAntecedents = [...(p.structuredAntecedents || []), ...ants]; changes.push(`${ants.length} antecedente${ants.length > 1 ? 's' : ''}`); }
  const extra = antecedentsText(a);
  if (extra && !(p.antecedents || '').includes(extra)) { p.antecedents = [p.antecedents, extra].filter(s => String(s || '').trim()).join('\n'); changes.push('medicación y cirugías'); }
  if (changes.some(c => ['teléfono', 'fecha de nacimiento', 'dirección', 'alergias'].includes(c))) p.infoEditedAt = now;
  return { patient: p, changes };
}
