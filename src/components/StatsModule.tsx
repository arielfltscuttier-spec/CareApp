import React, { useMemo, useState } from 'react';
import { Download, BarChart3, X, ListChecks, TrendingUp, TrendingDown, Stethoscope, Users, ClipboardList } from 'lucide-react';
import { AttendanceExportModal } from './AttendanceExportModal';
import { ReviewsCard } from './BookingModals';
import * as XLSX from 'xlsx';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { PERSONAL_PLACE, ddmmToIso, isoDay, listPlaces, placeName } from '../config/practice';
import { GroupedBars, LineTrend, RankBars, SERIES, pct } from './charts';
import { logAccess } from '../services/accessLog';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, fmt, level } from '../data/labs';
import { cidPtName, monthsShort } from '../i18n';

/** Datos que se promedian: último valor de cada paciente hasta la fecha "Hasta". */
const AVG_KEYS = ['bmi', 'pas', 'pad', 'weight', 'waist', 'glu', 'hba1c', 'ldl', 'tg', 'egfr', 'creat', 'acr', 'hb', 'tsh'];
interface AvgRow { key: string; label: string; unit: string; n: number; mean: number; sd: number; median: number; min: number; max: number; inGoal: number | null; goalN: number }
function summarize(vals: number[]) {
  const n = vals.length;
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const sorted = [...vals].sort((a, b) => a - b);
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  return { n, mean, sd, median, min: sorted[0], max: sorted[n - 1] };
}

/** Capítulos de la CIE-10 (por rango de códigos). */
const CHAPTERS: Array<[string, string, string]> = [
  ['A00', 'B99', 'I. Infecciosas y parasitarias'], ['C00', 'D48', 'II. Tumores'], ['D50', 'D89', 'III. Sangre e inmunidad'],
  ['E00', 'E90', 'IV. Endocrinas, nutricionales y metabólicas'], ['F00', 'F99', 'V. Mentales y del comportamiento'], ['G00', 'G99', 'VI. Sistema nervioso'],
  ['H00', 'H59', 'VII. Ojo'], ['H60', 'H95', 'VIII. Oído'], ['I00', 'I99', 'IX. Circulatorio'], ['J00', 'J99', 'X. Respiratorio'],
  ['K00', 'K93', 'XI. Digestivo'], ['L00', 'L99', 'XII. Piel'], ['M00', 'M99', 'XIII. Osteomuscular'], ['N00', 'N99', 'XIV. Genitourinario'],
  ['O00', 'O99', 'XV. Embarazo, parto y puerperio'], ['P00', 'P96', 'XVI. Perinatales'], ['Q00', 'Q99', 'XVII. Malformaciones congénitas'],
  ['R00', 'R99', 'XVIII. Síntomas y hallazgos anormales'], ['S00', 'T98', 'XIX. Traumatismos y envenenamientos'], ['V01', 'Y98', 'XX. Causas externas'],
  ['Z00', 'Z99', 'XXI. Factores que influyen en la salud'], ['U00', 'U99', 'XXII. Códigos especiales'],
];
const chapterOf = (code: string) => {
  const c = code.slice(0, 3).toUpperCase();
  return CHAPTERS.find(([a, b]) => c >= a && c <= b)?.[2] || 'Sin capítulo';
};
const AGE_GROUPS: Array<[number, number, string]> = [[0, 4, '0-4'], [5, 14, '5-14'], [15, 24, '15-24'], [25, 34, '25-34'], [35, 44, '35-44'], [45, 54, '45-54'], [55, 64, '55-64'], [65, 74, '65-74'], [75, 200, '75+']];
const ageGroup = (a: number | null) => (a === null ? 'Sin dato' : AGE_GROUPS.find(([x, y]) => a >= x && a <= y)?.[2] || 'Sin dato');
const SEX: Record<string, string> = { M: 'Masculino', F: 'Femenino', O: 'Otro' };

function ageAt(p: Patient, iso: string): number | null {
  if (p.birthDate && /^\d{4}-\d{2}-\d{2}/.test(p.birthDate)) {
    const [by, bm, bd] = p.birthDate.split('-').map(Number);
    const [y, m, d] = iso.split('-').map(Number);
    return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
  }
  const n = Number(p.age);
  return Number.isFinite(n) && String(p.age) !== '' ? n : null;
}

