import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Copy, ExternalLink, MessageCircle, Star, UserCheck } from 'lucide-react';
import qrcode from 'qrcode-generator';
import type { Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import { ModalShell } from './HospitalShared';
import { useDoctor } from '../config/doctor';
import { bookingInvite, bookingLink, CARE_LABEL, PRICE_LABEL, RECOMMEND_LABEL, reviewStats, WAIT_LABEL } from '../data/booking';
import type { PatientReview, ReviewAnswers } from '../data/booking';
import { placeName } from '../config/practice';
import { waLink } from '../services/pdfShare';
import { appLocale, tr } from '../i18n';
import { isoToDisplay } from '../utils/format';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const btn = 'px-4 py-2.5 rounded-full font-bold flex items-center justify-center gap-2 text-sm';

/** Enlace de turnos para poner en Instagram, Facebook o WhatsApp. */
export const BookingLinkModal: React.FC<{ onClose: () => void; notify: Notify }> = ({ onClose, notify }) => {
  const profile = useDoctor();
  const [link, setLink] = useState('');
  useEffect(() => { void bookingLink(profile).then(setLink); }, [profile]);
  const inv = useMemo(() => bookingInvite(profile), [profile]);
  const svg = useMemo(() => {
    if (!link) return '';
    try { const q = qrcode(0, 'L'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 3, margin: 2, scalable: true }); } catch { return ''; }
  }, [link]);
  return (
    <ModalShell title="Mi enlace de turnos" onClose={onClose}>
      <p className="text-sm text-slate-600">Póngalo en la biografía de Instagram, en Facebook o en su estado de WhatsApp. El paciente ve sus lugares, días, horarios y precios, elige el turno y completa su ficha. Le llega a usted por WhatsApp para confirmar.</p>
      {!profile.phone?.trim() ? <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">Cargue su celular en Configuración (Mis datos): ahí le llegan los pedidos.</p> : null}
      {!inv.places.length ? <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">Todavía no hay horarios cargados. Cárguelos en Agenda → horarios de cada lugar (solo se muestran los lugares privados).</p> : (
        <div className="bg-white rounded-xl border border-slate-200 p-3 text-sm space-y-1" data-testid="turnos-resumen">
          {inv.places.map(p => <div key={p.id}><b>{p.n}</b>: {p.s.length} horario{p.s.length > 1 ? 's' : ''}{p.p[0]?.v ? ` · ${p.p[0].n} ${p.p[0].v.toLocaleString(appLocale())}` : ''}{p.p.length > 1 ? ` y ${p.p.length - 1} cobertura${p.p.length > 2 ? 's' : ''} más` : ''}</div>)}
        </div>
      )}
      <div className="flex flex-col sm:flex-row gap-3 items-center">
        {svg ? <div className="w-36 h-36 shrink-0 bg-white rounded-xl ring-1 ring-slate-200 p-1" dangerouslySetInnerHTML={{ __html: svg }} /> : null}
        <div className="grid gap-2 w-full">
          <button type="button" disabled={!link} onClick={() => { void navigator.clipboard?.writeText(link).then(() => notify('Enlace copiado. Péguelo en su Instagram o donde quiera.', 'success')); }} className={`${btn} bg-teal-700 text-white`} data-testid="turnos-copiar"><Copy size={16} /> Copiar el enlace</button>
          <a href={link || undefined} target="_blank" rel="noreferrer" className={`${btn} ring-1 ring-slate-200 bg-white text-slate-700`}><ExternalLink size={16} /> Ver cómo lo ve el paciente</a>
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Si cambia horarios o precios, copie el enlace de nuevo: el enlace lleva los datos de hoy. El paciente ve sus horarios pero no qué horas ya están ocupadas; si pide una ocupada, se la cambia al confirmar.</p>
    </ModalShell>
  );
};

