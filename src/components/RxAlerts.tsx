import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { rxAlerts } from '../utils/rxAlerts';

/** Avisos al indicar remedios: interacciones, riñón y alergia. Informan; no impiden guardar. */
export const RxAlerts: React.FC<{ alerts: ReturnType<typeof rxAlerts>; allergic: boolean; hasDrugs: boolean }> = ({ alerts, allergic, hasDrugs }) => (
  <>
    {alerts.drug.length > 0 && (
      <div className="space-y-1.5" data-testid="avisos-receta">
        {alerts.drug.map((a, i) => (
          <div key={i} className={`rounded-lg px-3 py-2 text-xs border ${a.sev === 'grave' ? 'bg-red-50 border-red-300 text-red-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            <b className="flex items-center gap-1"><AlertTriangle size={14} /> {a.sev === 'grave' ? 'Interacción grave' : 'Atención'}: {a.title}</b>
            <span>{a.text}</span>
          </div>
        ))}
        <p className="text-[10px] text-slate-400">Avisos de ayuda con las interacciones más comunes; no reemplazan su criterio.</p>
      </div>
    )}
    {(['fuerte', 'suave'] as const).map(level => {
      const list = alerts.allergy.filter(c => c.level === level);
      return list.length > 0 && (
        <div key={level} data-testid={`alergia-${level}`} className={`border rounded-lg px-3 py-2 text-xs ${level === 'fuerte' ? 'bg-red-50 border-red-300 text-red-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
          <b className="flex items-center gap-1"><AlertTriangle size={14} /> {level === 'fuerte' ? 'Posible conflicto con alergias del paciente:' : 'Revisar por las alergias del paciente:'}</b>
          <ul className="list-disc ml-5">{list.map(c => <li key={c.text}>{c.text}</li>)}</ul>
        </div>
      );
    })}
    {hasDrugs && allergic && <p className="text-xs text-slate-500">El aviso de alergia no cubre todo: que no aparezca no significa que el remedio sea seguro.</p>}
  </>
);

/** Cuántos avisos hay, junto a «Guardar»: en una lista larga los avisos quedan arriba, fuera de la vista. */
export const RxAlertCount: React.FC<{ n: number; targetId: string }> = ({ n, targetId }) => n > 0 ? (
  <button type="button" data-testid="contador-avisos" onClick={() => document.getElementById(targetId)?.scrollIntoView({ block: 'center', behavior: 'smooth' })} className="min-h-10 px-3 text-sm font-bold text-red-700 underline flex items-center gap-1">
    <AlertTriangle size={15} /> {n === 1 ? '1 aviso' : `${n} avisos`}
  </button>
) : null;
