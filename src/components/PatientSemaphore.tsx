import React, { useEffect, useMemo, useState } from 'react';
import { Check, TrendingDown, TrendingUp, Minus, X, FlaskConical, Plus, Syringe } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, fmt, level, limits, refText, shortDate, ageAt } from '../data/labs';
import type { LabColumn, LabDef, Level, Targets } from '../data/labs';
import { VACCINES_BR, VACCINES_PY, ageMonths } from '../data/vaccines';
import { isPt } from '../i18n';
import { formatGs, parseGs } from '../config/practice';
import { SPEC_FORM_BY_ID, gestationalDays, latestPregnancy, patientAlerts } from '../data/specialtyForms';

/**
 * «Semáforo del paciente»: arriba del resumen de la ficha.
 * Cuenta cuántos datos están lejos (rojo), cerca (amarillo) y en meta (verde).
 * Primero los cuadros rojos y amarillos, con una barra de colores y una marca donde está el valor;
 * lo que está en meta queda en una sola fila. Al tocar un cuadro se abre el detalle
 * (panel a la derecha en la PC, hoja desde abajo en el celular) con la curva y los últimos valores.
 * Cada especialidad ordena primero lo suyo.
 */

type Point = { date: string; v: number };
export interface SemItem {
  key: string;
  label: string;
  value: string;
  unit: string;
  meta: string;
  lv: Level;
  date: string;
  trend: number | null;
  /** Para la barra y la curva. */
  def?: LabDef;
  lim?: { low?: number; high?: number };
  x?: number;
  hist?: Point[];
  /** Cuadros sin número (ej. vacunas): cuántos hechos de cuántos y la lista. */
  done?: number; total?: number;
  checks?: { text: string; ok: boolean }[];
  /** Texto completo para el detalle (alertas de las fichas de especialidad). */
  note?: string;
  tab?: string;
}

const COLOR: Record<Level, string> = { far: '#E5484D', near: '#F5A524', ok: '#12A150', none: '#94A3B8' };
const SOFT: Record<Level, string> = { far: '#FDECEC', near: '#FEF5E3', ok: '#E7F6EE', none: '#F1F5F9' };
const TEXT: Record<Level, string> = { far: 'text-red-600', near: 'text-amber-600', ok: 'text-emerald-700', none: 'text-night-900' };
const WORD: Record<Level, string> = { far: 'Lejos de la meta', near: 'Cerca de la meta', ok: 'En meta', none: '' };

/** Qué va primero según la especialidad del médico. */
const PRIORITY: Record<string, string[]> = {
  clinica: ['pa', 'glu', 'capglu', 'hba1c', 'peso', 'ldl', 'tg', 'hdl', 'chol', 'creat', 'egfr', 'k', 'na', 'acr'],
  pediatria: ['vacunas', 'hb', 'peso', 'ferritin', 'pa', 'glu'],
  gineco: ['emb-0', 'emb-1', 'emb-2', 'emb-3', 'emb-4', 'pa', 'hb', 'glu', 'peso', 'ferritin', 'tsh', 'plt'],
  estetica: ['aes-cons', 'aes-tox', 'aes-fil', 'aes-saldo', 'peso', 'hb', 'plt', 'glu', 'pa', 'inr'],
  plastica: ['aes-cons', 'aes-tox', 'aes-fil', 'aes-saldo', 'hb', 'plt', 'inr', 'tp', 'glu', 'pa', 'peso', 'creat'],
  cirugia: ['hb', 'plt', 'inr', 'tp', 'glu', 'pa', 'creat', 'k'],
};

function series(cols: LabColumn[], key: string): Point[] {
  return cols.filter(c => c.values[key] !== undefined).sort((a, b) => a.date.localeCompare(b.date)).map(c => ({ date: c.date, v: c.values[key] }));
}

