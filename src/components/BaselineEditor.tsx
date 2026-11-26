import React, { useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight } from 'lucide-react';
import type { StructuredAntecedent } from '../types/clinical';
import {
  COMORBIDITIES, DEPARTMENTS, addConditionAntecedent, antecedentMatches, baselineProgress, charlsonIndex, conditionValue, packYears,
} from '../data/baseline';
import type { Baseline, Tri } from '../data/baseline';
import { useDoctor } from '../config/doctor';

const inputCls = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const lbl = 'block text-[11px] font-bold text-slate-600 mb-0.5';

/** Botones Sí / No. Tocar el marcado de nuevo lo deja "sin dato". */
export const YesNo: React.FC<{ value: Tri; onChange: (v: Tri) => void; label?: string }> = ({ value, onChange, label }) => (
  <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold shrink-0" role="group" aria-label={label}>
    <button type="button" aria-pressed={value === true} onClick={() => onChange(value === true ? null : true)}
      className={'px-2.5 py-1 ' + (value === true ? 'bg-rose-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50')}>Sí</button>
    <button type="button" aria-pressed={value === false} onClick={() => onChange(value === false ? null : false)}
      className={'px-2.5 py-1 border-l border-slate-300 ' + (value === false ? 'bg-teal-700 text-white' : 'bg-white text-slate-500 hover:bg-slate-50')}>No</button>
  </div>
);

/** Elección única en botones (tocar de nuevo la desmarca). */
function Choice<T extends string>({ value, options, onChange }: { value: T | '' | undefined; options: [T, string][]; onChange: (v: T | '') => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-slate-300 overflow-hidden text-xs font-semibold">
      {options.map(([v, l], i) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? '' : v)}
          className={(i ? 'border-l border-slate-300 ' : '') + 'px-2.5 py-1 ' + (value === v ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50')}>{l}</button>
      ))}
    </div>
  );
}

interface Props {
  value: Baseline | undefined;
  antecedents: StructuredAntecedent[];
  /** Cambio de la ficha. Al marcar Sí, llegan también los antecedentes con la enfermedad agregada (CIE-10). */
  onChange: (b: Baseline, antecedents?: StructuredAntecedent[]) => void;
  age: number | null;
  origin?: string;
  defaultOpen?: boolean;
}

