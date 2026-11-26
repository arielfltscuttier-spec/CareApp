import React, { useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight } from 'lucide-react';
import { useDoctor } from '../config/doctor';
import { LAB_FIELDS, bmi, qsofa } from '../data/baseline';
import type { EncounterData } from '../data/baseline';

const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const lbl = 'block text-[11px] font-bold text-slate-600 mb-0.5';

interface Props {
  value: EncounterData | undefined;
  onChange: (v: EncounterData) => void;
  /** Para calcular IMC y qSOFA con los signos vitales ya cargados. */
  weight?: string;
  height?: string;
  respRate?: string;
  systolic?: string;
  /** En internación la talla se carga aquí. */
  askHeight?: boolean;
}

/** Datos de esta consulta o ingreso que sirven para estadística (todos opcionales). */
export const EncounterDataEditor: React.FC<Props> = ({ value, onChange, weight, height, respRate, systolic, askHeight }) => {
  const profile = useDoctor();
  const v = value || {};
  const filled = Object.entries(v).filter(([k, x]) => k !== 'labs' && x !== '' && x !== undefined).length + Object.values(v.labs || {}).filter(x => x !== '').length;
  const [open, setOpen] = useState(filled > 0);
  // Solo para el médico que hace estudios científicos (se activa al empezar o en Configuración).
  if (!profile.researchMode) return null;
  const set = (p: Partial<EncounterData>) => onChange({ ...v, ...p });
  const setLab = (k: string, val: string) => onChange({ ...v, labs: { ...(v.labs || {}), [k]: val } });
  const imc = bmi(weight, askHeight ? v.height : height);
  const q = qsofa(respRate, systolic, v.glasgow);
  const chip = 'rounded-lg px-2.5 py-1.5 text-xs border';
  return (
    <section className="bg-white rounded-xl border border-teal-200 p-4 space-y-3" data-testid="datos-estadistica">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left font-bold text-slate-900 text-sm flex flex-wrap items-center gap-1.5">
        {open ? <ChevronDown size={16} className="text-teal-700" /> : <ChevronRight size={16} className="text-teal-700" />}
        <BarChart3 size={15} className="text-teal-700" /> Datos para el estudio científico <span className="font-normal text-[11px] text-slate-500">(opcionales; números exactos)</span>
        {!open && filled > 0 && <span className="ml-auto text-[11px] font-bold rounded px-1.5 py-0.5 bg-teal-700 text-white">{filled} cargados</span>}
      </button>
      {open && <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-32"><span className={lbl}>Días de evolución</span><input inputMode="decimal" className={inputCls} value={v.symptomDays || ''} onChange={e => set({ symptomDays: e.target.value })} placeholder="ej.: 3" /></label>
        <label className="block w-24"><span className={lbl}>Glasgow</span><input inputMode="numeric" className={inputCls} value={v.glasgow || ''} onChange={e => set({ glasgow: e.target.value })} placeholder="3–15" /></label>
        {askHeight && <label className="block w-24"><span className={lbl}>Talla (cm)</span><input inputMode="decimal" className={inputCls} value={v.height || ''} onChange={e => set({ height: e.target.value })} /></label>}
        <div>
          <span className={lbl}>Dolor (EVA 0–10)</span>
          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold" role="group" aria-label="EVA">
            {Array.from({ length: 11 }, (_, i) => String(i)).map(n => (
              <button key={n} type="button" aria-pressed={v.eva === n} onClick={() => set({ eva: v.eva === n ? '' : n })}
                className={'w-7 py-1 border-l first:border-l-0 border-slate-300 ' + (v.eva === n ? (Number(n) >= 7 ? 'bg-rose-600 text-white' : Number(n) >= 4 ? 'bg-amber-500 text-white' : 'bg-teal-700 text-white') : 'bg-white text-slate-500 hover:bg-slate-50')}>{n}</button>
            ))}
          </div>
        </div>
        <span className={chip + ' bg-slate-50 border-slate-200'}>IMC: <b>{imc ?? '—'}</b></span>
        <span className={chip + (q !== null && q >= 2 ? ' bg-rose-50 border-rose-300 text-rose-800' : ' bg-slate-50 border-slate-200')} title="FR ≥ 22, PAS ≤ 100 y Glasgow < 15">qSOFA: <b>{q ?? '—'}</b></span>
      </div>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2 mb-1">
          <span className={lbl}>Laboratorio (valores en número, además del texto)</span>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600">Fecha de la toma
            <input type="date" className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white" value={v.labDate || ''} onChange={e => set({ labDate: e.target.value })} aria-label="Fecha de la toma de muestra" />
            <span className="text-slate-400">{v.labDate ? '' : '(vacío = fecha de esta atención)'}</span>
          </label>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {LAB_FIELDS.map(([k, label, unit]) => (
            <label key={k} className="block"><span className="block text-[10px] text-slate-500 truncate" title={`${label} (${unit})`}>{label} <span className="text-slate-400">{unit}</span></span>
              <input inputMode="decimal" aria-label={label} className={inputCls} value={v.labs?.[k] || ''} onChange={e => setLab(k, e.target.value)} />
            </label>
          ))}
        </div>
      </div>
      </>}
    </section>
  );
};