/** Después de cargar un pedido de turno: confirmarlo (o cambiar la hora) y avisarle al paciente. */
export const BookingConfirmModal: React.FC<{ appt: Appointment; onSave: (a: Appointment) => void; onClose: () => void }> = ({ appt, onSave, onClose }) => {
  const profile = useDoctor();
  const [a, setA] = useState(appt);
  const day = new Date(`${a.date}T12:00:00`).toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const first = a.name.split(/\s+/)[0] || '';
  const text = `${tr('Hola')} ${first}, ${tr('su turno quedó confirmado para el')} ${day}${a.time ? ` ${tr('a las')} ${a.time}` : ` (${tr('por orden de llegada')})`}, ${tr('en')} ${placeName(profile, a.placeId)}. ${tr('Ese día por la mañana le mando un recordatorio.')} ${profile.name || ''}`.trim();
  const changed = a.date !== appt.date || a.time !== appt.time;
  return (
    <ModalShell title="Confirmar el turno" onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0"><CalendarCheck size={22} /></div>
        <p className="text-sm text-slate-600">El turno de <b>{a.name}</b> ya está en su Agenda. Si esa hora está ocupada, cámbiela acá antes de avisarle.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Día</span><input type="date" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" value={a.date} onChange={e => setA({ ...a, date: e.target.value })} /></label>
        <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Hora</span><input type="time" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" value={a.time} onChange={e => setA({ ...a, time: e.target.value })} /></label>
      </div>
      <div className="rounded-xl bg-green-50 border border-green-200 p-3 text-sm text-slate-800 whitespace-pre-wrap" data-testid="turno-mensaje">{text}</div>
      <div className="flex flex-wrap gap-2 justify-end">
        <button type="button" onClick={onClose} className={`${btn} ring-1 ring-slate-200 bg-white text-slate-700`}>Después</button>
        <a href={a.phone ? waLink(a.phone, text) : undefined} target="_blank" rel="noreferrer" onClick={() => { onSave({ ...a, status: 'confirmado', remindedAt: undefined, editedAt: new Date().toISOString() }); setTimeout(onClose, 300); }}
          className={`${btn} bg-green-600 text-white`} data-testid="turno-confirmar"><MessageCircle size={17} /> {changed ? 'Guardar y avisar por WhatsApp' : 'Confirmar por WhatsApp'}</a>
      </div>
    </ModalShell>
  );
};

