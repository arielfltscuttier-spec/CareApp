import React from 'react';
import { Scale, Lightbulb, Pill } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { PROGRAM_BY_KEY, contextFor } from '../data/programs';
import type { Values } from '../data/programs';
import { findWeightDrug } from '../data/metabolic';
import { FieldInput } from './ProgramsPanel';

/** Datos del control de obesidad que se cargan en la consulta (peso y cintura ya van en signos vitales). */
const KEYS = ['med1', 'dose1', 'med2', 'dose2', 'medStart', 'medAdh', 'sideFx', 'sideFxOther', 'diet', 'kcal', 'dietAdh', 'hunger', 'activity', 'hip', 'fat', 'muscle', 'goalW'];

interface Props {
  patient: Patient;           // el paciente como se ve en esta consulta (con los signos de hoy)
  date: string;               // aaaa-mm-dd
  value: Values;
  onChange: (v: Values) => void;
  prescribed: string[];       // remedios de la receta de hoy
}

/**
 * Control metabólico y de obesidad dentro de la consulta: remedio y dosis, efectos adversos, dieta y actividad.
 * Al guardar la consulta queda como un control con la misma fecha (curvas y línea del tratamiento).
 */
export const MetabolicConsultBlock: React.FC<Props> = ({ patient, date, value, onChange, prescribed }) => {
  const def = PROGRAM_BY_KEY.obes;
  const fields = def.fields.filter(f => KEYS.includes(f.key) && (!f.showIf || f.showIf(value)));
  const set = (k: string, v: string | string[] | undefined) => onChange(k === 'med1' && v !== value.med1
    ? { ...value, med1: v, dose1: undefined, medStart: v ? date : undefined } // cambió el remedio: empieza hoy
    : k === 'med2' && v !== value.med2 ? { ...value, med2: v, dose2: undefined } : { ...value, [k]: v });
  const ctx = contextFor(patient, date);
  const comp = def.compute ? def.compute(value, ctx) : [];
  const tips = def.advice ? def.advice(value, ctx, Object.fromEntries(comp.map(c => [c.key, c]))) : [];
  // Remedios para bajar de peso que están en la receta de hoy y todavía no figuran en el control
  const fromRx = prescribed.map(d => findWeightDrug(d)).filter((d, i, a) => d && a.indexOf(d) === i && d.name !== value.med1 && d.name !== value.med2);
  const useRx = () => {
    const [a, b] = fromRx;
    onChange({ ...value, med1: a!.name, dose1: undefined, ...(b ? { med2: b.name, dose2: undefined } : {}), medStart: value.med1 === a!.name ? value.medStart : date });
  };
  const sec = (name: string) => fields.filter(f => f.section === name);
  const CHIP = { ok: 'bg-emerald-50 border-emerald-200 text-emerald-900', near: 'bg-amber-50 border-amber-200 text-amber-900', far: 'bg-rose-50 border-rose-300 text-rose-900', none: 'bg-slate-50 border-slate-200 text-slate-800' } as const;

  return (
    <section className="bg-white rounded-xl border-2 border-lime-400 p-4 space-y-3" data-testid="consulta-metabolico">
      <h3 className="font-bold text-lime-900 text-sm flex items-center gap-2"><Scale size={16} /> Control metabólico y de peso <span className="text-[11px] font-normal text-slate-500">· el peso y la cintura se toman de los signos vitales</span></h3>
      {comp.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {comp.map(c => <span key={c.key} className={`text-[11px] rounded-lg border px-2 py-1 ${CHIP[c.level || 'none']}`} title={c.note}>{c.label}: <b>{c.value}</b></span>)}
        </div>
      )}
      {fromRx.length > 0 && (
        <button type="button" onClick={useRx} className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
          <Pill size={14} /> En la receta de hoy: {fromRx.map(d => d!.name).join(' + ')}. Tocar para anotarlo acá
        </button>
      )}
      {['Medicación para bajar de peso', 'Dieta y actividad', 'Medidas de hoy', 'Inicio y meta'].map(name => {
        const fs = sec(name);
        if (!fs.length) return null;
        return (
          <div key={name} className="border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">{name === 'Medidas de hoy' ? 'Otras medidas (bioimpedancia)' : name === 'Inicio y meta' ? 'Meta' : name}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              {fs.map(f => <FieldInput key={f.key} f={f} value={value[f.key]} all={value} onChange={v => set(f.key, v)} />)}
            </div>
          </div>
        );
      })}
      {tips.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900 space-y-0.5">
          <b className="flex items-center gap-1"><Lightbulb size={13} /> Para tener en cuenta (orientativo, decide usted):</b>
          {tips.map(t => <div key={t}>• {t}</div>)}
        </div>
      )}
    </section>
  );
};
