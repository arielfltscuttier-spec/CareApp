import React, { useState } from 'react';
import { Check, Stethoscope } from 'lucide-react';
import { SPECIALTY_LIST, SpecialtyId, specialtyInfo } from '../config/specialties';
import { tr } from '../i18n';

/** Botones de especialidades. La primera que toca queda como principal. */
export const SpecialtyButtons: React.FC<{ value: SpecialtyId[]; onChange: (v: SpecialtyId[]) => void }> = ({ value, onChange }) => {
  const toggle = (id: SpecialtyId) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {SPECIALTY_LIST.map(s => {
        const on = value.includes(s.id);
        const main = on && value[0] === s.id && value.length > 1;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => toggle(s.id)}
            aria-pressed={on}
            className={`text-left rounded-xl border-2 px-3 py-2.5 flex gap-3 items-start transition ${on ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white hover:border-teal-300'}`}
          >
            <span className="text-2xl leading-none mt-0.5" aria-hidden>{s.emoji}</span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                {s.label}
                {main && <span className="text-[10px] font-bold uppercase bg-teal-700 text-white rounded px-1.5 py-0.5">principal</span>}
              </span>
              <span className="block text-[12px] text-slate-600 leading-snug mt-0.5">{s.desc}</span>
              {s.soon && <span className="block text-[11px] text-amber-700 mt-1">Próximamente: {s.soon}</span>}
            </span>
            <span className={`h-5 w-5 shrink-0 rounded-md border-2 flex items-center justify-center mt-0.5 ${on ? 'bg-teal-700 border-teal-700 text-white' : 'border-slate-300'}`}>{on && <Check size={14} />}</span>
          </button>
        );
      })}
    </div>
  );
};

/** Pantalla del comienzo: ¿de qué especialidad es? Aparece una sola vez. */
export const SpecialtyIntro: React.FC<{ initial: SpecialtyId[]; onSave: (v: SpecialtyId[]) => void }> = ({ initial, onSave }) => {
  const [sel, setSel] = useState<SpecialtyId[]>(initial);
  return (
    <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-auto" role="dialog" aria-label="Elegir especialidad">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-2 flex flex-col max-h-[calc(100dvh-1rem)]">
        <div className="p-5 pb-3 space-y-2">
          <div className="h-11 w-11 bg-teal-50 text-teal-700 rounded-xl flex items-center justify-center"><Stethoscope size={22} /></div>
          <h2 className="text-lg font-extrabold text-slate-900">¿Cuál es su especialidad?</h2>
          <p className="text-sm text-slate-600">Toque la suya. Si hace más de una, toque todas: la <b>primera</b> queda como principal. Así Vitafolio le muestra en cada paciente solo las fichas que usted usa.</p>
        </div>
        <div className="px-5 overflow-y-auto flex-1"><SpecialtyButtons value={sel} onChange={setSel} /></div>
        <div className="p-5 pt-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            disabled={!sel.length}
            onClick={() => onSave(sel)}
            className="w-full bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-bold rounded-xl px-4 py-2.5 text-sm"
          >
            {sel.length ? `Listo: ${sel.map(id => tr(specialtyInfo(id)!.label)).join(', ')}` : 'Elija al menos una'}
          </button>
          <p className="text-[11px] text-slate-500 text-center">Lo puede cambiar cuando quiera en <b>Configuración</b>.</p>
        </div>
      </div>
    </div>
  );
};
