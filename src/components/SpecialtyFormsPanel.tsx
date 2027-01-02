import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Pencil, Plus, Printer, Syringe, Baby, Trash2 } from 'lucide-react';
import { DocHeader, PatientBox, DocFooter } from './documents/DocParts';
import { DocumentModal } from './DocumentModal';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import type { DoctorProfile } from '../config/doctor';
import { todayWorkplace } from '../config/practice';
import { doctorSpecialties, SpecialtyId } from '../config/specialties';
import { SPEC_FORMS, SPEC_FORM_BY_ID, patientAlerts } from '../data/specialtyForms';
import type { FComputed, FField, FValues, SpecForm, SpecRecord, Tone } from '../data/specialtyForms';
import { MILESTONES, VACCINES_BR, VACCINES_PY, ageMonths } from '../data/vaccines';
import { ModalShell } from './HospitalShared';
import { isPt, tr } from '../i18n';
import { safeFileName } from '../utils/format';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const uid = () => `sf${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dmy = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const TONE: Record<Tone, string> = {
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  warn: 'bg-amber-50 border-amber-200 text-amber-900',
  bad: 'bg-rose-50 border-rose-300 text-rose-900',
  info: 'bg-sky-50 border-sky-200 text-sky-900',
};

const showVal = (f: FField | undefined, raw: unknown): string => {
  if (raw === undefined || raw === '' || (Array.isArray(raw) && !raw.length)) return '';
  if (Array.isArray(raw)) return raw.join(', ');
  if (f?.kind === 'date') return dmy(String(raw));
  if (f?.kind === 'yesno') return raw === 'si' ? 'Sí' : 'No';
  return String(raw) + (f?.unit && f.kind === 'number' ? ` ${f.unit}` : '');
};
const isAlarm = (f: FField, raw: unknown) => !!f.alarm && (Array.isArray(raw) ? raw.some(x => f.alarm!.includes(x)) : f.alarm.includes(String(raw)));

const Chips: React.FC<{ items: FComputed[] }> = ({ items }) => items.length ? (
  <div className="flex flex-wrap gap-1.5">
    {items.map((c, i) => <span key={i} className={`text-[11px] border rounded-lg px-2 py-1 ${TONE[c.tone]}`}><b>{c.label}:</b> {c.value}</span>)}
  </div>
) : null;

/** Un campo del formulario. */
const FieldInput: React.FC<{ f: FField; v: FValues; set: (id: string, val: FValues[string]) => void }> = ({ f, v, set }) => {
  const val = v[f.id];
  const alarm = isAlarm(f, val);
  const label = <span className={`block text-[11px] font-bold mb-1 ${alarm ? 'text-rose-700' : 'text-slate-700'}`}>{f.label}{f.unit && f.kind !== 'text' ? <span className="font-normal text-slate-400"> {f.unit}</span> : null}</span>;
  const hint = f.hint ? <span className="block text-[10px] text-slate-500 mt-0.5">{f.hint}</span> : null;
  const wrap = (el: React.ReactNode) => <label className={`block ${f.wide || f.kind === 'multi' || f.kind === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>{label}{el}{hint}</label>;
  switch (f.kind) {
    case 'textarea': return wrap(<textarea className={inputCls} rows={2} value={String(val || '')} onChange={e => set(f.id, e.target.value)} />);
    case 'number': return wrap(<input className={inputCls} inputMode="decimal" value={String(val ?? '')} onChange={e => set(f.id, e.target.value)} />);
    case 'date': return wrap(<input type="date" className={inputCls} value={String(val || '')} onChange={e => set(f.id, e.target.value)} />);
    case 'yesno': case 'choice': {
      const opts = f.kind === 'yesno' ? [['si', 'Sí'], ['no', 'No']] : (f.options || []).map(o => [o, o]);
      return (
        <div className={f.wide ? 'sm:col-span-2 lg:col-span-3' : ''}>{label}
          <div className="flex flex-wrap gap-1">
            {opts.map(([k, l]) => {
              const on = val === k;
              const red = on && f.alarm?.includes(k);
              return <button key={k} type="button" onClick={() => set(f.id, on ? undefined : k)} className={`px-2 py-1 rounded-lg border text-xs font-semibold ${on ? (red ? 'bg-rose-600 border-rose-600 text-white' : 'bg-teal-700 border-teal-700 text-white') : 'bg-white border-slate-300 text-slate-700 hover:border-teal-400'}`}>{l}</button>;
            })}
          </div>{hint}
        </div>
      );
    }
    case 'multi': {
      const cur = Array.isArray(val) ? val : [];
      return (
        <div className="sm:col-span-2 lg:col-span-3">{label}
          <div className="flex flex-wrap gap-1">
            {(f.options || []).map(o => {
              const on = cur.includes(o);
              const red = on && f.alarm?.includes(o);
              return <button key={o} type="button" onClick={() => set(f.id, on ? cur.filter(x => x !== o) : [...cur, o])} className={`px-2 py-1 rounded-lg border text-xs font-semibold text-left ${on ? (red ? 'bg-rose-600 border-rose-600 text-white' : 'bg-teal-700 border-teal-700 text-white') : 'bg-white border-slate-300 text-slate-700 hover:border-teal-400'}`}>{o}</button>;
            })}
          </div>{hint}
        </div>
      );
    }
    default: return wrap(<input className={inputCls} value={String(val || '')} onChange={e => set(f.id, e.target.value)} />);
  }
};