interface Row { iso: string; patientId: string; sex: string; age: number | null; place: string; code: string; name: string }
type Group = 'codigo' | 'categoria' | 'capitulo';

const shiftMonths = (iso: string, n: number) => { const [y, m] = iso.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };

/** Estadística por diagnósticos CIE-10 de las consultas (sin nombres de pacientes). */
export const StatsModule: React.FC<{ patients: Patient[] }> = ({ patients }) => {
  const profile = useDoctor();
  const today = isoDay();
  const [from, setFrom] = useState(shiftMonths(today, -11));
  const [to, setTo] = useState(today);
  const [place, setPlace] = useState('todos');
  const [sex, setSex] = useState('todos');
  const [ages, setAges] = useState('todas');
  const [group, setGroup] = useState<Group>('categoria');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);

  const all = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const p of patients) for (const h of p.history || []) {
      const iso = ddmmToIso(h.date);
      if (!iso) continue;
      for (const d of h.diagnoses || []) {
        const code = String(d.code || '').trim().toUpperCase();
        const name = String(d.name || '').trim();
        if (!code && !name) continue;
        out.push({ iso, patientId: p.id, sex: p.gender || 'O', age: ageAt(p, iso), place: h.placeId || PERSONAL_PLACE, code, name });
      }
    }
    return out;
  }, [patients]);

  const rows = useMemo(() => all.filter(r =>
    r.iso >= from && r.iso <= to &&
    (place === 'todos' || r.place === place) &&
    (sex === 'todos' || r.sex === sex) &&
    (ages === 'todas' || ageGroup(r.age) === ages)
  ), [all, from, to, place, sex, ages]);

  const keyOf = (r: Row): [string, string] => {
    if (!r.code) return [`txt:${r.name.toLowerCase()}`, `${r.name} (sin código)`];
    if (group === 'capitulo') { const c = chapterOf(r.code); return [c, c]; }
    if (group === 'categoria') { const c = r.code.slice(0, 3); return [c, `${c} · ${cidPtName(c) || shortName(r.name)}`]; }
    return [r.code, `${r.code} · ${cidPtName(r.code) || r.name}`];
  };

  const ranking = useMemo(() => {
    const m = new Map<string, { label: string; value: number; patients: Set<string> }>();
    for (const r of rows) {
      const [k, label] = keyOf(r);
      if (!m.has(k)) m.set(k, { label, value: 0, patients: new Set() });
      const x = m.get(k)!;
      x.value++;
      x.patients.add(r.patientId);
    }
    const needle = q.trim().toLowerCase();
    return [...m.entries()].map(([key, v]) => ({ key, ...v })).filter(x => !needle || x.label.toLowerCase().includes(needle) || x.key.toLowerCase().includes(needle)).sort((a, b) => b.value - a.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, group, q]);

  const focus = picked ? rows.filter(r => keyOf(r)[0] === picked) : rows;
  const focusLabel = picked ? ranking.find(x => x.key === picked)?.label || picked : 'Todos los diagnósticos';
  const distinctPatients = new Set(focus.map(r => r.patientId)).size;
  const consults = new Set(focus.map(r => `${r.patientId}|${r.iso}`)).size;
  // Mismo largo de período, justo antes de "Desde" (para el % de cambio de las tarjetas).
  const prev = useMemo(() => {
    const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);
    const pTo = new Date(Date.parse(from) - 86400000).toISOString().slice(0, 10);
    const pFrom = new Date(Date.parse(from) - days * 86400000).toISOString().slice(0, 10);
    const list = all.filter(r => r.iso >= pFrom && r.iso <= pTo &&
      (place === 'todos' || r.place === place) && (sex === 'todos' || r.sex === sex) && (ages === 'todas' || ageGroup(r.age) === ages) &&
      (!picked || keyOf(r)[0] === picked));
    return { consults: new Set(list.map(r => `${r.patientId}|${r.iso}`)).size, patients: new Set(list.map(r => r.patientId)).size, dx: list.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, from, to, place, sex, ages, picked, group]);

  // Por grupo de edad y sexo (cada paciente cuenta una vez por grupo, con su edad de la primera vez en el período).
  const firstByPatient = useMemo(() => {
    const m = new Map<string, Row>();
    for (const r of [...focus].sort((a, b) => a.iso.localeCompare(b.iso))) if (!m.has(r.patientId)) m.set(r.patientId, r);
    return [...m.values()];
  }, [focus]);
  // Promedios de los pacientes que están en la vista (mismo filtro y diagnóstico elegido)
  const averages = useMemo(() => {
    const ids = new Set(focus.map(r => r.patientId));
    const byId = new Map(patients.map(p => [p.id, p]));
    const vals: Record<string, { v: number; ok: boolean | null }[]> = {};
    const ages: number[] = [];
    let paN = 0, paOk = 0;
    for (const id of ids) {
      const p = byId.get(id);
      if (!p) continue;
      const first = firstByPatient.find(r => r.patientId === id);
      if (first?.age != null) ages.push(first.age);
      const targets = p.targets?.values;
      const last: Record<string, number> = {};
      for (const c of [...collectVitalColumns(p), ...collectLabColumns(p)].filter(c => c.date <= to).sort((a, b) => a.date.localeCompare(b.date))) Object.assign(last, c.values);
      for (const k of AVG_KEYS) {
        if (last[k] === undefined) continue;
        const lv = level(ALL_DEFS[k], last[k], p.gender, targets);
        (vals[k] ||= []).push({ v: last[k], ok: lv === 'none' ? null : lv === 'ok' });
      }
      if (last.pas !== undefined && last.pad !== undefined) {
        paN++;
        if (level(ALL_DEFS.pas, last.pas, p.gender, targets) === 'ok' && level(ALL_DEFS.pad, last.pad, p.gender, targets) === 'ok') paOk++;
      }
    }
    const rows: AvgRow[] = [];
    if (ages.length) rows.push({ key: 'age', label: 'Edad', unit: 'años', ...summarize(ages), inGoal: null, goalN: 0 });
    for (const k of AVG_KEYS) {
      const list = vals[k];
      if (!list?.length) continue;
      const withGoal = list.filter(x => x.ok !== null);
      rows.push({ key: k, label: ALL_DEFS[k].label, unit: ALL_DEFS[k].unit, ...summarize(list.map(x => x.v)), inGoal: withGoal.length ? withGoal.filter(x => x.ok).length : null, goalN: withGoal.length });
    }
    return { rows, paN, paOk, n: ids.size };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, patients, to]);

  const ageLabels = AGE_GROUPS.map(a => a[2]);
  const sexSeries = (['M', 'F'] as const).map((s, i) => ({ name: SEX[s], color: SERIES[i], values: ageLabels.map(g => firstByPatient.filter(r => r.sex === s && ageGroup(r.age) === g).length) }));
  const otherSex = firstByPatient.filter(r => r.sex !== 'M' && r.sex !== 'F').length;
  const noAge = firstByPatient.filter(r => r.age === null).length;

  // Por mes
  const monthsList = useMemo(() => {
    const out: string[] = [];
    let cur = from.slice(0, 7);
    const end = to.slice(0, 7);
    while (cur <= end && out.length < 36) { out.push(cur); cur = shiftMonths(`${cur}-01`, 1).slice(0, 7); }
    return out;
  }, [from, to]);
  const perMonth = monthsList.map(m => new Set(focus.filter(r => r.iso.startsWith(m)).map(r => `${r.patientId}|${r.iso}`)).size);

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const sum = ranking.map(x => ({ Diagnóstico: x.label, Veces: x.value, Pacientes: x.patients.size, '% del total': rows.length ? Math.round((x.value / rows.length) * 1000) / 10 : 0 }));
    const ws1 = XLSX.utils.json_to_sheet(sum); ws1['!cols'] = [{ wch: 60 }, { wch: 8 }, { wch: 10 }, { wch: 11 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');
    const ws2 = XLSX.utils.json_to_sheet([
      ...ageLabels.map((g, i) => ({ 'Grupo de edad': g, Masculino: sexSeries[0].values[i], Femenino: sexSeries[1].values[i] })),
      { 'Grupo de edad': 'Sin edad cargada', Masculino: firstByPatient.filter(r => r.age === null && r.sex === 'M').length, Femenino: firstByPatient.filter(r => r.age === null && r.sex === 'F').length },
    ]);
    XLSX.utils.book_append_sheet(wb, ws2, 'Edad y sexo');
    // Detalle anónimo: sin nombre ni C.I.; cada paciente con un número.
    const num = new Map<string, number>();
    const ws3 = XLSX.utils.json_to_sheet(focus.slice().sort((a, b) => a.iso.localeCompare(b.iso)).map(r => {
      if (!num.has(r.patientId)) num.set(r.patientId, num.size + 1);
      return { Paciente: `P${String(num.get(r.patientId)).padStart(4, '0')}`, Mes: r.iso.slice(0, 7), Edad: r.age ?? '', Sexo: SEX[r.sex] || r.sex, Lugar: placeName(profile, r.place), 'Código CIE-10': r.code, Diagnóstico: r.name, Capítulo: r.code ? chapterOf(r.code) : '' };
    }));
    ws3['!cols'] = [{ wch: 9 }, { wch: 8 }, { wch: 6 }, { wch: 10 }, { wch: 24 }, { wch: 10 }, { wch: 50 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Detalle anónimo');
    const ws4 = XLSX.utils.json_to_sheet(averages.rows.map(r => ({ Dato: r.label, Unidad: r.unit, 'Pacientes con dato': r.n, Promedio: Math.round(r.mean * 10) / 10, 'Desvío estándar': Math.round(r.sd * 10) / 10, Mediana: Math.round(r.median * 10) / 10, Mínimo: r.min, Máximo: r.max, '% en meta': r.inGoal === null ? '' : Math.round((r.inGoal / r.goalN) * 1000) / 10 })));
    ws4['!cols'] = [{ wch: 28 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 9 }, { wch: 9 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, ws4, 'Promedios');
    XLSX.writeFile(wb, `Estadistica_CIE10_${from}_a_${to}.xlsx`);
    logAccess('Exportó estadística CIE-10 (anónima)', { detail: `${from} a ${to}${picked ? ' · ' + focusLabel : ''}` });
  };

  const sel = 'border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm';
  const top = ranking.slice(0, 15);

  return (
    <div className="max-w-6xl mx-auto w-full p-4 md:p-6 lg:py-10 flex flex-col gap-4 md:gap-5">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold text-night-900">Estadísticas</h1>
            <p className="text-sm md:text-base text-slate-500 mt-1">Diagnósticos CIE-10 por edad, sexo y período. Sin nombres de pacientes.</p>
          </div>
          <button onClick={() => setShowList(true)} className="bg-white ring-1 ring-slate-200 hover:ring-teal-500 text-slate-700 text-sm font-semibold rounded-full px-4 py-2.5 inline-flex items-center gap-1.5"><ListChecks size={16} className="text-teal-700" /> Pacientes atendidos (seguros)</button>
        </div>
        {showList && <AttendanceExportModal patients={patients} onClose={() => setShowList(false)} />}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <label className="text-xs text-slate-500 flex items-center gap-1">Desde <input type="date" value={from} onChange={e => e.target.value && setFrom(e.target.value)} className={sel} /></label>
        <label className="text-xs text-slate-500 flex items-center gap-1">Hasta <input type="date" value={to} onChange={e => e.target.value && setTo(e.target.value)} className={sel} /></label>
        <select value={place} onChange={e => setPlace(e.target.value)} className={sel} aria-label="Lugar">
          <option value="todos">Todos los lugares</option>
          {listPlaces(profile).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={sex} onChange={e => setSex(e.target.value)} className={sel} aria-label="Sexo">
          <option value="todos">Ambos sexos</option><option value="M">Masculino</option><option value="F">Femenino</option>
        </select>
        <select value={ages} onChange={e => setAges(e.target.value)} className={sel} aria-label="Edad">
          <option value="todas">Todas las edades</option>
          {ageLabels.map(g => <option key={g} value={g}>{g} años</option>)}
        </select>
        <span className="flex-1" />
        <button onClick={exportExcel} disabled={!rows.length} className="bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold rounded-full px-5 py-2.5 flex items-center gap-1.5 disabled:opacity-50 shadow-md shadow-teal-600/25"><Download size={16} /> Excel anónimo</button>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
          <BarChart3 size={32} className="text-slate-300" />
          No hay diagnósticos en este período.
          <span className="text-xs">Se cuentan los diagnósticos CIE-10 cargados en las consultas.</span>
        </div>
      ) : (
        <>
          {picked && (
            <div className="flex items-center gap-2 bg-teal-50 text-teal-900 rounded-xl px-3 py-2 text-sm">
              <span className="mr-auto">Viendo: <b>{focusLabel}</b></span>
              <button onClick={() => setPicked(null)} className="flex items-center gap-1 text-xs font-semibold"><X size={14} /> Ver todos</button>
            </div>
          )}
          <div className="grid grid-cols-3 gap-3 md:gap-4">
            {([
              [consults, prev.consults, 'Consultas', Stethoscope],
              [distinctPatients, prev.patients, 'Pacientes', Users],
              [focus.length, prev.dx, 'Diagnósticos', ClipboardList],
            ] as const).map(([v, before, l, Icon]) => {
              const ch = before ? Math.round(((v - before) / before) * 100) : null;
              return (
                <div key={l} className="bg-white rounded-2xl p-3.5 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs md:text-[13px] font-semibold text-slate-500 truncate">{l}</span>
                    <span className="hidden sm:flex h-8 w-8 rounded-xl bg-teal-50 text-teal-700 items-center justify-center shrink-0"><Icon size={17} /></span>
                  </div>
                  <div className="text-2xl md:text-[30px] leading-tight font-display font-extrabold text-night-900 tabular-nums mt-1">{v.toLocaleString('es-PY')}</div>
                  {ch !== null
                    ? <div className={`text-[11px] md:text-xs font-semibold flex items-center gap-1 mt-0.5 ${ch >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{ch >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {ch > 0 ? '+' : ''}{ch}% <span className="hidden sm:inline font-normal text-slate-400">vs. período anterior</span></div>
                    : <div className="text-[11px] md:text-xs text-slate-400 mt-0.5">sin datos antes</div>}
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 flex flex-col gap-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-night-900 mr-auto">Más frecuentes</h2>
                <select value={group} onChange={e => { setGroup(e.target.value as Group); setPicked(null); }} className="border border-slate-200 rounded-lg px-2 py-1 text-xs" aria-label="Agrupar">
                  <option value="codigo">Código completo</option>
                  <option value="categoria">Por categoría (3 caracteres)</option>
                  <option value="capitulo">Por capítulo</option>
                </select>
              </div>
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar diagnóstico o código…" className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs" />
              <div className="flex flex-col gap-1">
                {top.map(x => (
                  <button key={x.key} onClick={() => setPicked(picked === x.key ? null : x.key)} className={`w-full min-w-0 text-left rounded-lg px-1.5 py-1 ${picked === x.key ? 'bg-teal-50 ring-1 ring-teal-600' : 'hover:bg-slate-50'}`}>
                    <RankBars rows={[{ label: x.label, value: x.value, sub: `${x.patients.size} pac.` }]} total={rows.length} max={ranking[0]?.value || 1} />
                  </button>
                ))}
                {ranking.length > top.length && <p className="text-[11px] text-slate-400 mt-1">Y {ranking.length - top.length} más (están en el Excel). Toque uno para ver sus detalles.</p>}
                {!ranking.length && <p className="text-xs text-slate-500">Ninguno coincide con la búsqueda.</p>}
              </div>
            </section>

            <div className="flex flex-col gap-4 min-w-0">
              <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0">
                <h2 className="text-base font-bold text-night-900 mb-3">Pacientes por edad y sexo</h2>
                <GroupedBars ariaLabel={`Pacientes por grupo de edad y sexo: ${focusLabel}`} labels={ageLabels} series={sexSeries} format={n => `${n} pac.`} height={150} />
                <p className="text-[11px] text-slate-500 mt-2">
                  {SEX.M}: {sexSeries[0].values.reduce((a, b) => a + b, 0)} ({pct(firstByPatient.filter(r => r.sex === 'M').length, firstByPatient.length)}) · {SEX.F}: {sexSeries[1].values.reduce((a, b) => a + b, 0)} ({pct(firstByPatient.filter(r => r.sex === 'F').length, firstByPatient.length)})
                  {otherSex ? ` · otro: ${otherSex}` : ''}{noAge ? ` · ${noAge} sin edad cargada` : ''}
                </p>
              </section>
              <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0">
                <h2 className="text-base font-bold text-night-900 mb-3">Consultas por mes</h2>
                <LineTrend ariaLabel={`Consultas por mes: ${focusLabel}`} labels={monthsList.map(m => `${monthsShort()[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`)} values={perMonth} format={n => `${n} consulta(s)`} height={140} maxLabels={6} />
              </section>
              {(() => {
                const m = new Map<string, number>();
                for (const p of patients) if (p.source) m.set(p.source, (m.get(p.source) || 0) + 1);
                const rows = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
                const total = rows.reduce((a, r) => a + r.value, 0);
                return (
                  <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0" data-testid="origen-stats">
                    <h2 className="text-base font-bold text-night-900 mb-3">¿Cómo lo conocieron?</h2>
                    {rows.length ? <RankBars rows={rows} total={total} format={n => `${n} pac. (${pct(n, total)})`} color={SERIES[2]} />
                      : <p className="text-xs text-slate-500">Todavía no hay datos. Márquelo en «Editar datos» del paciente o en la ficha previa.</p>}
                    {rows.length ? <p className="text-[11px] text-slate-500 mt-2">{total} de {patients.length} pacientes tienen este dato.</p> : null}
                  </section>
                );
              })()}
            </div>
          </div>

          <ReviewsCard patients={patients} />

          <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0" data-testid="promedios">
            <div className="flex flex-wrap items-baseline gap-2 mb-3">
              <h2 className="text-base font-bold text-night-900 mr-auto">Promedios de sus pacientes{picked ? <> · <span className="text-teal-800">{focusLabel}</span></> : ''}</h2>
              <span className="text-[11px] text-slate-500">último valor de cada paciente hasta el {to.split('-').reverse().join('/')} · {averages.n} pacientes</span>
            </div>
            {averages.rows.length === 0 ? (
              <p className="text-xs text-slate-500">Todavía no hay signos vitales ni laboratorio cargados en estos pacientes.</p>
            ) : (
              <>
                {averages.paN > 0 && (
                  <div className="mb-3 inline-flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-900">
                    Presión en meta: <b className="text-lg font-display">{pct(averages.paOk, averages.paN)}</b> <span className="text-xs">({averages.paOk} de {averages.paN})</span>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="text-xs w-full border-collapse">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-200">
                        <th className="py-1.5 pr-2 font-semibold">Dato</th>
                        <th className="py-1.5 px-2 font-semibold text-right">Pacientes</th>
                        <th className="py-1.5 px-2 font-semibold text-right">Promedio ± DE</th>
                        <th className="py-1.5 px-2 font-semibold text-right hidden sm:table-cell">Mediana (mín.–máx.)</th>
                        <th className="py-1.5 pl-2 font-semibold text-right">En meta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {averages.rows.map(r => (
                        <tr key={r.key} className="border-b border-slate-100">
                          <td className="py-1.5 pr-2 text-slate-800">{r.label} <span className="text-slate-400">{r.unit}</span></td>
                          <td className="py-1.5 px-2 text-right tabular-nums">{r.n}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-bold text-slate-900">{fmt(r.mean, 1)} <span className="font-normal text-slate-500">± {fmt(r.sd, 1)}</span></td>
                          <td className="py-1.5 px-2 text-right tabular-nums hidden sm:table-cell text-slate-600">{fmt(r.median, 1)} ({fmt(r.min, 1)}–{fmt(r.max, 1)})</td>
                          <td className="py-1.5 pl-2 text-right tabular-nums">{r.inGoal === null ? '—' : <><b>{pct(r.inGoal, r.goalN)}</b> <span className="text-slate-400">({r.inGoal}/{r.goalN})</span></>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">"En meta" usa la meta propia de cada paciente si usted la puso; si no, la referencia general. Toque un diagnóstico de la lista para ver solo esos pacientes (ej.: E11 para sus diabéticos).</p>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
};

const shortName = (n: string) => n.split(/[,(]/)[0].trim();