/** Metas por edad que cambian lo de adultos (la meta propia del paciente siempre gana). */
function ageTargets(p: Patient, own?: Targets): Targets {
  const age = ageAt(p, new Date().toISOString().slice(0, 10));
  const t: Targets = {};
  if (age !== null && age < 12) t.hb = { low: age < 5 ? 11 : 11.5, label: age < 5 ? '≥ 11' : '≥ 11,5' };
  return { ...t, ...(own || {}) };
}

export function semaphoreItems(p: Patient, specs: string[], country: 'PY' | 'BR'): SemItem[] {
  const vit = collectVitalColumns(p);
  const lab = collectLabColumns(p);
  const t = ageTargets(p, p.targets?.values);
  const g = p.gender;
  const out: SemItem[] = [];
  const add = (def: LabDef, pts: Point[], extra?: Partial<SemItem>) => {
    if (!pts.length) return;
    const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : undefined;
    const lv = level(def, last.v, g, t);
    if (lv === 'none') return;
    out.push({ key: def.key, label: def.label.replace(/\s*\(.*\)$/, ''), value: fmt(last.v, def.decimals), unit: def.unit,
      meta: refText(def, g, t).replace(/\s*\(.*\)\s*$/, '').replace(/\s+en ayunas$/, ''), lv, date: last.date,
      trend: prev ? last.v - prev.v : null, def, lim: limits(def, g, t), x: last.v, hist: pts.slice(-6), tab: 'laboratorio', ...extra });
  };
  // Presión: sistólica y diastólica juntas; manda la peor.
  const pas = series(vit, 'pas'), pad = series(vit, 'pad');
  if (pas.length) {
    const l = pas[pas.length - 1], d = pad.length ? pad[pad.length - 1] : undefined;
    const order: Level[] = ['none', 'ok', 'near', 'far'];
    const l1 = level(ALL_DEFS.pas, l.v, g, t), l2 = d ? level(ALL_DEFS.pad, d.v, g, t) : 'none';
    const lv = order[Math.max(order.indexOf(l1), order.indexOf(l2))];
    if (lv !== 'none') out.push({ key: 'pa', label: 'Presión arterial', value: `${fmt(l.v, 0)}/${d ? fmt(d.v, 0) : '–'}`, unit: 'mmHg',
      meta: `${refText(ALL_DEFS.pas, g, t)}/${refText(ALL_DEFS.pad, g, t).replace(/^<\s*/, '')}`, lv, date: l.date,
      trend: pas.length > 1 ? l.v - pas[pas.length - 2].v : null, def: ALL_DEFS.pas, lim: limits(ALL_DEFS.pas, g, t), x: l.v, hist: pas.slice(-6), tab: 'laboratorio' });
  }
  // Peso: el color lo da el IMC (en adultos).
  const w = series(vit, 'weight'), bmiS = series(vit, 'bmi');
  const age = ageAt(p, new Date().toISOString().slice(0, 10));
  const pregNow = (() => { const r = latestPregnancy((p.specForms || []).filter(x => !x.deleted)); const g = r ? gestationalDays(r.values, new Date()) : null; return !!g && g.days >= 0 && g.days < 300; })();
  if (w.length && bmiS.length && (age === null || age >= 18) && !pregNow) {
    const b = bmiS[bmiS.length - 1], lw = w[w.length - 1];
    const lv = level(ALL_DEFS.bmi, b.v, g, t);
    if (lv !== 'none') out.push({ key: 'peso', label: `Peso · IMC ${fmt(b.v, 1)}`, value: fmt(lw.v, 1), unit: 'kg', meta: 'IMC 18,5–24,9', lv,
      date: lw.date, trend: w.length > 1 ? lw.v - w[w.length - 2].v : null, def: ALL_DEFS.bmi, lim: limits(ALL_DEFS.bmi, g, t), x: b.v, hist: bmiS.slice(-6), tab: 'laboratorio' });
  }
  const skip = new Set(['pas', 'pad', 'weight', 'bmi', 'pulse', 'sat']);
  for (const def of Object.values(ALL_DEFS)) {
    if (skip.has(def.key)) continue;
    const pts = series(def.group === 'Signos vitales y medidas' ? vit : lab, def.key);
    add(def, pts);
  }
  // Pediatría: vacunas atrasadas según la libreta (PY o BR).
  const vacRec = (p.specForms || []).find(r => r.formId === 'ped-vacunas' && !r.deleted);
  if (specs.includes('pediatria') || vacRec) {
    const months = ageMonths(p.birthDate);
    if (months !== null && months < 12 * 15) {
      const rec = vacRec;
      const list = ((rec?.values.pais as string) || country) === 'BR' ? VACCINES_BR : VACCINES_PY;
      const due = list.filter(d => d.months + 1 <= months && (d.maxMonths === undefined || months < d.maxMonths));
      const late = due.filter(d => !rec?.values[d.id]);
      if (due.length) out.push({ key: 'vacunas', label: 'Vacunas', value: late.length ? String(late.length) : 'Al día', unit: late.length ? (late.length === 1 ? 'atrasada' : 'atrasadas') : '',
        meta: country === 'BR' ? 'Caderneta' : 'Libreta PAI', lv: late.length === 0 ? 'ok' : late.length <= 2 ? 'near' : 'far', date: '', trend: null,
        done: due.length - late.length, total: due.length, checks: due.slice(-8).map(d => ({ text: `${d.name} · ${d.age}`, ok: !!rec?.values[d.id] })), tab: 'especialidad' });
    }
  }
  // Embarazo en curso (gineco-obstetricia): lo que la ficha marca como «toca», alarma o alerta.
  const recs = (p.specForms || []).filter(r => !r.deleted);
  const preg = latestPregnancy(recs);
  if (preg) {
    const form = SPEC_FORM_BY_ID[preg.formId];
    const seen = new Set<string>();
    const push = (label: string, value: string, lv: Level, i: number) => {
      const k = `${label}:${value}`;
      if (seen.has(k)) return; seen.add(k);
      const nice: Record<string, string> = { Pos: 'Positivo', R: 'Reactiva', IgM: 'IgM+' };
      const shown = nice[value] || value;
      out.push({ key: `emb-${i}`, label, value: shown, unit: '', meta: '', lv, date: '', trend: null, tab: 'especialidad', note: shown });
    };
    let i = 0;
    for (const sec of form?.sections || []) for (const f of sec.fields) {
      const v = preg.values[f.id];
      if (f.alarm && typeof v === 'string' && f.alarm.includes(v)) push(f.label.replace(/\s*\(.*\)$/, ''), v, 'far', i++);
    }
    for (const c of form?.computed?.(preg.values, p, recs) || []) {
      if (c.tone === 'bad') push(c.label === 'Toca' ? c.value : c.label, c.label === 'Toca' ? 'Pendiente' : c.value, 'far', i++);
      else if (c.tone === 'warn') push(c.label === 'Toca' ? c.value : c.label, c.label === 'Toca' ? 'Pendiente' : c.value, 'near', i++);
    }
  }
  // Estética: consentimiento, control de toxina, retoque de relleno, paquetes y saldo.
  const aes = (p.aesthetic || []).filter(r => !r.deleted).sort((x, y) => x.date.localeCompare(y.date));
  const pkgs = (p.packages || []).filter(k => !k.deleted);
  if (specs.some(x => x === 'estetica' || x === 'plastica') || aes.length || pkgs.length) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const daysSince = (iso?: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Math.round((today.getTime() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 86400000) : null; };
    const last = aes[aes.length - 1];
    if (last) {
      const done = (last.toxin || []).some(t => t.units) || (last.filler || []).some(f => f.volume) || (last.points || []).length > 0;
      if (last.signature) out.push({ key: 'aes-cons', label: 'Consentimiento', value: 'Firmado', unit: '', meta: '', lv: 'ok', date: '', trend: null, tab: 'estetica', note: `firmado el ${shortDate(last.signature.at.slice(0, 10))}` });
      else if ((done || (last.plan || []).some(Boolean)) && (daysSince(last.date) ?? 999) <= 60) out.push({ key: 'aes-cons', label: 'Consentimiento', value: 'Sin firmar', unit: '', meta: '', lv: 'far', date: '', trend: null, tab: 'estetica',
        note: `la ficha del ${shortDate(last.date)} no tiene la firma del paciente en pantalla. Puede firmar en la tablet o el celular (si firmó en papel, suba la foto en la ficha)` });
    }
    const lastTox = [...aes].reverse().find(r => (r.toxin || []).some(t => t.units) || (r.points || []).some(x => x.kind === 'toxina'));
    if (lastTox) {
      const d = daysSince(lastTox.toxinDate || lastTox.date);
      const units = (lastTox.toxin || []).reduce((s2, t) => s2 + (parseFloat(String(t.units).replace(',', '.')) || 0), 0)
        + (lastTox.points || []).filter(x => x.kind === 'toxina').reduce((s2, x) => s2 + (parseFloat(String(x.dose).replace(',', '.')) || 0), 0);
      if (d !== null) {
        const lv: Level = d >= 10 && d <= 21 ? 'near' : d > 150 ? 'near' : 'ok';
        out.push({ key: 'aes-tox', label: 'Toxina', value: units ? fmt(units, 0) : `${d} días`, unit: units ? `U · hace ${d} días` : '', meta: '', lv, date: '', trend: null, tab: 'estetica',
          note: d < 10 ? `aplicada hace ${d} días; el control es a los 15 días` : d <= 21 ? `toca el control de los 15 días (aplicada hace ${d} días)` : d > 150 ? `hace ${d} días: el efecto suele durar 4 a 6 meses, ofrecer nueva aplicación` : `aplicada hace ${d} días; efecto vigente` });
      }
    }
    const lastFil = [...aes].reverse().find(r => (r.filler || []).some(f => f.volume) || (r.points || []).some(x => x.kind === 'relleno'));
    if (lastFil) {
      const d = daysSince(lastFil.fillerDate || lastFil.date);
      if (d !== null) {
        const months = Math.floor(d / 30.4);
        const zones = [...new Set([...(lastFil.filler || []).filter(f => f.volume).map(f => f.region), ...(lastFil.points || []).filter(x => x.kind === 'relleno').map(x => x.zone || '')].filter(Boolean))].slice(0, 2).join(', ');
        out.push({ key: 'aes-fil', label: zones ? `Relleno · ${zones}` : 'Relleno', value: String(months), unit: months === 1 ? 'mes' : 'meses', meta: '', lv: months >= 9 ? 'near' : 'ok', date: '', trend: null, tab: 'estetica',
          note: months >= 9 ? `aplicado hace ${months} meses: evaluar retoque` : `aplicado hace ${months} meses; dura 9 a 12 meses` });
      }
    }
    let owes = 0;
    for (const k of pkgs) {
      const paid = (k.payments || []).reduce((s2, x) => s2 + parseGs(x.amount), 0), price = parseGs(k.price);
      if (price > paid) owes += price - paid;
      const used = (k.used || []).length;
      if (used < k.sessions) out.push({ key: `aes-paq-${k.id}`, label: `Paquete · ${k.name}`, value: `${used}/${k.sessions}`, unit: 'sesiones', meta: '', lv: 'ok', date: '', trend: null, tab: 'estetica',
        done: used, total: k.sessions, note: `hizo ${used} de ${k.sessions} sesiones` });
    }
    if (owes > 0) out.push({ key: 'aes-saldo', label: 'Saldo a cobrar', value: formatGs(owes).replace(/^Gs\.?\s*/, ''), unit: formatGs(owes).startsWith('Gs') ? 'Gs.' : '', meta: '', lv: 'near', date: '', trend: null, tab: 'estetica',
      note: `debe ${formatGs(owes)} de sus paquetes` });
  }
  // Biopsias sin resultado (gastro / cirugía).
  patientAlerts(recs).forEach((t, i) => out.push({ key: `bio-${i}`, label: 'Biopsia', value: 'Sin resultado', unit: '', meta: '', lv: 'far', date: '', trend: null, tab: 'especialidad', note: t }));
  const pri = specs.flatMap(s => PRIORITY[s] || []);
  const rank = (k: string) => { const i = pri.indexOf(k); return i < 0 ? 999 : i; };
  const lvRank: Record<Level, number> = { far: 0, near: 1, ok: 2, none: 3 };
  return out.sort((a, b) => lvRank[a.lv] - lvRank[b.lv] || rank(a.key) - rank(b.key));
}

