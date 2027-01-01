import React, { useMemo, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Plus, X, Check, CheckCheck, UserX, Ban, MessageCircle, Pencil, FileText, Trash2, Settings2, Search, Clock, ListOrdered, BellRing,
  ClipboardList, Video, Link2, Star,
} from 'lucide-react';
import { BookingLinkModal } from './BookingModals';
import { reviewLink } from '../data/booking';
import { getLang } from '../i18n';
import type { Patient } from '../types/clinical';
import type { Appointment, AppointmentStatus } from '../types/agenda';
import { useDoctor } from '../config/doctor';
import type { DoctorProfile } from '../config/doctor';
import {
  DAY_LONG, DAY_SHORT, MODALITIES, PERSONAL_PLACE, modalityLabel, WorkSchedule, dateFromIso, hhmm, isoDay, listPlaces, minutes, newId, placeName, placeSettings, todayWorkplace,
} from '../config/practice';
import { PlaceEditor } from './EntryScreens';
import { waNumber, waLink } from '../services/pdfShare';
import { isPt, tr } from '../i18n';

export { waNumber };

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
type View = 'dia' | 'semana' | 'mes';

const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white';
const labelCls = 'text-xs font-semibold text-slate-700 block mb-1';
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DAY_LONG_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const months = () => (isPt() ? MONTHS_PT : MONTHS_ES);

const STATUS: Record<AppointmentStatus, { label: string; cls: string }> = {
  pendiente: { label: 'Pendiente', cls: 'bg-slate-100 text-slate-600' },
  confirmado: { label: 'Confirmó', cls: 'bg-green-100 text-green-800' },
  atendido: { label: 'Atendido', cls: 'bg-teal-100 text-teal-800' },
  'no-vino': { label: 'No vino', cls: 'bg-amber-100 text-amber-800' },
  cancelado: { label: 'Cancelado', cls: 'bg-red-100 text-red-700' },
};

