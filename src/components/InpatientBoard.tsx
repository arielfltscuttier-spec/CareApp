import React, { useState } from 'react';
import { Check, ClipboardList, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Admission } from '../types/hospital';
import { TREND_ROWS, inpatientTasks, saveTask, vitalsByDay } from '../utils/inpatientBoard';
import type { TaskRow } from '../utils/inpatientBoard';
import { daysBetweenDmy, todayStr } from '../utils/format';
import { inputCls, newId } from './HospitalShared';

/** Signos vitales de los últimos días, hasta el día elegido. */
export const VitalsTrend: React.FC<{ admission: Admission; dayKey: string; max?: number }> = ({ admission, dayKey, max = 4 }) => {
  const all = vitalsByDay(admission);
  const at = all.findIndex(d => d.key === dayKey);
  const days = all.slice(0, at < 0 ? all.length : at + 1).slice(-max);
  const rows = TREND_ROWS.filter(([k]) => days.some(d => (d.vals[k] || '').trim()));
  if (!rows.length) return <p className="text-xs text-slate-500">Sin signos vitales cargados.</p>;
  const sel = days[days.length - 1];
  return (
    <div className="space-y-1" data-testid="signos-por-dia">
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead><tr className="text-slate-500"><th className="text-left font-semibold py-1 pr-2">Signos</th>{days.map(d => <th key={d.key} className={`text-right font-semibold px-1.5 ${d === sel ? 'text-slate-900' : ''}`}>{d.date.slice(0, 5)}{d.copiedFrom ? <span className="text-amber-700"> *</span> : null}</th>)}</tr></thead>
          <tbody>
            {rows.map(([k, label]) => (
              <tr key={k} className="border-t border-slate-100">
                <td className="py-1 pr-2 text-slate-600">{label}</td>
                {days.map(d => <td key={d.key} className={`text-right px-1.5 ${d.copiedFrom ? 'text-slate-400' : d === sel ? 'font-bold text-slate-900' : 'text-slate-700'}`}>{(d.vals[k] || '').trim() || '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {days.some(d => d.copiedFrom) ? <p className="text-[11px] text-amber-800">* Iguales a los del día anterior: confirme que se midieron.</p> : null}
    </div>
  );
};

/** Pendientes de la internación: se marcan, se agregan y se quitan acá mismo. */
export const InpatientTasks: React.FC<{ admission: Admission; onChange: (fn: (a: Admission) => Admission) => void; date?: string }> = ({ admission, onChange, date }) => {
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(false);
  const { open, done } = inpatientTasks(admission);
  const set = (row: TaskRow, change: Partial<TaskRow>) => onChange(a => saveTask(a, row, change));
  const add = () => {
    const v = text.trim();
    if (!v) return;
    set({ id: newId(), text: v, date: date || todayStr() }, {});
    setText('');
  };
  const ago = (d: string) => { const n = daysBetweenDmy(d, todayStr()); return n === null || n < 1 ? '' : n === 1 ? ' (1 día)' : ` (${n} días)`; };
  return (
    <div className="space-y-2" data-testid="pendientes-internacion">
      <div className="flex items-center gap-1.5 font-bold text-sm text-slate-800"><ClipboardList size={15} /> {`Pendientes (${open.length})`}</div>
      {open.length === 0 ? <p className="text-xs text-slate-500">Nada pendiente.</p> : (
        <ul className="divide-y divide-slate-100">
          {open.map(x => (
            <li key={x.id} className="flex items-center gap-2 py-1">
              <button type="button" aria-label={`Marcar hecho: ${x.text}`} title="Marcar como hecho" onClick={() => set(x, { doneOn: todayStr() })} className="shrink-0 w-10 h-10 grid place-items-center"><span className="w-6 h-6 rounded-md border-2 border-slate-400 hover:border-emerald-600 hover:bg-emerald-50" /></button>
              <span className="flex-1 min-w-0 text-sm text-slate-800 break-words"><span data-notr>{x.text}</span><span className="block text-[11px] text-slate-500">{`${x.from === 'Ingreso' ? 'Al ingreso' : x.from === 'Plan' ? 'Plan del' : 'Agregado el'} ${x.date}${ago(x.date)}`}</span></span>
              <button type="button" aria-label={`Quitar: ${x.text}`} title="Quitar de la lista" onClick={() => set(x, { deleted: true })} className="shrink-0 w-10 h-10 grid place-items-center text-slate-400 hover:text-red-600"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input className={inputCls} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Agregar pendiente (ej.: retirar hemocultivo)" aria-label="Agregar pendiente" />
        <button type="button" onClick={add} disabled={!text.trim()} aria-label="Agregar" className="shrink-0 min-w-10 rounded-lg bg-indigo-600 disabled:opacity-40 text-white grid place-items-center"><Plus size={16} /></button>
      </div>
      {done.length > 0 ? (
        <div>
          <button type="button" onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="min-h-10 text-xs font-bold text-slate-600 flex items-center gap-1"><Check size={13} /> {`Hechos (${done.length})`}</button>
          {showDone ? <ul className="space-y-1">{done.map(x => (
            <li key={x.id} className="flex items-center gap-2 text-xs text-slate-500">
              <span className="flex-1 min-w-0 break-words"><span className="line-through" data-notr>{x.text}</span> {`· hecho el ${x.doneOn}`}</span>
              <button type="button" onClick={() => set(x, { doneOn: undefined })} className="shrink-0 min-h-10 font-bold text-indigo-700 flex items-center gap-1"><RotateCcw size={12} /> Reabrir</button>
            </li>
          ))}</ul> : null}
        </div>
      ) : null}
    </div>
  );
};