export const BaselineEditor: React.FC<Props> = ({ value, antecedents, onChange, age, origin = '', defaultOpen }) => {
  const profile = useDoctor();
  const [open, setOpen] = useState(!!defaultOpen);
  const [more, setMore] = useState(false);
  const b: Baseline = value || {};
  const stamp = (patch: Partial<Baseline>): Baseline => ({ ...b, ...patch, updatedAt: new Date().toISOString() });
  const set = (patch: Partial<Baseline>) => onChange(stamp(patch));
  const setCond = (key: string, v: Tri) => {
    const nb = stamp({ conditions: { ...(b.conditions || {}), [key]: v } });
    const next = v === true ? addConditionAntecedent(key, antecedents) : antecedents;
    onChange(nb, next !== antecedents ? next : undefined);
  };
  const prog = baselineProgress(b, antecedents, origin);
  const ch = charlsonIndex(b, antecedents, age);
  const py = packYears(b);
  const main = COMORBIDITIES.filter(c => !c.extra);
  const extra = COMORBIDITIES.filter(c => c.extra);
  const extraYes = extra.filter(c => conditionValue(b, c.key, antecedents) === true).length;

  const CondRow = (c: (typeof COMORBIDITIES)[number]) => {
    const v = conditionValue(b, c.key, antecedents);
    const fromAnt = (b.conditions?.[c.key] ?? null) === null && v === true;
    return (
      <div key={c.key} className="flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white">
        <span className="text-xs text-slate-800">{c.label}{fromAnt && <span className="block text-[10px] text-slate-400">según antecedentes</span>}</span>
        <YesNo value={v} label={c.label} onChange={nv => {
          // si figuraba en antecedentes y se marca No, se avisa en vez de borrar el antecedente
          if (nv === false && antecedentMatches(c, antecedents) && !window.confirm(`${c.label} figura en los antecedentes del paciente. ¿Marcar igual "No"?`)) return;
          setCond(c.key, nv);
        }} />
      </div>
    );
  };

  // Solo para el médico que hace estudios científicos.
  if (!profile.researchMode) return null;
  return (
    <section className="bg-white rounded-xl border border-teal-200" data-testid="ficha-basal">
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex flex-wrap items-center gap-2 p-4 text-left">
        {open ? <ChevronDown size={16} className="text-teal-700" /> : <ChevronRight size={16} className="text-teal-700" />}
        <BarChart3 size={16} className="text-teal-700" />
        <span className="font-bold text-slate-900 text-sm">Ficha basal del paciente</span>
        <span className="text-[11px] text-slate-500">para el estudio científico; se comparte entre consulta, internación y prequirúrgico</span>
        <span className="ml-auto flex items-center gap-2 text-[11px] font-bold">
          <span className={'rounded px-1.5 py-0.5 ' + (prog.done === prog.total ? 'bg-teal-700 text-white' : 'bg-amber-100 text-amber-800')}>{prog.done}/{prog.total} respondidas</span>
          <span className="rounded px-1.5 py-0.5 bg-slate-100 text-slate-700" title="Índice de comorbilidad de Charlson (incluye puntos por edad)">Charlson {ch.total}</span>
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4">
          <div>
            <h4 className="text-xs font-bold text-teal-800 mb-1.5">Datos sociales</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <label className="block"><span className={lbl}>Departamento</span>
                <select className={inputCls} value={b.department || ''} onChange={e => set({ department: e.target.value })}>
                  <option value="">—</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                </select>
              </label>
              <div><span className={lbl}>Zona</span><Choice value={b.area} options={[['urbana', 'Urbana'], ['rural', 'Rural']]} onChange={v => set({ area: v })} /></div>
              <label className="block"><span className={lbl}>Nivel educativo</span>
                <select className={inputCls} value={b.education || ''} onChange={e => set({ education: e.target.value as Baseline['education'] })}>
                  <option value="">—</option><option value="ninguno">Sin estudios</option><option value="primaria">Primaria</option><option value="secundaria">Secundaria</option><option value="terciaria">Terciaria / técnica</option><option value="universitaria">Universitaria</option>
                </select>
              </label>
              <label className="block"><span className={lbl}>Ocupación</span><input className={inputCls} value={b.occupation || ''} onChange={e => set({ occupation: e.target.value })} placeholder="ej.: docente, agricultor" /></label>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-teal-800 mb-1.5">Enfermedades de base <span className="font-normal text-slate-500">(Sí se agrega a antecedentes con su CIE-10; tocar de nuevo deja "sin dato")</span></h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">{main.map(CondRow)}</div>
            <button type="button" onClick={() => setMore(m => !m)} className="mt-2 text-xs font-bold text-teal-700 hover:underline flex items-center gap-1">
              {more ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Más enfermedades para el índice de Charlson{extraYes ? ` (${extraYes} marcada${extraYes > 1 ? 's' : ''})` : ''}
            </button>
            {more && <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">{extra.map(CondRow)}</div>}
          </div>

          <div>
            <h4 className="text-xs font-bold text-teal-800 mb-1.5">Hábitos</h4>
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-3">
                <div><span className={lbl}>Tabaco</span><Choice value={b.smoking} options={[['nunca', 'Nunca fumó'], ['ex', 'Exfumador'], ['activo', 'Fuma']]} onChange={v => set({ smoking: v })} /></div>
                {(b.smoking === 'ex' || b.smoking === 'activo') && (
                  <>
                    <label className="block w-28"><span className={lbl}>Cigarrillos/día</span><input inputMode="decimal" className={inputCls} value={b.cigsPerDay || ''} onChange={e => set({ cigsPerDay: e.target.value })} /></label>
                    <label className="block w-28"><span className={lbl}>Años fumando</span><input inputMode="decimal" className={inputCls} value={b.smokingYears || ''} onChange={e => set({ smokingYears: e.target.value })} /></label>
                    <div className="text-xs pb-1.5"><span className="text-slate-500">Paquetes-año:</span> <b>{py ?? '—'}</b></div>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div><span className={lbl}>Alcohol</span><Choice value={b.alcohol} options={[['no', 'No'], ['ocasional', 'Ocasional'], ['riesgo', 'Consumo de riesgo']]} onChange={v => set({ alcohol: v })} /></div>
                <div><span className={lbl}>Actividad física</span><Choice value={b.activity} options={[['sedentario', 'Sedentario'], ['ocasional', 'Ocasional'], ['regular', 'Regular (≥150 min/sem)']]} onChange={v => set({ activity: v })} /></div>
                <div><span className={lbl}>Otras drogas</span><YesNo value={b.drugs ?? null} label="Otras drogas" onChange={v => set({ drugs: v })} /></div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 border-t pt-2">
            Índice de Charlson: <b>{ch.total}</b> ({ch.points} por enfermedades + {ch.agePoints} por edad).
            {ch.pending > 0 ? ` Faltan ${ch.pending} enfermedades de base por responder.` : ''}
          </p>
        </div>
      )}
    </section>
  );
};
