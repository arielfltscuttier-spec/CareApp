import React, { useMemo, useRef, useState } from 'react';
import { Camera, Save, Printer, Sparkles, Info } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import { displayToIso, labSummary } from '../data/labs';
import type { Admission, DischargeInfo, Evolution, UrgencyRecord, DischargeCondition } from '../types/hospital';
import { useDoctor } from '../config/doctor';
import { PERSONAL_PLACE } from '../config/practice';
import { admissionRef, pickAdmissionPlace, resolveLetterhead, typeSanatorium } from '../config/letterhead';
import { ddi as ddiFn, dmyToIso, isoToDisplay, parseDmy, timeStr, todayStr } from '../utils/format';
import { InpatientTasks } from './InpatientBoard';
import { inpatientTasks } from '../utils/inpatientBoard';
import { RxAlertCount, RxAlerts } from './RxAlerts';
import { rxAlerts } from '../utils/rxAlerts';
import { allergyState } from '../utils/allergies';
import { DictArea, DxListEditor, MedsEditor, ModalShell, StudiesEditor, SystemsExamEditor, inputCls, labelCls, newId } from './HospitalShared';
import type { Attachment } from '../types/clinical';
import { StudyPhotos, redateAttachments } from './AttachmentsPanel';

/** Para cargar fotos de laboratorio/imágenes desde los editores de internación. */
export type AttachHooks = { onChange: (list: Attachment[]) => void; notify: (m: string, t?: 'info' | 'success' | 'error') => void };
import { YesNo } from './BaselineEditor';
import { stayDays } from '../data/baseline';

/** Fecha dd/mm/aaaa editada con el selector de fecha del navegador. */
export const DmyDate: React.FC<{ value: string; onChange: (v: string) => void; min?: string; max?: string; disabled?: boolean }> = ({ value, onChange, min, max, disabled }) => (
  <input type="date" className={inputCls + (disabled ? ' bg-slate-100 text-slate-500 cursor-not-allowed' : '')} value={dmyToIso(value)} min={min ? dmyToIso(min) : undefined} max={max ? dmyToIso(max) : undefined} disabled={disabled}
    onChange={e => onChange(e.target.value ? isoToDisplay(e.target.value) : '')} />
);

// ----------------------------------------------------------------------
// Fecha de internación: se puede corregir durante 7 días desde que se cargó; después queda fija.
// ----------------------------------------------------------------------
export const ADMISSION_DATE_EDIT_DAYS = 7;
const DAY_MS = 86400000;
/** Último día (dd/mm/aaaa) en que todavía se puede cambiar la fecha de ingreso. */
export function admissionDateEditableUntil(a: Admission): string {
  const t = Date.parse(a.createdAt || '');
  return Number.isFinite(t) ? todayStr(new Date(t + ADMISSION_DATE_EDIT_DAYS * DAY_MS)) : '';
}
/** true = ya pasaron 7 días desde que se cargó la internación: la fecha de ingreso no se puede cambiar. */
export function admissionDateLocked(a: Admission, now: number = Date.now()): boolean {
  const t = Date.parse(a.createdAt || '');
  return Number.isFinite(t) && now - t > ADMISSION_DATE_EDIT_DAYS * DAY_MS;
}
const dmyNum = (s?: string) => { const d = parseDmy(s); return d ? d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() : NaN; };
/** Si la fecha de ingreso quedaría después de alguna evolución ya cargada, devuelve la fecha de esa evolución. */
export function admissionAfterEvolution(a: Pick<Admission, 'date' | 'evolutions'>): string {
  const first = [...(a.evolutions || [])].map(e => e.date).filter(d => parseDmy(d)).sort((x, y) => dmyNum(x) - dmyNum(y))[0];
  return first && dmyNum(a.date) > dmyNum(first) ? first : '';
}
/** Revisa que la fecha de una evolución esté dentro de la internación (desde el ingreso hasta el alta u hoy). */
export function evolutionDateProblem(admission: Admission, date: string): string {
  if (!date || !parseDmy(date)) return 'Indique la fecha de la evolución.';
  if (dmyNum(date) < dmyNum(admission.date)) return `La fecha es anterior al ingreso (${admission.date}).`;
  const last = admission.status === 'discharged' && admission.discharge?.date ? admission.discharge.date : todayStr();
  if (dmyNum(date) > dmyNum(last)) return admission.status === 'discharged' ? `La fecha es posterior al alta (${last}).` : 'La fecha es posterior a hoy.';
  return '';
}

