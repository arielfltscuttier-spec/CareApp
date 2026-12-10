import React, { useMemo, useState } from 'react';
import { ClipboardList, Plus, Pencil, Trash2, ChevronDown, ChevronUp, Lightbulb, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { Level } from '../data/labs';
import { shortDate } from '../data/labs';
import { num } from '../data/baseline';
import {
  PROGRAMS, PROGRAM_BY_KEY, activePrograms, checkStatuses, contextFor, followupsOf,
} from '../data/programs';
import type { Computed, FieldDef, FollowUp, ProgramDef, Values } from '../data/programs';
import { ModalShell } from './HospitalShared';
import { MetabolicPanel } from './MetabolicPanel';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const uid = () => `fu${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const CHIP: Record<Level, string> = {
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  near: 'bg-amber-50 border-amber-200 text-amber-900',
  far: 'bg-rose-50 border-rose-300 text-rose-900',
  none: 'bg-slate-50 border-slate-200 text-slate-800',
};
const STATE: Record<string, [string, string]> = {
  ok: ['bg-emerald-50 border-emerald-200 text-emerald-900', 'al día'],
  soon: ['bg-amber-50 border-amber-200 text-amber-900', 'vence pronto'],
  late: ['bg-rose-50 border-rose-300 text-rose-900', 'vencido'],
  never: ['bg-slate-50 border-slate-200 text-slate-500', 'sin dato'],
};

const fieldLevel = (f: FieldDef, raw: unknown): Level => {
  if (f.type !== 'number') return 'none';
  const v = num(raw);
  if (v === null || (f.low === undefined && f.high === undefined)) return 'none';
  if (f.low !== undefined && v < f.low) return 'far';
  if (f.high !== undefined && v > f.high) return 'far';
  return 'ok';
};
const show = (f: FieldDef, raw: unknown): string => {
  if (raw === undefined || raw === '' || (Array.isArray(raw) && !raw.length)) return '';
  if (Array.isArray(raw)) return raw.map(x => x.split(' (')[0]).join(', ');
  if (f.type === 'date') return shortDate(String(raw));
  if (f.type === 'choice') return String(raw).split(' ·')[0];
  return String(raw) + (f.type === 'number' && f.unit && !/[–,]/.test(f.unit) ? ` ${f.unit}` : '');
};

interface Props {
  patient: Patient;
  onSave: (list: FollowUp[]) => void;
  onSavePrograms: (v: { on?: string[]; off?: string[] }) => void;
  notify: Notify;
}

/** Seguimiento por enfermedad: aparece solo con el diagnóstico (o si el médico lo agrega). */
export const ProgramsPanel: React.FC<Props> = ({ patient, onSave, onSavePrograms, notify }) => {
  const active = useMemo(() => activePrograms(patient), [patient]);
  const [edit, setEdit] = useState<FollowUp | null>(null);
  const list = patient.followups || [];
  const others = PROGRAMS.filter(d => !active.some(a => a.def.key === d.key));

  const startNew = (def: ProgramDef) => {
    const prev = followupsOf(patient, def.key).at(-1);
    const values: Values = {};
    if (prev) for (const f of def.fields) if (f.type !== 'number' || f.carry) values[f.key] = prev.values[f.key];
    setEdit({ id: uid(), program: def.key, date: isoToday(), values, createdAt: new Date().toISOString(), editedAt: new Date().toISOString() });
  };
  const save = (fu: FollowUp) => {
    if (!fu.date) return notify('Ponga la fecha del control.', 'error');
    const def = PROGRAM_BY_KEY[fu.program];
    const bad = def.fields.filter(f => f.type === 'number' && fu.values[f.key] && num(fu.values[f.key]) === null).map(f => f.label);
    if (bad.length) return notify(`Revise estos valores (deben ser números): ${bad.join(', ')}.`, 'error');
    const item = { ...fu, editedAt: new Date().toISOString() };
    onSave(list.some(x => x.id === fu.id) ? list.map(x => (x.id === fu.id ? item : x)) : [...list, item]);
    setEdit(null);
    notify(`Control de ${def.title.toLowerCase()} guardado.`, 'success');
  };
  const remove = (fu: FollowUp) => {
    if (!window.confirm(`¿Eliminar el control del ${shortDate(fu.date)}?`)) return;
    onSave(list.map(x => (x.id === fu.id ? { ...x, deleted: true, editedAt: new Date().toISOString() } : x)));
    setEdit(null);
  };
  const add = (key: string) => {
    const on = [...new Set([...(patient.programs?.on || []), key])];
    onSavePrograms({ on, off: (patient.programs?.off || []).filter(k => k !== key) });
  };
  const hide = (def: ProgramDef) => {
    if (!window.confirm(`¿Quitar "${def.title}" de la ficha de este paciente? Los controles cargados no se borran.`)) return;
    onSavePrograms({ on: (patient.programs?.on || []).filter(k => k !== def.key), off: [...new Set([...(patient.programs?.off || []), def.key])] });
  };

  return (
    <div className="space-y-3" data-testid="seguimientos">
      {active.map(({ def, byDx }) => <ProgramCard key={def.key} def={def} byDx={byDx} patient={patient} onNew={() => startNew(def)} onEdit={fu => setEdit({ ...fu, values: { ...fu.values } })} onHide={() => hide(def)} />)}
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <ClipboardList size={14} className="text-slate-400" />
          <span>Agregar seguimiento:</span>
          <select className="border border-slate-300 rounded-lg px-2 py-1 bg-white text-slate-700" value="" onChange={e => e.target.value && add(e.target.value)} aria-label="Agregar seguimiento">
            <option value="">elegir…</option>
            {others.map(d => <option key={d.key} value={d.key}>{d.title}</option>)}
          </select>
          <span className="text-[11px]">(aparecen solos cuando el paciente tiene el diagnóstico)</span>
        </div>
      )}
      {edit && <FollowUpForm value={edit} patient={patient} isNew={!list.some(x => x.id === edit.id)} onChange={setEdit} onSave={save} onDelete={remove} onClose={() => setEdit(null)} />}
    </div>
  );
};

const ProgramCard: React.FC<{ def: ProgramDef; byDx: boolean; patient: Patient; onNew: () => void; onEdit: (f: FollowUp) => void; onHide: () => void }> = ({ def, byDx, patient, onNew, onEdit, onHide }) => {
  const [open, setOpen] = useState(false);
  const [hist, setHist] = useState(false);
  const fus = followupsOf(patient, def.key);
  const last = fus.at(-1);
  const today = isoToday();
  // Con lo más reciente (signos y laboratorio de hoy), aunque el último control sea anterior
  const ctx = contextFor(patient, today);
  const comp: Computed[] = def.compute ? def.compute(last?.values || {}, ctx) : [];
  const compMap = Object.fromEntries(comp.map(c => [c.key, c]));
  const checks = checkStatuses(patient, def, today, compMap);
  const tips = def.advice ? def.advice(last?.values || {}, ctx, compMap) : [];
  const summary = last ? def.fields.filter(f => f.summary && show(f, last.values[f.key])) : [];
  const late = checks.filter(c => c.state === 'late' || c.state === 'never').length;
  const histFields = def.fields.filter(f => f.type !== 'text' && fus.some(x => show(f, x.values[f.key])));

  return (
    <section className={`bg-white rounded-xl border-2 ${def.color.split(' ')[0]} p-4 space-y-3`} data-testid={`prog-${def.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen(!open)} className={`font-bold flex flex-wrap items-center gap-2 text-left ${def.color.split(' ')[1]}`}>
          <ClipboardList size={18} /> {def.title}
          <span className="text-[11px] font-normal text-slate-500">{def.guide} · {byDx ? 'por diagnóstico' : 'agregado a mano'}{last ? ` · último control ${shortDate(last.date)}` : ' · sin controles'}</span>
          {late > 0 && !open && <span className="text-[10px] rounded bg-rose-600 text-white px-1.5 py-0.5">{late} pendiente{late > 1 ? 's' : ''}</span>}
          {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
        </button>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onNew} className="bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"><Plus size={14} /> Nuevo control</button>
          <button type="button" onClick={onHide} className="p-1.5 text-slate-400 hover:text-slate-700" title="Quitar este seguimiento" aria-label={`Quitar ${def.title}`}><X size={15} /></button>
        </div>
      </div>
      {!open && comp.length > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="flex flex-wrap gap-1.5 text-left" aria-label={`Ver ${def.title}`}>
          {comp.map(c => <span key={c.key} className={`text-[11px] rounded-md border px-2 py-0.5 ${CHIP[c.level || 'none']}`}>{c.label}: <b>{c.value}</b></span>)}
          {tips.length > 0 && <span className="text-[11px] rounded-md border px-2 py-0.5 bg-amber-50 border-amber-200 text-amber-900"><Lightbulb size={11} className="inline -mt-0.5" /> {tips.length} sugerencia{tips.length > 1 ? 's' : ''}</span>}
        </button>
      )}
      {open && (
        <>
          {(comp.length > 0 || summary.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {comp.map(c => (
                <span key={c.key} className={`text-xs rounded-lg border px-2.5 py-1 ${CHIP[c.level || 'none']}`} title={c.note}>
                  {c.label}: <b>{c.value}</b>{c.note && <span className="block text-[10px] opacity-80">{c.note}</span>}
                </span>
              ))}
              {summary.map(f => (
                <span key={f.key} className={`text-xs rounded-lg border px-2.5 py-1 ${CHIP[fieldLevel(f, last!.values[f.key])]}`}>{f.label}: <b>{show(f, last!.values[f.key])}</b></span>
              ))}
            </div>
          )}
          {!last && <p className="text-xs text-slate-500">Todavía no hay controles. Con "Nuevo control" carga el primero; los siguientes copian lo que no cambia (tipo, tratamiento, dosis).</p>}
          {def.key === 'obes' && <MetabolicPanel patient={patient} />}
          {tips.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900 space-y-0.5">
              <b className="flex items-center gap-1"><Lightbulb size={13} /> Según la guía (orientativo, decide usted):</b>
              {tips.map(t => <div key={t}>• {t}</div>)}
            </div>
          )}
          {checks.length > 0 && (
            <div>
              <div className="text-[11px] font-bold text-slate-600 mb-1">Controles periódicos</div>
              <div className="flex flex-wrap gap-1.5">
                {checks.map(c => (
                  <span key={c.label} className={`text-[11px] rounded-lg border px-2 py-1 ${STATE[c.state][0]}`} title={`Cada ${c.months} ${c.months === 1 ? 'mes' : 'meses'}`}>
                    <b>{c.label}</b> · {c.last ? shortDate(c.last) : 'nunca'} · {c.state === 'never' ? STATE.never[1] : c.state === 'ok' ? `hasta ${shortDate(c.due!)}` : STATE[c.state][1]}
                  </span>
                ))}
              </div>
            </div>
          )}
          {fus.length > 0 && (
            <div>
              <button type="button" onClick={() => setHist(!hist)} className="text-xs font-bold text-teal-700 hover:underline">{hist ? 'Ocultar controles' : `Ver controles (${fus.length})`}</button>
              {hist && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg mt-2">
                  <table className="text-xs border-collapse min-w-full">
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="sticky left-0 z-10 bg-slate-50 text-left px-2 py-1.5 border-b border-r border-slate-200 w-32 sm:w-auto">Dato</th>
                        {fus.map(x => (
                          <th key={x.id} className="px-2 py-1 border-b border-l border-slate-200 text-center whitespace-nowrap font-semibold">
                            {shortDate(x.date)} <button type="button" onClick={() => onEdit(x)} className="text-teal-700 align-middle" aria-label={`Editar control del ${shortDate(x.date)}`}><Pencil size={11} /></button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {histFields.map(f => (
                        <tr key={f.key}>
                          <td className="sticky left-0 z-10 bg-white px-2 py-1 border-r border-t border-slate-100 max-w-32 sm:max-w-none leading-tight">{f.label}</td>
                          {fus.map(x => <td key={x.id} className={`px-2 py-1 border-t border-l border-slate-100 text-center ${f.type === 'multi' ? 'min-w-40' : 'whitespace-nowrap'} ${fieldLevel(f, x.values[f.key]) !== 'none' ? CHIP[fieldLevel(f, x.values[f.key])] : ''}`}>{show(f, x.values[f.key])}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};

const FollowUpForm: React.FC<{
  value: FollowUp; patient: Patient; isNew: boolean;
  onChange: (f: FollowUp) => void; onSave: (f: FollowUp) => void; onDelete: (f: FollowUp) => void; onClose: () => void;
}> = ({ value: fu, patient, isNew, onChange, onSave, onDelete, onClose }) => {
  const def = PROGRAM_BY_KEY[fu.program];
  const set = (k: string, v: string | string[] | undefined) => {
    const vals = { ...fu.values, [k]: v };
    // Síndrome metabólico: si cambia el remedio, la dosis se vuelve a elegir y la fecha de inicio es la del control
    if (fu.program === 'obes' && k === 'med1' && v !== fu.values.med1) Object.assign(vals, { dose1: undefined, medStart: v ? fu.date : undefined });
    if (fu.program === 'obes' && k === 'med2' && v !== fu.values.med2) vals.dose2 = undefined;
    onChange({ ...fu, values: vals });
  };
  const sections = [...new Set(def.fields.map(f => f.section || ''))];
  const comp = def.compute ? def.compute(fu.values, contextFor(patient, fu.date)) : [];
  return (
    <ModalShell title={`${def.title} · ${isNew ? 'nuevo control' : `control del ${shortDate(fu.date)}`}`} onClose={onClose} wide
      footer={<>
        {!isNew && <button type="button" onClick={() => onDelete(fu)} className="mr-auto px-3 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-bold flex items-center gap-1 hover:bg-red-50"><Trash2 size={15} /> Eliminar</button>}
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold hover:bg-slate-50">Cancelar</button>
        <button type="button" onClick={() => onSave(fu)} className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Guardar</button>
      </>}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-44"><span className="block text-xs font-bold text-slate-600 mb-1">Fecha del control *</span>
          <input type="date" className={inputCls} value={fu.date} max={isoToday()} onChange={e => onChange({ ...fu, date: e.target.value })} aria-label="Fecha del control" /></label>
        <span className="text-[11px] text-slate-500 pb-2">Basado en {def.guide}. Cargue solo lo que tenga.</span>
      </div>
      {sections.map(sec => {
        const fields = def.fields.filter(f => (f.section || '') === sec && (!f.showIf || f.showIf(fu.values)));
        if (!fields.length) return null;
        return (
          <div key={sec} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
            {sec && <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">{sec}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              {fields.map(f => <FieldInput key={f.key} f={f} value={fu.values[f.key]} all={fu.values} onChange={v => set(f.key, v)} />)}
            </div>
          </div>
        );
      })}
      {comp.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Cálculos">
          {comp.map(c => <span key={c.key} className={`text-xs rounded-lg border px-2.5 py-1 ${CHIP[c.level || 'none']}`}>{c.label}: <b>{c.value}</b>{c.note && <> · {c.note}</>}</span>)}
        </div>
      )}
    </ModalShell>
  );
};

export const FieldInput: React.FC<{ f: FieldDef; value: string | string[] | undefined; all?: Values; onChange: (v: string | string[] | undefined) => void }> = ({ f, value, all = {}, onChange }) => {
  const label = <span className="block text-xs font-bold text-slate-600 mb-1">{f.label}{f.type === 'number' && f.unit && <span className="font-normal text-slate-400"> ({f.unit})</span>}{f.hint && <span className="block font-normal text-[10px] text-slate-400">{f.hint}</span>}</span>;
  const btn = (on: boolean) => 'px-2.5 py-1 rounded-lg border text-xs font-semibold ' + (on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50');
  if (f.type === 'number') return <label className="block">{label}<input inputMode="decimal" aria-label={f.label} className={inputCls} value={(value as string) || ''} onChange={e => onChange(e.target.value)} /></label>;
  if (f.type === 'date') return <label className="block">{label}<input type="date" aria-label={f.label} className={inputCls} value={(value as string) || ''} onChange={e => onChange(e.target.value)} /></label>;
  if (f.type === 'combo') {
    const opts = f.optionsFrom(all);
    return (
      <div className="sm:col-span-2">{label}
        {opts.length > 0 && <div className="flex flex-wrap gap-1 mb-1" role="group" aria-label={`${f.label} sugeridas`}>{opts.map(o => <button key={o} type="button" aria-pressed={value === o} className={btn(value === o)} onClick={() => onChange(value === o ? undefined : o)}>{o}</button>)}</div>}
        <input aria-label={f.label} className={inputCls} placeholder={opts.length ? 'o escriba otra' : ''} value={(value as string) || ''} onChange={e => onChange(e.target.value)} />
      </div>
    );
  }
  if (f.type === 'text') return <label className="block sm:col-span-2">{label}<input aria-label={f.label} className={inputCls} value={(value as string) || ''} onChange={e => onChange(e.target.value)} /></label>;
  if (f.type === 'yesno') return (
    <div>{label}<div className="flex gap-1" role="group" aria-label={f.label}>{['Sí', 'No'].map(o => <button key={o} type="button" aria-pressed={value === o} className={btn(value === o)} onClick={() => onChange(value === o ? undefined : o)}>{o}</button>)}</div></div>
  );
  if (f.type === 'choice') return (
    <div className="sm:col-span-2">{label}<div className="flex flex-wrap gap-1" role="group" aria-label={f.label}>{f.options.map(o => <button key={o} type="button" aria-pressed={value === o} className={btn(value === o)} onClick={() => onChange(value === o ? undefined : o)}>{o}</button>)}</div></div>
  );
  const cur = Array.isArray(value) ? value : [];
  return (
    <div className="sm:col-span-2">{label}<div className="flex flex-wrap gap-1" role="group" aria-label={f.label}>{f.options.map(o => <button key={o} type="button" aria-pressed={cur.includes(o)} className={btn(cur.includes(o))} onClick={() => onChange(cur.includes(o) ? cur.filter(x => x !== o) : [...cur, o])}>{o}</button>)}</div></div>
  );
};
