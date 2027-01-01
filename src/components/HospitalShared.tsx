import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X, ArrowUp, ArrowDown, Search, UserPlus } from 'lucide-react';
import type { Patient, Medication, StudyRequest, StructuredAntecedent } from '../types/clinical';
import { agoLabel, dxKey, isStandingAntecedent } from '../utils/episodes';
import { STATUS_LABEL, antStatus } from '../data/problemStatus';
import type { ProblemStatus } from '../data/problemStatus';
import { withStatus } from '../utils/problems';
import { PendingList } from './ProblemsPanel';
import { calculateAgeFromBirthDate, patientAgeLabel } from '../types/clinical';
import type { EvolutionSystems } from '../types/hospital';
import { EVOLUTION_SYSTEM_KEYS, NORMAL_EXAM } from '../types/hospital';
import { usePyDrugs } from '../data/drugsPy';
import { PRESENTATIONS, STUDY_TYPES, BASE_CIE10 } from '../data/catalogs';
import { searchCie10, useCie10Full } from '../data/cie10Full';
import { DictateButton } from './DictateButton';

export const inputCls = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white';
export const labelCls = 'block text-xs font-bold text-slate-600 mb-1';
export const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Título de un cuadro de texto con el micrófono para dictar al lado. */
export const DictLabel: React.FC<{ label: string; value: string; onChange: (v: string) => void; extra?: React.ReactNode }> = ({ label, value, onChange, extra }) => (
  <div className="flex items-end justify-between gap-2 mb-1">
    <label className={labelCls + ' mb-0'}>{label}</label>
    <span className="flex items-center gap-1 shrink-0">{extra}<DictateButton value={value} onChange={onChange} label={label} /></span>
  </div>
);

/** Cuadro de texto grande con micrófono para dictar. */
export const DictArea: React.FC<{ label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; extra?: React.ReactNode; below?: React.ReactNode }> = ({ label, value, onChange, rows = 3, placeholder, extra, below }) => (
  <div>
    <DictLabel label={label} value={value || ''} onChange={onChange} extra={extra} />
    <textarea rows={rows} className={inputCls} placeholder={placeholder} value={value || ''} onChange={e => onChange(e.target.value)} />
    {below}
  </div>
);

let idCounter = 0;
/** Identificador único numérico (evita choques si se crean varios en el mismo milisegundo). */
export const newId = (): number => Date.now() * 1000 + (idCounter++ % 1000);

export const Section: React.FC<{ title: string; right?: React.ReactNode; children: React.ReactNode }> = ({ title, right, children }) => (
  <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
      {right}
    </div>
    {children}
  </section>
);

export const ModalShell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, footer, wide }) => (
  <div data-ventana className="fixed inset-0 z-[55] bg-slate-950/60 flex items-start justify-center p-2 md:p-6 overflow-auto">
    <div className={`bg-slate-50 rounded-2xl shadow-2xl w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} my-2`}>
      <div className="flex items-center justify-between p-4 border-b bg-white rounded-t-2xl sticky top-0 z-10">
        <h3 className="font-bold text-slate-900">{title}</h3>
        <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900"><X size={20} /></button>
      </div>
      <div className="p-4 space-y-4">{children}</div>
      {footer ? <div className="p-4 flex flex-wrap justify-end gap-2 border-t bg-white rounded-b-2xl sticky bottom-0">{footer}</div> : null}
    </div>
  </div>
);

