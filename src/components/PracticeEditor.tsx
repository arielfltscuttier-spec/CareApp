import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Coverage, DAY_SHORT, PlaceSettings, WorkSchedule, formatGs, newId, parseGs,
} from '../config/practice';

const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white';

/** Configuración de atención de un lugar: privado/público, coberturas con precios y horarios. */
export const PracticeEditor: React.FC<{ value: PlaceSettings; onChange: (v: PlaceSettings) => void }> = ({ value, onChange }) => {
  const set = (patch: Partial<PlaceSettings>) => onChange({ ...value, ...patch });
  const setCov = (id: string, patch: Partial<Coverage>) => set({ coverages: value.coverages.map(c => (c.id === id ? { ...c, ...patch } : c)) });
  const setSch = (id: string, patch: Partial<WorkSchedule>) => set({ schedules: value.schedules.map(s => (s.id === id ? { ...s, ...patch } : s)) });

  const addCoverage = () => {
    const first = value.coverages.length === 0;
    set({
      coverages: [
        ...value.coverages,
        { id: newId('cov'), name: first ? 'Particular' : '', consult: 0, control: 0, paysLater: !first },
      ],
    });
  };

  const addSchedule = () =>
    set({ schedules: [...value.schedules, { id: newId('h'), days: [1, 3], from: '14:00', to: '18:00', mode: 'hora', slotMinutes: 20 }] });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="text-xs font-semibold text-slate-700">Tipo de lugar</div>
        <div className="grid grid-cols-2 gap-2">
          {([
            ['privado', 'Privado', 'Cobro por consulta (particular, seguros).'],
            ['publico', 'Público', 'Sueldo fijo: solo se marca al paciente atendido.'],
          ] as const).map(([k, label, sub]) => (
            <button
              key={k}
              type="button"
              onClick={() => set({ kind: k })}
              className={`text-left rounded-xl border p-3 ${value.kind === k ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-600/20' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <div className="font-semibold text-sm text-slate-900">{label}</div>
              <div className="text-[11px] text-slate-500 leading-snug mt-0.5">{sub}</div>
            </button>
          ))}
        </div>
      </div>

      {value.kind === 'privado' ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-700">Precios por cobertura (Gs.)</div>
            <button type="button" onClick={addCoverage} className="text-xs font-bold text-teal-700 flex items-center gap-1">
              <Plus size={14} /> Agregar cobertura
            </button>
          </div>
          {value.coverages.length === 0 ? (
            <p className="text-xs text-slate-500">Sin precios cargados. Agrega "Particular", "Social" o cada seguro con su precio.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="hidden sm:grid grid-cols-[1.3fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 text-[11px] font-semibold text-slate-500 px-1">
                <span>Cobertura</span><span>Consulta</span><span>Control</span><span>Domicilio</span><span>Telemática</span><span>Paga después</span><span />
              </div>
              {value.coverages.map(c => (
                <div key={c.id} className="grid grid-cols-2 sm:grid-cols-[1.3fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 items-center bg-slate-50 sm:bg-transparent rounded-xl p-2 sm:p-0">
                  <input className={inputCls + ' col-span-2 sm:col-span-1'} value={c.name} placeholder="Particular, Social, nombre del seguro" onChange={e => setCov(c.id, { name: e.target.value })} aria-label="Cobertura" />
                  <input className={inputCls} inputMode="numeric" value={c.consult ? c.consult.toLocaleString('es-PY') : ''} placeholder="Consulta" onChange={e => setCov(c.id, { consult: parseGs(e.target.value) })} aria-label="Precio consulta" />
                  <input className={inputCls} inputMode="numeric" value={c.control ? c.control.toLocaleString('es-PY') : ''} placeholder="Control" onChange={e => setCov(c.id, { control: parseGs(e.target.value) })} aria-label="Precio control" />
                  <input className={inputCls} inputMode="numeric" value={c.home ? c.home.toLocaleString('es-PY') : ''} placeholder="Domicilio" onChange={e => setCov(c.id, { home: parseGs(e.target.value) })} aria-label="Precio visita domiciliaria" />
                  <input className={inputCls} inputMode="numeric" value={c.tele ? c.tele.toLocaleString('es-PY') : ''} placeholder="Telemática" onChange={e => setCov(c.id, { tele: parseGs(e.target.value) })} aria-label="Precio consulta telemática" />
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 sm:justify-center" title="El seguro o la prepaga paga después: la consulta entra en la planilla de control de cobro">
                    <input type="checkbox" checked={c.paysLater} onChange={e => setCov(c.id, { paysLater: e.target.checked })} className="accent-teal-700 h-4 w-4" />
                    <span className="sm:hidden">Paga después (seguro)</span>
                  </label>
                  <button type="button" onClick={() => set({ coverages: value.coverages.filter(x => x.id !== c.id) })} className="text-red-500 hover:text-red-700 justify-self-end p-1" aria-label={`Quitar ${c.name}`}>
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <p className="text-[11px] text-slate-500 leading-snug">
                Marca "paga después" en los seguros y prepagas: esas consultas quedan en la planilla de cobros hasta que el seguro pague.
                Control en 0 = control sin cargo. Domicilio o telemática vacíos = mismo precio que la consulta. Ej.: Particular {formatGs(150000)}.
              </p>
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-700">Horarios de atención</div>
          <button type="button" onClick={addSchedule} className="text-xs font-bold text-teal-700 flex items-center gap-1">
            <Plus size={14} /> Agregar horario
          </button>
        </div>
        {value.schedules.length === 0 ? <p className="text-xs text-slate-500">Sin horarios. Agrega los días y horas en que atiendes en este lugar.</p> : null}
        {value.schedules.map(s => (
          <div key={s.id} className="border border-slate-200 rounded-xl p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map(d => {
                const on = s.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSch(s.id, { days: on ? s.days.filter(x => x !== d) : [...s.days, d].sort() })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${on ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  >
                    {DAY_SHORT[d]}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-[auto_auto_1fr_auto] gap-2 items-center">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">De <input type="time" className={inputCls + ' py-1.5'} value={s.from} onChange={e => setSch(s.id, { from: e.target.value })} /></label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">a <input type="time" className={inputCls + ' py-1.5'} value={s.to} onChange={e => setSch(s.id, { to: e.target.value })} /></label>
              <select className={inputCls + ' py-1.5 col-span-2 sm:col-span-1'} value={s.mode === 'hora' ? String(s.slotMinutes) : 'llegada'} onChange={e => setSch(s.id, e.target.value === 'llegada' ? { mode: 'llegada' } : { mode: 'hora', slotMinutes: Number(e.target.value) })}>
                <option value="llegada">Por orden de llegada</option>
                {[10, 15, 20, 30, 40, 60].map(m => <option key={m} value={m}>Con hora, cada {m} min</option>)}
              </select>
              <button type="button" onClick={() => set({ schedules: value.schedules.filter(x => x.id !== s.id) })} className="text-red-500 hover:text-red-700 justify-self-end p-1" aria-label="Quitar horario">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
