import React, { useMemo, useRef, useState } from 'react';
import { Trash2, Undo2 } from 'lucide-react';
import type { FacePoint, FacePointKind } from '../types/aesthetic';
import { FaceFemale, FaceMale } from './documents/AestheticDocument';

export const KIND_COLOR: Record<FacePointKind, string> = { toxina: '#7c3aed', relleno: '#db2777', otro: '#d97706' };
const KIND_LABEL: Record<FacePointKind, string> = { toxina: 'Toxina', relleno: 'Relleno', otro: 'Otro' };
const UNIT: Record<FacePointKind, string> = { toxina: 'U', relleno: 'ml', otro: '' };
const num = (s: string) => parseFloat(String(s || '').replace(',', '.')) || 0;
const pid = () => `pt${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Puntos dibujados dentro del SVG de la cara (pantalla e impresión). */
export const FacePoints: React.FC<{ points: FacePoint[]; selected?: string | null; onPick?: (id: string) => void }> = ({ points, selected, onPick }) => (
  <g>
    {points.map(p => (
      <g key={p.id} onClick={e => { if (onPick) { e.stopPropagation(); onPick(p.id); } }} style={onPick ? { cursor: 'pointer' } : undefined}>
        {onPick && <circle cx={p.x} cy={p.y} r={9} fill="transparent" />}
        <circle cx={p.x} cy={p.y} r={selected === p.id ? 5.2 : 4} fill={KIND_COLOR[p.kind]} stroke="#fff" strokeWidth={selected === p.id ? 2 : 1.2} />
        {p.dose ? <text x={p.x + 6} y={p.y + 2.5} fontSize={7} fontWeight={700} fill={KIND_COLOR[p.kind]} style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 2 }}>{p.dose}</text> : null}
      </g>
    ))}
  </g>
);

/** Totales por producto y lote (para la pantalla y la hoja impresa). */
export function pointTotals(points: FacePoint[]) {
  const m = new Map<string, { kind: FacePointKind; product: string; lot: string; total: number; n: number }>();
  for (const p of points) {
    const k = `${p.kind}|${p.product.trim().toLowerCase()}|${p.lot.trim().toLowerCase()}`;
    const cur = m.get(k) || { kind: p.kind, product: p.product.trim(), lot: p.lot.trim(), total: 0, n: 0 };
    cur.total += num(p.dose);
    cur.n++;
    m.set(k, cur);
  }
  return [...m.values()].map(x => ({ ...x, unit: UNIT[x.kind] }));
}

/**
 * Cara para marcar en pantalla: se toca donde se aplicó y queda el punto con producto, dosis y lote.
 * Los datos del último punto quedan "cargados" para marcar varios puntos seguidos con un toque cada uno.
 */
export const FaceMap: React.FC<{
  points: FacePoint[];
  onChange: (pts: FacePoint[]) => void;
  male?: boolean;
  products: string[];
}> = ({ points, onChange, male, products }) => {
  const box = useRef<HTMLDivElement>(null);
  const [brush, setBrush] = useState<Omit<FacePoint, 'id' | 'x' | 'y'>>(() => {
    const last = points[points.length - 1];
    return last ? { kind: last.kind, product: last.product, dose: last.dose, lot: last.lot } : { kind: 'toxina', product: '', dose: '', lot: '' };
  });
  const [sel, setSel] = useState<string | null>(null);
  const selected = points.find(p => p.id === sel) || null;
  const edit = selected || brush;
  const totals = useMemo(() => pointTotals(points), [points]);

  const patch = (ch: Partial<FacePoint>) => {
    if (selected) onChange(points.map(p => (p.id === selected.id ? { ...p, ...ch } : p)));
    setBrush(b => ({ ...b, ...ch }));
  };
  const place = (e: React.MouseEvent) => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 200 * 10) / 10;
    const y = Math.round(((e.clientY - r.top) / r.height) * 240 * 10) / 10;
    if (sel) { setSel(null); return; }
    onChange([...points, { id: pid(), x, y, ...brush }]);
  };
  const Face = male ? FaceMale : FaceFemale;
  const inp = 'w-full h-10 rounded-xl border border-slate-200 px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-fuchsia-400';

  return (
    <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start">
      <div ref={box} onClick={place} className="relative rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-2 select-none touch-manipulation cursor-crosshair" data-testid="face-map">
        <Face className="w-full h-auto max-h-[460px]"><FacePoints points={points} selected={sel} onPick={id => setSel(s => (s === id ? null : id))} /></Face>
        {points.length === 0 && <div className="absolute inset-x-0 bottom-3 text-center text-xs font-semibold text-slate-500 pointer-events-none">Tocá la cara donde aplicaste</div>}
      </div>

      <div className="space-y-3">
        <div className={`rounded-2xl p-3 ring-1 ${selected ? 'ring-fuchsia-300 bg-fuchsia-50/50' : 'ring-slate-200 bg-white'}`}>
          <div className="text-xs font-bold text-slate-500 mb-2">{selected ? 'Punto elegido' : 'Próximo punto'}</div>
          <div className="flex gap-1.5 mb-2">
            {(Object.keys(KIND_LABEL) as FacePointKind[]).map(k => (
              <button key={k} type="button" onClick={() => patch({ kind: k })}
                className={`h-10 px-4 rounded-full text-sm font-bold ring-1 ${edit.kind === k ? 'text-white ring-transparent' : 'bg-white text-slate-700 ring-slate-200'}`}
                style={edit.kind === k ? { background: KIND_COLOR[k] } : undefined}>{KIND_LABEL[k]}</button>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_90px] gap-2">
            <input className={inp} list="face-products" placeholder="Producto o marca" value={edit.product} onChange={e => patch({ product: e.target.value })} aria-label="Producto" />
            <input className={inp} inputMode="decimal" placeholder={UNIT[edit.kind] || 'dosis'} value={edit.dose} onChange={e => patch({ dose: e.target.value })} aria-label="Dosis" />
            <input className={`${inp} col-span-2`} placeholder="Lote" value={edit.lot} onChange={e => patch({ lot: e.target.value })} aria-label="Lote" />
          </div>
          <datalist id="face-products">{products.map(p => <option key={p} value={p} />)}</datalist>
          {selected && (
            <div className="flex gap-2 mt-2">
              <button type="button" onClick={() => { onChange(points.filter(p => p.id !== selected.id)); setSel(null); }} className="h-9 px-3 rounded-full ring-1 ring-red-200 text-red-600 text-xs font-bold flex items-center gap-1"><Trash2 size={14} /> Borrar punto</button>
              <button type="button" onClick={() => setSel(null)} className="h-9 px-3 rounded-full ring-1 ring-slate-200 text-xs font-bold">Listo</button>
            </div>
          )}
        </div>
        {points.length > 0 && (
          <div className="rounded-2xl ring-1 ring-slate-200 bg-white p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-slate-500">{points.length === 1 ? '1 punto' : `${points.length} puntos`}</span>
              <button type="button" onClick={() => { onChange(points.slice(0, -1)); setSel(null); }} className="text-xs font-bold text-slate-600 flex items-center gap-1"><Undo2 size={13} /> Deshacer</button>
            </div>
            <ul className="text-sm divide-y divide-slate-100">
              {totals.map((t, i) => (
                <li key={i} className="py-1.5 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ background: KIND_COLOR[t.kind] }} />
                  <span className="flex-1 min-w-0 truncate"><b>{t.product || KIND_LABEL[t.kind]}</b>{t.lot ? <span className="text-slate-500"> · lote {t.lot}</span> : null}</span>
                  <span className="font-bold tabular-nums">{t.total ? `${String(Math.round(t.total * 100) / 100).replace('.', ',')} ${t.unit}` : `${t.n} pto.`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
