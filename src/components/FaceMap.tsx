import React, { useMemo, useState } from 'react';
import { Trash2, Undo2 } from 'lucide-react';
import type { FacePoint, FacePointKind } from '../types/aesthetic';
import { useDoctor } from '../config/doctor';
import { daysToExpiry } from '../types/packages';
import { FACE_GUIDE, hasGuide, BODY_GUIDE, BODY_MODE_KIND, BODY_MODE_COLOR, bodyProduct, type BodyMode } from '../data/faceGuide';

export type GuidePoint = { x: number; y: number; zone: string; kind: FacePointKind; rx?: number; ry?: number; color?: string; product?: string };

export const KIND_COLOR: Record<FacePointKind, string> = { toxina: '#7c3aed', relleno: '#db2777', otro: '#d97706' };
const KIND_LABEL: Record<FacePointKind, string> = { toxina: 'Toxina', relleno: 'Relleno', otro: 'Otro' };
const UNIT: Record<FacePointKind, string> = { toxina: 'U', relleno: 'ml', otro: '' };
const num = (s: string) => parseFloat(String(s || '').replace(',', '.')) || 0;
const pid = () => `pt${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Vistas para marcar: rostro (gesto × ángulo) y cuerpo entero. Imágenes en /public/anatomia. */
export const GESTURES = [['rostro', 'Reposo'], ['sonrisa', 'Sonrisa'], ['fruncido', 'Fruncido']] as const;
export const ANGLES = [['frente', 'Frente'], ['der', 'Lado derecho'], ['izq', 'Lado izquierdo']] as const;
export const BODY_VIEWS = [['cuerpo-frente', 'Frente'], ['cuerpo-espalda', 'Espalda']] as const;
export const DEFAULT_VIEW = 'rostro-frente';
export const VIEW_LABEL: Record<string, string> = Object.fromEntries([
  ...GESTURES.flatMap(([g, gl]) => ANGLES.map(([a, al]) => [`${g}-${a}`, g === 'rostro' ? `Rostro, ${al.toLowerCase()}` : `${gl}, ${al.toLowerCase()}`])),
  ['cuerpo-frente', 'Cuerpo, frente'], ['cuerpo-espalda', 'Cuerpo, espalda'],
]);
export const viewSrc = (v: string) => `/anatomia/${v}.jpg`;
export const viewOf = (p: FacePoint) => p.view || DEFAULT_VIEW;

/** Imagen de una vista con sus puntos encima (pantalla e impresión). x, y en % de la imagen. */
export const AnatomyView: React.FC<{
  view: string;
  points: FacePoint[];
  selected?: string | null;
  onPick?: (id: string) => void;
  onPlace?: (x: number, y: number) => void;
  className?: string;
  dot?: number;   // tamaño del punto en px
  guide?: GuidePoint[];
  onGuide?: (g: GuidePoint) => void;
}> = ({ view, points, selected, onPick, onPlace, className, dot = 12, guide, onGuide }) => (
  <div
    className={`relative ${className || ''}`}
    style={onPlace ? { cursor: 'crosshair', touchAction: 'manipulation' } : undefined}
    onClick={onPlace ? e => {
      const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
      onPlace(Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, Math.round(((e.clientY - r.top) / r.height) * 1000) / 10);
    } : undefined}
  >
    <img src={viewSrc(view)} alt={VIEW_LABEL[view] || view} className="block w-full h-auto select-none pointer-events-none" draggable={false} />
    {guide?.map((g, i) => g.rx ? (
      <span key={`g${i}`} title={g.zone} data-guide={g.zone}
        style={{ position: 'absolute', left: `${g.x - g.rx}%`, top: `${g.y - (g.ry || g.rx)}%`, width: `${g.rx * 2}%`, height: `${(g.ry || g.rx) * 2}%`, borderRadius: '50%',
          background: g.color || KIND_COLOR[g.kind], opacity: 0.28, cursor: onGuide ? 'pointer' : undefined }} />
    ) : (
      <span key={`g${i}`} title={g.zone} data-guide={g.zone} onClick={e => { if (onGuide) { e.stopPropagation(); onGuide(g); } }}
        style={{ position: 'absolute', left: `${g.x}%`, top: `${g.y}%`, transform: 'translate(-50%,-50%)', cursor: onGuide ? 'pointer' : undefined, padding: 7 }}>
        <span style={{ display: 'block', width: dot * 0.8, height: dot * 0.8, borderRadius: '50%', border: `2px solid ${KIND_COLOR[g.kind]}`, background: 'rgba(255,255,255,.7)', opacity: 0.75 }} />
      </span>
    ))}
    {points.filter(p => viewOf(p) === view).map(p => {
      const on = selected === p.id;
      const size = on ? dot * 1.35 : dot;
      return (
        <span key={p.id} onClick={e => { if (onPick) { e.stopPropagation(); onPick(p.id); } }}
          style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%,-50%)', cursor: onPick ? 'pointer' : undefined, padding: onPick ? 8 : 0 }}>
          <span style={{ display: 'block', width: size, height: size, borderRadius: '50%', background: KIND_COLOR[p.kind], border: `${on ? 3 : 2}px solid #fff`, boxShadow: '0 1px 3px rgba(0,0,0,.35)' }} />
          {p.dose ? (
            <span style={{ position: 'absolute', left: '100%', top: '50%', transform: 'translate(-4px,-50%)', fontSize: Math.max(9, dot * 0.85), fontWeight: 800, color: KIND_COLOR[p.kind], textShadow: '0 0 2px #fff,0 0 2px #fff,0 0 3px #fff', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{p.dose}</span>
          ) : null}
        </span>
      );
    })}
  </div>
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
 * Rostro y cuerpo para marcar en pantalla: se elige la vista (gesto y ángulo, o cuerpo de frente/espalda),
 * se toca donde se aplicó y queda el punto con producto, dosis y lote. Los datos del último punto quedan
 * "cargados" para marcar varios puntos seguidos con un toque cada uno.
 */
