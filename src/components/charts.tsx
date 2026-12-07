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

/**
 * Línea en el tiempo para un análisis (una toma por punto) con la franja de la meta o rango normal.
 * Los puntos van separados según la fecha real, no a distancias iguales.
 */
export const TrendLine: React.FC<{
  points: Array<{ date: string; label: string; value: number; color?: string }>;
  low?: number; high?: number; unit?: string; format?: (n: number) => string; height?: number; ariaLabel: string;
}> = ({ points, low, high, unit = '', format = n => String(n), height = 190, ariaLabel }) => {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length) return <p className="text-xs text-slate-500">Sin valores para graficar.</p>;
  const W = 640, H = height, L = 44, R = 14, T = 12, B = 26;
  const vals = points.map(p => p.value);
  let lo = Math.min(...vals, low ?? Infinity), hi = Math.max(...vals, high ?? -Infinity);
  if (!Number.isFinite(lo)) lo = Math.min(...vals);
  if (!Number.isFinite(hi)) hi = Math.max(...vals);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
  lo = Math.max(0, lo - pad); hi = hi + pad;
  const t = (d: string) => Date.parse(d + 'T12:00:00Z');
  const t0 = t(points[0].date), t1 = t(points[points.length - 1].date);
  const x = (i: number) => points.length === 1 ? (L + W - R) / 2 : L + ((t(points[i].date) - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi];
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const bandTop = high !== undefined ? y(Math.min(high, hi)) : T;
  const bandBot = low !== undefined ? y(Math.max(low, lo)) : H - B;
  const labelStep = Math.ceil(points.length / 7);
  return (
    <div className="relative" role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        {(low !== undefined || high !== undefined) && <rect x={L} width={W - L - R} y={bandTop} height={Math.max(0, bandBot - bandTop)} fill="#00b894" opacity={0.1} />}
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#e2e8f0" />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{format(Math.round(v * 10) / 10)}</text>
          </g>
        ))}
        {high !== undefined && <line x1={L} x2={W - R} y1={y(high)} y2={y(high)} stroke="#00b894" strokeDasharray="4 3" />}
        {low !== undefined && <line x1={L} x2={W - R} y1={y(low)} y2={y(low)} stroke="#00b894" strokeDasharray="4 3" />}
        <path d={path} fill="none" stroke={SERIES[0]} strokeWidth={2} />
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)} style={{ cursor: 'pointer' }}>
            <circle cx={x(i)} cy={y(p.value)} r={10} fill="transparent" />
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 5 : 3.5} fill={p.color || SERIES[0]} stroke="#fff" strokeWidth={1.5} />
            {i % labelStep === 0 || i === points.length - 1 ? <text x={x(i)} y={H - 8} textAnchor={points.length > 1 && i === 0 ? 'start' : points.length > 1 && i === points.length - 1 ? 'end' : 'middle'} fontSize="10" fill="#64748b">{p.label}</text> : null}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="absolute top-0 bg-white border border-slate-200 shadow-lg rounded-lg px-3 py-1.5 text-xs pointer-events-none whitespace-nowrap"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translate(${x(hover) > W / 2 ? '-105%' : '5%'}, 0)` }}>
          <div className="text-slate-500">{points[hover].label}</div>
          <b className="tabular-nums text-slate-900">{format(points[hover].value)} {unit}</b>
        </div>
      )}
    </div>
  );
};

/**
 * Línea suave de una sola serie (p. ej. consultas por mes), con área tenue debajo y el valor al tocar.
 */
export const LineTrend: React.FC<{ labels: string[]; values: number[]; format: (n: number) => string; height?: number; ariaLabel: string; color?: string; maxLabels?: number }> = ({ labels, values, format, height = 160, ariaLabel, color = '#2563eb', maxLabels = 6 }) => {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600, H = height, pad = 8;
  const max = Math.max(1, ...values);
  const nice = max <= 10 ? Math.max(2, Math.ceil(max / 2) * 2) : niceMax(max);
  const n = values.length;
  const x = (i: number) => (n <= 1 ? W / 2 : pad + (i * (W - pad * 2)) / (n - 1));
  const y = (v: number) => H - pad - (v / nice) * (H - pad * 2);
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  // Curva suave (Catmull-Rom a Bézier).
  let d = pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  const area = pts.length ? `${d} L${pts[pts.length - 1][0]},${H - pad} L${pts[0][0]},${H - pad} Z` : '';
  const step = Math.ceil(labels.length / maxLabels);
  const gid = `lt${ariaLabel.length}${n}`;
  return (
    <div className="relative" role="img" aria-label={ariaLabel}>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-[10px] text-slate-400 tabular-nums text-right py-1" style={{ height }}>
          {[nice, nice / 2, 0].map(t => <span key={t} className="leading-none">{short(t)}</span>)}
        </div>
        <div className="flex-1 relative min-w-0" style={{ height }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible">
            <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
            {[0, 0.5, 1].map(t => <line key={t} x1="0" x2={W} y1={y(nice * t)} y2={y(nice * t)} stroke="#eef2f7" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            <path d={area} fill={`url(#${gid})`} />
            <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad} y2={H - pad} stroke="#cbd5e1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
          </svg>
          {pts.map(([px, py], i) => (
            <span key={i} className="absolute rounded-full bg-white" style={{ left: `${(px / W) * 100}%`, top: `${(py / H) * 100}%`, width: hover === i ? 11 : 7, height: hover === i ? 11 : 7, transform: 'translate(-50%,-50%)', border: `2px solid ${color}` }} />
          ))}
          <div className="absolute inset-0 flex">
            {labels.map((l, i) => <div key={l} className="flex-1" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)} />)}
          </div>
          {hover !== null && (
            <div className="absolute z-10 -top-3 bg-night-900 text-white shadow-lg rounded-lg px-2.5 py-1.5 text-xs pointer-events-none whitespace-nowrap"
              style={{ left: `${(x(hover) / W) * 100}%`, transform: `translate(${hover > n / 2 ? '-105%' : '5%'}, 0)` }}>
              <div className="text-slate-300">{labels[hover]}</div><b className="tabular-nums">{format(values[hover])}</b>
            </div>
          )}
        </div>
      </div>
      <div className="flex ml-8 mt-1.5 min-w-0">
        {labels.map((l, i) => <div key={l} className="flex-1 min-w-0 text-center text-[10px] text-slate-500 whitespace-nowrap">{i % step === 0 ? l : ''}</div>)}
      </div>
    </div>
  );
};
