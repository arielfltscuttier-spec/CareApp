import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, X, FlaskConical, Plus, Syringe } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, TARGET_PRESETS, displayToIso, fmt, hasTarget, level, limits, refText, shortDate, ageAt } from '../data/labs';
import type { LabColumn, LabDef, Level, Targets } from '../data/labs';
import { num } from '../data/baseline';
import { VACCINES_BR, VACCINES_PY, ageMonths } from '../data/vaccines';
import { isPt } from '../i18n';
import { formatGs, parseGs } from '../config/practice';
import { countFrom, nextApplication, touchUpsOf } from '../utils/touchUps';
import { SPEC_FORM_BY_ID, gestationalDays, latestPregnancy, patientAlerts } from '../data/specialtyForms';

/**
 * «Semáforo del paciente»: arriba del resumen de la ficha.
 * Muestra SOLO lo que está fuera de rango (laboratorio, signos vitales, peso y avisos de la especialidad):
 * primero lo rojo (lejos), después lo amarillo (cerca). Los tres contadores son botones: tocar uno
 * filtra por ese color, y el verde es la única forma de ver lo normal. Al tocar un cuadro se abre el detalle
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
  /** El rango usado es de adultos y el paciente es menor de 18. */
  adultRange?: boolean;
  /** La meta la puso el médico para este paciente. */
  ownTarget?: boolean;
}

/** Signos que no están en la tabla de evolución, pero sí cuentan como «fuera de rango». */
const TEMP: LabDef = { key: 'temp', label: 'Temperatura', unit: '°C', group: 'Signos vitales y medidas', low: 35.5, high: 37.4, ref: '35,5–37,4', decimals: 1 };
const RESP: LabDef = { key: 'fr', label: 'Respiración', unit: 'rpm', group: 'Signos vitales y medidas', low: 12, high: 20, decimals: 0 };
/** Signos del momento: pasado este tiempo ya no dicen cómo está el paciente hoy. */
const MOMENT = new Set(['temp', 'fr', 'pulse', 'sat', 'capglu']);
const MOMENT_DAYS = 30;
/** El rango sirve igual para niños y adultos. */
const AGELESS = new Set(['temp', 'sat']);

/**
 * Desde dónde es rojo cuando el 15 % general se queda corto (un sodio de 120 o una saturación de 85
 * no son «cerca»). Si el paciente tiene meta propia para ese dato, manda la meta.
 */
const RED: Record<string, { low?: number; high?: number }> = {
  na: { low: 130, high: 150 }, k: { low: 3, high: 5.5 }, sat: { low: 90 }, temp: { low: 35, high: 38 },
};
/** Bordes entre amarillo y rojo. */
function redEdges(key: string, lim: { low?: number; high?: number }, own: boolean): { low?: number; high?: number } {
  const red = own ? undefined : RED[key];
  return {
    low: lim.low === undefined ? undefined : red?.low ?? lim.low * 0.85,
    high: lim.high === undefined ? undefined : red?.high ?? lim.high * 1.15,
  };
}
function colorOf(def: LabDef, v: number, gender?: string, t?: Targets): Level {
  if (!RED[def.key]) return level(def, v, gender, t);
  const lim = limits(def, gender, t), e = redEdges(def.key, lim, hasTarget(def, t));
  if (lim.low !== undefined && v < lim.low) return v < (e.low as number) ? 'far' : 'near';
  if (lim.high !== undefined && v > lim.high) return v > (e.high as number) ? 'far' : 'near';
  return 'ok';
}

const COLOR: Record<Level, string> = { far: '#E5484D', near: '#F5A524', ok: '#12A150', none: '#94A3B8' };
/** Texto o fondo fuerte: se lee bien sobre el color suave y con letra blanca. */
const STRONG: Record<Level, string> = { far: '#C0262D', near: '#8F5606', ok: '#0E7A3E', none: '#475569' };
const SOFT: Record<Level, string> = { far: '#FDECEC', near: '#FEF5E3', ok: '#E7F6EE', none: '#F1F5F9' };
const TEXT: Record<Level, string> = { far: 'text-red-600', near: 'text-amber-700', ok: 'text-emerald-700', none: 'text-night-900' };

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