/** Editor de una ficha. */
const FormEditor: React.FC<{ form: SpecForm; rec: SpecRecord; patient: Patient; all: SpecRecord[]; onSave: (r: SpecRecord) => void; onClose: () => void }> = ({ form, rec, patient, all, onSave, onClose }) => {
  const [date, setDate] = useState(rec.date);
  const [v, setV] = useState<FValues>(rec.values);
  const set = (id: string, val: FValues[string]) => setV(prev => { const next = { ...prev }; if (val === undefined || val === '') delete next[id]; else next[id] = val; return next; });
  const computed = form.computed ? form.computed({ ...v, _date: date }, patient, all) : [];
  return (
    <ModalShell title={`${form.emoji} ${form.title}`} onClose={onClose} wide
      footer={<>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-bold bg-white">Cancelar</button>
        <button type="button" onClick={() => onSave({ ...rec, date, values: v, editedAt: new Date().toISOString() })} className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">Guardar</button>
      </>}>
      <p className="text-xs text-slate-600">{form.desc}</p>
      {!form.single && (
        <label className="block max-w-[200px]"><span className="block text-[11px] font-bold mb-1 text-slate-700">Fecha</span><input type="date" className={inputCls} value={date} onChange={e => setDate(e.target.value)} /></label>
      )}
      <Chips items={computed} />
      {form.sections.map(sec => (
        <section key={sec.title} className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">{sec.title}</div>
          {sec.note && <p className="text-[11px] text-slate-500">{sec.note}</p>}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sec.fields.filter(f => !f.when || f.when(v)).map(f => <FieldInput key={f.id} f={f} v={v} set={set} />)}
          </div>
        </section>
      ))}
    </ModalShell>
  );
};