/** Zonas de color de una meta: rojo | amarillo (15 %) | verde | amarillo | rojo. */
function zones(lim: { low?: number; high?: number }): { lo: number; hi: number; zs: { a: number; b: number; lv: Level }[] } {
  const { low, high } = lim;
  const lo = low !== undefined ? low * 0.7 : 0;
  const hi = high !== undefined ? high * 1.45 : (low ?? 1) * 1.6;
  const zs: { a: number; b: number; lv: Level }[] = [];
  if (low !== undefined) { zs.push({ a: lo, b: low * 0.85, lv: 'far' }, { a: low * 0.85, b: low, lv: 'near' }); }
  zs.push({ a: low ?? lo, b: high ?? hi, lv: 'ok' });
  if (high !== undefined) { zs.push({ a: high, b: high * 1.15, lv: 'near' }, { a: high * 1.15, b: hi, lv: 'far' }); }
  return { lo, hi, zs };
}

const Bar: React.FC<{ it: SemItem }> = ({ it }) => {
  if (it.total) {
    return (
      <div className="flex gap-1">{Array.from({ length: it.total }, (_, i) => (
        <span key={i} className="flex-1 h-2 rounded-full" style={{ background: i < (it.done || 0) ? COLOR[it.lv] : '#E4E8F0' }} />))}
      </div>
    );
  }
  if (!it.lim || it.x === undefined) return <div className="h-2 rounded-full" style={{ background: COLOR[it.lv] }} />;
  const { lo, hi, zs } = zones(it.lim);
  const pos = Math.min(Math.max((it.x - lo) / (hi - lo), 0.02), 0.98) * 100;
  return (
    <div className="relative flex gap-0.5 h-2">
      {zs.map((z, i) => <span key={i} className={`h-2 min-w-0 ${i === 0 ? 'rounded-l-full' : ''} ${i === zs.length - 1 ? 'rounded-r-full' : ''}`} style={{ flex: (z.b - z.a) / (hi - lo), background: COLOR[z.lv], opacity: 0.9 }} />)}
      <i className="absolute -top-[5px] w-1 h-[18px] rounded bg-night-900 -translate-x-1/2" style={{ left: `${pos}%`, boxShadow: '0 0 0 2px #fff' }} />
    </div>
  );
};

