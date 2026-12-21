import React from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, fmt, level, refText, shortDate } from '../data/labs';
import type { LabColumn, Level } from '../data/labs';

/**
 * «Últimos valores»: cuatro tarjetas arriba de la ficha (presión, peso, glucemia, HbA1c o LDL)
 * con el último dato, su meta y si subió o bajó. Verde en meta, amarillo cerca, rojo lejos.
 * Solo muestra lo que el paciente tiene cargado; si no tiene nada, no ocupa lugar.
 */
type Card = { noMeta?: boolean; key: string; label: string; value: string; unit: string; meta: string; lv: Level; date: string; trend: number | null };

const LV_TEXT: Record<Level, string> = { ok: 'text-emerald-700', near: 'text-amber-600', far: 'text-red-600', none: 'text-night-900' };
const LV_DOT: Record<Level, string> = { ok: 'bg-emerald-500', near: 'bg-amber-400', far: 'bg-red-500', none: 'bg-slate-300' };
const LV_WORD: Record<Level, string> = { ok: 'En meta', near: 'Cerca de la meta', far: 'Fuera de meta', none: '' };

function lastTwo(cols: LabColumn[], key: string): { v: number; prev?: number; date: string } | null {
  const has = cols.filter(c => c.values[key] !== undefined).sort((a, b) => a.date.localeCompare(b.date));
  if (!has.length) return null;
  const l = has[has.length - 1];
  return { v: l.values[key], prev: has.length > 1 ? has[has.length - 2].values[key] : undefined, date: l.date };
}

export function keyValueCards(p: Patient): Card[] {
  const vit = collectVitalColumns(p);
  const lab = collectLabColumns(p);
  const t = p.targets?.values;
  const g = p.gender;
  const out: Card[] = [];
  const pas = lastTwo(vit, 'pas'), pad = lastTwo(vit, 'pad');
  if (pas) {
    const l1 = level(ALL_DEFS.pas, pas.v, g, t), l2 = pad ? level(ALL_DEFS.pad, pad.v, g, t) : 'none';
    const order: Level[] = ['none', 'ok', 'near', 'far'];
    out.push({ key: 'pa', label: 'Presión', value: `${fmt(pas.v, 0)}/${pad ? fmt(pad.v, 0) : '–'}`, unit: 'mmHg',
      meta: `${refText(ALL_DEFS.pas, g, t)}/${refText(ALL_DEFS.pad, g, t).replace(/^<\s*/, '')}`,
      lv: order[Math.max(order.indexOf(l1), order.indexOf(l2))], date: pas.date, trend: pas.prev !== undefined ? pas.v - pas.prev : null });
  }
  const w = lastTwo(vit, 'weight');
  if (w) {
    const b = lastTwo(vit, 'bmi');
    out.push({ key: 'peso', label: 'Peso', value: fmt(w.v, 1), unit: 'kg', meta: b ? `IMC ${fmt(b.v, 1)}` : '', noMeta: true,
      lv: b ? level(ALL_DEFS.bmi, b.v, g, t) : 'none', date: w.date, trend: w.prev !== undefined ? w.v - w.prev : null });
  }
  const glu = lastTwo(lab, 'glu') || lastTwo(vit, 'capglu');
  if (glu) {
    const d = lastTwo(lab, 'glu') ? ALL_DEFS.glu : ALL_DEFS.capglu;
    out.push({ key: 'glu', label: d.key === 'glu' ? 'Glucemia' : 'Glucemia capilar', value: fmt(glu.v, 0), unit: 'mg/dL', meta: refText(d, g, t),
      lv: level(d, glu.v, g, t), date: glu.date, trend: glu.prev !== undefined ? glu.v - glu.prev : null });
  }
  for (const k of ['hba1c', 'ldl', 'creat']) {
    if (out.length >= 4) break;
    const x = lastTwo(lab, k);
    if (!x) continue;
    const d = ALL_DEFS[k];
    out.push({ key: k, label: d.label, value: fmt(x.v, d.decimals), unit: d.unit, meta: refText(d, g, t),
      lv: level(d, x.v, g, t), date: x.date, trend: x.prev !== undefined ? x.v - x.prev : null });
  }
  return out;
}

export const PatientKeyValues: React.FC<{ patient: Patient; onOpen?: () => void }> = ({ patient, onOpen }) => {
  const cards = keyValueCards(patient);
  if (!cards.length) return null;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5" data-testid="ultimos-valores">
      {cards.map(c => (
        <button key={c.key} type="button" onClick={onOpen} title="Ver evolución"
          className="text-left bg-white rounded-2xl px-3.5 py-3 ring-1 ring-slate-200/70 shadow-[0_1px_3px_rgba(15,35,71,0.06)] hover:ring-teal-300 transition min-w-0">
          <span className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
            <span className="flex items-center gap-1.5 truncate"><span className={`h-2 w-2 rounded-full shrink-0 ${LV_DOT[c.lv]}`} />{c.label}</span>
            {c.meta && <span className="font-mono text-[10px] text-slate-400 truncate">{c.noMeta ? '' : 'Meta '}{c.meta.replace(/\s*\(.*\)\s*$/, '').replace(/\s+en ayunas$/, '')}</span>}
          </span>
          <span className={`mt-1 block font-display text-xl sm:text-2xl font-extrabold leading-tight tabular-nums ${LV_TEXT[c.lv]}`}>
            {c.value}<span className="text-xs sm:text-sm font-bold ml-1 opacity-80">{c.unit}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 truncate">
            {c.trend !== null && (c.trend > 0 ? <TrendingUp size={12} /> : c.trend < 0 ? <TrendingDown size={12} /> : <Minus size={12} />)}
            {LV_WORD[c.lv] ? `${LV_WORD[c.lv]} · ` : ''}{shortDate(c.date)}
          </span>
        </button>
      ))}
    </div>
  );
};
