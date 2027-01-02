import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { JobTask, JobTasks, WorkAccident, WorkDisease, WorkRestriction } from '../types/occupational';
import { emptyAccident, emptyDisease, newRowId } from '../utils/occupationalRecords';

const inp = 'w-full border border-slate-300 bg-white text-slate-900 p-2 rounded-lg outline-none focus:ring-2 focus:ring-amber-500';
const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className }) => <label className={`block ${className || ''}`}><span className="block font-semibold text-slate-600 mb-0.5">{label}</span>{children}</label>;
const YesNo: React.FC<{ label: string; value: boolean | null | undefined; onChange: (v: boolean | null) => void }> = ({ label, value, onChange }) => (
  <span className="flex gap-1.5" role="group" aria-label={label}>
    {([[true, 'Sí'], [false, 'No']] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? null : v)} className={`min-h-9 px-3 rounded-md border font-bold ${value === v ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}>{l}</button>)}
  </span>
);
const Remove: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => <button type="button" onClick={onClick} aria-label={label} title={label} className="min-h-9 px-2 rounded-lg text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>;
const Add: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => <button type="button" onClick={onClick} className="min-h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold inline-flex items-center gap-1 hover:bg-slate-100"><Plus size={14} /> {label}</button>;

const TASKS: [JobTask, string][] = [['altura', '¿Trabaja en altura?'], ['vehiculos', '¿Maneja vehículos?'], ['maquinas', '¿Usa máquinas peligrosas?'], ['nocturno', '¿Trabaja de noche?']];
export const JobTasksPicker: React.FC<{ value: JobTasks; onChange: (v: JobTasks) => void }> = ({ value, onChange }) => (
  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2" data-testid="laboral-tareas">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <b className="text-slate-800">Tareas del puesto (hacen falta para sugerir la aptitud)</b>
      <button type="button" onClick={() => onChange({ altura: false, vehiculos: false, maquinas: false, nocturno: false })} className="min-h-9 px-3 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 hover:bg-slate-100">Ninguna de estas</button>
    </div>
    <div className="grid sm:grid-cols-2 gap-2">
      {TASKS.map(([k, l]) => <div key={k} className="flex items-center justify-between gap-2"><span>{l}</span><YesNo label={l} value={value[k]} onChange={v => onChange({ ...value, [k]: v })} /></div>)}
    </div>
  </div>
);

export const AccidentRows: React.FC<{ value: WorkAccident[]; onChange: (v: WorkAccident[]) => void }> = ({ value, onChange }) => {
  const set = (id: string, p: Partial<WorkAccident>) => onChange(value.map(r => (r.id === id ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2" data-testid="laboral-accidentes">
      <b className="block text-slate-700">Accidentes de trabajo</b>
      {value.map(r => (
        <div key={r.id} className="border border-slate-200 rounded-lg p-3 grid sm:grid-cols-2 gap-2">
          <Field label="Fecha del accidente"><input type="date" className={inp} value={r.date} onChange={e => set(r.id, { date: e.target.value })} /></Field>
          <Field label="Empresa"><input className={inp} value={r.company} onChange={e => set(r.id, { company: e.target.value })} /></Field>
          <Field label="Lesión y parte del cuerpo"><input className={inp} value={r.injury} onChange={e => set(r.id, { injury: e.target.value })} /></Field>
          <Field label="Secuela"><input className={inp} value={r.sequel} placeholder="Escriba «ninguna» si no quedó" onChange={e => set(r.id, { sequel: e.target.value })} /></Field>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2"><span>¿Se notificó?</span><YesNo label="¿Se notificó el accidente?" value={r.notified} onChange={v => set(r.id, { notified: v })} /><span className="flex-1" /><Remove label="Quitar accidente" onClick={() => onChange(value.filter(x => x.id !== r.id))} /></div>
        </div>
      ))}
      <Add label="Agregar accidente" onClick={() => onChange([...value, emptyAccident()])} />
    </div>
  );
};

export const DiseaseRows: React.FC<{ value: WorkDisease[]; onChange: (v: WorkDisease[]) => void }> = ({ value, onChange }) => {
  const set = (id: string, p: Partial<WorkDisease>) => onChange(value.map(r => (r.id === id ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2" data-testid="laboral-enfermedades">
      <b className="block text-slate-700">Enfermedades profesionales</b>
      {value.map(r => (
        <div key={r.id} className="border border-slate-200 rounded-lg p-3 grid sm:grid-cols-2 gap-2">
          <Field label="Enfermedad"><input className={inp} value={r.disease} onChange={e => set(r.id, { disease: e.target.value })} /></Field>
          <Field label="Estado"><select className={inp} value={r.state} onChange={e => set(r.id, { state: e.target.value as WorkDisease['state'] })}><option value="">Sin definir</option><option value="sospecha">Sospecha</option><option value="comprobada">Comprobada</option><option value="descartada">Descartada</option></select></Field>
          <Field label="Agente (ruido, polvo, químico…)"><input className={inp} value={r.agent} onChange={e => set(r.id, { agent: e.target.value })} /></Field>
          <Field label="Tiempo de exposición"><input className={inp} value={r.exposure} onChange={e => set(r.id, { exposure: e.target.value })} /></Field>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2"><span>¿Se notificó?</span><YesNo label="¿Se notificó la enfermedad?" value={r.notified} onChange={v => set(r.id, { notified: v })} /><span className="flex-1" /><Remove label="Quitar enfermedad" onClick={() => onChange(value.filter(x => x.id !== r.id))} /></div>
        </div>
      ))}
      <Add label="Agregar enfermedad" onClick={() => onChange([...value, emptyDisease()])} />
    </div>
  );
};

export const RestrictionRows: React.FC<{ value: WorkRestriction[]; onChange: (v: WorkRestriction[]) => void }> = ({ value, onChange }) => {
  const set = (id: string, p: Partial<WorkRestriction>) => onChange(value.map(r => (r.id === id ? { ...r, ...p } : r)));
  return (
    <div className="bg-white text-slate-800 p-4 rounded-xl text-xs space-y-2" data-testid="laboral-restricciones">
      <b className="block">Restricciones</b>
      <p className="text-slate-600">Escriba solo la tarea que no debe hacer. Sale en la copia del empleador: no ponga el motivo.</p>
      {value.map(r => (
        <div key={r.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
          <textarea rows={2} aria-label="Tarea que no debe hacer" className={inp} value={r.text} onChange={e => set(r.id, { text: e.target.value })} />
          <div className="flex flex-wrap items-center gap-2">
            {(['temporal', 'permanente'] as const).map(k => <button key={k} type="button" aria-pressed={r.kind === k} onClick={() => set(r.id, { kind: k, until: k === 'permanente' ? '' : r.until })} className={`min-h-9 px-3 rounded-md border font-bold ${r.kind === k ? 'bg-amber-500 border-amber-500 text-slate-950' : 'bg-white border-slate-300 text-slate-700'}`}>{k === 'temporal' ? 'Temporal' : 'Permanente'}</button>)}
            {r.kind === 'temporal' && <label className="flex items-center gap-1.5">Revisar el <input type="date" className={`${inp} !w-auto`} value={r.until || ''} onChange={e => set(r.id, { until: e.target.value })} /></label>}
            <span className="flex-1" /><Remove label="Quitar restricción" onClick={() => onChange(value.filter(x => x.id !== r.id))} />
          </div>
        </div>
      ))}
      <Add label="Agregar restricción" onClick={() => onChange([...value, { id: newRowId(), text: '', kind: '' }])} />
    </div>
  );
};