const Trend: React.FC<{ t: number | null }> = ({ t }) => t === null ? null : t > 0 ? <TrendingUp size={12} /> : t < 0 ? <TrendingDown size={12} /> : <Minus size={12} />;

const word = (it: SemItem) => it.note !== undefined ? (it.lv === 'far' ? 'Urgente' : it.lv === 'near' ? 'Pendiente' : 'Al día') : WORD[it.lv];

const Tile: React.FC<{ it: SemItem; on: boolean; onClick: () => void }> = ({ it, on, onClick }) => (
  <button type="button" onClick={onClick} data-testid={`semaforo-${it.key}`}
    className={`text-left bg-white rounded-2xl px-3.5 pt-3 pb-2.5 ring-1 ring-slate-200/70 border-t-4 shadow-[0_1px_3px_rgba(15,35,71,0.06)] hover:ring-teal-300 transition min-w-0 ${on ? 'outline outline-3 outline-teal-600 outline-offset-2' : ''}`}
    style={{ borderTopColor: COLOR[it.lv] }}>
    <span className="flex items-center gap-1.5 text-[12px] sm:text-[13px] font-semibold text-slate-600 min-w-0">
      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: COLOR[it.lv] }} />
      <span className="truncate">{it.label}</span>
      {it.meta && <span className="hidden sm:inline ml-auto font-mono text-[10.5px] text-slate-400 truncate">Meta {it.meta}</span>}
    </span>
    <span className={`mt-1 mb-2 block font-display text-[22px] sm:text-[26px] font-extrabold leading-tight tabular-nums truncate ${TEXT[it.lv]}`}>
      {it.value}<span className="text-xs sm:text-[13px] font-semibold ml-1 text-slate-500">{it.unit}</span>
    </span>
    <Bar it={it} />
    <span className="mt-2 flex items-center gap-1 text-[11px] sm:text-xs text-slate-500 truncate">
      <Trend t={it.trend} />{word(it)}{it.date ? <span className="hidden sm:inline">&nbsp;· {shortDate(it.date)}</span> : null}
    </span>
  </button>
);

