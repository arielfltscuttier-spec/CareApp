import React from 'react';
import { CalendarClock, Plus, Repeat, X } from 'lucide-react';
import type { AestheticRecord, TouchUp } from '../types/aesthetic';
import { addDaysIso, appliedOn, countFrom, nextApplication } from '../utils/touchUps';
import { isoToDisplay } from '../utils/format';
import { isoDay } from '../config/practice';

const inputCls = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';
const pill = (on: boolean) => `h-10 px-4 rounded-full text-sm font-bold ring-1 ${on ? 'bg-fuchsia-600 text-white ring-fuchsia-600' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`;

/** Retoques (previstos y hechos) y, aparte, la próxima aplicación, que se cuenta desde el último retoque hecho. */
export const TouchUpSection: React.FC<{ rec: AestheticRecord; onChange: (patch: Partial<AestheticRecord>) => void }> = ({ rec, onChange }) => {
  const list = rec.touchUps || [];
  const add = (date: string, done: boolean) => onChange({ touchUps: [...list, { id: `rt${Date.now().toString(36)}${list.length}`, date, done }] });
  const put = (id: string, patch: Partial<TouchUp>) => onChange({ touchUps: list.map(t => (t.id === id ? { ...t, ...patch } : t)) });
  // Si había uno previsto, es ese el que se hizo hoy: no se agrega otro.
  const doneToday = () => { const planned = list.find(t => !t.done); if (planned) put(planned.id, { date: isoDay(), done: true }); else add(isoDay(), true); };
  const base = countFrom(rec);
  const next = nextApplication(rec);
  return (
    <>
      <section className="bg-white rounded-xl border border-slate-200 p-3" data-testid="retoques">
        <h4 className="font-bold text-sm text-slate-900 mb-2 flex items-center gap-1.5"><Repeat size={16} className="text-fuchsia-600" /> Retoques</h4>
        <div className="space-y-3">
          {list.map(t => (
            <div key={t.id} className="rounded-lg border border-slate-200 p-2.5 space-y-2" data-testid="retoque">
              <div className="flex flex-wrap items-end gap-2">
                <label className="w-40"><span className={labelCls}>Fecha del retoque</span><input type="date" className={inputCls} value={t.date} onChange={e => put(t.id, { date: e.target.value })} /></label>
                <button type="button" aria-pressed={!t.done} onClick={() => put(t.id, { done: false })} className={pill(!t.done)}>Previsto</button>
                <button type="button" aria-pressed={t.done} onClick={() => put(t.id, { done: true })} className={pill(t.done)}>Ya se hizo</button>
                <button type="button" onClick={() => onChange({ touchUps: list.filter(x => x.id !== t.id) })} className="ml-auto p-2 text-red-600 hover:bg-red-50 rounded-lg" aria-label="Quitar retoque"><X size={16} /></button>
              </div>
              {t.done ? (
                <div className="grid grid-cols-2 sm:grid-cols-[110px_130px_1fr] gap-2">
                  <label><span className={labelCls}>Dosis</span><input className={inputCls} value={t.dose || ''} onChange={e => put(t.id, { dose: e.target.value })} placeholder="U / ml" /></label>
                  <label><span className={labelCls}>Lote</span><input className={inputCls} value={t.lot || ''} onChange={e => put(t.id, { lot: e.target.value })} /></label>
                  <label className="col-span-2 sm:col-span-1"><span className={labelCls}>Zona o detalle</span><input className={inputCls} value={t.notes || ''} onChange={e => put(t.id, { notes: e.target.value })} /></label>
                </div>
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => add(addDaysIso(appliedOn(rec), 15), false)} className={pill(false)}>Retoque en 15 días</button>
            <button type="button" onClick={doneToday} className={pill(false)}>Retoque hecho hoy</button>
            <button type="button" onClick={() => add('', false)} className={`${pill(false)} flex items-center gap-1.5`}><Plus size={15} /> Otra fecha</button>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3" data-testid="proxima-aplicacion">
        <h4 className="font-bold text-sm text-slate-900 mb-2 flex items-center gap-1.5"><CalendarClock size={16} className="text-fuchsia-600" /> Próxima aplicación</h4>
        <div className="flex flex-wrap items-end gap-2">
          {[3, 4, 6].map(m => { const on = !rec.nextDate && rec.nextMonths === m; return (
            <button key={m} type="button" aria-pressed={on} onClick={() => onChange({ nextMonths: on ? undefined : m, nextDate: undefined })} className={pill(on)}>{m} meses</button>
          ); })}
          <label className="w-40"><span className={labelCls}>Fecha</span><input type="date" className={inputCls} value={next} onChange={e => onChange({ nextDate: e.target.value || undefined, nextMonths: undefined })} /></label>
        </div>
        {!rec.nextDate && next ? <p className="text-xs text-slate-600 mt-2">{base.touchUp ? 'Contando desde el retoque del' : 'Contando desde la aplicación del'} <b>{isoToDisplay(base.date)}</b></p> : null}
      </section>
    </>
  );
};
