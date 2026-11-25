import React, { useState } from 'react';

/** Colores de las series (orden fijo; validados para daltonismo). */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];

export interface Series { name: string; color: string; values: number[] }

/**
 * Barras verticales agrupadas (p. ej. ingresos y gastos por mes). Un solo eje, desde cero.
 * Al pasar el mouse (o tocar) muestra los valores de ese grupo.
 */
export const GroupedBars: React.FC<{ labels: string[]; series: Series[]; format: (n: number) => string; height?: number; ariaLabel: string; maxLabels?: number }> = ({ labels, series, format, height = 180, ariaLabel, maxLabels = 12 }) => {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...series.flatMap(s => s.values));
  const nice = max <= 10 ? Math.max(2, Math.ceil(max / 2) * 2) : niceMax(max);
  const step = Math.ceil(labels.length / maxLabels);
  const ticks = [0, nice / 2, nice];
  return (
    <div className="relative" role="img" aria-label={ariaLabel}>
      {series.length > 1 && (
        <div className="flex flex-wrap gap-4 text-xs text-slate-600 mb-2">
          {series.map(s => <span key={s.name} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</span>)}
        </div>
      )}
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-[10px] text-slate-400 tabular-nums text-right" style={{ height }}>
          {[...ticks].reverse().map(t => <span key={t} className="leading-none">{short(t)}</span>)}
        </div>
        <div className="flex-1 relative" style={{ height }}>
          {ticks.map(t => <div key={t} className="absolute left-0 right-0 border-t border-slate-100" style={{ bottom: `${(t / nice) * 100}%` }} />)}
          <div className="absolute inset-0 flex items-end gap-1">
            {labels.map((l, i) => (
              <div key={l} className={`flex-1 h-full flex items-end justify-center gap-[2px] rounded-md ${hover === i ? 'bg-slate-50' : ''}`}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}>
                {series.map(s => (
                  <div key={s.name} className="rounded-t-[4px] max-w-6 flex-1" style={{ background: s.color, height: `${(s.values[i] / nice) * 100}%`, minHeight: s.values[i] > 0 ? 2 : 0 }} />
                ))}
              </div>
            ))}
          </div>
          {hover !== null && (
            <div className="absolute z-10 -top-2 bg-white border border-slate-200 shadow-lg rounded-lg px-3 py-2 text-xs pointer-events-none whitespace-nowrap"
              style={{ left: `${((hover + 0.5) / labels.length) * 100}%`, transform: `translate(${hover > labels.length / 2 ? '-105%' : '5%'}, 0)` }}>
              <div className="font-semibold text-slate-900 mb-1">{labels[hover]}</div>
              {series.map(s => <div key={s.name} className="flex items-center gap-1.5 text-slate-700"><span className="w-2 h-2 rounded-sm" style={{ background: s.color }} />{s.name}: <b className="tabular-nums">{format(s.values[hover])}</b></div>)}
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-1 ml-8 mt-1 min-w-0">
        {labels.map((l, i) => <div key={l} className="flex-1 min-w-0 text-center text-[10px] text-slate-500 whitespace-nowrap overflow-visible">{i % step === 0 ? l : ''}</div>)}
      </div>
    </div>
  );
};

/** Barras horizontales de una sola serie, con el valor al final (rankings: diagnósticos, categorías). */
export const RankBars: React.FC<{ rows: Array<{ label: string; value: number; sub?: string }>; format?: (n: number) => string; color?: string; total?: number; max?: number }> = ({ rows, format = n => String(n), color = SERIES[0], total, max: maxProp }) => {
  const max = maxProp || Math.max(1, ...rows.map(r => r.value));
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map(r => (
        <div key={r.label} className="group" title={`${r.label}: ${format(r.value)}${total ? ` (${pct(r.value, total)})` : ''}`}>
          <div className="flex justify-between gap-2 text-xs">
            <span className="text-slate-700 truncate min-w-0">{r.label}{r.sub && <span className="text-slate-400"> · {r.sub}</span>}</span>
            <span className="text-slate-900 font-semibold tabular-nums shrink-0">{format(r.value)}{total ? <span className="text-slate-400 font-normal"> · {pct(r.value, total)}</span> : null}</span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full mt-0.5"><div className="h-2 rounded-full group-hover:opacity-80" style={{ width: `${(r.value / max) * 100}%`, background: color }} /></div>
        </div>
      ))}
    </div>
  );
};

export const pct = (v: number, t: number) => (t ? `${Math.round((v / t) * 100)}%` : '0%');
function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
function short(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M`;
  if (n >= 1e3) return `${(n / 1e3).toLocaleString('es-PY', { maximumFractionDigits: 0 })} mil`;
  return String(Math.round(n));
}
