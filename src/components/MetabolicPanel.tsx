import React, { useMemo, useState } from 'react';
import { LineChart, Pill } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { shortDate } from '../data/labs';
import { contextFor } from '../data/programs';
import { METABOLIC_SERIES, bodySeries, labSeries, metabolicSyndrome, seriesLevel, treatmentTimeline } from '../data/metabolic';
import { TrendLine } from './charts';

const DOT = { ok: '#00b894', near: '#f2a600', far: '#e5484d', none: '#257de0' } as const;
const fmt = (v: number, d = 1) => v.toLocaleString('es-PY', { maximumFractionDigits: d });

/**
 * Curvas del control metabólico y de obesidad: peso, % bajado, IMC, cintura, grasa, glucemia, HbA1c, lípidos…
 * Junta lo de las consultas, los ingresos, los controles y el laboratorio (por fecha de toma).
 */
export const MetabolicPanel: React.FC<{ patient: Patient }> = ({ patient }) => {
  const series = useMemo(() => ({ ...bodySeries(patient), ...labSeries(patient) }), [patient]);
  const available = METABOLIC_SERIES.filter(d => (series[d.key] || []).length > 0);
  const [sel, setSel] = useState<string>(() => available.find(d => d.key === 'weight')?.key || available[0]?.key || 'weight');
  const def = METABOLIC_SERIES.find(d => d.key === sel) || METABOLIC_SERIES[0];
  const pts = series[def.key] || [];
  const g = patient.gender;
  const f = g === 'F';
  const low = f && def.lowF !== undefined ? def.lowF : def.low;
  const high = f && def.highF !== undefined ? def.highF : def.high;
  const timeline = useMemo(() => treatmentTimeline(patient), [patient]);
  const today = new Date().toISOString().slice(0, 10);
  const ctx = contextFor(patient, today);
  const waist = series.waist?.at(-1)?.value;
  const ms = metabolicSyndrome(patient, { ...ctx.vitals, ...(waist ? { waist } : {}) }, ctx.labs);

  if (!available.length) return (
    <p className="text-xs text-slate-500" data-testid="metabolico-vacio">Las curvas aparecen cuando haya peso (en la consulta o en un control) o laboratorio de glucemia, HbA1c o lípidos.</p>
  );

  const lost = series.lostPct?.at(-1)?.value;
  return (
    <div className="space-y-3" data-testid="metabolico">
      <div className="border border-slate-200 rounded-lg p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><LineChart size={14} className="text-teal-600" /> Curvas de evolución <span className="font-normal text-slate-500">· toque un dato</span></div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Elegir curva">
          {available.map(d => {
            const last = series[d.key].at(-1)!;
            const on = d.key === def.key;
            return (
              <button key={d.key} type="button" aria-pressed={on} onClick={() => setSel(d.key)}
                className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                {d.label} <span className={on ? 'text-teal-100' : 'text-slate-500'}>{fmt(last.value, d.decimals)}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <b className="text-sm text-slate-900">{def.label} {def.unit && <span className="font-normal text-slate-500">{def.unit}</span>}</b>
          {def.key === 'lostPct' ? <span>Líneas: meta 5 % y 10 %</span> : (low !== undefined || high !== undefined) && <span>Franja verde: {low !== undefined && high !== undefined ? `${fmt(low, def.decimals)}–${fmt(high, def.decimals)}` : low !== undefined ? `≥ ${fmt(low, def.decimals)}` : `≤ ${fmt(high!, def.decimals)}`}</span>}
        </div>
        <TrendLine
          points={pts.map(p => ({ date: p.date, label: shortDate(p.date), value: p.value, color: def.key === 'lostPct' ? DOT[p.value >= 5 ? 'ok' : p.value > 0 ? 'near' : 'far'] : DOT[seriesLevel(def, p.value, g)] }))}
          low={def.key === 'lostPct' ? 5 : low} high={def.key === 'lostPct' ? 10 : high} unit={def.unit}
          format={n => fmt(n, def.decimals)} ariaLabel={`Evolución de ${def.label}`} />
        {lost !== undefined && def.key === 'weight' && <p className="text-[11px] text-slate-500">Desde el inicio: {lost >= 0 ? 'bajó' : 'subió'} <b>{fmt(Math.abs(lost))} %</b> del peso.</p>}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="border border-slate-200 rounded-lg p-3" data-testid="criterios-sm">
          <div className="text-xs font-bold text-slate-700 mb-1">Síndrome metabólico: <span className={ms.count >= 3 ? 'text-rose-700' : 'text-slate-600'}>{ms.count} de 5 {ms.count >= 3 ? '(cumple)' : ''}</span></div>
          <ul className="text-[11px] space-y-0.5">
            {ms.items.map(i => (
              <li key={i.label} className="flex justify-between gap-2">
                <span><span className={i.met ? 'text-rose-600' : i.met === false ? 'text-emerald-600' : 'text-slate-400'}>{i.met ? '●' : i.met === false ? '○' : '–'}</span> {i.label}</span>
                <span className="text-slate-500 whitespace-nowrap">{i.detail}</span>
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-slate-400 mt-1">Criterios armonizados 2009 (cintura IDF para Centro y Sudamérica).</p>
        </div>
        <div className="border border-slate-200 rounded-lg p-3" data-testid="linea-tratamiento">
          <div className="text-xs font-bold text-slate-700 mb-1 flex items-center gap-1"><Pill size={13} className="text-teal-600" /> Tratamiento: cambios de remedio y dosis</div>
          {timeline.length === 0 ? <p className="text-[11px] text-slate-500">Todavía sin medicación cargada en los controles.</p> : (
            <ol className="text-[11px] space-y-0.5">
              {timeline.map(t => <li key={t.date + t.text}><b className="tabular-nums">{shortDate(t.date)}</b> · {t.text}{t.weight !== undefined && <span className="text-slate-500"> · {fmt(t.weight)} kg</span>}</li>)}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