const addDays = (iso: string, n: number) => {
  const d = dateFromIso(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
const startOfWeek = (iso: string) => {
  const d = dateFromIso(iso);
  const dow = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - dow);
  return isoDay(d);
};
const longDate = (iso: string) => {
  const d = dateFromIso(iso);
  return `${(isPt() ? DAY_LONG_PT : DAY_LONG)[d.getDay()]} ${d.getDate()} de ${months()[d.getMonth()]}`;
};
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function reminderText(a: Appointment, profile: DoctorProfile): string {
  if (isPt()) {
    // Mensaje al paciente en portugués (Brasil).
    const quando = a.time ? `${longDate(a.date)}, às ${a.time}` : `${longDate(a.date)} (por ordem de chegada)`;
    const nome = a.name.split(/\s+/)[0] || '';
    const onde = a.modality === 'telematica' ? 'por videochamada' : a.modality === 'domicilio' ? `no seu domicílio${a.address ? ` (${a.address})` : ''}` : `em ${tr(placeName(profile, a.placeId))}`;
    const tipo = a.modality === 'telematica' ? 'teleconsulta' : a.modality === 'domicilio' ? 'visita domiciliar' : tr(a.visitType).toLowerCase();
    const linkPt = a.modality === 'telematica' && a.videoLink ? ` Link da videochamada: ${a.videoLink}` : '';
    return `Olá ${nome}, lembramos sua ${tipo} com ${profile.name} na ${quando}, ${onde}.${linkPt} Por favor responda *SIM* para confirmar ou *NÃO* se não puder vir. Obrigado(a).`;
  }
  const when = a.time ? `el ${longDate(a.date)} a las ${a.time}` : `el ${longDate(a.date)} (por orden de llegada)`;
  const first = a.name.split(/\s+/)[0] || '';
  const where = a.modality === 'telematica' ? 'por videollamada' : a.modality === 'domicilio' ? `en su domicilio${a.address ? ` (${a.address})` : ''}` : `en ${placeName(profile, a.placeId)}`;
  const kind = a.modality === 'telematica' ? `${a.visitType} telemática` : a.modality === 'domicilio' ? 'visita domiciliaria' : a.visitType;
  const link = a.modality === 'telematica' && a.videoLink ? ` Enlace de la videollamada: ${a.videoLink}` : '';
  return `Hola ${first}, le recordamos su turno de ${kind} con ${profile.name} ${when} ${where}.${link} Por favor responda *SI* para confirmar o *NO* si no puede venir. Gracias.`;
}

/** Horarios de un lugar que caen en ese día de la semana. */
function schedulesFor(profile: DoctorProfile, placeId: string, iso: string): WorkSchedule[] {
  const dow = dateFromIso(iso).getDay();
  return placeSettings(profile, placeId).schedules.filter(s => s.days.includes(dow));
}

export const AgendaModule: React.FC<{
  appointments: Appointment[];
  patients: Patient[];
  onSave: (list: Appointment[]) => void;
  onSaveProfile: (p: DoctorProfile) => void;
  onOpenPatient: (id: string) => void;
  notify: Notify;
}> = ({ appointments, patients, onSave, onSaveProfile, onOpenPatient, notify }) => {
  const profile = useDoctor();
  const [view, setView] = useState<View>('dia');
  const [day, setDay] = useState(isoDay());
  const [place, setPlace] = useState<string>('todos');
  const [editing, setEditing] = useState<Partial<Appointment> | null>(null);
  const [config, setConfig] = useState<string | null>(null);

  const places = listPlaces(profile);
  const live = useMemo(() => appointments.filter(a => !a.deleted), [appointments]);
  const visible = (a: Appointment) => place === 'todos' || a.placeId === place;

  const upsert = (a: Appointment) => {
    const exists = appointments.some(x => x.id === a.id);
    onSave(exists ? appointments.map(x => (x.id === a.id ? a : x)) : [...appointments, a]);
  };
  const setStatus = (a: Appointment, status: AppointmentStatus) => upsert({ ...a, status, editedAt: new Date().toISOString() });
  const markReminded = (a: Appointment) => upsert({ ...a, remindedAt: new Date().toISOString(), editedAt: new Date().toISOString() });
  const [reminders, setReminders] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const remove = (a: Appointment) => {
    upsert({ ...a, deleted: true, editedAt: new Date().toISOString() });
    notify('Turno borrado.', 'info');
  };

  const nextOrder = (placeId: string, date: string) =>
    live.filter(a => a.placeId === placeId && a.date === date && !a.time).reduce((m, a) => Math.max(m, a.order || 0), 0) + 1;

  const newAppt = (patch: Partial<Appointment> = {}) => {
    const placeId = patch.placeId || (place !== 'todos' ? place : todayWorkplace());
    const ps = placeSettings(profile, placeId);
    setEditing({ date: day, time: '', placeId, visitType: 'consulta', coverageId: ps.coverages[0]?.id, status: 'pendiente', name: '', phone: '', ...patch });
  };

  const move = (n: number) => {
    if (view === 'dia') setDay(addDays(day, n));
    else if (view === 'semana') setDay(addDays(day, 7 * n));
    else {
      const d = dateFromIso(day);
      setDay(isoDay(new Date(d.getFullYear(), d.getMonth() + n, 1)));
    }
  };

  const title =
    view === 'dia'
      ? longDate(day)
      : view === 'semana'
        ? `Semana del ${dateFromIso(startOfWeek(day)).getDate()} de ${months()[dateFromIso(startOfWeek(day)).getMonth()]}`
        : `${months()[dateFromIso(day).getMonth()]} ${dateFromIso(day).getFullYear()}`;

  const row = (a: Appointment) => (
    <ApptRow
      key={a.id}
      a={a}
      profile={profile}
      showPlace={place === 'todos'}
      onStatus={s => setStatus(a, s)}
      onReminded={() => markReminded(a)}
      onEdit={() => setEditing(a)}
      onOpenPatient={a.patientId && patients.some(p => p.id === a.patientId) ? () => onOpenPatient(a.patientId!) : undefined}
    />
  );

  // ---------------- Vista día ----------------
  const dayView = () => {
    const todays = live.filter(a => a.date === day && visible(a));
    const placeIds = (place === 'todos' ? places.map(p => p.id) : [place]).filter(
      id => schedulesFor(profile, id, day).length > 0 || todays.some(a => a.placeId === id)
    );
    if (placeIds.length === 0) {
      return (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-3">
          <CalendarDays size={32} className="text-slate-300" />
          No hay atención ni turnos este día.
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => newAppt()} className="bg-teal-700 text-white font-semibold rounded-xl px-4 py-2 text-sm flex items-center gap-1.5"><Plus size={16} /> Agendar turno</button>
            <button onClick={() => setConfig(place !== 'todos' ? place : todayWorkplace())} className="border border-slate-300 text-slate-700 font-semibold rounded-xl px-4 py-2 text-sm flex items-center gap-1.5"><Settings2 size={16} /> Configurar horarios</button>
          </div>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {placeIds.map(pid => {
          const scheds = schedulesFor(profile, pid, day);
          const list = todays.filter(a => a.placeId === pid);
          const timed = list.filter(a => a.time);
          const arrival = list.filter(a => !a.time).sort((x, y) => (x.order || 0) - (y.order || 0));
          const slots: Array<{ time: string; a?: Appointment }> = [];
          const used = new Set<string>();
          for (const s of scheds.filter(s => s.mode === 'hora')) {
            const from = minutes(s.from), to = minutes(s.to), step = Math.max(5, s.slotMinutes || 20);
            if (isNaN(from) || isNaN(to)) continue;
            for (let m = from; m + step <= to; m += step) {
              const t = hhmm(m);
              const here = timed.filter(a => a.time === t && a.status !== 'cancelado');
              if (here.length) here.forEach(a => { used.add(a.id); slots.push({ time: t, a }); });
              else slots.push({ time: t });
            }
          }
          timed.filter(a => !used.has(a.id)).forEach(a => slots.push({ time: a.time, a }));
          slots.sort((x, y) => x.time.localeCompare(y.time));
          const hasArrival = scheds.some(s => s.mode === 'llegada') || arrival.length > 0;
          const attended = list.filter(a => a.status === 'atendido').length;
          return (
            <section key={pid} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <header className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-slate-900">{placeName(profile, pid)}</h3>
                  <p className="text-xs text-slate-500">
                    {scheds.length ? scheds.map(s => `${s.from} a ${s.to}${s.mode === 'llegada' ? ' (por llegada)' : ''}`).join(' · ') : 'Fuera de horario'}
                    {' · '}{list.filter(a => a.status !== 'cancelado').length} turnos, {attended} atendidos
                  </p>
                </div>
                <button onClick={() => setConfig(pid)} className="text-slate-400 hover:text-teal-700 p-1" title="Horarios y precios de este lugar" aria-label={`Configurar ${placeName(profile, pid)}`}><Settings2 size={18} /></button>
              </header>
              {slots.length ? (
                <div className="divide-y divide-slate-100">
                  {slots.map((s, i) =>
                    s.a ? row(s.a) : (
                      <button key={`free${i}`} onClick={() => newAppt({ placeId: pid, time: s.time })} className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-teal-50/60 text-sm">
                        <span className="w-12 font-semibold tabular-nums text-slate-400">{s.time}</span>
                        <span className="text-slate-400">Libre</span>
                        <Plus size={15} className="ml-auto text-teal-700" />
                      </button>
                    )
                  )}
                </div>
              ) : null}
              {hasArrival ? (
                <div className={slots.length ? 'border-t border-slate-100' : ''}>
                  <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5"><ListOrdered size={13} /> Por orden de llegada</div>
                  <div className="divide-y divide-slate-100">{arrival.map(row)}</div>
                  <button onClick={() => newAppt({ placeId: pid, time: '', order: nextOrder(pid, day) })} className="w-full text-left px-4 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50/60 flex items-center gap-1.5">
                    <Plus size={15} /> Agregar a la lista
                  </button>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    );
  };

  // ---------------- Vista semana ----------------
  const weekView = () => {
    const start = startOfWeek(day);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    return (
      <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
        {days.map(d => {
          const list = live.filter(a => a.date === d && visible(a) && a.status !== 'cancelado').sort((x, y) => (x.time || '99').localeCompare(y.time || '99') || (x.order || 0) - (y.order || 0));
          const dd = dateFromIso(d);
          const isToday = d === isoDay();
          return (
            <button key={d} onClick={() => { setDay(d); setView('dia'); }} className={`text-left bg-white border rounded-xl p-2.5 min-h-[120px] flex flex-col gap-1.5 hover:border-teal-600 ${isToday ? 'border-teal-600' : 'border-slate-200'}`}>
              <div className={`text-xs font-bold ${isToday ? 'text-teal-700' : 'text-slate-500'}`}>{DAY_SHORT[dd.getDay()]} {dd.getDate()}</div>
              {list.length === 0 ? <span className="text-[11px] text-slate-300">Sin turnos</span> : null}
              {list.slice(0, 8).map(a => (
                <div key={a.id} className={`text-[11px] rounded-md px-1.5 py-1 truncate ${STATUS[a.status].cls}`}>
                  <b className="tabular-nums">{a.time || `#${a.order || ''}`}</b> {a.name}
                </div>
              ))}
              {list.length > 8 ? <span className="text-[11px] text-slate-500">+{list.length - 8} más</span> : null}
            </button>
          );
        })}
      </div>
    );
  };

  // ---------------- Vista mes ----------------
  const monthView = () => {
    const d0 = dateFromIso(day);
    const first = isoDay(new Date(d0.getFullYear(), d0.getMonth(), 1));
    const start = startOfWeek(first);
    const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-7 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
          {[1, 2, 3, 4, 5, 6, 0].map(i => <div key={i} className="px-2 py-1.5">{DAY_SHORT[i]}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map(c => {
            const cd = dateFromIso(c);
            const inMonth = cd.getMonth() === d0.getMonth();
            const n = live.filter(a => a.date === c && visible(a) && a.status !== 'cancelado').length;
            const works = (place === 'todos' ? places.map(p => p.id) : [place]).some(id => schedulesFor(profile, id, c).length > 0);
            return (
              <button key={c} onClick={() => { setDay(c); setView('dia'); }} className={`h-16 sm:h-20 border-b border-r border-slate-100 p-1.5 text-left flex flex-col hover:bg-teal-50/60 ${inMonth ? '' : 'bg-slate-50 text-slate-300'}`}>
                <span className={`text-xs font-semibold ${c === isoDay() ? 'bg-teal-700 text-white rounded-full w-6 h-6 flex items-center justify-center' : ''}`}>{cd.getDate()}</span>
                {n ? <span className="mt-auto text-[11px] font-bold text-teal-800 bg-teal-50 rounded px-1 self-start">{n} turno{n > 1 ? 's' : ''}</span> : works && inMonth ? <span className="mt-auto w-1.5 h-1.5 rounded-full bg-teal-300" title="Día de atención" /> : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-4 md:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Agenda</h1>
          <p className="text-sm text-slate-500 first-letter:uppercase">{title}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setLinkOpen(true)} className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold rounded-xl px-4 py-2.5 text-sm flex items-center gap-1.5" data-testid="mi-enlace-turnos"><Link2 size={16} /> Mi enlace de turnos</button>
          <button onClick={() => setReminders(addDays(isoDay(), 1))} className="border border-green-600 text-green-700 hover:bg-green-50 font-semibold rounded-xl px-4 py-2.5 text-sm flex items-center gap-1.5"><BellRing size={16} /> Recordar turnos de mañana</button>
          <button onClick={() => newAppt()} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-xl px-4 py-2.5 text-sm flex items-center gap-1.5"><Plus size={16} /> Nuevo turno</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center bg-white border border-slate-200 rounded-xl">
          <button onClick={() => move(-1)} className="p-2 text-slate-600 hover:text-teal-700" aria-label="Anterior"><ChevronLeft size={18} /></button>
          <button onClick={() => setDay(isoDay())} className="px-2 text-sm font-semibold text-slate-700">Hoy</button>
          <button onClick={() => move(1)} className="p-2 text-slate-600 hover:text-teal-700" aria-label="Siguiente"><ChevronRight size={18} /></button>
        </div>
        <input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm" aria-label="Ir a la fecha" />
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          {(['dia', 'semana', 'mes'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded-lg capitalize ${view === v ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{v === 'dia' ? 'Día' : v === 'semana' ? 'Semana' : 'Mes'}</button>
          ))}
        </div>
        <select value={place} onChange={e => setPlace(e.target.value)} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm sm:ml-auto max-w-full">
          <option value="todos">Todos los lugares</option>
          {places.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {view === 'dia' ? dayView() : view === 'semana' ? weekView() : monthView()}

      {editing ? (
        <ApptEditor
          value={editing}
          patients={patients}
          profile={profile}
          appointments={live}
          onClose={() => setEditing(null)}
          onDelete={editing.id ? () => { remove(editing as Appointment); setEditing(null); } : undefined}
          onSave={a => {
            upsert(a);
            setEditing(null);
            notify('Turno guardado.', 'success');
          }}
          nextOrder={nextOrder}
        />
      ) : null}
      {linkOpen ? <BookingLinkModal onClose={() => setLinkOpen(false)} notify={notify} /> : null}
      {reminders ? (
        <RemindersModal
          day={reminders}
          onDay={setReminders}
          list={live.filter(a => a.date === reminders && a.status !== 'atendido').sort((x, y) => x.placeId.localeCompare(y.placeId) || (x.time || '99').localeCompare(y.time || '99') || (x.order || 0) - (y.order || 0))}
          profile={profile}
          onReminded={markReminded}
          onStatus={setStatus}
          onClose={() => setReminders(null)}
        />
      ) : null}
      {config ? <PlaceEditor profile={profile} placeId={config} initialTab="atencion" onSave={onSaveProfile} onClose={() => setConfig(null)} notify={notify} /> : null}
    </div>
  );
};

/** Lista de turnos de un día para mandar el recordatorio uno por uno y anotar la respuesta. */
const RemindersModal: React.FC<{
  day: string;
  onDay: (d: string) => void;
  list: Appointment[];
  profile: DoctorProfile;
  onReminded: (a: Appointment) => void;
  onStatus: (a: Appointment, s: AppointmentStatus) => void;
  onClose: () => void;
}> = ({ day, onDay, list, profile, onReminded, onStatus, onClose }) => {
  const sent = list.filter(a => a.remindedAt).length;
  const confirmed = list.filter(a => a.status === 'confirmado').length;
  const btn = 'px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1';
  return (
    <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-3" data-testid="recordatorios">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-slate-900 flex items-center gap-2"><BellRing size={18} className="text-green-700" /> Recordatorios por WhatsApp</h3>
            <p className="text-xs text-slate-500 mt-0.5">Toque <b>WhatsApp</b> en cada paciente: se abre el chat con el mensaje listo y solo tiene que pulsar enviar. Cuando le respondan, marque <b>Confirmó</b> o <b>Canceló</b>.</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-800 p-1" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-sm">
          <input type="date" value={day} onChange={e => e.target.value && onDay(e.target.value)} className="border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-sm" aria-label="Día de los turnos" />
          <span className="font-semibold text-slate-700 first-letter:uppercase">{longDate(day)}</span>
          <span className="text-xs text-slate-500 ml-auto">{list.filter(a => a.status !== 'cancelado').length} turnos · {sent} recordados · {confirmed} confirmaron</span>
        </div>
        <div className="flex-1 overflow-auto divide-y divide-slate-100">
          {list.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No hay turnos ese día.</p> : null}
          {list.map(a => {
            const wa = waNumber(a.phone || '');
            return (
              <div key={a.id} className={`px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 ${a.status === 'cancelado' ? 'opacity-60' : ''}`}>
                <span className="w-12 font-semibold tabular-nums text-sm">{a.time || `#${a.order || ''}`}</span>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="font-semibold text-sm text-slate-900 truncate">{a.name || 'Sin nombre'}</div>
                  <div className="text-xs text-slate-500 truncate">{placeName(profile, a.placeId)}{a.phone ? ` · ${a.phone}` : ' · sin celular'}{a.remindedAt ? ' · recordado' : ''}</div>
                </div>
                <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS[a.status].cls}`}>{STATUS[a.status].label}</span>
                <div className="flex items-center gap-1.5">
                  {wa ? (
                    <a href={waLink(wa, reminderText(a, profile))} onClick={() => onReminded(a)} target="_blank" rel="noreferrer" className={`${btn} ${a.remindedAt ? 'bg-green-100 text-green-800' : 'bg-green-600 text-white hover:bg-green-700'}`} aria-label={`Recordar a ${a.name}`}>
                      <MessageCircle size={14} /> {a.remindedAt ? 'Enviado' : 'WhatsApp'}
                    </a>
                  ) : <span className="text-[11px] text-slate-400">Cargue el celular</span>}
                  <button onClick={() => onStatus(a, a.status === 'confirmado' ? 'pendiente' : 'confirmado')} className={`${btn} border ${a.status === 'confirmado' ? 'bg-green-600 text-white border-green-600' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`} aria-label={`${a.name} confirmó`}><CheckCheck size={14} /> Confirmó</button>
                  <button onClick={() => onStatus(a, 'cancelado')} className={`${btn} border border-slate-300 text-red-700 hover:bg-red-50`} aria-label={`${a.name} canceló`}><Ban size={14} /> Canceló</button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="px-4 py-2.5 border-t border-slate-200 text-[11px] text-slate-500">Los turnos cancelados liberan el horario en la agenda. El envío automático sin tocar nada necesita WhatsApp Business de pago; por ahora es un toque por paciente.</p>
      </div>
    </div>
  );
};

const ApptRow: React.FC<{
  a: Appointment;
  profile: DoctorProfile;
  showPlace: boolean;
  onStatus: (s: AppointmentStatus) => void;
  onReminded: () => void;
  onEdit: () => void;
  onOpenPatient?: () => void;
}> = ({ a, profile, showPlace, onStatus, onReminded, onEdit, onOpenPatient }) => {
  const cov = placeSettings(profile, a.placeId).coverages.find(c => c.id === a.coverageId);
  const wa = waNumber(a.phone || '');
  const btn = 'p-2 rounded-lg hover:bg-slate-100';
  return (
    <div className={`px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 ${a.status === 'cancelado' ? 'opacity-60' : ''}`}>
      <span className="w-12 font-semibold tabular-nums text-slate-900 text-sm">{a.time || `#${a.order || ''}`}</span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="font-semibold text-sm text-slate-900 truncate">{a.name || 'Sin nombre'}</div>
        <div className="text-xs text-slate-500 truncate">
          <span className="capitalize">{a.visitType}</span>
          {a.modality && a.modality !== 'presencial' ? <b className="text-indigo-700"> · {modalityLabel(a.modality)}{a.address ? ` (${a.address})` : ''}</b> : null}
          {cov ? ` · ${cov.name}` : ''}
          {showPlace ? ` · ${placeName(profile, a.placeId)}` : ''}
          {a.notes ? ` · ${a.notes}` : ''}
        </div>
      </div>
      {a.remindedAt && a.status === 'pendiente' ? <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-green-50 text-green-700" title={`Recordatorio enviado el ${new Date(a.remindedAt).toLocaleString()}`}>Recordado</span> : null}
      <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS[a.status].cls}`}>{STATUS[a.status].label}</span>
      <div className="flex items-center text-slate-500">
        <button onClick={() => onStatus(a.status === 'confirmado' ? 'pendiente' : 'confirmado')} className={`${btn} ${a.status === 'confirmado' ? 'text-green-700' : 'hover:text-green-700'}`} title="Confirmó que viene" aria-label="Marcar confirmó"><CheckCheck size={17} /></button>
        <button onClick={() => onStatus(a.status === 'atendido' ? 'pendiente' : 'atendido')} className={`${btn} ${a.status === 'atendido' ? 'text-teal-700' : 'hover:text-teal-700'}`} title="Atendido" aria-label="Marcar atendido"><Check size={17} /></button>
        <button onClick={() => onStatus(a.status === 'no-vino' ? 'pendiente' : 'no-vino')} className={`${btn} hover:text-amber-700`} title="No vino" aria-label="Marcar no vino"><UserX size={17} /></button>
        <button onClick={() => onStatus(a.status === 'cancelado' ? 'pendiente' : 'cancelado')} className={`${btn} hover:text-red-600`} title="Cancelar turno" aria-label="Cancelar turno"><Ban size={17} /></button>
        {wa ? (
          <a href={waLink(wa, reminderText(a, profile))} onClick={onReminded} target="_blank" rel="noreferrer" className={`${btn} ${a.remindedAt ? 'text-green-600' : ''} hover:text-green-700`} title="Recordar por WhatsApp" aria-label="Recordar por WhatsApp"><MessageCircle size={17} /></a>
        ) : null}
        {a.modality === 'telematica' && a.videoLink ? <a href={a.videoLink} target="_blank" rel="noreferrer" className={`${btn} text-indigo-600 hover:text-indigo-800`} title="Entrar a la videollamada" aria-label="Entrar a la videollamada"><Video size={17} /></a> : null}
        {a.status === 'atendido' && wa ? (
          <a href={waLink(wa, `${tr('Hola')} ${a.name.split(/\s+/)[0] || ''}, ${tr('gracias por venir a la consulta con')} ${profile.name}. ${tr('¿Nos cuenta en 1 minuto cómo le fue? Su opinión nos ayuda a mejorar')}:\n${reviewLink({ d: profile.name || '', w: waNumber(profile.phone || ''), l: getLang(), n: a.name, pid: a.patientId, v: a.date })}`)}
            target="_blank" rel="noreferrer" className={`${btn} hover:text-amber-500`} title="Pedir opinión sobre la consulta" aria-label="Pedir opinión"><Star size={17} /></a>
        ) : null}
        <button onClick={() => window.dispatchEvent(new CustomEvent('careapp:intake', { detail: { name: a.name, phone: a.phone, patientId: a.patientId } }))} className={`${btn} hover:text-teal-700`} title="Ficha previa: que el paciente llene sus datos antes de venir" aria-label="Ficha previa"><ClipboardList size={17} /></button>
        {onOpenPatient ? <button onClick={onOpenPatient} className={`${btn} hover:text-teal-700`} title="Abrir ficha" aria-label="Abrir ficha"><FileText size={17} /></button> : null}
        <button onClick={onEdit} className={`${btn} hover:text-slate-900`} title="Editar" aria-label="Editar turno"><Pencil size={16} /></button>
      </div>
    </div>
  );
};

const ApptEditor: React.FC<{
  value: Partial<Appointment>;
  patients: Patient[];
  profile: DoctorProfile;
  appointments: Appointment[];
  onSave: (a: Appointment) => void;
  onClose: () => void;
  onDelete?: () => void;
  nextOrder: (placeId: string, date: string) => number;
}> = ({ value, patients, profile, appointments, onSave, onClose, onDelete, nextOrder }) => {
  const [f, setF] = useState<Partial<Appointment>>(value);
  const [q, setQ] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (patch: Partial<Appointment>) => setF(x => ({ ...x, ...patch }));
  const placeId = f.placeId || PERSONAL_PLACE;
  const ps = placeSettings(profile, placeId);
  const scheds = schedulesFor(profile, placeId, f.date || isoDay());
  const byArrival = !f.time;

  const freeSlots = useMemo(() => {
    const out: string[] = [];
    for (const s of scheds.filter(s => s.mode === 'hora')) {
      const from = minutes(s.from), to = minutes(s.to), step = Math.max(5, s.slotMinutes || 20);
      for (let m = from; m + step <= to; m += step) {
        const t = hhmm(m);
        const taken = appointments.some(a => a.id !== f.id && a.placeId === placeId && a.date === f.date && a.time === t && a.status !== 'cancelado');
        if (!taken) out.push(t);
      }
    }
    return out;
  }, [scheds, appointments, f.id, f.date, placeId]);

  const matches = useMemo(() => {
    const s = norm(q.trim());
    if (s.length < 2) return [];
    return patients.filter(p => norm(p.fullName).includes(s) || String(p.id).includes(s)).slice(0, 6);
  }, [q, patients]);

  const save = () => {
    if (!f.name?.trim()) return;
    const now = new Date().toISOString();
    onSave({
      id: f.id || newId('t'),
      date: f.date || isoDay(),
      time: f.time || '',
      order: f.time ? undefined : f.order || nextOrder(placeId, f.date || isoDay()),
      placeId,
      patientId: f.patientId,
      name: f.name.trim(),
      phone: (f.phone || '').trim(),
      visitType: f.visitType || 'consulta',
      modality: f.modality || 'presencial',
      address: f.modality === 'domicilio' ? (f.address || '').trim() : undefined,
      videoLink: f.modality === 'telematica' ? (f.videoLink || '').trim() || undefined : undefined,
      coverageId: ps.kind === 'publico' ? undefined : f.coverageId,
      notes: (f.notes || '').trim(),
      status: f.status || 'pendiente',
      createdAt: f.createdAt || now,
      editedAt: now,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-auto rounded-t-3xl sm:rounded-3xl shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between z-10">
          <h2 className="text-lg font-bold text-slate-900">{value.id ? 'Editar turno' : 'Nuevo turno'}</h2>
          <button onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="p-5 flex flex-col gap-4">
          <div>
            <label className={labelCls}>Paciente</label>
            {f.patientId ? (
              <div className="flex items-center justify-between bg-teal-50 border border-teal-200 rounded-xl px-3 py-2 text-sm">
                <span><b>{f.name}</b> <span className="text-slate-500">C.I. {f.patientId}</span></span>
                <button onClick={() => set({ patientId: undefined })} className="text-xs font-semibold text-slate-600">Cambiar</button>
              </div>
            ) : (
              <div className="relative">
                <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                <input className={inputCls + ' pl-9'} placeholder="Buscar ficha por nombre o C.I., o escribir el nombre" value={q || f.name || ''} onChange={e => { setQ(e.target.value); set({ name: e.target.value }); }} autoFocus={!value.id} />
                {matches.length ? (
                  <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 overflow-hidden">
                    {matches.map(p => (
                      <button key={p.id} onClick={() => { set({ patientId: p.id, name: p.fullName, phone: f.phone || p.phone || '' }); setQ(''); }} className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50">
                        <b>{p.fullName}</b> <span className="text-slate-500">C.I. {p.id}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
                <p className="text-[11px] text-slate-500 mt-1">Si es nuevo, escribe solo el nombre: la ficha se crea cuando lo atiendas.</p>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Celular (WhatsApp)</label><input className={inputCls} inputMode="tel" placeholder="0981 123 456" value={f.phone || ''} onChange={e => set({ phone: e.target.value })} /></div>
            <div>
              <label className={labelCls}>Lugar</label>
              <select className={inputCls} value={placeId} onChange={e => { const nps = placeSettings(profile, e.target.value); set({ placeId: e.target.value, coverageId: nps.coverages[0]?.id }); }}>
                {listPlaces(profile).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Fecha</label><input type="date" className={inputCls} value={f.date || ''} onChange={e => set({ date: e.target.value })} /></div>
            <div>
              <label className={labelCls}>Hora</label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold mb-1.5">
                <button type="button" onClick={() => set({ time: freeSlots[0] || '08:00' })} className={`py-1 rounded-lg flex items-center justify-center gap-1 ${!byArrival ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}><Clock size={13} /> Con hora</button>
                <button type="button" onClick={() => set({ time: '' })} className={`py-1 rounded-lg ${byArrival ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>Por llegada</button>
              </div>
              {!byArrival ? <input type="time" className={inputCls} value={f.time || ''} onChange={e => set({ time: e.target.value })} list="free-slots" /> : <p className="text-[11px] text-slate-500">Número {f.order || nextOrder(placeId, f.date || isoDay())} en la lista del día.</p>}
              <datalist id="free-slots">{freeSlots.map(t => <option key={t} value={t} />)}</datalist>
            </div>
          </div>
          {!byArrival && freeSlots.length ? (
            <div className="flex flex-wrap gap-1.5">
              {freeSlots.slice(0, 18).map(t => (
                <button key={t} type="button" onClick={() => set({ time: t })} className={`text-xs font-semibold rounded-lg px-2 py-1 tabular-nums ${f.time === t ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-teal-50'}`}>{t}</button>
              ))}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tipo</label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                {(['consulta', 'control'] as const).map(t => (
                  <button key={t} type="button" onClick={() => set({ visitType: t })} className={`py-1.5 rounded-lg capitalize ${f.visitType === t ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{t}</button>
                ))}
              </div>
            </div>
            {ps.kind === 'privado' && ps.coverages.length ? (
              <div>
                <label className={labelCls}>Cobertura</label>
                <select className={inputCls} value={f.coverageId || ''} onChange={e => set({ coverageId: e.target.value })}>
                  {ps.coverages.map(c => <option key={c.id} value={c.id}>{c.name || 'Sin nombre'}</option>)}
                </select>
              </div>
            ) : null}
          </div>
          <div>
            <label className={labelCls}>Modalidad</label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {MODALITIES.map(([m, label]) => (
                <button key={m} type="button" onClick={() => set({ modality: m })} className={`py-1.5 rounded-lg ${(f.modality || 'presencial') === m ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{label}</button>
              ))}
            </div>
          </div>
          {f.modality === 'telematica' ? (
            <div data-testid="video-enlace">
              <label className={labelCls}>Enlace de la videollamada</label>
              <input className={inputCls} value={f.videoLink || ''} onChange={e => set({ videoLink: e.target.value })} placeholder="Pegue aquí el enlace de Meet, Zoom o WhatsApp" />
              <div className="flex flex-wrap gap-2 mt-1.5 text-xs font-bold">
                <button type="button" onClick={() => set({ videoLink: `https://meet.jit.si/Vitafolio-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}` })} className="px-3 py-1.5 rounded-full bg-indigo-600 text-white flex items-center gap-1"><Video size={13} /> Crear enlace solo</button>
                <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-full ring-1 ring-slate-200 text-slate-700">Crear en Google Meet y pegar</a>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">El enlace va en el recordatorio de WhatsApp. El día del turno, toque la cámara del turno para entrar.</p>
            </div>
          ) : null}
          {f.modality === 'domicilio' ? <div><label className={labelCls}>Dirección de la visita</label><input className={inputCls} value={f.address || ''} onChange={e => set({ address: e.target.value })} placeholder="Calle, número, barrio, referencia" /></div> : null}
          <div><label className={labelCls}>Nota</label><input className={inputCls} placeholder="Ej.: trae análisis" value={f.notes || ''} onChange={e => set({ notes: e.target.value })} /></div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {onDelete ? (
              confirmDel ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600">¿Borrar el turno?</span>
                  <button onClick={onDelete} className="text-white bg-red-600 rounded-lg px-3 py-1.5 font-semibold">Borrar</button>
                  <button onClick={() => setConfirmDel(false)} className="text-slate-600 font-semibold px-2">No</button>
                </div>
              ) : (
                <button onClick={() => setConfirmDel(true)} className="text-xs font-semibold text-red-600 flex items-center gap-1"><Trash2 size={14} /> Borrar turno</button>
              )
            ) : <span />}
            <button onClick={save} disabled={!f.name?.trim()} className="bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 rounded-xl">Guardar turno</button>
          </div>
        </div>
      </div>
    </div>
  );
};