/** Vacunas PY / BR según edad. */
const VaccinesCard: React.FC<{ patient: Patient; rec?: SpecRecord; onSave: (values: FValues) => void; defaultCountry: 'PY' | 'BR' }> = ({ patient, rec, onSave, defaultCountry }) => {
  const v = rec?.values || {};
  const country = (v.pais as 'PY' | 'BR') || defaultCountry;
  const list = country === 'BR' ? VACCINES_BR : VACCINES_PY;
  const age = ageMonths(patient.birthDate);
  const set = (id: string, val?: string) => { const next: FValues = { ...v, pais: country }; if (val) next[id] = val; else delete next[id]; onSave(next); };
  const late = age === null ? [] : list.filter(d => !v[d.id] && d.months + 1 <= age && (d.maxMonths === undefined || age < d.maxMonths));
  const lost = age === null ? [] : list.filter(d => !v[d.id] && d.maxMonths !== undefined && age >= d.maxMonths);
  const groups = Array.from(new Set(list.map(d => d.age)));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-slate-700">Calendario:</span>
        {(['PY', 'BR'] as const).map(c => <button key={c} type="button" onClick={() => onSave({ ...v, pais: c })} className={`px-2 py-1 rounded-lg border font-semibold ${country === c ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300'}`}>{c === 'PY' ? 'Paraguay 2026' : 'Brasil 2026'}</button>)}
        {age === null && <span className="text-amber-700">Cargue la fecha de nacimiento para ver los atrasos.</span>}
      </div>
      {late.length > 0 && <div className="text-xs bg-rose-50 border border-rose-300 text-rose-900 rounded-lg px-2 py-1.5"><b>Atrasadas ({late.length}):</b> {late.map(d => d.name).join(', ')}</div>}
      {lost.length > 0 && <div className="text-xs bg-slate-50 border border-slate-200 text-slate-600 rounded-lg px-2 py-1.5">Fuera de la edad máxima (ya no se aplican): {lost.map(d => d.name).join(', ')}</div>}
      <div className="grid sm:grid-cols-2 gap-2">
        {groups.map(g => (
          <div key={g} className="border border-slate-200 rounded-lg p-2 bg-white">
            <div className="text-[11px] font-bold text-teal-800 mb-1">{g}</div>
            {list.filter(d => d.age === g).map(d => {
              const done = v[d.id] as string | undefined;
              const isLate = late.includes(d);
              return (
                <div key={d.id} className="flex items-center gap-2 py-0.5 text-xs">
                  <input type="checkbox" className="accent-teal-700" checked={!!done} onChange={e => set(d.id, e.target.checked ? isoToday() : undefined)} />
                  <span className={`flex-1 ${isLate ? 'text-rose-700 font-semibold' : ''}`} title={d.note}>{d.name}</span>
                  {done && <input type="date" className="border border-slate-200 rounded px-1 text-[11px] w-[120px]" value={done === 'si' ? '' : done} onChange={e => set(d.id, e.target.value || 'si')} />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="text-[10px] text-slate-500">Esquema regular. La influenza se repite cada año. Casos especiales (prematuros, inmunodeprimidos, viajeros): seguir las normas del PAI / CRIE.</p>
    </div>
  );
};

/** Hitos del desarrollo (Libreta del Niño y la Niña 2024). */
const MilestonesCard: React.FC<{ patient: Patient; rec?: SpecRecord; onSave: (values: FValues) => void }> = ({ patient, rec, onSave }) => {
  const v = rec?.values || {};
  const age = ageMonths(patient.birthDate);
  const key = (g: string, i: string) => `${g}|${i}`;
  const missing = age === null ? [] : MILESTONES.filter(m => m.months <= age).slice(-2).flatMap(m => m.items.filter(i => !v[key(m.group, i)]).map(i => `${i} (${m.group})`));
  const visible = MILESTONES.filter(m => age === null || m.months <= age + 3);
  return (
    <div className="space-y-2">
      {missing.length > 0 && <div className="text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-lg px-2 py-1.5"><b>Sin marcar en las últimas etapas ({missing.length}):</b> {missing.slice(0, 8).join(', ')}{missing.length > 8 ? '…' : ''}. Si no lo logra, evaluar y derivar.</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {visible.map(m => (
          <div key={m.group} className="border border-slate-200 rounded-lg p-2 bg-white">
            <div className="text-[11px] font-bold text-teal-800 mb-1">{m.group}</div>
            {m.items.map(i => (
              <label key={i} className="flex items-center gap-2 py-0.5 text-xs">
                <input type="checkbox" className="accent-teal-700" checked={!!v[key(m.group, i)]} onChange={e => { const next = { ...v }; if (e.target.checked) next[key(m.group, i)] = isoToday(); else delete next[key(m.group, i)]; onSave(next); }} />
                {i}
              </label>
            ))}
          </div>
        ))}
      </div>
      <p className="text-[10px] text-slate-500">Fuente: Libreta de Salud del Niño y la Niña 2024 (MSPBS). En prematuros, usar la edad corregida hasta los 24 meses.</p>
    </div>
  );
};

interface Props { patient: Patient; onSave: (list: SpecRecord[]) => void; notify: Notify; }

/** Fichas de la especialidad del médico (pediatría, gineco, cirugía, gastro). */
/** Hoja imprimible de una ficha (informe endoscópico, historia digestiva, control prenatal…). */
const SpecRecordDocument: React.FC<{ form: SpecForm; rec: SpecRecord; patient: Patient; all: SpecRecord[] }> = ({ form, rec, patient, all }) => {
  const profile = useDoctor();
  const v = rec.values;
  const comp = form.computed ? form.computed({ ...v, _date: rec.date }, patient, all) : [];
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag={form.title} date={dmy(rec.date)} />
      <PatientBox patient={patient} />
      {form.sections.map(s => {
        const fields = s.fields.filter(f => (!f.when || f.when(v)) && showVal(f, v[f.id]));
        if (!fields.length) return null;
        return (
          <div key={s.title}>
            <div className="doc-h">{s.title}</div>
            {fields.map(f => (
              <p key={f.id} style={{ margin: '2px 0', whiteSpace: 'pre-line' }}>
                <b>{f.label.replace(/\s*\((ej|ex)\.[^)]*\)\s*$/i, '')}:</b> <span style={isAlarm(f, v[f.id]) ? { color: '#b91c1c', fontWeight: 700 } : undefined}>{showVal(f, v[f.id])}</span>
              </p>
            ))}
          </div>
        );
      })}
      {comp.length > 0 && (<>
        <div className="doc-h">Resumen</div>
        {comp.map((c, i) => <p key={i} style={{ margin: '2px 0' }}><b>{c.label}:</b> {c.value}</p>)}
      </>)}
      <DocFooter profile={profile} />
    </div>
  );
};

const SpecRecordPrint: React.FC<{ form: SpecForm; rec: SpecRecord; patient: Patient; all: SpecRecord[]; onClose: () => void; onRememberPlace: (placeId: string) => void }> = ({ form, rec, patient, all, onClose, onRememberPlace }) => {
  const title = tr(form.title);
  return (
    <DocumentModal
      title={form.title}
      subtitle={patient.fullName}
      onClose={onClose}
      document={<SpecRecordDocument form={form} rec={rec} patient={patient} all={all} />}
      place={{ placeId: rec.placeId }}
      onRememberPlace={onRememberPlace}
      fileTitle={`${safeFileName(title)}_${safeFileName(patient.fullName)}_${safeFileName(dmy(rec.date))}`}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: title }}
    />
  );
};

/** Fichas que corresponden a este médico y a este paciente (edad, sexo, lo ya cargado). */
function specFormsFor(profile: DoctorProfile, patient: Patient) {
  const specs = doctorSpecialties(profile);
  const all = (patient.specForms || []).filter(r => !r.deleted);
  const female = patient.gender === 'F';
  const years = ageMonths(patient.birthDate);
  const ageY = years !== null ? years / 12 : (Number.isFinite(parseFloat(String(patient.age))) ? parseFloat(String(patient.age)) : null);
  const ageOk = (f: SpecForm) => ageY === null || ((f.minAge === undefined || ageY >= f.minAge) && (f.maxAge === undefined || ageY < f.maxAge));
  const used = (id: string) => all.some(r => r.formId === id);
  const forms = SPEC_FORMS.filter(f => used(f.id) || (f.specialties.some(s => specs.includes(s as SpecialtyId)) && (!f.onlyFemale || female) && ageOk(f)));
  const showPed = used('ped-vacunas') || used('ped-hitos') || (specs.includes('pediatria') && (ageY === null || ageY < 18));
  return { forms, showPed };
}
export const hasSpecForms = (profile: DoctorProfile, patient: Patient) => { const x = specFormsFor(profile, patient); return x.forms.length > 0 || x.showPed; };

export const SpecialtyFormsPanel: React.FC<Props> = ({ patient, onSave, notify }) => {
  const profile = useDoctor();
  const all = useMemo(() => (patient.specForms || []).filter(r => !r.deleted), [patient.specForms]);
  const { forms, showPed } = specFormsFor(profile, patient);
  const [edit, setEdit] = useState<SpecRecord | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [printing, setPrinting] = useState<{ form: SpecForm; rec: SpecRecord } | null>(null);
  if (!forms.length && !showPed) return null;

  const list = patient.specForms || [];
  const put = (r: SpecRecord) => onSave(list.some(x => x.id === r.id) ? list.map(x => (x.id === r.id ? r : x)) : [...list, r]);
  const newRec = (formId: string): SpecRecord => ({ id: uid(), formId, date: isoToday(), placeId: todayWorkplace(), values: {}, createdAt: new Date().toISOString(), editedAt: new Date().toISOString() });
  const single = (formId: string) => all.find(r => r.formId === formId);
  const saveSingle = (formId: string, values: FValues) => put({ ...(single(formId) || newRec(formId)), values, editedAt: new Date().toISOString() });
  const alerts = patientAlerts(all);
  const toggle = (k: string) => setOpen(o => ({ ...o, [k]: !o[k] }));
  const country = profile.country === 'BR' || (!profile.country && isPt()) ? 'BR' : 'PY';

  const Section = ({ k, title, right, children, badge }: { k: string; title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; badge?: string }) => (
    <div key={k} className="border border-slate-200 rounded-xl bg-slate-50/50">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => toggle(k)} className="flex-1 text-left flex items-center gap-2 font-bold text-sm text-slate-900">
          {open[k] ? <ChevronUp size={16} /> : <ChevronDown size={16} />} {title}
          {badge && <span className="text-[10px] font-bold bg-rose-600 text-white rounded px-1.5 py-0.5">{badge}</span>}
        </button>
        {right}
      </div>
      {open[k] && <div className="px-3 pb-3">{children}</div>}
    </div>
  );

  const vacRec = single('ped-vacunas');
  const vacAge = ageMonths(patient.birthDate);
  const vacLate = vacAge === null ? 0 : (((vacRec?.values.pais as string) || country) === 'BR' ? VACCINES_BR : VACCINES_PY).filter(d => !vacRec?.values[d.id] && d.months + 1 <= vacAge && (d.maxMonths === undefined || vacAge < d.maxMonths)).length;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-bold text-slate-900 flex items-center gap-2">🩺 Fichas de su especialidad</h3>
      {alerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-lg px-3 py-2 text-xs space-y-0.5">
          {alerts.map((a, i) => <div key={i} className="flex items-center gap-1.5"><AlertTriangle size={13} /> {a}</div>)}
        </div>
      )}

      {showPed && (<>
        {Section({ k: 'vac', title: <><Syringe size={15} className="text-teal-700" /> Vacunas</>, badge: vacLate ? `${vacLate} atrasada${vacLate > 1 ? 's' : ''}` : undefined,
          children: <VaccinesCard patient={patient} rec={vacRec} defaultCountry={country} onSave={vals => saveSingle('ped-vacunas', vals)} /> })}
        {Section({ k: 'hitos', title: <><Baby size={15} className="text-teal-700" /> Hitos del desarrollo</>,
          children: <MilestonesCard patient={patient} rec={single('ped-hitos')} onSave={vals => saveSingle('ped-hitos', vals)} /> })}
      </>)}

      {forms.map(form => {
        const recs = all.filter(r => r.formId === form.id).sort((a, b) => b.date.localeCompare(a.date));
        const fieldOf = (id: string) => form.sections.flatMap(s => s.fields).find(f => f.id === id);
        const latest = recs[0];
        const chips = latest && form.computed ? form.computed({ ...latest.values, _date: latest.date }, patient, all) : [];
        const add = form.single && latest
          ? <span className="flex gap-1">
              <button type="button" onClick={() => setPrinting({ form, rec: latest })} className="text-xs font-bold text-teal-700 border border-teal-200 rounded-lg px-2.5 py-1 hover:bg-teal-50 flex items-center gap-1"><Printer size={12} /> Imprimir</button>
              <button type="button" onClick={() => setEdit(latest)} className="text-xs font-bold text-teal-700 border border-teal-200 rounded-lg px-2.5 py-1 hover:bg-teal-50 flex items-center gap-1"><Pencil size={12} /> Editar</button>
            </span>
          : <button type="button" onClick={() => setEdit(newRec(form.id))} className="text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 rounded-lg px-2.5 py-1 flex items-center gap-1"><Plus size={12} /> {form.single ? 'Completar' : 'Nueva'}</button>;
        return (
          Section({ k: form.id, title: <>{form.emoji} {form.title}{recs.length > 0 && !form.single ? <span className="text-xs font-normal text-slate-500">({recs.length})</span> : null}</>, right: add, children: (
            <div className="space-y-2">
              <Chips items={chips} />
              {recs.length === 0 && <p className="text-xs text-slate-500">{form.desc}</p>}
              {recs.length > 0 && !form.single && form.columns && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-slate-500">
                      <th className="py-1 pr-2">Fecha</th>
                      {form.columns.map(c => <th key={c} className="py-1 pr-2">{c === '_eg' ? 'Semanas' : (fieldOf(c)?.label || c)}</th>)}
                      <th />
                    </tr></thead>
                    <tbody>
                      {recs.map(r => {
                        const comp = form.computed ? form.computed({ ...r.values, _date: r.date }, patient, all) : [];
                        const eg = comp.find(c => c.label === 'Edad gestacional')?.value || '';
                        const bad = comp.some(c => c.tone === 'bad');
                        return (
                          <tr key={r.id} className={`border-t border-slate-100 ${bad ? 'bg-rose-50/60' : ''}`}>
                            <td className="py-1 pr-2 font-mono whitespace-nowrap">{dmy(r.date)}</td>
                            {form.columns!.map(c => { const f = fieldOf(c); const raw = r.values[c]; return <td key={c} className={`py-1 pr-2 ${f && isAlarm(f, raw) ? 'text-rose-700 font-semibold' : ''}`}>{c === '_eg' ? eg : showVal(f, raw).slice(0, 80)}</td>; })}
                            <td className="py-1 whitespace-nowrap text-right">
                              <button type="button" onClick={() => setPrinting({ form, rec: r })} className="p-1 text-slate-500 hover:text-teal-700" aria-label="Imprimir" title="Imprimir, PDF o WhatsApp"><Printer size={13} /></button>
                              <button type="button" onClick={() => setEdit(r)} className="p-1 text-slate-500 hover:text-teal-700" aria-label="Editar"><Pencil size={13} /></button>
                              {confirmDel === r.id
                                ? <button type="button" onClick={() => { put({ ...r, deleted: true, editedAt: new Date().toISOString() }); setConfirmDel(null); notify('Borrado.', 'info'); }} className="text-[11px] font-bold text-white bg-red-600 rounded px-1.5 py-0.5">Borrar</button>
                                : <button type="button" onClick={() => setConfirmDel(r.id)} className="p-1 text-slate-400 hover:text-red-600" aria-label="Borrar"><Trash2 size={13} /></button>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {latest && form.single && (
                <div className="text-xs text-slate-700 grid sm:grid-cols-2 gap-x-4">
                  {form.sections.flatMap(s => s.fields).filter(f => showVal(f, latest.values[f.id])).map(f => <div key={f.id} className={isAlarm(f, latest.values[f.id]) ? 'text-rose-700 font-semibold' : ''}><b>{f.label}:</b> {showVal(f, latest.values[f.id])}</div>)}
                </div>
              )}
            </div>
          ) })
        );
      })}

      {edit && SPEC_FORM_BY_ID[edit.formId] && (
        <FormEditor form={SPEC_FORM_BY_ID[edit.formId]} rec={edit} patient={patient} all={all}
          onClose={() => setEdit(null)}
          onSave={r => { put(r); setEdit(null); setOpen(o => ({ ...o, [r.formId]: true })); notify('Ficha guardada.', 'success'); }} />
      )}
      {printing && <SpecRecordPrint form={printing.form} rec={printing.rec} patient={patient} all={all} onClose={() => setPrinting(null)}
        onRememberPlace={placeId => { const rec = { ...printing.rec, placeId, editedAt: new Date().toISOString() }; put(rec); setPrinting({ ...printing, rec }); }} />}
    </div>
  );
};
