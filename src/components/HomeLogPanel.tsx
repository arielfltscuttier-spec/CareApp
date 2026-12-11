import React, { useRef, useState } from 'react';
import { Camera, FileUp, Home, Loader2, Plus, Trash2 } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { HomeLogEntry, PlanConsult } from '../data/homePlan';
import { adherenceSummary, homeTasks } from '../data/homePlan';
import { prepareFile } from '../services/attachments';
import { readHomeSheet } from '../services/homeLogReader';
import type { FeelWeek } from '../services/homeLogReader';
import { FEEL_TASKS, feelSymptoms, feelWeeks } from '../data/metabolicGoals';
import { readerEngine } from '../services/labReader';
import { engineInfo } from '../services/aiEngines';
import { ModalShell } from './HospitalShared';
import { shortDate } from '../data/labs';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const newId = () => `casa${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

interface Row { date: string; time: string; pas: string; pad: string; pulse: string; capglu: string; weight: string; note: string }
const emptyWeek = (): FeelWeek => ({ date: isoToday(), dose: '', weight: '', hunger: '', mood: '', symptoms: [], checks: [], note: '' });
const LEVEL_CLS: Record<number, string> = { [-1]: 'ring-1 ring-slate-200 text-slate-300', 0: 'bg-emerald-50 text-emerald-800', 1: 'bg-amber-50 text-amber-800', 2: 'bg-orange-100 text-orange-800', 3: 'bg-rose-100 text-rose-800' };
const emptyRow = (): Row => ({ date: isoToday(), time: '', pas: '', pad: '', pulse: '', capglu: '', weight: '', note: '' });

/**
 * Foto de la hoja "Mi control en casa" → la IA la lee → el médico revisa → queda en la ficha
 * como controles "En casa" (presión, pulso, azúcar, peso por fecha) y qué indicaciones cumplió.
 * También se puede cargar a mano.
 */
export const HomeLogReadModal: React.FC<{
  patient: Patient;
  consult?: PlanConsult | null;
  onClose: () => void;
  onSave: (entries: HomeLogEntry[]) => void;
  notify: Notify;
}> = ({ patient, consult, onClose, onSave, notify }) => {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean | undefined>>({}); // "tarea|fecha" -> ✔/✘
  const [tasks, setTasks] = useState<string[]>(() => homeTasks(patient, consult));
  const [weeks, setWeeks] = useState<FeelWeek[]>([]);
  const [symptoms, setSymptoms] = useState<string[]>(() => feelSymptoms(patient, consult));
  const [read, setRead] = useState(false);
  const [source, setSource] = useState('');
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const engine = readerEngine();

  const dates = Array.from(new Set([...rows.map(r => r.date), ...Object.keys(checks).map(k => k.split('|')[1])].filter(Boolean))).sort();

  const take = async (list: File[]) => {
    if (!list.length) return;
    setError(''); setBusy('Leyendo la hoja del paciente…');
    try {
      const prepared = await Promise.all(list.map(prepareFile));
      const r = await readHomeSheet(prepared.map(p => p.blob), tasks, symptoms);
      setRows(r.rows);
      setWeeks(r.weeks);
      setSymptoms(sy => Array.from(new Set([...sy, ...r.weeks.flatMap(w => w.symptoms.map(x => x.name))])));
      const c: Record<string, boolean> = {};
      for (const x of r.checks) c[`${x.task}|${x.date}`] = x.ok;
      setChecks(c);
      setTasks(t => Array.from(new Set([...t, ...r.checks.map(x => x.task)])));
      setSource(r.source); setRead(true);
      if (!r.rows.length && !r.checks.length && !r.weeks.length) setError('No se encontró nada escrito. Pruebe con una foto más nítida y derecha, o cárguelo a mano.');
    } catch (e: any) { setError(e?.message || String(e)); }
    finally { setBusy(''); }
  };

  const setRow = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const cycle = (task: string, date: string) => setChecks(c => {
    const k = `${task}|${date}`;
    const v = c[k];
    const next = { ...c };
    if (v === undefined) next[k] = true; else if (v) next[k] = false; else delete next[k];
    return next;
  });

  const setWeek = (i: number, patch: Partial<FeelWeek>) => setWeeks(ws => ws.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  const cycleSym = (i: number, name: string) => setWeeks(ws => ws.map((w, j) => {
    if (j !== i) return w;
    const lv = w.symptoms.find(x => x.name === name)?.level;
    const next = lv === undefined ? 0 : lv >= 3 ? undefined : lv + 1;
    const rest = w.symptoms.filter(x => x.name !== name);
    return { ...w, symptoms: next === undefined ? rest : [...rest, { name, level: next }] };
  }));
  const cycleWeekTask = (i: number, task: string) => setWeeks(ws => ws.map((w, j) => {
    if (j !== i) return w;
    const v = w.checks.find(c => c.task === task)?.ok;
    const rest = w.checks.filter(c => c.task !== task);
    return { ...w, checks: v === undefined ? [...rest, { task, ok: true }] : v ? [...rest, { task, ok: false }] : rest };
  }));

  const save = () => {
    const now = new Date().toISOString();
    const out: HomeLogEntry[] = [];
    const usedChecks = new Set<string>();
    const doneFor = (date: string) => tasks.flatMap(t => { const v = checks[`${t}|${date}`]; return v === undefined ? [] : [{ task: t, ok: v }]; });
    for (const r of rows.filter(r => r.date)) {
      const first = !usedChecks.has(r.date);
      usedChecks.add(r.date);
      const values = Object.fromEntries(Object.entries({ pas: r.pas, pad: r.pad, pulse: r.pulse, capglu: r.capglu, weight: r.weight }).filter(([, v]) => String(v).trim()));
      out.push({ id: newId() + out.length, date: r.date, ...(r.time ? { time: r.time } : {}), values, done: first ? doneFor(r.date) : [], ...(r.note.trim() ? { note: r.note.trim() } : {}), source: read ? 'foto' : 'mano', createdAt: now, editedAt: now });
    }
    for (const d of dates) {
      if (usedChecks.has(d)) continue;
      const done = doneFor(d);
      if (done.length) out.push({ id: newId() + out.length, date: d, values: {}, done, source: read ? 'foto' : 'mano', createdAt: now, editedAt: now });
    }
    for (const w of weeks.filter(w => w.date)) {
      const sym = w.symptoms.filter(x => x.name.trim());
      out.push({
        id: newId() + out.length, date: w.date, values: w.weight.trim() ? { weight: w.weight.trim() } : {}, done: w.checks,
        ...(w.note.trim() ? { note: w.note.trim() } : {}),
        feel: { symptoms: sym, ...(w.hunger.trim() ? { hunger: w.hunger.trim() } : {}), ...(w.mood.trim() ? { mood: w.mood.trim() } : {}), ...(w.dose.trim() ? { dose: w.dose.trim() } : {}) },
        source: read ? 'foto' : 'mano', createdAt: now, editedAt: now,
      });
    }
    const useful = out.filter(e => Object.keys(e.values).length || e.done.length || e.note || e.feel);
    if (!useful.length) { notify('No hay nada para guardar.', 'error'); return; }
    onSave(useful);
    notify(`Control en casa guardado en la ficha (${useful.length} ${useful.length === 1 ? 'día' : 'registros'}).`, 'success');
    onClose();
  };

  return (
    <ModalShell title="Control en casa: lo que anotó el paciente" onClose={onClose} wide
      footer={<>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold">Cancelar</button>
        <button type="button" disabled={!!busy || (!rows.length && !Object.keys(checks).length && !weeks.length)} onClick={save} className="px-5 py-2 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold disabled:opacity-50" data-testid="guardar-control-casa">Guardar en la ficha</button>
      </>}>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void take(Array.from(e.target.files || [])); e.target.value = ''; }} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={e => { void take(Array.from(e.target.files || [])); e.target.value = ''; }} />

      {!engine && <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-sm text-amber-900">Para leer la foto hace falta una IA (Configuración &gt; Motor de IA). Igual puede cargarlo a mano.</div>}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!engine || !!busy} onClick={() => camRef.current?.click()} className="px-4 py-2.5 rounded-full bg-night-900 text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"><Camera size={16} /> Sacar foto de la hoja</button>
        <button type="button" disabled={!engine || !!busy} onClick={() => fileRef.current?.click()} className="px-4 py-2.5 rounded-full ring-1 ring-slate-300 bg-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"><FileUp size={16} /> Elegir foto</button>
        <button type="button" onClick={() => setRows(r => [...r, emptyRow()])} className="px-4 py-2.5 rounded-full ring-1 ring-slate-300 bg-white text-sm font-bold flex items-center gap-1.5"><Plus size={16} /> Cargar a mano</button>
        <button type="button" onClick={() => setWeeks(w => [...w, emptyWeek()])} className="px-4 py-2.5 rounded-full ring-1 ring-slate-300 bg-white text-sm font-bold flex items-center gap-1.5" data-testid="agregar-semana"><Plus size={16} /> Semana de «Cómo me siento»</button>
        {busy && <span className="text-sm text-slate-600 flex items-center gap-1.5"><Loader2 size={16} className="animate-spin" /> {busy}</span>}
      </div>
      <p className="text-xs text-slate-500">La foto solo se usa para leerla{engine ? ` (${engineInfo(engine)?.name})` : ''}; no se guarda. Lo que se guarda queda marcado como <b>«En casa»</b> en los signos por fecha y en el seguimiento del paciente.</p>
      {error && <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 p-3 text-sm text-rose-900">{error}</div>}
      {source && <p className="text-[11px] text-slate-400">Leído con {source}. Revise los valores antes de guardar.</p>}

      {rows.length > 0 && (
        <section className="bg-white rounded-xl ring-1 ring-slate-200 p-3 overflow-x-auto">
          <h4 className="font-bold text-sm text-slate-800 mb-2">Mediciones</h4>
          <table className="text-sm w-full min-w-[720px]">
            <thead><tr className="text-left text-xs text-slate-500">{['Fecha', 'Hora', 'Presión máx', 'mín', 'Pulso', 'Azúcar', 'Peso', 'Notas', ''].map((h, i) => <th key={i} className="px-1 pb-1">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={i}>
                <td className="p-1 w-36"><input type="date" className={inputCls} value={r.date} onChange={e => setRow(i, { date: e.target.value })} /></td>
                <td className="p-1 w-20"><input className={inputCls} value={r.time} onChange={e => setRow(i, { time: e.target.value })} placeholder="08:00" /></td>
                <td className="p-1 w-16"><input inputMode="numeric" className={inputCls} value={r.pas} onChange={e => setRow(i, { pas: e.target.value })} /></td>
                <td className="p-1 w-16"><input inputMode="numeric" className={inputCls} value={r.pad} onChange={e => setRow(i, { pad: e.target.value })} /></td>
                <td className="p-1 w-16"><input inputMode="numeric" className={inputCls} value={r.pulse} onChange={e => setRow(i, { pulse: e.target.value })} /></td>
                <td className="p-1 w-16"><input inputMode="numeric" className={inputCls} value={r.capglu} onChange={e => setRow(i, { capglu: e.target.value })} /></td>
                <td className="p-1 w-16"><input inputMode="decimal" className={inputCls} value={r.weight} onChange={e => setRow(i, { weight: e.target.value })} /></td>
                <td className="p-1"><input className={inputCls} value={r.note} onChange={e => setRow(i, { note: e.target.value })} /></td>
                <td className="p-1"><button type="button" onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="text-red-500 p-1" aria-label="Quitar fila"><Trash2 size={15} /></button></td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      )}

      {(read || rows.length > 0) && (
        <section className="bg-white rounded-xl ring-1 ring-slate-200 p-3 overflow-x-auto">
          <h4 className="font-bold text-sm text-slate-800 mb-1">¿Cumplió las indicaciones?</h4>
          <p className="text-[11px] text-slate-500 mb-2">Toque una casilla para cambiarla: ✔ cumplió · ✘ no cumplió · vacía = no anotó.</p>
          {dates.length ? (
            <table className="text-sm">
              <thead><tr><th className="text-left text-xs text-slate-500 pr-2">Indicación</th>{dates.map(d => <th key={d} className="text-xs text-slate-500 px-1">{shortDate(d)}</th>)}</tr></thead>
              <tbody>{tasks.map(t => (
                <tr key={t}><td className="pr-2 py-0.5 text-slate-700">{t}</td>
                  {dates.map(d => { const v = checks[`${t}|${d}`]; return (
                    <td key={d} className="px-1 py-0.5 text-center">
                      <button type="button" onClick={() => cycle(t, d)} className={'w-8 h-8 rounded-lg font-bold ' + (v === undefined ? 'ring-1 ring-slate-200 text-slate-300' : v ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')} aria-label={`${t} ${d}`}>{v === undefined ? '·' : v ? '✔' : '✘'}</button>
                    </td>
                  ); })}</tr>
              ))}</tbody>
            </table>
          ) : <p className="text-xs text-slate-500">Cargue al menos una fecha en Mediciones para marcar lo que cumplió.</p>}
        </section>
      )}

      {weeks.length > 0 && (
        <section className="bg-white rounded-xl ring-1 ring-slate-200 p-3 overflow-x-auto" data-testid="semanas-leidas">
          <h4 className="font-bold text-sm text-slate-800 mb-1">Cómo se sintió con el tratamiento (por semana)</h4>
          <p className="text-[11px] text-slate-500 mb-2">Molestias: 0 nada · 1 poco · 2 bastante · 3 mucho. Toque un número para cambiarlo.</p>
          <table className="text-sm">
            <thead><tr><th className="text-left text-xs text-slate-500 pr-2"></th>{weeks.map((w, i) => (
              <th key={i} className="px-1 align-bottom">
                <input type="date" className={inputCls + ' w-36'} value={w.date} onChange={e => setWeek(i, { date: e.target.value })} aria-label={`Fecha semana ${i + 1}`} />
                <button type="button" onClick={() => setWeeks(ws => ws.filter((_, j) => j !== i))} className="text-red-500 p-1 text-xs" aria-label="Quitar semana"><Trash2 size={13} /></button>
              </th>
            ))}</tr></thead>
            <tbody>
              {([['dose', 'Dosis'], ['weight', 'Peso (kg)'], ['hunger', 'Hambre (0–10)'], ['mood', 'Ánimo (1–5)']] as const).map(([k, label]) => (
                <tr key={k}><td className="pr-2 py-0.5 text-slate-700 whitespace-nowrap">{label}</td>
                  {weeks.map((w, i) => <td key={i} className="px-1 py-0.5"><input className={inputCls} value={w[k]} onChange={e => setWeek(i, { [k]: e.target.value } as Partial<FeelWeek>)} /></td>)}</tr>
              ))}
              {symptoms.map(name => (
                <tr key={name}><td className="pr-2 py-0.5 text-slate-700">{name}</td>
                  {weeks.map((w, i) => { const lv = w.symptoms.find(x => x.name === name)?.level; return (
                    <td key={i} className="px-1 py-0.5 text-center">
                      <button type="button" onClick={() => cycleSym(i, name)} className={'w-9 h-8 rounded-lg font-bold ' + LEVEL_CLS[lv ?? -1]} aria-label={`${name} semana ${i + 1}`}>{lv === undefined ? '·' : lv}</button>
                    </td>
                  ); })}</tr>
              ))}
              {FEEL_TASKS.map(t => (
                <tr key={t}><td className="pr-2 py-0.5 text-slate-700">{t}</td>
                  {weeks.map((w, i) => { const v = w.checks.find(c => c.task === t)?.ok; return (
                    <td key={i} className="px-1 py-0.5 text-center">
                      <button type="button" onClick={() => cycleWeekTask(i, t)} className={'w-9 h-8 rounded-lg font-bold ' + (v === undefined ? 'ring-1 ring-slate-200 text-slate-300' : v ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}>{v === undefined ? '·' : v ? '✔' : '✘'}</button>
                    </td>
                  ); })}</tr>
              ))}
              <tr><td className="pr-2 py-0.5 text-slate-700">Con sus palabras</td>
                {weeks.map((w, i) => <td key={i} className="px-1 py-0.5"><textarea rows={2} className={inputCls} value={w.note} onChange={e => setWeek(i, { note: e.target.value })} /></td>)}</tr>
            </tbody>
          </table>
        </section>
      )}
    </ModalShell>
  );
};

/** Lo que el paciente anotó en su casa: mediciones por fecha y cuánto cumplió cada indicación. */
export const HomeLogPanel: React.FC<{ patient: Patient; onSave: (list: HomeLogEntry[]) => void; onRead: () => void }> = ({ patient, onSave, onRead }) => {
  const list = (patient.homeLog || []).filter(e => !e.deleted).sort((a, b) => `${b.date}${b.time || ''}`.localeCompare(`${a.date}${a.time || ''}`));
  const recent = list.slice(0, 14);
  const summary = adherenceSummary(list.filter(e => e.date >= (list[0]?.date ? addDays(list[0].date, -30) : '')));
  const remove = (id: string) => onSave((patient.homeLog || []).map(e => (e.id === id ? { ...e, deleted: true, editedAt: new Date().toISOString() } : e)));
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3" data-testid="panel-control-casa">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5"><Home size={16} className="text-teal-700" /> Control en casa</h3>
        <button type="button" onClick={onRead} className="ml-auto text-xs font-bold text-white bg-night-900 hover:bg-night-800 rounded-full px-3 py-1.5 flex items-center gap-1"><Camera size={14} /> Foto de la hoja del paciente</button>
      </div>
      {!list.length ? (
        <p className="text-xs text-slate-500">Todavía no hay nada anotado en casa. Imprima «Plan y control en casa» (en Imprimir o en Papeles); cuando el paciente vuelva, saque una foto de la hoja y la app la carga aquí.</p>
      ) : (<>
        {summary.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {summary.map(s => {
              const pct = s.total ? s.ok / s.total : 0;
              return <span key={s.task} className={'text-xs rounded-full px-2.5 py-1 font-semibold ' + (pct >= 0.8 ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : pct >= 0.5 ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-rose-50 text-rose-800 ring-1 ring-rose-200')}>{s.task}: {s.ok} de {s.total} días</span>;
            })}
          </div>
        )}
        <FeelWeeksTable patient={patient} />
        <div className="overflow-x-auto">
          <table className="text-sm w-full min-w-[560px]">
            <thead><tr className="text-left text-xs text-slate-500">{['Fecha', 'Hora', 'Presión', 'Pulso', 'Azúcar', 'Peso', 'Cumplió', 'Notas', ''].map((h, i) => <th key={i} className="px-1 pb-1">{h}</th>)}</tr></thead>
            <tbody>{recent.map(e => {
              const ok = e.done.filter(d => d.ok).length;
              const missed = e.done.filter(d => !d.ok).map(d => d.task);
              return (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="px-1 py-1 whitespace-nowrap">{shortDate(e.date)} <span className="text-[10px] font-bold uppercase text-teal-700 bg-teal-50 rounded px-1">en casa</span></td>
                  <td className="px-1">{e.time || ''}</td>
                  <td className="px-1">{e.values.pas ? `${e.values.pas}/${e.values.pad || '?'}` : ''}</td>
                  <td className="px-1">{e.values.pulse || ''}</td>
                  <td className="px-1">{e.values.capglu || ''}</td>
                  <td className="px-1">{e.values.weight || ''}</td>
                  <td className="px-1" title={missed.length ? `No cumplió: ${missed.join(', ')}` : ''}>{e.done.length ? <span className={missed.length ? 'text-rose-700 font-bold' : 'text-emerald-700 font-bold'}>{ok}/{e.done.length}</span> : ''}{missed.length ? <div className="text-[11px] text-rose-700">✘ {missed.join(', ')}</div> : null}</td>
                  <td className="px-1 text-xs text-slate-600">{e.note || ''}</td>
                  <td className="px-1"><button type="button" onClick={() => remove(e.id)} className="text-red-400 hover:text-red-600 p-1" aria-label="Borrar"><Trash2 size={14} /></button></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        {list.length > recent.length && <p className="text-[11px] text-slate-400">Se muestran los últimos {recent.length} de {list.length}. Las mediciones también están en Laboratorio › signos por fecha, marcadas «En casa».</p>}
      </>)}
    </section>
  );
};

/** Lo que anotó en la hoja semanal "Cómo me siento con el tratamiento": molestias por semana. */
const FeelWeeksTable: React.FC<{ patient: Patient }> = ({ patient }) => {
  const weeks = feelWeeks(patient).slice(-8);
  if (!weeks.length) return null;
  const names = Array.from(new Set(weeks.flatMap(w => w.feel!.symptoms.map(x => x.name))));
  return (
    <div className="overflow-x-auto rounded-lg ring-1 ring-slate-200 p-2" data-testid="como-se-siente">
      <div className="text-xs font-bold text-slate-700 mb-1">Cómo se sintió con el tratamiento <span className="font-normal text-slate-500">· 0 nada · 1 poco · 2 bastante · 3 mucho</span></div>
      <table className="text-xs">
        <thead><tr><th className="text-left pr-2 text-slate-500 font-semibold">Semana</th>{weeks.map(w => <th key={w.id} className="px-1 text-slate-500 font-semibold whitespace-nowrap">{shortDate(w.date)}</th>)}</tr></thead>
        <tbody>
          {([['dose', 'Dosis'], ['hunger', 'Hambre (0–10)'], ['mood', 'Ánimo (1–5)']] as const).filter(([k]) => weeks.some(w => w.feel![k])).map(([k, label]) => (
            <tr key={k}><td className="pr-2 text-slate-700">{label}</td>{weeks.map(w => <td key={w.id} className="px-1 text-center">{w.feel![k] || ''}</td>)}</tr>
          ))}
          {weeks.some(w => w.values.weight) && <tr><td className="pr-2 text-slate-700">Peso</td>{weeks.map(w => <td key={w.id} className="px-1 text-center">{w.values.weight || ''}</td>)}</tr>}
          {names.map(n => (
            <tr key={n}><td className="pr-2 text-slate-700">{n}</td>{weeks.map(w => { const lv = w.feel!.symptoms.find(x => x.name === n)?.level; return <td key={w.id} className="px-0.5 py-0.5 text-center"><span className={'inline-block w-6 rounded font-bold ' + (lv === undefined ? 'text-slate-300' : LEVEL_CLS[lv])}>{lv ?? '·'}</span></td>; })}</tr>
          ))}
          {weeks.some(w => w.note) && <tr><td className="pr-2 text-slate-700 align-top">Con sus palabras</td>{weeks.map(w => <td key={w.id} className="px-1 align-top text-slate-600 max-w-[140px]">{w.note || ''}</td>)}</tr>}
        </tbody>
      </table>
    </div>
  );
};

function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