// ----------------------------------------------------------------------
// Ingreso
// ----------------------------------------------------------------------
export function newAdmission(place?: Pick<Admission, 'sanatorium' | 'placeId'> | null): Admission {
  return {
    id: newId(), date: todayStr(), time: timeStr(), sanatorium: place?.sanatorium || '', placeId: place?.placeId, room: '', insurance: '', registry: '', familyContact: '',
    reason: '', diagnoses: [], evolutions: [], status: 'active', createdAt: new Date().toISOString(),
  };
}

export const AdmissionEditor: React.FC<{ patient: Patient; initial: Admission; isNew: boolean; onClose: () => void; onSave: (a: Admission) => void; onPhotos?: () => void }> = ({ patient, initial, isNew, onClose, onSave, onPhotos }) => {
  const profile = useDoctor();
  const [a, setA] = useState<Admission>(initial);
  const [err, setErr] = useState('');
  const patch = (p: Partial<Admission>) => setA(prev => ({ ...prev, ...p }));
  const locked = !isNew && admissionDateLocked(initial);
  const at = resolveLetterhead(profile, admissionRef(a));
  const chosen = at.status === 'lugar' || at.status === 'nombre' ? at.id : '';
  const until = isNew ? '' : admissionDateEditableUntil(initial);
  const save = () => {
    if (!a.date) return setErr('Indique la fecha de ingreso.');
    if (dmyNum(a.date) > dmyNum(todayStr())) return setErr('La fecha de ingreso no puede ser posterior a hoy.');
    const firstEvo = admissionAfterEvolution(a);
    if (firstEvo) return setErr(`Ya hay una evolución del ${firstEvo}: la fecha de ingreso no puede ser posterior.`);
    if (a.diagnoses.filter(d => d.trim()).length === 0 && !a.reason.trim()) return setErr('Indique el motivo o al menos un diagnóstico de ingreso.');
    onSave({ ...a, placeId: chosen || undefined, diagnoses: a.diagnoses.filter(d => d.trim()), editedAt: isNew ? undefined : new Date().toISOString() });
  };
  return (
    <ModalShell
      title={`${isNew ? 'Nuevo ingreso' : 'Datos del ingreso'} — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        {err && <span className="text-sm text-red-600 font-semibold mr-auto">{err}</span>}
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        <button type="button" onClick={save} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
      </>}
    >
      {onPhotos ? (
        <button type="button" onClick={onPhotos} data-testid="ingreso-con-fotos" className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white p-3 flex items-center gap-3 text-left">
          <Camera size={24} className="shrink-0" /><span><b className="block text-sm">Foto de fichas → rellenar</b><span className="block text-xs">La IA lee las hojas en papel y completa la internación</span></span>
        </button>
      ) : null}
      <datalist id="lh-names">{(profile.letterheads || []).map(l => <option key={l.id} value={l.name} />)}</datalist>
      <datalist id="ins-names">{['Particular', ...(profile.insurers || []).map(i => i.name)].filter(Boolean).map(n => <option key={n} value={n} />)}</datalist>
      <div className="bg-white border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2 md:col-span-4 text-sm"><b>{patient.fullName}</b> — C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''}{patient.allergies ? <span className="text-red-600 font-bold"> · Alergias: {patient.allergies}</span> : null}</div>
        <div><label className={labelCls}>Fecha de ingreso</label><DmyDate value={a.date} max={todayStr()} disabled={locked} onChange={v => patch({ date: v })} /></div>
        <div><label className={labelCls}>Hora</label><input type="time" className={inputCls + (locked ? ' bg-slate-100 text-slate-500' : '')} disabled={locked} value={a.time} onChange={e => patch({ time: e.target.value })} /></div>
        {!isNew ? (
          <div className={`col-span-2 md:col-span-4 text-[11px] rounded-lg px-3 py-1.5 ${locked ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-800'}`}>
            {locked ? 'La fecha de ingreso ya no se puede cambiar: pasaron más de 7 días desde que se cargó la internación.' : `Puede corregir la fecha de ingreso hasta el ${until}. Después queda fija.`}
          </div>
        ) : null}
        <div className="col-span-2"><label className={labelCls}>Sanatorio / hospital</label><input list="lh-names" className={inputCls} value={a.sanatorium} onChange={e => patch(typeSanatorium(profile, e.target.value))} /></div>
        <div className="col-span-2">
          <label className={labelCls} htmlFor="adm-membrete">Membrete de las hojas</label>
          <select id="adm-membrete" className={inputCls + (chosen ? '' : ' border-amber-400 bg-amber-50')} value={chosen} onChange={e => patch(pickAdmissionPlace(profile, a, e.target.value))}>
            <option value="">Elegir…</option>
            {(profile.letterheads || []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value={PERSONAL_PLACE}>Personal ({profile.name})</option>
          </select>
          {!chosen ? <p className="text-[11px] text-amber-800 mt-1">Sin elegir, las hojas salen con el membrete personal y un aviso.</p>
            : isNew && initial.placeId && initial.placeId === a.placeId ? <p className="text-[11px] text-slate-500 mt-1">Sugerido: confirme que es el lugar de esta internación.</p> : null}
        </div>
        <div><label className={labelCls}>Habitación / sala / cama</label><input className={inputCls} value={a.room} onChange={e => patch({ room: e.target.value })} /></div>
        <div><label className={labelCls}>Seguro</label><input list="ins-names" className={inputCls} value={a.insurance} placeholder="Elija o escriba" onChange={e => patch({ insurance: e.target.value })} /></div>
        <div><label className={labelCls}>N° de registro</label><input className={inputCls} value={a.registry} onChange={e => patch({ registry: e.target.value })} /></div>
        <div><label className={labelCls}>Familiar responsable</label><input className={inputCls} value={a.familyContact} onChange={e => patch({ familyContact: e.target.value })} /></div>
        <div className="col-span-2 md:col-span-4"><label className={labelCls}>Motivo de internación</label><textarea rows={2} className={inputCls} value={a.reason} onChange={e => patch({ reason: e.target.value })} /></div>
      </div>
      <div className="bg-white border rounded-xl p-4">
        <label className={labelCls}>Diagnósticos de ingreso (en orden de gravedad)</label>
        <DxListEditor value={a.diagnoses} onChange={v => patch({ diagnoses: v })} />
      </div>
    </ModalShell>
  );
};

// ----------------------------------------------------------------------
// Evolución médica
// ----------------------------------------------------------------------
const emptyVitals = () => ({ pa: '', pulse: '', fr: '', so2: '', o2req: '', temp: '', hgt: '', diuresis: '', catarsis: '' });
const emptySystems = () => ({ respiratorio: '', cardiovascular: '', abdomen: '', genitourinario: '', osteoarticular: '', piel: '', nervioso: '' });

/** Evolución más reciente anterior a la fecha indicada (o la última si no se indica). */
export function previousEvolution(admission: Admission, beforeDate?: string, selfId?: number | string): Evolution | undefined {
  const key = (d: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d || ''); return m ? `${m[3]}${m[2]}${m[1]}` : ''; };
  const list = admission.evolutions.filter(e => e.id !== selfId && (!beforeDate || key(e.date) < key(beforeDate)));
  return list.sort((a, b) => (key(b.date) + (b.time || '')).localeCompare(key(a.date) + (a.time || '')))[0];
}

/** Datos que se arrastran del día anterior: signos vitales, examen por aparatos, diagnósticos, medicación controlada. */
function carryOver(admission: Admission, prev?: Evolution): Pick<Evolution, 'diagnoses' | 'corticoids' | 'antibiotics' | 'immunization' | 'vitals' | 'systems'> {
  if (prev) {
    return {
      diagnoses: [...prev.diagnoses], corticoids: prev.corticoids || '', antibiotics: prev.antibiotics || '', immunization: prev.immunization || '',
      vitals: { ...emptyVitals(), ...prev.vitals }, systems: { ...emptySystems(), ...prev.systems },
    };
  }
  const en = admission.entry;
  return {
    diagnoses: [...(en?.diagnoses?.length ? en.diagnoses : admission.diagnoses)], corticoids: '', antibiotics: '', immunization: '',
    vitals: { ...emptyVitals(), pa: en?.vitals.pa || '', pulse: en?.vitals.pulse || '', fr: en?.vitals.fr || '', so2: en?.vitals.so2 || '', temp: en?.vitals.temp || '', hgt: en?.vitals.hgt || '' },
    systems: emptySystems(),
  };
}

export function newEvolutionFor(admission: Admission, date: string = todayStr()): Evolution {
  const prev = previousEvolution(admission, date);
  const dde = prev && /^\d+$/.test(prev.dde.trim()) ? String(Number(prev.dde.trim()) + 1) : prev?.dde || '';
  return {
    id: newId(), date, time: timeStr(), dde, ...carryOver(admission, prev),
    evolution: '', labs: '', imaging: '', plan: '',
  };
}

const GUIDE = [
  'El diagnóstico va en orden de gravedad y se actualiza a diario (ej.: "SDRA en remisión"). Las patologías crónicas van con su diagnóstico completo según evolución (HTA EII con tendencia a la HTA, DMII insulinorrequiriente con mal control metabólico, IRC TSR trisemanal) y las latentes que puedan interferir (TBC secuelar, ACV secuelar, FARVM).',
  'Evolución: cómo pasó el día, siguiendo el orden de los diagnósticos ("evolución respecto a dx 1", "dx 2"...). Mencione interconsultas y las decisiones tomadas.',
  'Plan: recuperación de pendientes, interconsultas, controles de laboratorio y modificación de la indicación.',
];

export const EvolutionEditor: React.FC<{
  patient: Patient; admission: Admission; initial: Evolution; isNew: boolean; onClose: () => void;
  onSave: (e: Evolution) => void; onPrint: (e: Evolution) => void; attach?: AttachHooks;
  onTasks?: (fn: (a: Admission) => Admission) => void;
}> = ({ patient, admission, initial, isNew, onClose, onSave, onPrint, attach, onTasks }) => {
  const [e, setE] = useState<Evolution>(initial);
  const [guide, setGuide] = useState(false);
  const [err, setErr] = useState('');
  const added = useRef<string[]>([]);
  const patch = (p: Partial<Evolution>) => { setErr(''); setE(prev => ({ ...prev, ...p })); };
  // Al cambiar la fecha, las fotos sacadas en esta evolución pasan a la nueva fecha.
  const setDate = (date: string) => {
    patch({ date });
    if (attach && date && added.current.length) attach.onChange(redateAttachments(patient.attachments || [], added.current, date));
  };
  const lastDay = admission.status === 'discharged' && admission.discharge?.date ? admission.discharge.date : todayStr();
  const sameDay = admission.evolutions.find(x => x.id !== e.id && x.date === e.date);
  const photos = (note: string) => attach ? (
    <StudyPhotos patient={patient} onChange={attach.onChange} notify={attach.notify} date={e.date} admissionId={admission.id} note={note} onAdded={ids => { added.current = [...added.current, ...ids]; }} />
  ) : null;
  const vit = (k: keyof Evolution['vitals'], v: string) => patch({ vitals: { ...e.vitals, [k]: v } });
  const ddi = ddiFn(admission.date, e.date);
  /** Laboratorio del paciente con fecha de toma de este día (leído de foto o cargado en la ficha). */
  const bankLabs = (patient.labResults || []).filter(r => !r.deleted && r.date === displayToIso(e.date)).map(labSummary);
  const preload = () => {
    const prev = previousEvolution(admission, e.date, e.id);
    const c = carryOver(admission, prev);
    if (!window.confirm(`Se copian signos vitales, examen por aparatos y diagnósticos ${prev ? 'del ' + prev.date : 'del ingreso'}. Reemplaza lo escrito en esos campos. ¿Continuar?`)) return;
    patch(c);
  };
  const fin = (): Evolution | null => {
    const problem = evolutionDateProblem(admission, e.date);
    if (problem) { setErr(problem); return null; }
    return { ...e, diagnoses: e.diagnoses.filter(d => d.trim()) };
  };
  const vf = (k: keyof Evolution['vitals'], label: string) => (
    <div><label className={labelCls}>{label}</label><input className={inputCls} value={e.vitals[k]} onChange={ev => vit(k, ev.target.value)} /></div>
  );
  return (
    <ModalShell
      wide
      title={`Evolución médica — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        <button type="button" onClick={preload} className="mr-auto px-3 py-2 border rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1"><Sparkles size={14} /> Precargar datos del día anterior</button>
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        {err && <span className="text-sm text-red-600 font-semibold">{err}</span>}
        <button type="button" onClick={() => { const v = fin(); if (v) onSave(v); }} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
        <button type="button" onClick={() => { const v = fin(); if (v) onPrint(v); }} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
      </>}
    >
      <div className="bg-white border rounded-xl p-4 grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="col-span-2 md:col-span-3 text-sm"><b>{patient.fullName}</b><div className="text-xs text-slate-500">C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''} · Ingreso {admission.date}</div></div>
        <div><label className={labelCls}>Fecha de esta evolución</label><DmyDate value={e.date} min={admission.date} max={lastDay} onChange={setDate} /></div>
        <div><label className={labelCls}>Hora</label><input type="time" className={inputCls} value={e.time} onChange={ev => patch({ time: ev.target.value })} /></div>
        <div><label className={labelCls}>DDI (automático)</label><div className="px-3 py-2 text-sm font-bold bg-slate-100 rounded-lg">{ddi ?? '—'}</div></div>
        <div><label className={labelCls}>DDE (días de enfermedad)</label><input className={inputCls} value={e.dde} onChange={ev => patch({ dde: ev.target.value })} /></div>
        <div className="col-span-2 md:col-span-3"><label className={labelCls}>Inmunización</label><input className={inputCls} value={e.immunization} onChange={ev => patch({ immunization: ev.target.value })} /></div>
        <div className="col-span-2 md:col-span-6 text-[11px] text-slate-500 -mt-1">
          {`Puede cargar la evolución de cualquier día de la internación (desde el ${admission.date}), también de días anteriores: elija la fecha arriba.`}
          {sameDay ? <span className="block text-amber-700 font-semibold">{`Ojo: ya hay otra evolución cargada el ${e.date}. Si es del mismo día, mejor edite esa.`}</span> : null}
        </div>
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex justify-between items-center">
          <label className={labelCls + ' mb-0'}>Diagnóstico de sala (en orden de gravedad, actualizado hoy)</label>
          <button type="button" onClick={() => setGuide(!guide)} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Info size={14} /> Guía del modelo</button>
        </div>
        {guide && <ul className="list-disc ml-5 text-[11px] text-slate-600 space-y-1">{GUIDE.map((g, i) => <li key={i}>{g}</li>)}</ul>}
        {(() => {
          const prev = previousEvolution(admission, e.date, e.id);
          const ref = prev ? prev.diagnoses : admission.entry?.diagnoses?.length ? admission.entry.diagnoses : admission.diagnoses;
          return ref.filter(x => x.trim()).length ? (
            <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-3 py-2"><b>{prev ? `Día anterior (${prev.date})` : 'Ingreso'}:</b> {ref.filter(x => x.trim()).map((x, i) => `${i + 1}. ${x}`).join('  ·  ')}</div>
          ) : null;
        })()}
        <DxListEditor resolvable value={e.diagnoses} onChange={v => patch({ diagnoses: v })} hint="Edite el texto (ej.: “Cetoacidosis diabética” → “Cetoacidosis diabética resuelta”), cambie el orden con las flechas (más grave arriba), agregue o quite diagnósticos. “Resuelto” lo marca y lo baja al final." />
      </div>

      <div className="bg-white border rounded-xl p-4 grid md:grid-cols-2 gap-3">
        <div className="md:col-span-2 text-xs font-bold text-slate-600">Medicación de uso controlado</div>
        <div><label className={labelCls}>Corticoides (mg, días de uso / días a recibir)</label><input className={inputCls} value={e.corticoids} onChange={ev => patch({ corticoids: ev.target.value })} /></div>
        <div><label className={labelCls}>ATB (mg, días de uso / días a recibir)</label><input className={inputCls} value={e.antibiotics} onChange={ev => patch({ antibiotics: ev.target.value })} /></div>
      </div>

      {onTasks ? <div className="bg-white border rounded-xl p-4"><InpatientTasks admission={admission} onChange={onTasks} date={e.date} /></div> : null}

      <div className="bg-white border rounded-xl p-4">
        <DictArea rows={7} label="Evolución (cómo pasó el día, según los diagnósticos)" value={e.evolution} onChange={v => patch({ evolution: v })} />
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div className="text-xs font-bold text-slate-600">Examen físico</div>
        <div className="grid grid-cols-3 md:grid-cols-9 gap-2">
          {vf('pa', 'PA')}{vf('pulse', 'Pulso')}{vf('fr', 'FR')}{vf('so2', 'SO2')}{vf('o2req', 'Req. O2')}{vf('temp', 'Temp')}{vf('hgt', 'HGT')}{vf('diuresis', 'Diuresis ml/h')}{vf('catarsis', 'Catarsis')}
        </div>
        <SystemsExamEditor value={e.systems} onChange={v => patch({ systems: v })} />
      </div>

      <div className="bg-white border rounded-xl p-4 grid md:grid-cols-2 gap-3">
        <DictArea label="Exámenes complementarios: laboratorio nuevo (incluya escalas, ej. PAFI)" value={e.labs} onChange={v => patch({ labs: v })}
          below={<>{photos('Laboratorio')}{bankLabs.length > 0 && (
            <div className="mt-1.5 rounded-lg bg-emerald-50 ring-1 ring-emerald-200 p-2 text-xs text-emerald-900 space-y-1">
              {bankLabs.map(t => (
                <div key={t} className="flex items-start gap-2"><span className="flex-1">{t}</span>
                  {!e.labs.includes(t) && <button type="button" onClick={() => patch({ labs: e.labs.trim() ? `${e.labs.trim()}\n${t}` : t })} className="shrink-0 font-bold text-emerald-800 underline">Copiar al texto</button>}
                </div>
              ))}
            </div>
          )}</>} />
        <DictArea label="Imágenes (TAC, ecografía, ecocardiograma, ECG) con conclusión resumida" value={e.imaging} onChange={v => patch({ imaging: v })} below={photos('Imágenes')} />
        <div className="md:col-span-2"><DictArea rows={4} label="Plan (pendientes, interconsultas, controles, modificación de la indicación)" value={e.plan} onChange={v => patch({ plan: v })} /></div>
      </div>
    </ModalShell>
  );
};

// ----------------------------------------------------------------------
// Alta
// ----------------------------------------------------------------------
export function newDischargeFor(admission: Admission): DischargeInfo {
  const last = admission.evolutions[0];
  return {
    date: todayStr(), time: timeStr(), condition: 'Mejoría',
    diagnoses: [...(last ? last.diagnoses : admission.diagnoses)],
    summary: buildDaySummary(admission), indications: '', restDays: '', medications: [], studyRequests: [], followUp: '', certificateNote: '',
  };
}

/** Resumen automático día por día (editable): ingreso + cada evolución. */
export function buildDaySummary(admission: Admission): string {
  const en = admission.entry;
  const lines: string[] = [];
  const motive = en?.motive || admission.reason;
  if (motive || en?.hpi) lines.push(`Día 0 (${admission.date}) — Ingresa por: ${[motive, en?.hpi].filter(Boolean).join('. ').replace(/\s+/g, ' ').slice(0, 500)}${en?.diagnoses?.length ? `. Dx: ${en.diagnoses.join('; ')}` : ''}.`);
  const evs = [...admission.evolutions].sort((a, b) => {
    const k = (d: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(d || ''); return m ? `${m[3]}${m[2]}${m[1]}` : ''; };
    return (k(a.date) + (a.time || '')).localeCompare(k(b.date) + (b.time || ''));
  });
  evs.forEach(ev => {
    const txt = [ev.evolution, ev.plan ? `Plan: ${ev.plan}` : ''].filter(x => x.trim()).join(' ').replace(/\s+/g, ' ').trim();
    if (txt) lines.push(`Día ${ddiFn(admission.date, ev.date) ?? '?'} (${ev.date}) — ${txt.slice(0, 600)}`);
  });
  return lines.join('\n');
}

const CONDITIONS: DischargeCondition[] = ['Mejoría', 'Curación', 'Alta a pedido', 'Traslado', 'Fallecimiento'];

export const DischargeEditor: React.FC<{
  patient: Patient; admission: Admission; initial: DischargeInfo; onClose: () => void;
  onSave: (d: DischargeInfo) => void; onPrint: (d: DischargeInfo) => void;
}> = ({ patient, admission, initial, onClose, onSave, onPrint }) => {
  const [d, setD] = useState<DischargeInfo>(initial);
  const [err, setErr] = useState('');
  const patch = (p: Partial<DischargeInfo>) => setD(prev => ({ ...prev, ...p }));
  const alerts = useMemo(() => rxAlerts(patient, d.medications.map(m => m.drug), { skipDischarge: admission.id }), [patient, d.medications, admission.id]);
  const open = admission.status === 'active' ? inpatientTasks(admission).open : [];
  const draftSummary = () => patch({ summary: buildDaySummary(admission) });
  const fin = (): DischargeInfo | null => {
    if (!d.date) { setErr('Indique la fecha de alta.'); return null; }
    setErr('');
    return {
      ...d,
      diagnoses: d.diagnoses.filter(x => x.trim()),
      medications: d.medications.filter(m => m.drug.trim()),
      studyRequests: (d.wantsStudies ?? d.studyRequests.length > 0) ? d.studyRequests.filter(s => s.content.trim()) : [],
      wantsStudies: d.wantsStudies ?? d.studyRequests.length > 0,
    };
  };
  return (
    <ModalShell
      wide
      title={`Alta — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        {err && <span className="text-sm text-red-600 font-semibold mr-auto">{err}</span>}
        <RxAlertCount n={alerts.count} targetId="avisos-alta" />
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        <button type="button" onClick={() => { const r = fin(); if (r) onSave(r); }} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar alta</button>
        <button type="button" onClick={() => { const r = fin(); if (r) onPrint(r); }} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
      </>}
    >
      {allergyState(patient.allergies) === 'si' ? <div className="text-sm text-red-700 font-bold">Alergias: {patient.allergies}</div> : null}
      {open.length > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-amber-900" data-testid="pendientes-al-alta">
          <b>{open.length === 1 ? 'Queda 1 pendiente sin marcar:' : `Quedan ${open.length} pendientes sin marcar:`}</b>
          <ul className="list-disc ml-5" data-notr>{open.map(x => <li key={x.id}>{x.text}</li>)}</ul>
        </div>
      ) : null}
      <div className="bg-white border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        <div><label className={labelCls}>Fecha de alta</label><DmyDate value={d.date} onChange={v => patch({ date: v })} /></div>
        <div><label className={labelCls}>Hora</label><input type="time" className={inputCls} value={d.time} onChange={e => patch({ time: e.target.value })} /></div>
        <div><label className={labelCls}>Condición al alta</label><select className={inputCls} value={d.condition} onChange={e => patch({ condition: e.target.value as DischargeCondition })}>{CONDITIONS.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={labelCls}>Reposo (días)</label><input className={inputCls} value={d.restDays} onChange={e => patch({ restDays: e.target.value })} /></div>
      </div>
      <div className="bg-white border border-teal-200 rounded-xl p-4 space-y-2" data-testid="desenlaces">
        <div className="text-xs font-bold text-slate-700">Desenlaces (para estadística) · Días de estadía: <b>{stayDays(admission.date, d.date) ?? '—'}</b></div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="flex items-center gap-2">Terapia intensiva <YesNo label="Terapia intensiva" value={d.outcomes?.icu ?? null} onChange={v => patch({ outcomes: { ...(d.outcomes || {}), icu: v } })} /></span>
          <span className="flex items-center gap-2">Asistencia respiratoria mecánica <YesNo label="ARM" value={d.outcomes?.ventilation ?? null} onChange={v => patch({ outcomes: { ...(d.outcomes || {}), ventilation: v } })} /></span>
          <span className="flex items-center gap-2">Complicaciones <YesNo label="Complicaciones" value={d.outcomes?.complications ?? null} onChange={v => patch({ outcomes: { ...(d.outcomes || {}), complications: v } })} /></span>
        </div>
        {d.outcomes?.complications && <input className={inputCls} placeholder="¿Cuáles? (ej.: neumonía intrahospitalaria, IRA, flebitis)" value={d.outcomes?.complicationsText || ''} onChange={ev => patch({ outcomes: { ...(d.outcomes || {}), complicationsText: ev.target.value } })} />}
      </div>
      <div className="bg-white border rounded-xl p-4"><label className={labelCls}>Diagnósticos de egreso</label><DxListEditor value={d.diagnoses} onChange={v => patch({ diagnoses: v })} /></div>
      <div className="bg-white border rounded-xl p-4 space-y-2">
        <DictArea rows={6} label="Resumen de la evolución (epicrisis)" value={d.summary} onChange={v => patch({ summary: v })}
          extra={<button type="button" onClick={draftSummary} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Sparkles size={14} /> Armar borrador con las evoluciones</button>} />
      </div>
      <div className="bg-white border rounded-xl p-4 space-y-2">
        <label className={labelCls}>Medicación al alta (sale como receta)</label>
        <div id="avisos-alta" className="space-y-1.5 empty:hidden"><RxAlerts alerts={alerts} allergic={allergyState(patient.allergies) === 'si'} hasDrugs={d.medications.some(m => m.drug.trim())} /></div>
        <MedsEditor meds={d.medications} onChange={v => patch({ medications: v })} />
      </div>
      <div className="bg-white border rounded-xl p-4 space-y-2">
        <label className={labelCls}>¿Solicitará estudios o métodos diagnósticos posteriores al alta?</label>
        <div className="flex gap-2">
          {[true, false].map(v => (
            <button type="button" key={String(v)} onClick={() => patch({ wantsStudies: v })} className={`px-4 py-1.5 rounded-lg border text-sm font-bold ${(d.wantsStudies ?? d.studyRequests.length > 0) === v ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600'}`}>{v ? 'Sí' : 'No'}</button>
          ))}
        </div>
        {(d.wantsStudies ?? d.studyRequests.length > 0) && <StudiesEditor items={d.studyRequests} onChange={v => patch({ studyRequests: v })} />}
      </div>
      <div className="bg-white border rounded-xl p-4 grid md:grid-cols-2 gap-3">
        <div className="md:col-span-2"><DictArea rows={4} label="Indicaciones al alta (dieta, cuidados, signos de alarma)" value={d.indications} onChange={v => patch({ indications: v })} /></div>
        <div><label className={labelCls}>Control / seguimiento</label><input className={inputCls} value={d.followUp} onChange={e => patch({ followUp: e.target.value })} placeholder="Ej.: control en consultorio en 7 días" /></div>
        <div><label className={labelCls}>Texto adicional para la constancia</label><input className={inputCls} value={d.certificateNote} onChange={e => patch({ certificateNote: e.target.value })} placeholder="Ej.: medicación antibiótica intravenosa ambulatoria" /></div>
      </div>
    </ModalShell>
  );
};

// ----------------------------------------------------------------------
// Urgencias
// ----------------------------------------------------------------------
export function newUrgency(): UrgencyRecord {
  return {
    id: newId(), date: todayStr(), time: timeStr(), insurance: '', motive: '',
    vitals: { pa: '', so2: '', pulse: '', temp: '', hgt: '' }, state: '',
    anamnesis: '', exam: '', diagnosis: '', plan: '', labs: '', imaging: '', consult: '', treatment: '',
    createdAt: new Date().toISOString(),
  };
}

export const UrgencyEditor: React.FC<{
  patient: Patient; initial: UrgencyRecord; isNew: boolean; onClose: () => void; onSave: (u: UrgencyRecord) => void; onPrint: (u: UrgencyRecord) => void;
}> = ({ patient, initial, isNew, onClose, onSave, onPrint }) => {
  const [u, setU] = useState<UrgencyRecord>(initial);
  const patch = (p: Partial<UrgencyRecord>) => setU(prev => ({ ...prev, ...p }));
  const vit = (k: keyof UrgencyRecord['vitals'], label: string) => (
    <div><label className={labelCls}>{label}</label><input className={inputCls} value={u.vitals[k]} onChange={e => patch({ vitals: { ...u.vitals, [k]: e.target.value } })} /></div>
  );
  const fin = (): UrgencyRecord => ({ ...u, editedAt: isNew ? undefined : new Date().toISOString() });
  const stateCls = (s: string) => (u.state === s ? (s === 'Regular' ? 'bg-green-500 text-white' : s === 'Moderado' ? 'bg-yellow-400 text-slate-900' : 'bg-red-600 text-white') : 'bg-white text-slate-600 hover:bg-slate-100');
  return (
    <ModalShell
      wide
      title={`Ficha de urgencias — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        <button type="button" onClick={() => onSave(fin())} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
        <button type="button" onClick={() => onPrint(fin())} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
      </>}
    >
      <div className="bg-white border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2 md:col-span-4 text-sm"><b>{patient.fullName}</b> — C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''}{patient.allergies ? <span className="text-red-600 font-bold"> · Alergias: {patient.allergies}</span> : null}</div>
        <div><label className={labelCls}>Fecha</label><DmyDate value={u.date} onChange={v => patch({ date: v })} /></div>
        <div><label className={labelCls}>Hora</label><input type="time" className={inputCls} value={u.time} onChange={e => patch({ time: e.target.value })} /></div>
        <div className="col-span-2"><label className={labelCls}>Seguro</label><input className={inputCls} value={u.insurance} onChange={e => patch({ insurance: e.target.value })} /></div>
        <div className="col-span-2 md:col-span-4"><label className={labelCls}>Motivo de consulta</label><input className={inputCls} value={u.motive} onChange={e => patch({ motive: e.target.value })} /></div>
      </div>
      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div className="text-xs font-bold text-slate-600">Enfermería</div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">{vit('pa', 'PA')}{vit('so2', 'SO2')}{vit('pulse', 'Pulso')}{vit('temp', 'T°')}{vit('hgt', 'HGT')}</div>
        <div className="flex gap-2 items-center"><span className="text-xs font-bold text-slate-600">Estado del paciente:</span>
          {(['Regular', 'Moderado', 'Grave'] as const).map(s => <button type="button" key={s} onClick={() => patch({ state: u.state === s ? '' : s })} className={`px-3 py-1 rounded-md border text-xs font-bold ${stateCls(s)}`}>{s.toUpperCase()}</button>)}
        </div>
      </div>
      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div className="text-xs font-bold text-slate-600">Médico</div>
        <div><label className={labelCls}>Anamnesis</label><textarea rows={4} className={inputCls} value={u.anamnesis} onChange={e => patch({ anamnesis: e.target.value })} /></div>
        <div><label className={labelCls}>Examen físico</label><textarea rows={4} className={inputCls} value={u.exam} onChange={e => patch({ exam: e.target.value })} /></div>
        <div><label className={labelCls}>Diagnóstico</label><textarea rows={2} className={inputCls} value={u.diagnosis} onChange={e => patch({ diagnosis: e.target.value })} /></div>
        <div><label className={labelCls}>Plan</label><textarea rows={2} className={inputCls} value={u.plan} onChange={e => patch({ plan: e.target.value })} /></div>
        <div className="grid md:grid-cols-3 gap-3">
          <div><label className={labelCls}>Laboratorio</label><input className={inputCls} value={u.labs} onChange={e => patch({ labs: e.target.value })} /></div>
          <div><label className={labelCls}>Imágenes</label><input className={inputCls} value={u.imaging} onChange={e => patch({ imaging: e.target.value })} /></div>
          <div><label className={labelCls}>Interconsulta</label><input className={inputCls} value={u.consult} onChange={e => patch({ consult: e.target.value })} /></div>
        </div>
        <div><label className={labelCls}>Tratamiento</label><textarea rows={3} className={inputCls} value={u.treatment} onChange={e => patch({ treatment: e.target.value })} /></div>
      </div>
    </ModalShell>
  );
};