const Stars: React.FC<{ n: number; size?: number }> = ({ n, size = 15 }) => (
  <span className="inline-flex">{[1, 2, 3, 4, 5].map(i => <Star key={i} size={size} className={i <= Math.round(n) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />)}</span>
);

const reviewLine = (r: ReviewAnswers) => [
  r.recommend && `Recomendaría: ${RECOMMEND_LABEL[r.recommend]}`, r.care && `Atención: ${CARE_LABEL[r.care]}`, r.price && `Precio: ${PRICE_LABEL[r.price]}`, r.wait && `Espera: ${WAIT_LABEL[r.wait]}`,
].filter(Boolean).join(' · ');

/** Llegó una opinión por WhatsApp: se guarda en el paciente. */
export const ReviewImportModal: React.FC<{ answers: ReviewAnswers; patients: Patient[]; onSave: (p: Patient) => void; onClose: () => void }> = ({ answers, patients, onSave, onClose }) => {
  const match = patients.find(p => p.id === answers.pid) || patients.find(p => answers.name && p.fullName.toLowerCase().startsWith(answers.name.toLowerCase())) || null;
  return (
    <ModalShell title="Llegó una opinión" onClose={onClose} footer={<>
      <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold text-slate-600">Ahora no</button>
      <button type="button" disabled={!match} onClick={() => { if (!match) return; const now = new Date().toISOString(); onSave({ ...match, reviews: [...(match.reviews || []), { ...answers, id: `op${Date.now().toString(36)}`, receivedAt: now, editedAt: now }], updatedAt: now }); }}
        className="px-4 py-2 rounded-lg bg-teal-700 disabled:opacity-40 text-white text-sm font-bold flex items-center gap-1.5" data-testid="opinion-guardar"><UserCheck size={16} /> Guardar</button>
    </>}>
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
        <div className="flex items-center gap-2"><Stars n={answers.stars} size={22} /><b className="text-lg">{answers.stars}/5</b></div>
        <div className="text-sm text-slate-700">{reviewLine(answers)}</div>
        {answers.comment ? <p className="text-sm italic text-slate-800">“{answers.comment}”</p> : null}
        <p className="text-xs text-slate-500">{match ? `De ${match.fullName}${answers.visit ? `, consulta del ${isoToDisplay(answers.visit)}` : ''}.` : 'No se encontró el paciente en este equipo.'}</p>
      </div>
    </ModalShell>
  );
};

/** Tarjeta de Estadísticas: cómo califican los pacientes. */
export const ReviewsCard: React.FC<{ patients: Patient[] }> = ({ patients }) => {
  const list = patients.flatMap(p => (p.reviews || []).filter(r => !r.deleted).map(r => ({ ...r, who: p.fullName }))).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)) as Array<PatientReview & { who: string }>;
  const s = reviewStats(list);
  const bar = (n: number, color: string) => <span className="h-2 rounded-full" style={{ width: `${s.n && n ? Math.max(4, (n / s.n) * 100) : 0}%`, background: color }} />;
  return (
    <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0" data-testid="opiniones-stats">
      <h2 className="text-base font-bold text-night-900 mb-3">Cómo te califican tus pacientes</h2>
      {!s.n ? <p className="text-xs text-slate-500">Todavía no hay opiniones. En la Agenda, en un turno atendido, toque la estrella para pedirle la opinión al paciente.</p> : (
        <div className="grid sm:grid-cols-[180px_1fr] gap-4">
          <div className="text-center">
            <div className="text-5xl font-extrabold text-night-900">{s.avg.toFixed(1)}</div>
            <Stars n={s.avg} size={18} />
            <div className="text-xs text-slate-500 mt-1">{s.n} opinión{s.n > 1 ? 'es' : ''}</div>
            {s.recommendPct !== null ? <div className="mt-2 text-sm"><b className="text-teal-700">{s.recommendPct}%</b> lo recomendaría</div> : null}
          </div>
          <div className="space-y-2 text-xs">
            {s.stars.map(x => <div key={x.s} className="flex items-center gap-2"><span className="w-8 text-slate-600">{x.s} ★</span><div className="flex-1 bg-slate-100 rounded-full flex">{bar(x.n, '#f2a600')}</div><span className="w-6 text-right text-slate-600">{x.n}</span></div>)}
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-slate-700">
              <span>Precio: justo {s.price.justo} · elevado <b className={s.price.elevado ? 'text-amber-700' : ''}>{s.price.elevado}</b> · económico {s.price.economico}</span>
              <span>Atención: muy buena {s.care['muy-buena']} · buena {s.care.buena} · regular {s.care.regular} · mala <b className={s.care.mala ? 'text-red-700' : ''}>{s.care.mala}</b></span>
              <span>Espera mucha: {s.wait.mucha}</span>
            </div>
          </div>
        </div>
      )}
      {list.some(r => r.comment) ? (
        <div className="mt-3 border-t border-slate-100 pt-2 space-y-1.5">
          <div className="text-xs font-bold text-slate-600">Qué podrías mejorar</div>
          {list.filter(r => r.comment).slice(0, 6).map(r => <div key={r.id} className="text-sm text-slate-800"><Stars n={r.stars} size={11} /> “{r.comment}” <span className="text-xs text-slate-400">— {r.who.split(/\s+/)[0]}, {new Date(r.receivedAt).toLocaleDateString(appLocale())}</span></div>)}
        </div>
      ) : null}
    </section>
  );
};
