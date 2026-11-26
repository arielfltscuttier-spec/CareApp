import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Coverage, formatGs, newId, parseGs } from '../config/practice';

const inputCls = 'w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white';
const money = (n?: number) => (n ? n.toLocaleString('es-PY') : '');

/** Seguros médicos con sus precios. Valen en todos los lugares privados (consultas e internación). */
export const InsurersEditor: React.FC<{ value: Coverage[]; onChange: (v: Coverage[]) => void }> = ({ value, onChange }) => {
  const upd = (id: string, patch: Partial<Coverage>) => onChange(value.map(c => (c.id === id ? { ...c, ...patch } : c)));
  const add = () => onChange([...value, { id: newId('ins'), name: '', consult: 0, control: 0, inpatientDay: 0, paysLater: true }]);
  return (
    <div className="space-y-2" id="ajustes-seguros">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-bold text-xs text-slate-700">Seguros médicos y lo que pagan</div>
          <p className="text-[11px] text-slate-500">Aparecen en "Cobertura" al hacer una consulta, en todos sus lugares privados, y en las internaciones.</p>
        </div>
        <button type="button" onClick={add} className="text-xs font-bold text-teal-700 flex items-center gap-1 shrink-0"><Plus size={14} /> Agregar seguro</button>
      </div>
      {value.length === 0 ? (
        <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3">Todavía no cargó seguros. Ejemplo: UNIMED, consulta {formatGs(46000)}, internación {formatGs(110000)} por día.</p>
      ) : (
        <div className="space-y-2">
          <div className="hidden sm:grid grid-cols-[1.4fr_1fr_1fr_1.1fr_auto_auto] gap-2 text-[11px] font-semibold text-slate-500 px-1">
            <span>Seguro</span><span>Consulta (Gs.)</span><span>Control (Gs.)</span><span>Internación por día (Gs.)</span><span>Paga después</span><span />
          </div>
          {value.map(c => (
            <div key={c.id} className="grid grid-cols-2 sm:grid-cols-[1.4fr_1fr_1fr_1.1fr_auto_auto] gap-2 items-center bg-slate-50 sm:bg-transparent rounded-xl p-2 sm:p-0">
              <input className={inputCls + ' col-span-2 sm:col-span-1'} value={c.name} placeholder="Nombre del seguro (ej. UNIMED)" onChange={e => upd(c.id, { name: e.target.value })} aria-label="Nombre del seguro" />
              <input className={inputCls} inputMode="numeric" value={money(c.consult)} placeholder="Consulta" onChange={e => upd(c.id, { consult: parseGs(e.target.value) })} aria-label="Precio consulta" />
              <input className={inputCls} inputMode="numeric" value={money(c.control)} placeholder="Control" onChange={e => upd(c.id, { control: parseGs(e.target.value) })} aria-label="Precio control" />
              <input className={inputCls} inputMode="numeric" value={money(c.inpatientDay)} placeholder="Internación/día" onChange={e => upd(c.id, { inpatientDay: parseGs(e.target.value) })} aria-label="Precio por día de internación" />
              <label className="flex items-center gap-1.5 text-xs text-slate-600 sm:justify-center" title="El seguro paga después: la consulta queda en Cobros de seguros hasta que pague">
                <input type="checkbox" checked={c.paysLater} onChange={e => upd(c.id, { paysLater: e.target.checked })} className="accent-teal-700 h-4 w-4" />
                <span className="sm:hidden">Paga después</span>
              </label>
              <button type="button" onClick={() => onChange(value.filter(x => x.id !== c.id))} className="text-red-500 hover:text-red-700 justify-self-end p-1" aria-label={`Quitar ${c.name}`}><Trash2 size={16} /></button>
            </div>
          ))}
          <p className="text-[11px] text-slate-500">Control vacío = control sin cargo. Si en algún lugar un seguro paga distinto, cárguelo también en ese lugar ("¿Dónde trabajas hoy?" → engranaje → Atención y precios): ahí manda el precio del lugar.</p>
        </div>
      )}
    </div>
  );
};