/** Temperatura y frecuencia respiratoria de consultas e internaciones. */
function extraVitals(p: Patient, key: 'temp' | 'fr'): Point[] {
  const out: Point[] = [];
  const put = (date: string, raw: unknown) => { const v = num(raw); if (date && v !== null && v > 0) out.push({ date, v }); };
  for (const h of p.history || []) put(displayToIso(h.date), key === 'temp' ? h.vitals?.temp : h.vitals?.respRate);
  for (const a of p.admissions || []) put(displayToIso(a.date), key === 'temp' ? a.entry?.vitals?.temp : a.entry?.vitals?.fr);
  return out.sort((a, b) => a.date.localeCompare(b.date));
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
  const age = ageAt(p, new Date().toISOString().slice(0, 10));
  const minor = age !== null && age < 18;
  const recent = new Date(Date.now() - MOMENT_DAYS * 86400000).toISOString().slice(0, 10);
  const out: SemItem[] = [];
  const add = (def: LabDef, pts: Point[]) => {
    if (!pts.length) return;
    const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : undefined;
    if (MOMENT.has(def.key) && last.date < recent) return;
    // En un niño la creatinina baja es lo normal: con el rango de adultos daría un aviso falso.
    if (minor && def.key === 'creat' && !hasTarget(def, t) && last.v < (limits(def, g, t).low ?? 0)) return;
    const lv = colorOf(def, last.v, g, t);
    if (lv === 'none') return;
    out.push({ key: def.key, label: def.label.replace(/\s*\(.*\)$/, ''), value: fmt(last.v, def.decimals), unit: def.unit,
      meta: refText(def, g, t).replace(/\s*\(.*\)\s*$/, '').replace(/\s+en ayunas$/, ''), lv, date: last.date,
      trend: prev ? last.v - prev.v : null, def, lim: limits(def, g, t), x: last.v, hist: pts.slice(-6), tab: 'laboratorio',
      ownTarget: hasTarget(def, t), adultRange: minor && !AGELESS.has(def.key) && !hasTarget(def, t) });
  };
  // Presión: sistólica y diastólica juntas; manda la peor.
  const pas = series(vit, 'pas'), pad = series(vit, 'pad');
  // Los dos números son siempre del mismo día: el más nuevo que tenga alguno de los dos.
  const paDate = [pas[pas.length - 1]?.date, pad[pad.length - 1]?.date].filter(Boolean).sort().pop();
  if (paDate) {
    const l = pas.find(x => x.date === paDate), d = pad.find(x => x.date === paDate);
    const order: Level[] = ['none', 'ok', 'near', 'far'];
    const l1 = l ? level(ALL_DEFS.pas, l.v, g, t) : 'none', l2 = d ? level(ALL_DEFS.pad, d.v, g, t) : 'none';
    const lv = order[Math.max(order.indexOf(l1), order.indexOf(l2))];
    // En menores de 13 el límite bajo de adultos no sirve: solo se avisa si está alta.
    const child = age !== null && age < 13;
    const high = (!!l && l.v > (limits(ALL_DEFS.pas, g, t).high ?? Infinity)) || (!!d && d.v > (limits(ALL_DEFS.pad, g, t).high ?? Infinity));
    // La barra y la curva siguen al número que está peor.
    const dia = !l || (!!d && order.indexOf(l2) > order.indexOf(l1));
    const pd = dia ? ALL_DEFS.pad : ALL_DEFS.pas, ps = dia ? pad : pas;
    if (lv !== 'none' && (!child || high)) out.push({ key: 'pa', label: 'Presión arterial', value: `${l ? fmt(l.v, 0) : '–'}/${d ? fmt(d.v, 0) : '–'}`, unit: 'mmHg',
      meta: `${refText(ALL_DEFS.pas, g, t)}/${refText(ALL_DEFS.pad, g, t).replace(/^<\s*/, '')}`, lv, date: paDate,
      trend: ps.length > 1 ? ps[ps.length - 1].v - ps[ps.length - 2].v : null, def: pd, lim: limits(pd, g, t), x: ps[ps.length - 1].v, hist: ps.slice(-6), tab: 'laboratorio', adultRange: minor });
  }
  // Peso: el color lo da el IMC (en adultos).
  const w = series(vit, 'weight'), bmiS = series(vit, 'bmi');
  const recs = (p.specForms || []).filter(r => !r.deleted);
  // Una ficha de embarazo vieja no cuenta: el parto ya fue. Sin FUM ni eco, se mira la fecha de la ficha.
  const preg = latestPregnancy(recs);
  const pregNow = (() => {
    if (!preg) return false;
    const days = gestationalDays(preg.values, new Date())?.days ?? (Date.now() - new Date(preg.date).getTime()) / 86400000;
    return days >= -1 && days < 310;
  })();
  if (w.length && bmiS.length && (age === null || age >= 18) && !pregNow) {
    const b = bmiS[bmiS.length - 1], lw = w[w.length - 1];
    const lv = level(ALL_DEFS.bmi, b.v, g, t);
    if (lv !== 'none') out.push({ key: 'peso', label: `Peso · IMC ${fmt(b.v, 1)}`, value: fmt(lw.v, 1), unit: 'kg', meta: `IMC ${refText(ALL_DEFS.bmi, g, t)}`, ownTarget: hasTarget(ALL_DEFS.bmi, t), lv,
      date: lw.date, trend: w.length > 1 ? lw.v - w[w.length - 2].v : null, def: ALL_DEFS.bmi, lim: limits(ALL_DEFS.bmi, g, t), x: b.v, hist: bmiS.slice(-6), tab: 'laboratorio' });
  }
  if (age === null || age >= 18) add(RESP, extraVitals(p, 'fr'));
  add(TEMP, extraVitals(p, 'temp'));
  const skip = new Set(['pas', 'pad', 'weight', 'bmi']);
  // El pulso normal de un niño cambia con la edad: con el rango de adultos daría avisos falsos.
  if (minor) skip.add('pulse');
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
      const pais = (rec?.values.pais as string) || country;
      const list = pais === 'BR' ? VACCINES_BR : VACCINES_PY;
      const due = list.filter(d => d.months + 1 <= months && (d.maxMonths === undefined || months < d.maxMonths));
      const late = due.filter(d => !rec?.values[d.id]);
      if (due.length) out.push({ key: 'vacunas', label: 'Vacunas', value: late.length ? String(late.length) : 'Al día', unit: late.length ? (late.length === 1 ? 'atrasada' : 'atrasadas') : '',
        meta: pais === 'BR' ? 'Caderneta' : 'Libreta PAI', lv: late.length === 0 ? 'ok' : late.length <= 2 ? 'near' : 'far', date: '', trend: null,
        done: due.length - late.length, total: due.length, 
        // Primero todas las que faltan; después las últimas aplicadas.
        checks: [...late, ...due.filter(d => !late.includes(d)).slice(-8)].map(d => ({ text: `${d.name} · ${d.age}`, ok: !late.includes(d) })), tab: 'especialidad' });
    }
  }
  // Embarazo en curso (gineco-obstetricia): lo que la ficha marca como «toca», alarma o alerta.
  if (preg && pregNow) {
    const form = SPEC_FORM_BY_ID[preg.formId];
    // Un cuadro por tema: si la alarma y el aviso calculado dicen lo mismo, queda el dato corto y la frase va al detalle.
    const seen = new Map<string, SemItem>();
    const nice: Record<string, string> = { Pos: 'Positivo', R: 'Reactivo' };
    const push = (label: string, raw: string, lv: Level, i: number) => {
      const full = label === 'Sífilis' && raw === 'R' ? 'Reactiva' : nice[raw] || raw;
      const old = seen.get(label);
      if (old) { if (full.length > (old.note || '').length) old.note = full; if (lv === 'far') old.lv = 'far'; return; }
      const it: SemItem = { key: `emb-${i}`, label, value: full.split(': ')[0], unit: '', meta: '', lv, date: '', trend: null, tab: 'especialidad', note: full };
      seen.set(label, it); out.push(it);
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
    const applied = (r: (typeof aes)[number]) => (r.toxin || []).some(t => t.units) || (r.filler || []).some(f => f.volume) || (r.points || []).length > 0;
    // Consentimiento: la última ficha de los 60 días con algo aplicado (o planeado, si después no se firmó otra) sin firma.
    const signed = [...aes].reverse().find(r => r.signature);
    const unsigned = [...aes].reverse().find(r => !r.signature && (daysSince(r.date) ?? 999) <= 60
      && (applied(r) || ((r.plan || []).some(Boolean) && !(signed && signed.date >= r.date))));
    if (unsigned) out.push({ key: 'aes-cons', label: 'Consentimiento', value: 'Sin firmar', unit: '', meta: '', lv: 'far', date: '', trend: null, tab: 'estetica',
      note: `la ficha del ${shortDate(unsigned.date)} no tiene la firma del paciente en pantalla. Puede firmar en la tablet o el celular (si firmó en papel, suba la foto en la ficha)` });
    else if (signed?.signature) out.push({ key: 'aes-cons', label: 'Consentimiento', value: 'Firmado', unit: '', meta: '', lv: 'ok', date: '', trend: null, tab: 'estetica', note: `firmado el ${shortDate(signed.signature.at.slice(0, 10))}` });
    const lastTox = [...aes].reverse().find(r => (r.toxin || []).some(t => t.units) || (r.points || []).some(x => x.kind === 'toxina'));
    if (lastTox) {
      const d = daysSince(lastTox.toxinDate || lastTox.date);
      const dose = (l: unknown[]) => l.reduce<number>((s2, x) => s2 + (parseFloat(String(x ?? '').replace(',', '.')) || 0), 0);
      // La tabla y las marcas de la cara anotan la misma aplicación: se usa la tabla y, si está vacía, las marcas.
      const units = dose((lastTox.toxin || []).map(t => t.units)) || dose((lastTox.points || []).filter(x => x.kind === 'toxina').map(x => x.dose));
      if (d !== null) {
        // Mismas cuentas que la ficha estética: el retoque hecho cierra el control y desde ahí corre la próxima aplicación.
        const from = countFrom(lastTox), since = from.touchUp ? daysSince(from.date) ?? d : d;
        const planned = touchUpsOf(lastTox).find(x => !x.done);
        const pd = planned ? daysSince(planned.date) : null;
        const control = pd !== null ? pd >= -5 && pd <= 30 : !from.touchUp && d >= 10 && d <= 21;
        const next = nextApplication(lastTox), nd = next ? daysSince(next) : null;
        const again = nd !== null ? nd >= 0 : since > 150;
        out.push({ key: 'aes-tox', label: 'Toxina', value: units ? fmt(units, 0) : String(d), unit: units ? `U · hace ${d} días` : 'días', meta: '', lv: control || again ? 'near' : 'ok', date: '', trend: null, tab: 'estetica',
          note: again ? (nd !== null ? `la próxima aplicación era el ${shortDate(next)}` : `hace ${since} días: el efecto suele durar 4 a 6 meses, ofrecer nueva aplicación`)
            : control ? (planned ? `retoque previsto para el ${shortDate(planned.date)}` : `toca el control de los 15 días (aplicada hace ${d} días)`)
            : from.touchUp ? `retoque hecho el ${shortDate(from.date)}; efecto vigente`
            : d < 10 ? `aplicada hace ${d} días; el control es a los 15 días` : `aplicada hace ${d} días; efecto vigente` });
      }
    }
    const lastFil = [...aes].reverse().find(r => (r.filler || []).some(f => f.volume) || (r.points || []).some(x => x.kind === 'relleno'));
    if (lastFil) {
      const d = daysSince(lastFil.fillerDate || lastFil.date);
      if (d !== null) {
        const months = Math.floor(d / 30.4);
        const zones = [...new Set([...(lastFil.filler || []).filter(f => f.volume).map(f => f.region), ...(lastFil.points || []).filter(x => x.kind === 'relleno').map(x => x.zone || '')].filter(Boolean))].slice(0, 2).join(', ');
        out.push({ key: 'aes-fil', label: zones ? `Relleno · ${zones}` : 'Relleno', value: String(months || d), unit: !months ? (d === 1 ? 'día' : 'días') : months === 1 ? 'mes' : 'meses', meta: '', lv: months >= 9 ? 'near' : 'ok', date: '', trend: null, tab: 'estetica',
          note: months >= 9 ? `aplicado hace ${months} meses: evaluar retoque` : `aplicado hace ${months ? `${months} ${months === 1 ? 'mes' : 'meses'}` : `${d} ${d === 1 ? 'día' : 'días'}`}; dura 9 a 12 meses` });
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
  patientAlerts(recs).forEach((t, i) => out.push({ key: `bio-${i}`, label: 'Biopsia', value: /sin avisar/.test(t) ? 'Sin avisar' : 'Sin resultado', unit: '', meta: '', lv: 'far', date: '', trend: null, tab: 'especialidad', note: t }));
  const pri = specs.flatMap(s => PRIORITY[s] || []);
  // Lo que puede ser urgente (los datos de RED) va antes que lo crónico cuando está en rojo.
  const urgent = (i: SemItem) => (i.lv === 'far' && RED[i.key] ? 0 : 1);
  const rank = (k: string) => { const i = pri.indexOf(k); return i < 0 ? 999 : i; };
  const lvRank: Record<Level, number> = { far: 0, near: 1, ok: 2, none: 3 };
  return out.sort((a, b) => lvRank[a.lv] - lvRank[b.lv] || urgent(a) - urgent(b) || rank(a.key) - rank(b.key));
}

/** Zonas de color de una meta: rojo | amarillo | verde | amarillo | rojo. */
function zones(lim: { low?: number; high?: number }, red: { low?: number; high?: number }): { lo: number; hi: number; zs: { a: number; b: number; lv: Level }[] } {
  const { low, high } = lim;
  // El ancho rojo es el doble del amarillo; así también se ven bien los datos de rango angosto (sodio, temperatura).
  const lo = low !== undefined ? low - (low - (red.low as number)) * 2 : 0;
  const hi = high !== undefined ? high + ((red.high as number) - high) * 3 : (low ?? 1) + (low !== undefined ? (low - (red.low as number)) * 4 : 1);
  const zs: { a: number; b: number; lv: Level }[] = [];
  if (low !== undefined) { zs.push({ a: lo, b: red.low as number, lv: 'far' }, { a: red.low as number, b: low, lv: 'near' }); }
  zs.push({ a: low ?? lo, b: high ?? hi, lv: 'ok' });
  if (high !== undefined) { zs.push({ a: high, b: red.high as number, lv: 'near' }, { a: red.high as number, b: hi, lv: 'far' }); }
  return { lo, hi, zs };
}

const edgesOf = (it: SemItem) => redEdges(it.def?.key || '', it.lim || {}, !!it.ownTarget);

const Bar: React.FC<{ it: SemItem }> = ({ it }) => {
  if (it.total) {
    return (
      <div className="flex gap-1">{Array.from({ length: it.total }, (_, i) => (
        <span key={i} className="flex-1 h-2 rounded-full" style={{ background: i < (it.done || 0) ? COLOR[it.lv] : '#E4E8F0' }} />))}
      </div>
    );
  }
  if (!it.lim || it.x === undefined) return <div className="h-2 rounded-full" style={{ background: COLOR[it.lv] }} />;
  const { lo, hi, zs } = zones(it.lim, edgesOf(it));
  const pos = Math.min(Math.max((it.x - lo) / (hi - lo), 0.02), 0.98) * 100;
  return (
    <div className="relative flex gap-0.5 h-2">
      {zs.map((z, i) => <span key={i} className={`h-2 min-w-0 ${i === 0 ? 'rounded-l-full' : ''} ${i === zs.length - 1 ? 'rounded-r-full' : ''}`} style={{ flex: (z.b - z.a) / (hi - lo), background: COLOR[z.lv], opacity: 0.9 }} />)}
      <i className="absolute -top-[5px] w-1 h-[18px] rounded bg-night-900 -translate-x-1/2" style={{ left: `${pos}%`, boxShadow: '0 0 0 2px #fff' }} />
    </div>
  );
};

/** Qué pasa con el dato, en una palabra: Alto, Bajo, Pendiente… */
function word(it: SemItem): string {
  if (it.note !== undefined) return it.lv === 'far' ? 'Urgente' : it.lv === 'near' ? 'Pendiente' : 'Al día';
  if (it.total) return it.lv === 'ok' ? 'Al día' : 'Atrasadas';
  if (it.lv === 'ok') return 'En meta';
  if (it.x !== undefined && it.lim?.low !== undefined && it.x < it.lim.low) return 'Bajo';
  if (it.x !== undefined && it.lim?.high !== undefined && it.x > it.lim.high) return 'Alto';
  return '';
}

const Tile: React.FC<{ it: SemItem; on: boolean; onClick: () => void }> = ({ it, on, onClick }) => {
  const w = word(it);
  // Los avisos de especialidad ya dicen «Pendiente» o «Sin firmar» en grande: no se repite.
  const showWord = w === 'Alto' || w === 'Bajo';
  // Un aviso en palabras va más chico y en dos renglones, para que se lea entero.
  const words = it.note !== undefined && it.value.length > 5 && !/^[\d.,/]+$/.test(it.value);
  return (
    <button type="button" onClick={onClick} data-testid={`semaforo-${it.key}`}
      className={`text-left rounded-2xl px-3 pt-2.5 pb-3 ring-1 active:scale-[0.98] hover:brightness-[0.98] transition min-w-0 ${on ? 'outline outline-3 outline-teal-600 outline-offset-2' : ''}`}
      style={{ background: SOFT[it.lv], '--tw-ring-color': `${COLOR[it.lv]}55` } as React.CSSProperties}>
      <span className="block text-[13px] font-semibold text-slate-700 truncate">{it.label}</span>
      <span className={`mt-0.5 flex items-center gap-1 font-display ${words ? 'text-[17px] sm:text-[19px] min-h-[30px] sm:min-h-[33px]' : `${it.value.length > 5 ? 'text-[19px] min-[360px]:text-[24px]' : 'text-[24px]'} sm:text-[26px]`} font-extrabold leading-tight tabular-nums min-w-0 ${TEXT[it.lv]}`}>
        <span className={words ? 'line-clamp-3 break-words' : 'truncate'}>{it.value}</span>
        {showWord && (w === 'Alto' ? <ArrowUp size={19} strokeWidth={3} className="shrink-0" aria-label="Alto" /> : <ArrowDown size={19} strokeWidth={3} className="shrink-0" aria-label="Bajo" />)}
      </span>
      <span className="mb-2 flex justify-between gap-2 text-[11px] text-slate-500"><span className="truncate">{it.unit}</span>{it.date && <span className="shrink-0">{shortDate(it.date)}</span>}</span>
      <Bar it={it} />
    </button>
  );
};

const Chart: React.FC<{ it: SemItem }> = ({ it }) => {
  const pts = it.hist || [];
  if (!pts.length || !it.lim) return null;
  const W = 440, H = 170, pl = 40, pr = 18, pt = 16, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
  const z = zones(it.lim, edgesOf(it));
  const vs = pts.map(p => p.v);
  const lo = Math.min(z.lo, ...vs) , hi = Math.max(z.hi, ...vs);
  const pad = (hi - lo) * 0.05, a = lo - pad, b = hi + pad;
  const Y = (v: number) => pt + ih * (1 - (v - a) / (b - a));
  const X = (i: number) => pts.length === 1 ? pl + iw / 2 : pl + 18 + (iw - 36) * i / (pts.length - 1);
  const lvOf = (v: number): Level => {
    const e = edgesOf(it), { low, high } = it.lim || {};
    if (low !== undefined && v < low) return v < (e.low as number) ? 'far' : 'near';
    if (high !== undefined && v > high) return v > (e.high as number) ? 'far' : 'near';
    return 'ok';
  };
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

const TARGET_KEYS = new Set(TARGET_PRESETS.map(t => t.key));

/** Frases simples para "Qué mirar", según el valor y cómo viene. */
function hints(it: SemItem): string[] {
  const out: string[] = [];
  if (it.note !== undefined) {
    // Sin repetir el nombre (ya está arriba): así cada frase se encuentra entera en el diccionario de portugués.
    if (it.value === 'Pendiente') out.push(`${it.label}: falta hacerlo.`);
    else if (it.note !== it.value) out.push(it.note.charAt(0).toUpperCase() + it.note.slice(1));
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
  if (it.adultRange) out.push('El rango es de adultos: interprételo según la edad.');
  if (it.lv !== 'ok' && it.def && TARGET_KEYS.has(it.def.key)) out.push('Puede cambiar la meta de este paciente en Laboratorio → Metas del paciente.');
  return out;
}

const Detail: React.FC<{ it: SemItem; onClose: () => void; onGo: (tab: string) => void; onConsult?: () => void }> = ({ it, onClose, onGo, onConsult }) => (
  <>
    <div className="flex gap-3 items-start pb-3 border-b border-slate-100">
      <span className="mt-1.5 h-4 w-4 rounded-full shrink-0" style={{ background: COLOR[it.lv] }} />
      <div className="min-w-0">
        <div className="font-semibold text-slate-600">{it.label}</div>
        <div className={`font-display text-3xl font-extrabold tabular-nums ${TEXT[it.lv]}`}>{it.value} <span className="text-sm font-semibold text-slate-500">{it.unit}</span></div>
        <div className="text-[13px] text-slate-500">{it.meta ? `Meta ${it.meta}${word(it) ? ' · ' : ''}` : ''}{word(it) && <b className={TEXT[it.lv]}>{word(it)}</b>}</div>
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="ml-auto h-9 w-9 rounded-full bg-slate-100 grid place-items-center shrink-0"><X size={18} /></button>
    </div>
    <div className="pt-3 space-y-3">
      <Chart it={it} />
      {it.hist && it.hist.length > 0 && (
        <table className="w-full text-[13px]"><tbody>
          {[...it.hist].reverse().map((p, i) => (
            <tr key={i} className="border-t border-slate-100"><td className="py-1.5">{shortDate(p.date)}</td><td className="py-1.5 text-right"><b>{fmt(p.v, it.def?.decimals)}</b> {it.def?.unit}</td></tr>))}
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
          {it.key === 'vacunas' ? <Syringe size={15} /> : <FlaskConical size={15} />} {it.key === 'vacunas' ? 'Abrir la libreta' : it.tab === 'estetica' ? 'Abrir estética' : it.tab === 'especialidad' ? 'Abrir la ficha' : 'Ver evolución'}</button>
        {onConsult && <button type="button" onClick={onConsult} className="h-10 px-4 rounded-full bg-white ring-1 ring-slate-300 text-sm font-semibold flex items-center gap-1.5 flex-1 sm:flex-none justify-center"><Plus size={15} /> Nueva consulta</button>}
      </div>
    </div>
  </>
);

export const PatientSemaphore: React.FC<{ patient: Patient; specs: string[]; country?: 'PY' | 'BR'; onGo: (tab: string) => void; onConsult?: () => void }> = ({ patient, specs, country, onGo, onConsult }) => {
  const items = useMemo(() => semaphoreItems(patient, specs, country || (isPt() ? 'BR' : 'PY')), [patient, specs, country]);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Level | null>(null);
  useEffect(() => { setSel(null); setFilter(null); }, [patient.id]);
  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSel(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [sel]);
  if (!items.length) return null;
  const n = (l: Level) => items.filter(i => i.lv === l).length;
  const shown = items.filter(i => (filter ? i.lv === filter : i.lv !== 'ok'));
  const cur = items.find(i => i.key === sel);
  const go = (tab: string) => { setSel(null); onGo(tab); };
  const names: Record<string, string> = { far: 'Lejos', near: 'Cerca', ok: 'En meta' };
  return (
    <section data-testid="semaforo" aria-label="Fuera de rango">
      <div className="grid grid-cols-3 gap-2 mb-2.5">
        {(['far', 'near', 'ok'] as Level[]).map(l => (
          <button key={l} type="button" disabled={!n(l)} aria-pressed={filter === l} onClick={() => setFilter(f => (f === l ? null : l))} data-testid={`semaforo-filtro-${l}`}
            className={`h-11 rounded-full flex items-center justify-center gap-1.5 text-[13px] font-semibold disabled:opacity-40 transition ${filter === l ? 'text-white' : ''}`}
            style={filter === l ? { background: STRONG[l] } : { background: SOFT[l], color: STRONG[l] }}>
            <b className="text-base tabular-nums">{n(l)}</b> {names[l]}
          </button>))}
      </div>
      {shown.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
          {shown.map(it => <Tile key={it.key} it={it} on={sel === it.key} onClick={() => setSel(it.key)} />)}
        </div>
      ) : (
        <div className="rounded-2xl px-4 py-3 flex items-center gap-2 text-sm font-bold" style={{ background: SOFT.ok, color: STRONG.ok }} data-testid="semaforo-todo-bien"><Check size={18} strokeWidth={3} /> Nada fuera de rango</div>
      )}
      {shown.some(i => i.adultRange) && <p className="mt-1.5 text-[11px] text-slate-500">Rangos de adultos: interprete según la edad.</p>}
      {cur && (
        <>
          <div className="fixed inset-0 z-[61] bg-night-900/40" onClick={() => setSel(null)} />
          <div role="dialog" aria-label={`Detalle de ${cur.label}`} data-testid="semaforo-detalle"
            className="fixed z-[62] bg-white overflow-y-auto shadow-2xl inset-x-0 bottom-0 max-h-[85dvh] rounded-t-3xl px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-0 sm:max-h-none sm:w-[480px] sm:rounded-none sm:px-6 sm:pt-5">
            <div className="sm:hidden mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300" />
            <Detail it={cur} onClose={() => setSel(null)} onGo={go} onConsult={onConsult ? () => { setSel(null); onConsult(); } : undefined} />
          </div>
        </>
      )}
    </section>
  );
};