const Chart: React.FC<{ it: SemItem }> = ({ it }) => {
  const pts = it.hist || [];
  if (!pts.length || !it.lim) return null;
  const W = 440, H = 170, pl = 40, pr = 18, pt = 16, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
  const z = zones(it.lim);
  const vs = pts.map(p => p.v);
  const lo = Math.min(z.lo, ...vs) , hi = Math.max(z.hi, ...vs);
  const pad = (hi - lo) * 0.05, a = lo - pad, b = hi + pad;
  const Y = (v: number) => pt + ih * (1 - (v - a) / (b - a));
  const X = (i: number) => pts.length === 1 ? pl + iw / 2 : pl + 18 + (iw - 36) * i / (pts.length - 1);
  const lvOf = (v: number): Level => (it.def ? level(it.def, v, undefined, it.lim ? { [it.def.key]: it.lim } : undefined) : it.lv);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Evolución de ${it.label}`}>
      {z.zs.map((s, i) => {
        const top = i === z.zs.length - 1 ? b : Math.min(s.b, b), bot = i === 0 ? a : Math.max(s.a, a);
        const y1 = Y(top), y2 = Y(bot);
        return y2 > y1 ? <rect key={i} x={pl} y={y1} width={iw} height={y2 - y1} fill={SOFT[s.lv]} /> : null;
      })}
      {[it.lim.low, it.lim.high].filter((v): v is number => v !== undefined).map((v, i) => (
        <text key={i} x={pl - 6} y={Y(v) + 4} textAnchor="end" fontSize="10" fill="#8A94A6">{fmt(v)}</text>))}
      <polyline points={pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')} fill="none" stroke="#0F2347" strokeWidth="2.5" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={X(i)} cy={Y(p.v)} r="6" fill={COLOR[lvOf(p.v)]} stroke="#fff" strokeWidth="2" />
          <text x={X(i)} y={Y(p.v) - 11} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0F2347">{fmt(p.v, it.def?.decimals)}</text>
          <text x={X(i)} y={H - 6} textAnchor="middle" fontSize="10.5" fill="#64748B">{shortDate(p.date)}</text>
        </g>
      ))}
    </svg>
  );
};

/** Frases simples para "Qué mirar", según el valor y cómo viene. */
function hints(it: SemItem): string[] {
  const out: string[] = [];
  if (it.note !== undefined) {
    out.push(it.value === 'Pendiente' ? `${it.label}: falta hacerlo.` : `${it.label}: ${it.note}.`);
    out.push(it.tab === 'estetica' ? 'Se toma de la ficha estética y los paquetes; al cargarlo ahí, este cuadro cambia solo.' : 'Se toma de la ficha de su especialidad; al cargarlo ahí, este cuadro cambia solo.');
    return out;
  }
  if (it.total) {
    const late = (it.total || 0) - (it.done || 0);
    out.push(late ? `Tiene ${late} ${late === 1 ? 'dosis atrasada' : 'dosis atrasadas'} para su edad.` : 'Vacunas al día para su edad.');
    if (late) out.push('Marque en la libreta las que ya tenga aplicadas o indíquelas hoy.');
    return out;
  }
  const h = it.hist || [];
  if (h.length > 1) {
    const d = h[h.length - 1].v - h[0].v;
    out.push(`Desde ${shortDate(h[0].date)} ${d > 0 ? 'subió' : d < 0 ? 'bajó' : 'no cambió'}${d ? ' ' + fmt(Math.abs(d), it.def?.decimals) : ''}.`);
  } else out.push('Es el único valor cargado: no hay con qué comparar.');
  if (it.meta) out.push(`Meta: ${it.meta}${it.lv === 'ok' ? ' (cumple).' : '.'}`);
  if (it.lv !== 'ok') out.push('Puede cambiar la meta de este paciente en Laboratorio → Metas del paciente.');
  return out;
}

const Detail: React.FC<{ it: SemItem; onClose: () => void; onGo: (tab: string) => void; onConsult?: () => void }> = ({ it, onClose, onGo, onConsult }) => (
  <>
    <div className="flex gap-3 items-start pb-3 border-b border-slate-100">
      <span className="mt-1.5 h-4 w-4 rounded-full shrink-0" style={{ background: COLOR[it.lv] }} />
      <div className="min-w-0">
        <div className="font-semibold text-slate-600">{it.label}</div>
        <div className={`font-display text-3xl font-extrabold tabular-nums ${TEXT[it.lv]}`}>{it.value} <span className="text-sm font-semibold text-slate-500">{it.unit}</span></div>
        <div className="text-[13px] text-slate-500">{it.meta ? `Meta ${it.meta} · ` : ''}<b className={TEXT[it.lv]}>{word(it)}</b></div>
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="ml-auto h-9 w-9 rounded-full bg-slate-100 grid place-items-center shrink-0"><X size={18} /></button>
    </div>
    <div className="pt-3 space-y-3">
      <Chart it={it} />
      {it.hist && it.hist.length > 0 && (
        <table className="w-full text-[13px]"><tbody>
          {[...it.hist].reverse().map(p => (
            <tr key={p.date} className="border-t border-slate-100"><td className="py-1.5">{shortDate(p.date)}</td><td className="py-1.5 text-right"><b>{fmt(p.v, it.def?.decimals)}</b> {it.def?.unit}</td></tr>))}
        </tbody></table>
      )}
      {it.checks && (
        <div className="space-y-1.5">{it.checks.map((c, i) => (
          <div key={i} className={`flex gap-2 items-start rounded-xl px-3 py-2 text-[13px] ${c.ok ? 'bg-emerald-50' : 'bg-red-50'}`}>
            {c.ok ? <Check size={15} className="text-emerald-600 mt-0.5 shrink-0" /> : <X size={15} className="text-red-600 mt-0.5 shrink-0" />}{c.text}
          </div>))}
        </div>
      )}
      <div className="rounded-2xl bg-slate-50 px-3.5 py-3">
        <div className="font-display font-extrabold text-sm mb-1">Qué mirar</div>
        <ul className="list-disc pl-5 text-[13px] text-slate-700 space-y-0.5">{hints(it).map((h, i) => <li key={i}>{h}</li>)}</ul>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onGo(it.tab || 'laboratorio')} className="h-10 px-4 rounded-full bg-teal-600 text-white text-sm font-bold flex items-center gap-1.5 flex-1 sm:flex-none justify-center">
          {it.key === 'vacunas' ? <Syringe size={15} /> : <FlaskConical size={15} />} {it.key === 'vacunas' ? 'Abrir la libreta' : it.tab === 'estetica' ? 'Abrir estética' : it.tab === 'especialidad' ? 'Abrir la ficha' : 'Ver toda la evolución'}</button>
        {onConsult && <button type="button" onClick={onConsult} className="h-10 px-4 rounded-full bg-white ring-1 ring-slate-300 text-sm font-semibold flex items-center gap-1.5 flex-1 sm:flex-none justify-center"><Plus size={15} /> Nueva consulta</button>}
      </div>
    </div>
  </>
);

export const PatientSemaphore: React.FC<{ patient: Patient; specs: string[]; country?: 'PY' | 'BR'; onGo: (tab: string) => void; onConsult?: () => void }> = ({ patient, specs, country, onGo, onConsult }) => {
  const items = useMemo(() => semaphoreItems(patient, specs, country || (isPt() ? 'BR' : 'PY')), [patient, specs, country]);
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { setSel(null); }, [patient.id]);
  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSel(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [sel]);
  if (!items.length) return null;
  const alert = items.filter(i => i.lv !== 'ok');
  const green = items.filter(i => i.lv === 'ok');
  const n = (l: Level) => items.filter(i => i.lv === l).length;
  const cur = items.find(i => i.key === sel);
  const go = (tab: string) => { setSel(null); onGo(tab); };
  return (
    <section data-testid="semaforo" aria-label="Semáforo del paciente">
      <div className="flex items-center gap-2 mb-2 flex-wrap">
        <h3 className="hidden sm:block font-display font-extrabold text-[17px] mr-1">Semáforo del paciente</h3>
        {(['far', 'near', 'ok'] as Level[]).map(l => (
          <span key={l} className="inline-flex items-center gap-1.5 text-[13px] font-bold px-2.5 py-1 rounded-full" style={{ background: SOFT[l], color: l === 'near' ? '#A1660A' : l === 'far' ? '#C0262D' : '#0E7A3E' }}>
            <i className="h-2 w-2 rounded-full" style={{ background: COLOR[l] }} />{n(l)}<span className="hidden sm:inline font-semibold">{l === 'far' ? ' lejos' : l === 'near' ? ' cerca' : ' en meta'}</span>
          </span>))}
        <span className="ml-auto text-xs text-slate-400">Toque un cuadro<span className="hidden sm:inline"> para ver el detalle</span></span>
      </div>
      {alert.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
          {alert.map(it => <Tile key={it.key} it={it} on={sel === it.key} onClick={() => setSel(it.key)} />)}
        </div>
      )}
      {green.length > 0 && (
        <div className="mt-2 sm:mt-3 bg-white rounded-2xl ring-1 ring-slate-200/70 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 font-bold text-emerald-700 text-[13px] mb-1.5"><Check size={15} strokeWidth={2.6} /> En meta ({green.length})</div>
          <div className="flex flex-wrap gap-1.5">
            {green.map(it => (
              <button key={it.key} type="button" onClick={() => setSel(it.key)} data-testid={`semaforo-${it.key}`}
                className="inline-flex items-center gap-1.5 bg-emerald-50/70 ring-1 ring-emerald-100 rounded-full px-2.5 py-1 text-[12px] text-slate-700 hover:ring-emerald-300">
                <i className="h-2 w-2 rounded-full bg-emerald-500" />{it.label} <b className="text-emerald-700">{it.value}</b><span className="text-slate-400 text-[11px]">{it.unit}</span>
              </button>))}
          </div>
        </div>
      )}
      {cur && (
        <>
          <div className="fixed inset-0 z-[61] bg-night-900/40" onClick={() => setSel(null)} />
          <div role="dialog" aria-label={`Detalle de ${cur.label}`} data-testid="semaforo-detalle"
            className="fixed z-[62] bg-white overflow-y-auto shadow-2xl inset-x-0 bottom-0 max-h-[85vh] rounded-t-3xl px-4 pt-2 pb-5 sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-0 sm:max-h-none sm:w-[480px] sm:rounded-none sm:px-6 sm:pt-5">
            <div className="sm:hidden mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300" />
            <Detail it={cur} onClose={() => setSel(null)} onGo={go} onConsult={onConsult ? () => { setSel(null); onConsult(); } : undefined} />
          </div>
        </>
      )}
    </section>
  );
};