export const FaceMap: React.FC<{
  points: FacePoint[];
  onChange: (pts: FacePoint[]) => void;
  products: string[];
}> = ({ points, onChange, products }) => {
  const [view, setView] = useState<string>(() => (points.length ? viewOf(points[points.length - 1]) : DEFAULT_VIEW));
  const [brush, setBrush] = useState<Omit<FacePoint, 'id' | 'x' | 'y' | 'view'>>(() => {
    const last = points[points.length - 1];
    return last ? { kind: last.kind, product: last.product, dose: last.dose, lot: last.lot } : { kind: 'toxina', product: '', dose: '', lot: '' };
  });
  const [sel, setSel] = useState<string | null>(null);
  const [guideKind, setGuideKind] = useState<'toxina' | 'relleno' | 'no'>('toxina');
  const [bodyMode, setBodyMode] = useState<BodyMode | 'no'>('extraer');
  const selected = points.find(p => p.id === sel) || null;
  const edit = selected || brush;
  const profile = useDoctor();
  const allLots = (profile.lots || []).filter(l => !l.deleted);
  const lotOptions = allLots.filter(l => !edit.product.trim() || l.product.toLowerCase().includes(edit.product.trim().toLowerCase()) || edit.product.trim().toLowerCase().includes(l.product.toLowerCase()));
  const lotMatch = edit.lot.trim() ? allLots.find(l => l.lot.trim().toLowerCase() === edit.lot.trim().toLowerCase()) : undefined;
  const lotDays = lotMatch ? daysToExpiry(lotMatch.expiry) : null;
  const lotWarn = lotDays !== null && lotDays < 0 ? `Atención: el lote ${lotMatch!.lot} está vencido.` : lotDays !== null && lotDays <= 30 ? `El lote ${lotMatch!.lot} vence en ${lotDays} días.` : '';
  const totals = useMemo(() => pointTotals(points), [points]);
  const countIn = (pred: (v: string) => boolean) => points.filter(p => pred(viewOf(p))).length;
  const isBody = view.startsWith('cuerpo');
  const [gesture, angle] = isBody ? ['rostro', 'frente'] : [view.split('-')[0], view.split('-')[1]];

  const patch = (ch: Partial<FacePoint>) => {
    if (selected) onChange(points.map(p => (p.id === selected.id ? { ...p, ...ch } : p)));
    setBrush(b => ({ ...b, ...ch }));
  };
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1.8;
  const guide: GuidePoint[] = isBody
    ? (bodyMode !== 'no' ? (BODY_GUIDE[bodyMode][view] || []).flatMap(z => z.areas.map(([x, y, rx, ry]) => ({ x, y, rx, ry, zone: z.zone, kind: BODY_MODE_KIND[bodyMode], color: BODY_MODE_COLOR[bodyMode], product: bodyProduct(bodyMode, z.zone) }))) : [])
    : guideKind !== 'no' && hasGuide(view)
      ? FACE_GUIDE[guideKind].flatMap(z => z.pts.map(([x, y]) => ({ x, y, zone: z.zone, kind: guideKind as FacePointKind })))
          .filter(g => !points.some(p => viewOf(p) === view && near(p, g)))
      : [];
  const inArea = (x: number, y: number) => guide.find(g => g.rx && ((x - g.x) / g.rx) ** 2 + ((y - g.y) / (g.ry || g.rx)) ** 2 <= 1);
  const fromGuide = (g: GuidePoint) => addAt(g, g.x, g.y);
  const addAt = (g: GuidePoint, x: number, y: number) => {
    setSel(null);
    const region = (v: string) => v.startsWith('cuerpo');
    const same = [...points].reverse().find(p => p.kind === g.kind && region(viewOf(p)) === isBody && (!g.product || p.product === g.product));
    const kind = same ? { kind: g.kind, product: same.product, dose: same.dose, lot: same.lot } : { kind: g.kind, product: g.product || '', dose: '', lot: '' };
    setBrush(kind);
    onChange([...points, { id: pid(), x, y, view, ...kind, zone: g.zone }]);
  };
  const place = (x: number, y: number) => {
    if (sel) { setSel(null); return; }
    const a = isBody ? inArea(x, y) : undefined;
    if (a) { addAt(a, x, y); return; }
    onChange([...points, { id: pid(), x, y, view, ...brush }]);
  };
  const pill = (on: boolean) => `h-10 px-3.5 rounded-full text-sm font-bold ring-1 whitespace-nowrap ${on ? 'bg-night-900 text-white ring-night-900' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`;
  const badge = (n: number) => (n ? <span className="ml-1.5 text-[11px] rounded-full px-1.5 bg-fuchsia-100 text-fuchsia-700">{n}</span> : null);
  const inp = 'w-full h-10 rounded-xl border border-slate-200 px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-fuchsia-400';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pill(!isBody)} onClick={() => setView(`${gesture}-${angle}`)}>Rostro{badge(countIn(v => !v.startsWith('cuerpo')))}</button>
        <button type="button" className={pill(isBody)} onClick={() => setView(isBody ? view : 'cuerpo-frente')}>Cuerpo{badge(countIn(v => v.startsWith('cuerpo')))}</button>
      </div>
      {isBody ? (
        <div className="flex flex-wrap gap-1.5">
          {BODY_VIEWS.map(([v, l]) => <button key={v} type="button" className={pill(view === v)} onClick={() => setView(v)}>{l}{badge(countIn(x => x === v))}</button>)}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1.5">{GESTURES.map(([g, l]) => <button key={g} type="button" className={pill(gesture === g)} onClick={() => setView(`${g}-${angle}`)}>{l}{badge(countIn(v => v.startsWith(`${g}-`)))}</button>)}</div>
          <div className="flex flex-wrap gap-1.5">{ANGLES.map(([a, l]) => <button key={a} type="button" className={pill(angle === a)} onClick={() => setView(`${gesture}-${a}`)}>{l}{badge(countIn(v => v === `${gesture}-${a}`))}</button>)}</div>
        </div>
      )}

      {isBody && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500 mr-1">Áreas:</span>
          {([['extraer', 'Extraer grasa'], ['injertar', 'Injertar grasa'], ['implante', 'Implantes'], ['no', 'Ocultar']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setBodyMode(k)}
              className={`h-9 px-3 rounded-full text-xs font-bold ring-1 ${bodyMode === k ? 'text-white ring-transparent' : 'bg-white text-slate-700 ring-slate-200'}`}
              style={bodyMode === k ? { background: k === 'no' ? '#0f2347' : BODY_MODE_COLOR[k] } : undefined}>{l}</button>
          ))}
        </div>
      )}
      {hasGuide(view) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-500 mr-1">Puntos guía:</span>
          {([['toxina', 'Toxina'], ['relleno', 'Relleno'], ['no', 'Ocultar']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setGuideKind(k)}
              className={`h-9 px-3 rounded-full text-xs font-bold ring-1 ${guideKind === k ? 'text-white ring-transparent' : 'bg-white text-slate-700 ring-slate-200'}`}
              style={guideKind === k ? { background: k === 'no' ? '#0f2347' : KIND_COLOR[k] } : undefined}>{l}</button>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start">
        <div className="relative rounded-2xl bg-white ring-1 ring-slate-200 p-2 select-none" data-testid="face-map">
          <AnatomyView view={view} points={points} selected={sel} onPick={id => setSel(s => (s === id ? null : id))} onPlace={place}
            className={isBody ? 'mx-auto max-w-[260px]' : 'mx-auto max-w-[340px]'} dot={isBody ? 10 : 13} guide={guide} onGuide={fromGuide} />
          {countIn(v => v === view) === 0 && <div className="absolute inset-x-0 bottom-3 text-center text-xs font-semibold text-slate-500 pointer-events-none">{!guide.length ? 'Tocá donde aplicaste' : isBody ? 'Tocá dentro del área tratada' : 'Tocá un punto guía o donde aplicaste'}</div>}
        </div>

        <div className="space-y-3">
          <div className={`rounded-2xl p-3 ring-1 ${selected ? 'ring-fuchsia-300 bg-fuchsia-50/50' : 'ring-slate-200 bg-white'}`}>
            <div className="text-xs font-bold text-slate-500 mb-2">{selected ? <><span>Punto elegido</span>{selected.zone ? <span className="text-fuchsia-700"> · <span>{selected.zone}</span></span> : null}</> : 'Próximo punto'}</div>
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
              <input className={`${inp} col-span-2`} list="face-lots" placeholder="Lote" value={edit.lot} onChange={e => patch({ lot: e.target.value })} aria-label="Lote" />
            </div>
            <datalist id="face-lots">{lotOptions.map(l => <option key={l.id} value={l.lot}>{`${l.product}${l.expiry ? ` · vence ${l.expiry.split('-').reverse().join('/')}` : ''}`}</option>)}</datalist>
            {lotWarn ? <p className="text-xs font-bold text-red-700 mt-1" data-testid="lote-vencido">{lotWarn}</p> : null}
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
    </div>
  );
};
