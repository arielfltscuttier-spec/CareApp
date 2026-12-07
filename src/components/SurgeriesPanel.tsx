import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Scissors, Trash2, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { SURGERY_ROLES, type Surgery, type SurgeryRole } from '../types/surgery';
import { useDoctor } from '../config/doctor';
import { formatGs, isoDay, newId } from '../config/practice';
import { MoneyInput } from './MoneyInput';

/**
 * Cirugías del paciente: alcanza con fecha, qué se hizo, dónde, quién paga y el honorario.
 * Aparecen en Cobros y en el Excel de pagos (hoja "Operados").
 */
export const SurgeriesPanel: React.FC<{
  patient: Patient;
  allPatients: Patient[];
  onSave: (list: Surgery[]) => void;
  notify: (m: string, t?: 'success' | 'error' | 'info') => void;
}> = ({ patient, allPatients, onSave, notify }) => {
  const profile = useDoctor();
  const list = (patient.surgeries || []).filter(s => !s.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const [edit, setEdit] = useState<Surgery | null>(null);

  const places = useMemo(() => {
    const set = new Set<string>();
    profile.letterheads.forEach(l => l.name && set.add(l.name));
    allPatients.forEach(p => {
      (p.surgeries || []).forEach(s => s.place && set.add(s.place));
      (p.admissions || []).forEach(a => a.sanatorium && set.add(a.sanatorium));
    });
    return [...set].sort();
  }, [profile.letterheads, allPatients]);
  const coverages = useMemo(() => ['Particular', ...(profile.insurers || []).map(i => i.name.trim()).filter(Boolean)], [profile.insurers]);

  const blank = (): Surgery => {
    const now = new Date().toISOString();
    return { id: newId('cx'), date: isoDay(), procedure: '', place: '', coverage: 'Particular', role: 'Cirujano', amount: 0, createdAt: now, editedAt: now };
  };
  const save = () => {
    if (!edit) return;
    if (!edit.procedure.trim()) { notify('Escribí qué cirugía se hizo.', 'error'); return; }
    const s = { ...edit, procedure: edit.procedure.trim(), place: edit.place.trim(), editedAt: new Date().toISOString() };
    const all = patient.surgeries || [];
    onSave(all.some(x => x.id === s.id) ? all.map(x => (x.id === s.id ? s : x)) : [...all, s]);
    setEdit(null);
    notify('Cirugía guardada. Ya aparece en Cobros.', 'success');
  };
  const remove = (s: Surgery) => {
    if (!confirm(`¿Borrar la cirugía «${s.procedure}»?`)) return;
    onSave((patient.surgeries || []).map(x => (x.id === s.id ? { ...x, deleted: true, editedAt: new Date().toISOString() } : x)));
  };
  const ddmm = (iso: string) => iso.split('-').reverse().join('/');
  const inp = 'w-full h-11 rounded-xl border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';
  const lbl = 'text-xs font-semibold text-slate-500 mb-1 block';

  return (
    <div className="bg-white rounded-2xl ring-1 ring-slate-200/70 shadow-sm p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-lg font-bold text-night-900 flex items-center gap-2"><Scissors size={18} className="text-violet-600" /> Cirugías</h2>
        {!edit && <button onClick={() => setEdit(blank())} className="h-10 px-4 rounded-full bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold flex items-center gap-1.5"><Plus size={16} /> Cargar cirugía</button>}
      </div>

      {edit && (
        <div className="rounded-xl bg-slate-50 ring-1 ring-slate-200 p-3 sm:p-4 mb-3 grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={lbl}>Fecha</span>
            <input type="date" className={inp} value={edit.date} onChange={e => setEdit({ ...edit, date: e.target.value || isoDay() })} /></label>
          <label className="block"><span className={lbl}>Cirugía o procedimiento</span>
            <input className={inp} value={edit.procedure} placeholder="Ej.: Colecistectomía laparoscópica" onChange={e => setEdit({ ...edit, procedure: e.target.value })} autoFocus /></label>
          <label className="block"><span className={lbl}>Sanatorio u hospital</span>
            <input className={inp} list="cx-places" value={edit.place} onChange={e => setEdit({ ...edit, place: e.target.value })} />
            <datalist id="cx-places">{places.map(p => <option key={p} value={p} />)}</datalist></label>
          <div><span className={lbl}>¿Quién paga?</span>
            <div className="flex flex-wrap gap-1.5">
              {coverages.map(c => (
                <button key={c} type="button" onClick={() => setEdit({ ...edit, coverage: c })}
                  className={`h-10 px-3.5 rounded-full text-sm font-semibold ring-1 ${edit.coverage === c ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-200'}`}>{c}</button>
              ))}
            </div></div>
          <div className="sm:col-span-2"><span className={lbl}>Tu función</span>
            <div className="flex flex-wrap gap-1.5">
              {SURGERY_ROLES.map(r => (
                <button key={r} type="button" onClick={() => setEdit({ ...edit, role: r as SurgeryRole })}
                  className={`h-10 px-3.5 rounded-full text-sm font-semibold ring-1 ${edit.role === r ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-700 ring-slate-200'}`}>{r}</button>
              ))}
            </div></div>
          <label className="block"><span className={lbl}>Honorario</span>
            <MoneyInput className={inp} value={edit.amount} onChange={n => setEdit({ ...edit, amount: n })} /></label>
          <label className="flex items-center gap-2 self-end h-11 text-sm font-semibold text-slate-700">
            <input type="checkbox" className="w-5 h-5 accent-emerald-600" checked={!!edit.paidAt} onChange={e => setEdit({ ...edit, paidAt: e.target.checked ? isoDay() : undefined })} /> Ya lo cobré</label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button onClick={() => setEdit(null)} className="h-10 px-4 rounded-full ring-1 ring-slate-200 bg-white text-sm font-semibold flex items-center gap-1"><X size={15} /> Cancelar</button>
            <button onClick={save} className="h-10 px-5 rounded-full bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold flex items-center gap-1"><Check size={15} /> Guardar</button>
          </div>
        </div>
      )}

      {list.length === 0 && !edit && <p className="text-sm text-slate-500">Sin cirugías cargadas. Si operaste a este paciente, cargala para verla en Cobros y en el Excel de pagos.</p>}
      <div className="divide-y divide-slate-100">
        {list.map(s => (
          <div key={s.id} className="py-2.5 flex flex-wrap items-center gap-2">
            <span className="bg-violet-50 text-violet-700 font-mono text-xs font-bold px-2.5 py-1 rounded-full">{ddmm(s.date)}</span>
            <div className="flex-1 min-w-[10rem]">
              <div className="text-sm font-semibold text-slate-900">{s.procedure} <span className="text-slate-500 font-normal">· {s.role}</span></div>
              <div className="text-xs text-slate-500">{[s.place, s.coverage, s.amount ? formatGs(s.amount) : ''].filter(Boolean).join(' · ')}</div>
            </div>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${s.paidAt ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{s.paidAt ? 'Cobrado' : 'Pendiente'}</span>
            <button onClick={() => setEdit(s)} className="p-2 rounded-lg hover:bg-slate-100" title="Editar"><Pencil size={15} /></button>
            <button onClick={() => remove(s)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" title="Borrar"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
};