/** Lista ordenada de textos (diagnósticos): agregar, quitar, subir, bajar. */
export const DxListEditor: React.FC<{ value: string[]; onChange: (v: string[]) => void; placeholder?: string; hint?: string; resolvable?: boolean }> = ({ value, onChange, placeholder, hint, resolvable }) => {
  const [text, setText] = useState('');
  // Buscador CIE-10 igual que en el consultorio: escribe nombre o código y elige de la lista.
  const learned = useMemo(() => {
    try { const l = JSON.parse(localStorage.getItem('medigestion_learned_dx') || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
  }, []);
  const all = useMemo(() => [...BASE_CIE10, ...learned], [learned]);
  const full = useCie10Full();
  const results = useMemo(() => searchCie10(text, all, full, 8), [text, all, full]);
  const push = (t: string) => {
    if (!t.trim()) return;
    if (!value.some(v => norm(v) === norm(t))) onChange([...value, t.trim()]);
    setText('');
  };
  const add = () => push(text);
  const pick = (r: { code: string; name: string }) => push(r.code ? `${r.code} - ${r.name}` : r.name);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const c = [...value];
    [c[i], c[j]] = [c[j], c[i]];
    onChange(c);
  };
  return (
    <div className="space-y-2">
      {value.map((d, i) => (
        <div key={i} className="flex gap-1.5 items-center">
          <span className="text-xs font-bold text-slate-500 w-5">{i + 1}.</span>
          <input className={inputCls} value={d} onChange={e => onChange(value.map((x, k) => (k === i ? e.target.value : x)))} />
          {resolvable ? (
            <button
              type="button"
              title="Marcar como resuelto y bajarlo al final de la lista"
              onClick={() => {
                const t = /\((resuelto|resuelta)\)\s*$/i.test(d) ? d : `${d.trim()} (resuelto)`;
                const c = value.filter((_, k) => k !== i);
                onChange([...c, t]);
              }}
              className="px-2 py-1 text-[11px] font-bold rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
            >Resuelto</button>
          ) : null}
          <button type="button" onClick={() => move(i, -1)} className="p-1.5 text-slate-500 hover:text-slate-900" title="Más grave (subir)"><ArrowUp size={14} /></button>
          <button type="button" onClick={() => move(i, 1)} className="p-1.5 text-slate-500 hover:text-slate-900" title="Menos grave (bajar)"><ArrowDown size={14} /></button>
          <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} className="p-1.5 text-red-500 hover:text-red-700"><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="relative">
        <div className="flex gap-2">
          <input
            className={inputCls}
            value={text}
            placeholder={placeholder || 'Buscar diagnóstico o código CIE-10… (Enter agrega)'}
            aria-label="Buscar diagnóstico o código CIE-10"
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) pick(results[0]); else add(); } if (e.key === 'Escape') setText(''); }}
          />
          <button type="button" onClick={add} disabled={!text.trim()} className="px-3 rounded-lg bg-slate-800 text-white text-xs font-bold whitespace-nowrap flex items-center gap-1 disabled:opacity-40" title="Agregar lo escrito tal cual, sin código"><Plus size={14} /> Texto libre</button>
        </div>
        {results.length > 0 && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-auto" data-testid="cie10-resultados">
            {results.map(r => (
              <button type="button" key={r.code + r.name} onClick={() => pick(r)} className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 border-b border-slate-100 last:border-0">
                <span className="font-mono font-bold text-teal-700 mr-2">{r.code}</span>{r.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
};

/**
 * Cuadro de texto con sugerencias de la CIE-10 (como en el consultorio).
 * Admite varios diagnósticos separados por "; ": busca sobre el último y, al elegir, lo reemplaza por "código - nombre".
 */
export const CieTextInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; className?: string; ariaLabel?: string }> = ({ value, onChange, placeholder, className, ariaLabel }) => {
  const [open, setOpen] = useState(false);
  const learned = useMemo(() => {
    try { const l = JSON.parse(localStorage.getItem('medigestion_learned_dx') || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
  }, []);
  const all = useMemo(() => [...BASE_CIE10, ...learned], [learned]);
  const full = useCie10Full();
  const cut = value.lastIndexOf(';');
  const head = cut >= 0 ? value.slice(0, cut + 1) + ' ' : '';
  const last = (cut >= 0 ? value.slice(cut + 1) : value).trim();
  const looksPicked = /^[A-Z]\d{2}(?:\.\d{1,2})?\s*-\s/.test(last);
  const results = useMemo(() => (open && !looksPicked ? searchCie10(last, all, full, 8) : []), [open, looksPicked, last, all, full]);
  const pick = (r: { code: string; name: string }) => { onChange(`${head}${r.code ? `${r.code} - ` : ''}${r.name}`); setOpen(false); };
  return (
    <div className={'relative ' + (className || '')}>
      <input
        className={inputCls}
        value={value}
        placeholder={placeholder || 'Buscar diagnóstico o código CIE-10…'}
        aria-label={ariaLabel || 'Buscar diagnóstico o código CIE-10'}
        onChange={e => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 200)}
        onKeyDown={e => { if (e.key === 'Enter' && results[0]) { e.preventDefault(); pick(results[0]); } if (e.key === 'Escape') setOpen(false); }}
      />
      {results.length > 0 && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-auto" data-testid="cie10-resultados">
          {results.map(r => (
            <button type="button" key={r.code + r.name} onMouseDown={e => e.preventDefault()} onClick={() => pick(r)} className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 border-b border-slate-100 last:border-0">
              <span className="font-mono font-bold text-teal-700 mr-2">{r.code}</span>{r.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/** Búsqueda de paciente por C.I. o nombre, con alta rápida si no existe. */
export const PatientPicker: React.FC<{
  patients: Patient[];
  onPick: (p: Patient) => void;
  onCreate: (p: Patient) => void;
  label?: string;
}> = ({ patients, onPick, onCreate, label }) => {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const results = useMemo(() => {
    const s = norm(q.trim());
    if (s.length < 2) return [];
    return patients.filter(p => p.id.toLowerCase().includes(s) || norm(p.fullName).includes(s)).slice(0, 8);
  }, [q, patients]);
  return (
    <div className="space-y-2">
      <label className={labelCls}>{label || 'Paciente (busque por C.I. o nombre)'}</label>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={inputCls + ' pl-9'} value={q} onChange={e => setQ(e.target.value)} placeholder="Ej.: 4405396 o Pereira" autoFocus />
      </div>
      {results.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y">
          {results.map(p => (
            <button type="button" key={p.id} onClick={() => onPick(p)} className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50">
              <b>{p.fullName}</b> <span className="text-slate-500">— C.I. {p.id}{patientAgeLabel(p) ? ` · ${patientAgeLabel(p)} años` : ''}</span>
            </button>
          ))}
        </div>
      )}
      {q.trim().length >= 2 && results.length === 0 && (
        <p className="text-xs text-slate-500">No hay pacientes con ese dato.</p>
      )}
      <button type="button" onClick={() => setCreating(true)} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><UserPlus size={14} /> Registrar paciente nuevo</button>
      {creating && <QuickPatientModal existingIds={patients.map(p => p.id)} initialId={/^\d+$/.test(q.trim()) ? q.trim() : ''} onClose={() => setCreating(false)} onCreate={p => { setCreating(false); onCreate(p); }} />}
    </div>
  );
};

export const QuickPatientModal: React.FC<{ existingIds: string[]; initialId?: string; onClose: () => void; onCreate: (p: Patient) => void }> = ({ existingIds, initialId, onClose, onCreate }) => {
  const [f, setF] = useState({ id: initialId || '', fullName: '', gender: 'M' as 'M' | 'F' | 'O', birthDate: '', age: '', phone: '' });
  const [err, setErr] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = f.id.trim();
    if (!id) return setErr('Ingrese la C.I.');
    if (!f.fullName.trim()) return setErr('Ingrese el nombre completo.');
    if (existingIds.includes(id)) return setErr('Ya existe un paciente con esa C.I.');
    onCreate({
      id, fullName: f.fullName.trim(), gender: f.gender, birthDate: f.birthDate || undefined,
      age: f.birthDate ? calculateAgeFromBirthDate(f.birthDate) : f.age.trim(),
      phone: f.phone.trim(), origin: '', allergies: '', antecedents: '', structuredAntecedents: [], history: [],
      createdAt: new Date().toISOString(),
    });
  };
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-3">
        <div className="flex justify-between items-center"><h3 className="font-bold">Registrar paciente</h3><button type="button" onClick={onClose}><X size={18} /></button></div>
        <div><label className={labelCls}>C.I. *</label><input className={inputCls} value={f.id} onChange={e => setF({ ...f, id: e.target.value })} autoFocus /></div>
        <div><label className={labelCls}>Nombre completo *</label><input className={inputCls} value={f.fullName} onChange={e => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="grid grid-cols-3 gap-2">
          <div><label className={labelCls}>Sexo</label><select className={inputCls} value={f.gender} onChange={e => setF({ ...f, gender: e.target.value as any })}><option value="M">Masculino</option><option value="F">Femenino</option><option value="O">Otro</option></select></div>
          <div><label className={labelCls}>Nacimiento</label><input type="date" className={inputCls} value={f.birthDate} onChange={e => setF({ ...f, birthDate: e.target.value })} /></div>
          <div><label className={labelCls}>Edad</label><input className={inputCls} disabled={!!f.birthDate} value={f.birthDate ? String(calculateAgeFromBirthDate(f.birthDate)) : f.age} onChange={e => setF({ ...f, age: e.target.value })} /></div>
        </div>
        <div><label className={labelCls}>Teléfono</label><input className={inputCls} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div>
        {err && <p className="text-sm text-red-600 font-semibold">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button><button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold">Registrar</button></div>
      </form>
    </div>
  );
};

const emptyMed = (): Medication => ({ drug: '', conc: '', presentation: 'Comp', qty: '', dose: '', freq: '', duration: '' });

export const MedsEditor: React.FC<{ meds: Medication[]; onChange: (m: Medication[]) => void }> = ({ meds, onChange }) => {
  const pyDrugNames = usePyDrugs().names;
  const upd = (i: number, patch: Partial<Medication>) => onChange(meds.map((m, k) => (k === i ? { ...m, ...patch } : m)));
  return (
    <div className="space-y-2">
      <datalist id="hosp-drugs">{pyDrugNames.map(d => <option key={d} value={d} />)}</datalist>
      <datalist id="hosp-pres">{PRESENTATIONS.map(d => <option key={d} value={d} />)}</datalist>
      {meds.map((m, i) => (
        <div key={i} className="border border-slate-200 rounded-lg p-2.5 bg-white grid grid-cols-2 sm:grid-cols-6 gap-2">
          <div className="col-span-2"><label className={labelCls}>Medicamento</label><input list="hosp-drugs" className={inputCls} value={m.drug} onChange={e => upd(i, { drug: e.target.value })} /></div>
          <div><label className={labelCls}>Concentración</label><input className={inputCls} value={m.conc} onChange={e => upd(i, { conc: e.target.value })} /></div>
          <div><label className={labelCls}>Presentación</label><input list="hosp-pres" className={inputCls} value={m.presentation} onChange={e => upd(i, { presentation: e.target.value })} /></div>
          <div><label className={labelCls}>Cantidad</label><input className={inputCls} value={String(m.qty)} onChange={e => upd(i, { qty: e.target.value })} /></div>
          <div><label className={labelCls}>Dosis</label><input className={inputCls} value={m.dose} onChange={e => upd(i, { dose: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Frecuencia</label><input className={inputCls} value={m.freq} onChange={e => upd(i, { freq: e.target.value })} /></div>
          <div className="sm:col-span-3"><label className={labelCls}>Duración</label><input className={inputCls} value={m.duration} onChange={e => upd(i, { duration: e.target.value })} /></div>
          <div className="flex items-end justify-end"><button type="button" onClick={() => onChange(meds.filter((_, k) => k !== i))} className="p-2 text-red-500 hover:text-red-700"><Trash2 size={16} /></button></div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...meds, emptyMed()])} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Plus size={14} /> Agregar medicamento</button>
    </div>
  );
};

const QUICK_LABS = ['Hemograma', 'Glucemia', 'Urea', 'Creatinina', 'Ionograma', 'TGO/TGP', 'Bilirrubinas', 'Orina simple', 'PCR', 'Perfil lipídico', 'Coagulograma', 'Hemocultivos', 'Gasometría', 'Troponina', 'HbA1c', 'TSH'];

export const StudiesEditor: React.FC<{ items: StudyRequest[]; onChange: (s: StudyRequest[]) => void }> = ({ items, onChange }) => {
  const upd = (i: number, patch: Partial<StudyRequest>) => onChange(items.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const addLab = (name: string) => {
    const idx = items.findIndex(s => s.type === 'Laboratorio Clínico');
    if (idx >= 0) {
      const cur = items[idx].content.trim();
      if (norm(cur).includes(norm(name))) return;
      upd(idx, { content: cur ? `${cur}, ${name}` : name });
    } else {
      onChange([...items, { id: newId(), type: 'Laboratorio Clínico', content: name }]);
    }
  };
  return (
    <div className="space-y-2">
      <div>
        <div className="text-[11px] font-bold text-slate-500 mb-1">Laboratorio (toque para agregar):</div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_LABS.map(l => (
            <button type="button" key={l} onClick={() => addLab(l)} className="px-2 py-1 rounded-full border border-slate-300 bg-white text-[11px] font-semibold hover:bg-indigo-50">+ {l}</button>
          ))}
        </div>
      </div>
      {items.map((s, i) => (
        <div key={s.id} className="grid grid-cols-12 gap-2">
          <select className={inputCls + ' col-span-12 sm:col-span-3'} value={s.type} onChange={e => upd(i, { type: e.target.value })}>
            {STUDY_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <textarea rows={2} className={inputCls + ' col-span-11 sm:col-span-8'} value={s.content} onChange={e => upd(i, { content: e.target.value })} placeholder="Detalle del estudio" />
          <button type="button" onClick={() => onChange(items.filter((_, k) => k !== i))} className="col-span-1 text-red-500"><Trash2 size={16} /></button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, { id: newId(), type: STUDY_TYPES[0], content: '' }])} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Plus size={14} /> Agregar estudio (imágenes, otros)</button>
    </div>
  );
};

/** Examen físico por aparatos y sistemas: un cuadro por sistema con botón "Normal" y "Prellenar todo normal". */
export const SystemsExamEditor: React.FC<{ value: EvolutionSystems; onChange: (v: EvolutionSystems) => void }> = ({ value, onChange }) => {
  const fillAll = () => {
    const filled = { ...value };
    EVOLUTION_SYSTEM_KEYS.forEach(([k]) => { if (!(value[k] || '').trim()) filled[k] = NORMAL_EXAM[k]; });
    onChange(filled);
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-500">Prellene lo normal y modifique solo lo que esté alterado.</span>
        <button type="button" onClick={fillAll} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white">Prellenar todo normal (solo los vacíos)</button>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {EVOLUTION_SYSTEM_KEYS.map(([k, l]) => (
          <div key={k} className="border border-slate-200 rounded-lg p-2 bg-slate-50/60">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700">{l}</label>
              <span className="flex items-center gap-2">
                <button type="button" onClick={() => onChange({ ...value, [k]: NORMAL_EXAM[k] })} className="text-[11px] font-bold text-emerald-700 hover:underline">Normal</button>
                <button type="button" onClick={() => onChange({ ...value, [k]: '' })} className="text-[11px] font-bold text-slate-400 hover:underline">Limpiar</button>
                <DictateButton value={value[k] || ''} onChange={v => onChange({ ...value, [k]: v })} label={l} />
              </span>
            </div>
            <textarea rows={3} className={inputCls} value={value[k] || ''} onChange={e => onChange({ ...value, [k]: e.target.value })} />
          </div>
        ))}
      </div>
    </div>
  );
};


/** Antecedentes del paciente (la misma lista de la ficha, la consulta, la internación y el pre-quirúrgico). */
export const AntecedentsEditor: React.FC<{
  value: StructuredAntecedent[];
  onChange: (v: StructuredAntecedent[]) => void;
  learned?: { code: string; name: string }[];
  onLearn?: (d: { code: string; name: string }) => void;
  /** full: todo junto (pre-quirúrgico). chips: solo los diagnósticos como botones + agregar. details: tiempo, tratamiento y cumplimiento. */
  view?: 'full' | 'chips' | 'details';
}> = ({ value, onChange, learned, onLearn, view = 'full' }) => {
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const [picked, setPicked] = useState(false);
  const [time, setTime] = useState('');
  const [trat, setTrat] = useState('');
  const [adh, setAdh] = useState<'' | 'Regular' | 'Irregular'>('');
  const all = useMemo(() => [...BASE_CIE10, ...(learned || [])], [learned]);
  const full = useCie10Full();
  const results = useMemo(() => (picked ? [] : searchCie10(q, all, full)), [q, all, full, picked]);
  const pick = (c: string, n: string) => { setQ(n); setCode(c); setPicked(true); };
  const reset = () => { setQ(''); setCode(''); setPicked(false); setTime(''); setTrat(''); setAdh(''); };
  const add = () => {
    let name = q.trim(), c = code;
    if (!name) return;
    const m = /^([A-Za-z]\d{2}(?:\.\d{1,2})?)\s*[-–:]\s*(.+)$/.exec(name);
    if (!picked && m) { c = m[1].toUpperCase(); name = m[2].trim(); }
    if (value.some(a => dxKey({ code: a.code, name: a.name }) === dxKey({ code: c, name }))) { reset(); return; }
    onChange([...value, { code: c, name, time: time.trim(), treatment: !!trat.trim() || adh !== '', medication: trat.trim(), adherence: adh }]);
    if (!picked && onLearn) onLearn({ code: c, name });
    reset();
  };
  const upd = (i: number, p: Partial<StructuredAntecedent>) => onChange(value.map((a, idx) => (idx === i ? { ...a, ...p } : a)));
  const [showPast, setShowPast] = useState(false);
  // Lo que falta confirmar se muestra aparte, arriba; acá se cuentan los episodios, lo resuelto y los datos laborales.
  const isPast = (a: StructuredAntecedent) => !isStandingAntecedent(a) && antStatus(a) !== 'pendiente';
  const pastCount = value.filter(isPast).length;
  const searchBox = (
    <div className="relative">
      <input
        className={inputCls}
        value={q}
        onChange={e => { setQ(e.target.value); setPicked(false); setCode(''); }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (results[0] && !picked) pick(results[0].code, results[0].name); else add(); } }}
        placeholder="Nuevo diagnóstico (nombre o CIE-10)"
        aria-label="Agregar antecedente"
      />
      {results.length > 0 && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
          {results.map(r => (
            <button type="button" key={r.code + r.name} onClick={() => pick(r.code, r.name)} className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 border-b border-slate-100 last:border-0">
              <span className="font-mono font-bold text-indigo-700 mr-2">{r.code}</span>{r.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
  if (view === 'chips') {
    const chip = (a: StructuredAntecedent, i: number, past: boolean) => (
      <span key={i} className={'inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-1 text-xs ' + (past ? 'border-dashed border-slate-300 bg-white text-slate-600' : 'border-indigo-200 bg-indigo-50 text-indigo-900')} title={a.treatment && a.medication ? 'En tratamiento con ' + a.medication : undefined}>
        {a.code && <span className="font-mono font-bold text-indigo-700">{a.code}</span>}
        <span className="font-semibold">{a.name}</span>
        {a.treatment && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-label="en tratamiento" />}
        <button type="button" onClick={() => onChange(value.filter((_, idx) => idx !== i))} className="ml-0.5 w-5 h-5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50" title="Quitar antecedente" aria-label={'Quitar ' + a.name}>×</button>
      </span>
    );
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5" data-testid="antecedentes-chips">
          {value.every(a => !isStandingAntecedent(a)) && <span className="text-xs text-slate-500">Sin antecedentes crónicos cargados.</span>}
          {value.map((a, i) => (isStandingAntecedent(a) ? chip(a, i, false) : null))}
        </div>
        <div className="flex gap-2 items-start">
          <div className="flex-1">{searchBox}</div>
          <button type="button" onClick={add} disabled={!q.trim()} className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold">Agregar</button>
        </div>
        <PendingList list={value} onChange={onChange} />
        {pastCount > 0 && (
          <div className="space-y-1.5">
            <button type="button" onClick={() => setShowPast(!showPast)} className="text-xs font-bold text-indigo-700 hover:underline">
              {showPast ? 'Ocultar episodios y resueltos' : `Ver ${pastCount} episodio(s), resuelto(s) o dato(s) laboral(es)`}
            </button>
            {showPast && <div className="flex flex-wrap gap-1.5">{value.map((a, i) => (isPast(a) ? chip(a, i, true) : null))}</div>}
          </div>
        )}
      </div>
    );
  }
  const details = view === 'details';
  return (
    <div className="space-y-2">
      {!details && <div className="border border-indigo-200 bg-indigo-50/40 rounded-lg p-2.5 space-y-2">
        <div className="text-xs font-bold text-indigo-900">Agregar antecedente</div>
        <div className="relative">
          <input
            className={inputCls}
            value={q}
            onChange={e => { setQ(e.target.value); setPicked(false); setCode(''); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) pick(results[0].code, results[0].name); else add(); } }}
            placeholder="Diagnóstico: buscar por nombre o código CIE-10 (o escribir texto libre)"
          />
          {results.length > 0 && (
            <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-auto">
              {results.map(r => (
                <button type="button" key={r.code + r.name} onClick={() => pick(r.code, r.name)} className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 border-b border-slate-100 last:border-0">
                  <span className="font-mono font-bold text-indigo-700 mr-2">{r.code}</span>{r.name}
                </button>
              ))}
            </div>
          )}
          {picked && code && <div className="text-[11px] text-indigo-700 mt-1">CIE-10: <b>{code}</b></div>}
        </div>
        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-12 sm:col-span-3"><label className="block text-[11px] font-bold text-slate-600 mb-0.5">Tiempo de evolución</label><input className={inputCls} placeholder="ej.: 5 años" value={time} onChange={e => setTime(e.target.value)} /></div>
          <div className="col-span-12 sm:col-span-4"><label className="block text-[11px] font-bold text-slate-600 mb-0.5">Tratamiento recibido</label><input className={inputCls} placeholder="ej.: Losartán 50 mg c/24 h" value={trat} onChange={e => setTrat(e.target.value)} /></div>
          <div className="col-span-8 sm:col-span-3"><label className="block text-[11px] font-bold text-slate-600 mb-0.5">Cumplimiento</label>
            <select className={inputCls} value={adh} onChange={e => setAdh(e.target.value as '' | 'Regular' | 'Irregular')}><option value="">—</option><option value="Regular">Regular</option><option value="Irregular">Irregular</option></select>
          </div>
          <div className="col-span-4 sm:col-span-2"><button type="button" onClick={add} disabled={!q.trim()} className="w-full px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold">Agregar</button></div>
        </div>
      </div>}
      {!details && <PendingList list={value} onChange={onChange} />}
      {value.length === 0 && <p className="text-xs text-slate-500">{details ? 'Primero cargue los diagnósticos en «Antecedentes activos».' : 'Sin antecedentes cargados.'}</p>}
      {value.map((a, i) => (!isStandingAntecedent(a) && !(showPast && isPast(a))) ? null : (
        <div key={i} className={'border rounded-lg p-2 space-y-1.5 ' + (isStandingAntecedent(a) ? 'border-slate-200 bg-slate-50/60' : 'border-dashed border-slate-300 bg-white')}>
          <div className="flex items-start justify-between gap-2 text-sm">
            <div>
              {a.code && <span className="font-mono font-bold text-indigo-700 mr-2">{a.code}</span>}
              <span className="font-semibold">{a.name}</span>
              {a.dxDate && <span className="ml-2 text-[11px] text-slate-500">Dx: {a.dxDate}{agoLabel(a.dxDate) ? ` (${agoLabel(a.dxDate)})` : ''}</span>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select className="text-[11px] border border-slate-300 rounded-md px-1.5 py-1 bg-white text-slate-700" aria-label={`Estado de ${a.name}`} title="Crónico / activo y antecedente importante quedan siempre a la vista. Lo demás queda en la historia." value={antStatus(a)} onChange={e => onChange(value.map((x, k) => (k === i ? withStatus(x, e.target.value as ProblemStatus) : x)))}>
                {(Object.keys(STATUS_LABEL) as ProblemStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <button type="button" onClick={() => onChange(value.filter((_, idx) => idx !== i))} className="text-red-500 hover:text-red-700" title="Quitar antecedente"><Trash2 size={15} /></button>
            </div>
          </div>
          <div className="grid grid-cols-12 gap-2 items-center">
            <input className={inputCls + ' col-span-12 sm:col-span-2'} placeholder="Tiempo" value={a.time} onChange={e => upd(i, { time: e.target.value })} />
            <label className="col-span-12 sm:col-span-2 text-xs flex items-center gap-1"><input type="checkbox" checked={a.treatment} onChange={e => upd(i, { treatment: e.target.checked })} /> En tratamiento</label>
            <input className={inputCls + ' col-span-12 sm:col-span-5'} placeholder="Medicación / tratamiento recibido" value={a.medication || ''} disabled={!a.treatment} onChange={e => upd(i, { medication: e.target.value })} />
            <select className={inputCls + ' col-span-12 sm:col-span-3'} value={a.adherence || ''} disabled={!a.treatment} onChange={e => upd(i, { adherence: e.target.value as '' | 'Regular' | 'Irregular' })}>
              <option value="">Cumplimiento: —</option><option value="Regular">Tratamiento regular</option><option value="Irregular">Tratamiento irregular</option>
            </select>
          </div>
        </div>
      ))}
      {pastCount > 0 && (
        <button type="button" onClick={() => setShowPast(!showPast)} className="text-xs font-bold text-indigo-700 hover:underline">
          {showPast ? 'Ocultar episodios y resueltos' : `Ver ${pastCount} episodio(s), resuelto(s) o dato(s) laboral(es)`}
        </button>
      )}
    </div>
  );
};
