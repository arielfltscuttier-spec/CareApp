/**
 * Turnos desde las redes: el médico comparte un enlace (#turnos=…) con sus lugares, días, horarios y precios.
 * El paciente elige lugar, día y hora, llena la ficha previa y lo manda por WhatsApp; al médico le llega
 * como ficha previa con el turno pedido. Sin servidor: el paciente no ve qué horas ya están ocupadas
 * (el médico lo ajusta al confirmar).
 *
 * Opiniones: después de la consulta el médico manda otro enlace (#opinion=…); la respuesta vuelve por WhatsApp.
 */
import type { DoctorProfile } from '../config/doctor';
import { PERSONAL_PLACE, listPlaces, placeSettings } from '../config/practice';
import { encodeData, encodeSync } from './intake';
import { getCurrency, getLang } from '../i18n';
import { waNumber } from '../services/pdfShare';

export interface BookingPlace {
  id: string;
  n: string;                                   // nombre
  a?: string;                                  // dirección
  p: Array<{ n: string; v: number }>;          // coberturas con precio de consulta
  s: Array<{ d: number[]; f: string; t: string; m: 'hora' | 'llegada'; q: number }>; // horarios
}
export interface BookingInvite { d: string; e?: string; w: string; l: 'es' | 'pt'; c: 'PYG' | 'BRL'; places: BookingPlace[] }
export interface BookingRequest { date: string; time: string; placeId: string; place: string }

/** Datos públicos del médico para la página de turnos (solo lugares privados con horario cargado). */
export function bookingInvite(profile: DoctorProfile): BookingInvite {
  const places: BookingPlace[] = [];
  for (const pl of listPlaces(profile)) {
    const ps = placeSettings(profile, pl.id);
    if (ps.kind === 'publico' || !ps.schedules.length) continue;
    const lh = profile.letterheads.find(l => l.id === pl.id);
    const addr = pl.id === PERSONAL_PLACE ? profile.address : (lh?.lines || '').split('\n').map(x => x.trim()).find(x => /\d|calle|av\.|avenida|rua|esq/i.test(x)) || '';
    places.push({
      id: pl.id, n: pl.id === PERSONAL_PLACE ? (profile.address ? 'Consultorio' : 'Consultorio particular') : pl.name, a: addr || undefined,
      p: ps.coverages.filter(c => c.name.trim()).map(c => ({ n: c.name.trim(), v: Number(c.consult) || 0 })),
      s: ps.schedules.map(s => ({ d: s.days, f: s.from, t: s.to, m: s.mode, q: s.slotMinutes || 20 })),
    });
  }
  return { d: profile.name || '', e: profile.specialty || undefined, w: waNumber(profile.phone || ''), l: getLang(), c: getCurrency(), places };
}

export const bookingLink = async (profile: DoctorProfile) => `${window.location.origin}/#turnos=${await encodeData(bookingInvite(profile))}`;

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmm = (n: number) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;

/** Próximos días con atención en ese lugar (desde mañana si hoy ya pasó el horario). */
export function bookingDays(place: BookingPlace, count = 21, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < 60 && out.length < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const iso = isoOf(d);
    if (bookingSlots(place, iso, now).length) out.push(iso);
  }
  return out;
}

/** Horas ofrecidas ese día. '' = por orden de llegada. */
export function bookingSlots(place: BookingPlace, iso: string, now = new Date()): Array<{ time: string; label: string }> {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  const isToday = isoOf(now) === iso;
  const nowMin = now.getHours() * 60 + now.getMinutes() + 60; // al menos una hora de margen
  const out: Array<{ time: string; label: string }> = [];
  for (const s of place.s) {
    if (!s.d.includes(day.getDay())) continue;
    if (s.m === 'llegada') {
      if (!isToday || mins(s.t) > nowMin) out.push({ time: '', label: `Por orden de llegada, de ${s.f} a ${s.t}` });
      continue;
    }
    for (let t = mins(s.f); t + Math.max(5, s.q) <= mins(s.t); t += Math.max(5, s.q)) if (!isToday || t > nowMin) out.push({ time: hhmm(t), label: hhmm(t) });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

// ------------------------------------------------------------------
// Opiniones
// ------------------------------------------------------------------
export interface ReviewInvite { d: string; w: string; l: 'es' | 'pt'; n?: string; pid?: string; v?: string }
export interface ReviewAnswers {
  pid?: string; name?: string; visit?: string;  // vienen del enlace
  stars: number;                                 // 1 a 5
  recommend: 'si' | 'talvez' | 'no' | '';
  price: 'justo' | 'elevado' | 'economico' | '';
  care: 'muy-buena' | 'buena' | 'regular' | 'mala' | '';
  wait: 'poca' | 'normal' | 'mucha' | '';
  comment: string;
}
export interface PatientReview extends ReviewAnswers { id: string; receivedAt: string; editedAt: string; deleted?: boolean }

export const reviewLink = (inv: ReviewInvite) => `${window.location.origin}/#opinion=${encodeSync(inv)}`;
export const reviewAnswerLink = async (a: ReviewAnswers) => {
  const slim = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== '' && v !== undefined));
  return `${window.location.origin}/#opino=${await encodeData(slim)}`;
};

export const RECOMMEND_LABEL: Record<string, string> = { si: 'Sí', talvez: 'Tal vez', no: 'No' };
export const PRICE_LABEL: Record<string, string> = { economico: 'Económico', justo: 'Justo', elevado: 'Elevado' };
export const CARE_LABEL: Record<string, string> = { 'muy-buena': 'Muy buena', buena: 'Buena', regular: 'Regular', mala: 'Mala' };
export const WAIT_LABEL: Record<string, string> = { poca: 'Poca', normal: 'Normal', mucha: 'Mucha' };

export function reviewStats(list: PatientReview[]) {
  const n = list.length;
  const avg = n ? list.reduce((a, r) => a + (Number(r.stars) || 0), 0) / n : 0;
  const count = (k: keyof ReviewAnswers, v: string) => list.filter(r => r[k] === v).length;
  const rec = list.filter(r => r.recommend).length;
  return {
    n, avg, recommendPct: rec ? Math.round((count('recommend', 'si') / rec) * 100) : null,
    price: { economico: count('price', 'economico'), justo: count('price', 'justo'), elevado: count('price', 'elevado') },
    care: { 'muy-buena': count('care', 'muy-buena'), buena: count('care', 'buena'), regular: count('care', 'regular'), mala: count('care', 'mala') },
    wait: { poca: count('wait', 'poca'), normal: count('wait', 'normal'), mucha: count('wait', 'mucha') },
    stars: [5, 4, 3, 2, 1].map(s => ({ s, n: list.filter(r => r.stars === s).length })),
  };
}
