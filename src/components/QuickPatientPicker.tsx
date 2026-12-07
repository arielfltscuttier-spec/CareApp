import React, { useMemo, useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import { isoDay } from '../config/practice';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ini = (n: string) => { const p = n.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
const isoOf = (ddmm?: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(ddmm || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

/**
 * Celular: elegir paciente con un toque (los de la agenda de hoy primero, después los últimos atendidos).
 */
export const QuickPatientPicker: React.FC<{
  title: string;
  patients: Patient[];
  appointments: Appointment[];
  onPick: (p: Patient) => void;
  onNew?: () => void;
  onClose: () => void;
}> = ({ title, patients, appointments, onPick, onNew, onClose }) => {
  const [q, setQ] = useState('');
  const today = isoDay();
  const { todays, recent, found } = useMemo(() => {
    const byId = new Map(patients.map(p => [p.id, p]));
    const todays = appointments
      .filter(a => !a.deleted && a.date === today && a.status !== 'cancelado' && a.patientId && byId.has(a.patientId))
      .sort((x, y) => (x.time || '99').localeCompare(y.time || '99'))
      .map(a => byId.get(a.patientId!)!)
      .filter((p, i, l) => l.indexOf(p) === i);
    const recent = [...patients]
      .filter(p => !todays.includes(p))
      .sort((a, b) => isoOf(b.history[0]?.date).localeCompare(isoOf(a.history[0]?.date)))
      .slice(0, 8);
    const t = norm(q.trim());
    const found = t ? patients.filter(p => norm(p.fullName).includes(t) || String(p.id).includes(t)).slice(0, 30) : [];
    return { todays, recent, found };
  }, [patients, appointments, q, today]);

  const row = (p: Patient) => (
    <button key={p.id} onClick={() => onPick(p)} className="w-full flex items-center gap-3 px-2 py-3 rounded-2xl active:bg-teal-50 text-left">
      <span className="h-11 w-11 shrink-0 rounded-full bg-teal-50 text-teal-800 text-sm font-bold flex items-center justify-center">{ini(p.fullName)}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-base font-semibold text-slate-900 truncate">{p.fullName}</span>
        <span className="block text-xs text-slate-500">C.I. {p.id}{p.history[0] ? ` · última ${p.history[0].date}` : ''}</span>
      </span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/40" onClick={onClose}>
      <div className="absolute inset-x-0 bottom-0 top-12 bg-white rounded-t-3xl flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-extrabold text-night-900">{title}</h2>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full active:bg-slate-100" aria-label="Cerrar"><X size={22} /></button>
        </div>
        <div className="px-5 pb-3">
          <label className="flex items-center gap-2 h-12 rounded-2xl bg-slate-100 px-4">
            <Search size={18} className="text-slate-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o C.I." className="flex-1 bg-transparent text-base outline-none" />
          </label>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {q.trim() ? (
            found.length ? found.map(row) : <p className="px-2 py-6 text-center text-sm text-slate-500">No hay pacientes con ese nombre.</p>
          ) : (<>
            {todays.length > 0 && <div className="px-2 pt-1 pb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Turnos de hoy</div>}
            {todays.map(row)}
            {recent.length > 0 && <div className="px-2 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-slate-400">Últimos atendidos</div>}
            {recent.map(row)}
          </>)}
          {onNew && (
            <button onClick={onNew} className="mt-2 w-full h-14 rounded-2xl ring-1 ring-dashed ring-teal-300 text-teal-700 font-bold flex items-center justify-center gap-2"><UserPlus size={20} /> Paciente nuevo</button>
          )}
        </div>
      </div>
    </div>
  );
};
