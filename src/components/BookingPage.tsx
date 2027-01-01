import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, Clock, Loader2, MapPin } from 'lucide-react';
import { decodeData, hashParam } from '../data/intake';
import { bookingDays, bookingSlots } from '../data/booking';
import type { BookingInvite, BookingRequest } from '../data/booking';
import { PatientIntakeForm } from './PatientIntakeForm';
import { setLocale } from '../i18n';

const chip = (on: boolean) => `rounded-2xl border-2 transition ${on ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'}`;
const fmtMoney = (v: number, c: BookingInvite['c']) => (c === 'BRL' ? `R$ ${v.toLocaleString('pt-BR')}` : `Gs. ${v.toLocaleString('es-PY')}`);

/** Página pública de turnos (#turnos=…): el paciente elige lugar, día y hora y después llena su ficha. */
export const BookingPage: React.FC = () => {
  const [inv, setInv] = useState<BookingInvite | null>(null);
  const [bad, setBad] = useState(false);
  const [placeId, setPlaceId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState<string | null>(null);
  const [step, setStep] = useState<'pick' | 'form'>('pick');

  useEffect(() => {
    const code = hashParam('turnos');
    if (!code) { setBad(true); return; }
    decodeData<BookingInvite>(code).then(async v => {
      if (v.l === 'pt') await setLocale({ lang: 'pt', currency: v.c });
      document.title = v.d ? `Turnos · ${v.d}` : 'Turnos';
      setInv(v);
      if (v.places.length === 1) setPlaceId(v.places[0].id);
    }).catch(() => setBad(true));
  }, []);

  const place = inv?.places.find(p => p.id === placeId) || null;
  const days = useMemo(() => (place ? bookingDays(place) : []), [place]);
  const slots = useMemo(() => (place && date ? bookingSlots(place, date) : []), [place, date]);
  const lang = inv?.l === 'pt' ? 'pt-BR' : 'es-PY';
  const dayLabel = (iso: string) => { const d = new Date(`${iso}T12:00:00`); return { wd: d.toLocaleDateString(lang, { weekday: 'short' }).replace('.', ''), dm: d.toLocaleDateString(lang, { day: 'numeric', month: 'short' }).replace('.', '') }; };

  if (bad) return <Shell><p className="text-center text-slate-600 mt-20">El enlace está incompleto. Pídale al consultorio que se lo mande de nuevo.</p></Shell>;
  if (!inv) return <Shell><div className="flex justify-center mt-20 text-slate-500"><Loader2 className="animate-spin" /></div></Shell>;

  if (step === 'form' && place && date && time !== null) {
    const booking: BookingRequest = { date, time, placeId: place.id, place: place.n };
    const dl = new Date(`${date}T12:00:00`).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' });
    return (
      <Shell>
        <div className="max-w-2xl mx-auto mb-4">
          <button type="button" onClick={() => setStep('pick')} className="text-sm font-semibold text-slate-500 flex items-center gap-1"><ArrowLeft size={16} /> Cambiar día u hora</button>
          <div className="mt-2 rounded-2xl bg-teal-700 text-white px-4 py-3">
            <div className="text-xs uppercase tracking-wide opacity-80">Turno que va a pedir</div>
            <div className="text-lg font-extrabold capitalize">{dl}{time ? ` · ${time}` : ''}</div>
            <div className="text-sm opacity-90">{place.n}{place.a ? ` · ${place.a}` : ''}</div>
          </div>
        </div>
        <PatientIntakeForm doctor={inv.d} mode="phone" doctorWhatsApp={inv.w} seed={{ booking }} />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="max-w-2xl mx-auto space-y-5" data-testid="turnos-online">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{inv.d || 'Turnos'}</h1>
          {inv.e ? <p className="text-slate-600">{inv.e}</p> : null}
          <p className="text-sm text-slate-500 mt-1">Elija dónde, qué día y a qué hora. Después complete sus datos.</p>
        </div>

        {!inv.places.length ? <p className="text-center text-slate-500">Por ahora no hay horarios cargados. Escriba al consultorio por WhatsApp.</p> : null}

        {inv.places.length > 1 || place ? (
          <section className="space-y-2">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><MapPin size={18} className="text-teal-700" /> Lugar</h2>
            {inv.places.map(p => (
              <button key={p.id} type="button" onClick={() => { setPlaceId(p.id); setDate(''); setTime(null); }} className={`w-full text-left p-3 ${chip(p.id === placeId)}`}>
                <div className="font-bold">{p.n}</div>
                {p.a ? <div className="text-xs text-slate-500">{p.a}</div> : null}
                {p.p.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {p.p.map(c => <span key={c.n} className="text-xs rounded-full bg-white ring-1 ring-slate-200 px-2 py-0.5 text-slate-700">{c.n}{c.v ? `: ${fmtMoney(c.v, inv.c)}` : ''}</span>)}
                  </div>
                ) : null}
              </button>
            ))}
          </section>
        ) : null}

        {place ? (
          <section className="space-y-2">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><CalendarDays size={18} className="text-teal-700" /> Día</h2>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {days.map(d => { const l = dayLabel(d); return (
                <button key={d} type="button" onClick={() => { setDate(d); setTime(null); }} className={`shrink-0 w-[72px] py-2 text-center ${chip(d === date)}`}>
                  <div className="text-xs font-semibold capitalize">{l.wd}</div><div className="font-extrabold">{l.dm}</div>
                </button>
              ); })}
              {!days.length ? <p className="text-sm text-slate-500">No hay días libres en las próximas semanas.</p> : null}
            </div>
          </section>
        ) : null}

        {place && date ? (
          <section className="space-y-2">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2"><Clock size={18} className="text-teal-700" /> Hora</h2>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {slots.map(s => (
                <button key={s.time || 'llegada'} type="button" onClick={() => setTime(s.time)} className={`${s.time ? '' : 'col-span-4 sm:col-span-6'} py-2.5 font-bold ${chip(time === s.time)}`}>{s.label}</button>
              ))}
            </div>
            <p className="text-xs text-slate-500">El consultorio le confirma por WhatsApp. Si esa hora ya está ocupada, le propone otra.</p>
          </section>
        ) : null}

        <button type="button" disabled={!place || !date || time === null} onClick={() => setStep('form')} className="w-full py-4 rounded-full bg-teal-700 disabled:opacity-40 text-white text-lg font-extrabold" data-testid="turnos-seguir">Seguir</button>
      </div>
    </Shell>
  );
};

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#f5f7fb] px-3 py-6 sm:py-10">{children}<p className="text-center text-[11px] text-slate-400 mt-8">Vitafolio</p></div>
);
