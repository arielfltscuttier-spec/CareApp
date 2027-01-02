import React, { useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Save, Printer, Copy } from 'lucide-react';
import type { Patient, Medication } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import type { Admission, AdmissionEntry, DayOrders, PastHistoryRow } from '../types/hospital';
import { EncounterDataEditor } from './EncounterDataEditor';
import { emptyEntry, emptyOrders, NORMAL_EXAM_GENERAL } from '../types/hospital';
import { DictArea, DictLabel, DxListEditor, ModalShell, SystemsExamEditor, inputCls, labelCls, newId, norm } from './HospitalShared';
import { DmyDate, admissionAfterEvolution, admissionDateEditableUntil, admissionDateLocked } from './InpatientEditors';
import type { AttachHooks } from './InpatientEditors';
import { StudyPhotos, redateAttachments } from './AttachmentsPanel';
import { dmyToIso, todayStr } from '../utils/format';
import { DictateButton } from './DictateButton';
import { RxAlertCount, RxAlerts } from './RxAlerts';
import { rxAlerts } from '../utils/rxAlerts';
import { allergyState } from '../utils/allergies';

export const cloneOrders = (o?: DayOrders): DayOrders => ({
  meds: (o?.meds || []).map(m => ({ ...m, id: newId() })),
  hydration: (o?.hydration || []).map(h => ({ ...h, id: newId() })),
  general: [...(o?.general || [])],
});

export const ordersCount = (o?: DayOrders) =>
  (o?.meds.filter(m => m.drug.trim()).length || 0) + (o?.hydration.filter(h => h.solution.trim()).length || 0) + (o?.general.filter(g => g.trim()).length || 0);

/** Convierte la medicación de una consulta en indicaciones del día de ingreso. */
export function ordersFromMedications(meds: Medication[]): DayOrders {
  return {
    ...emptyOrders(),
    meds: meds.filter(m => (m.drug || '').trim()).map(m => ({
      id: newId(), drug: `${m.drug} ${m.conc || ''}`.trim(), dose: m.dose || '', route: 'VO', freq: m.freq || '', note: m.duration ? `durante ${m.duration}` : '',
    })),
  };
}

const ROUTES = ['EV', 'ET', 'VOL', 'Y', 'VO', 'SNG', 'VVC', 'BG', 'NBZ', 'AC', 'SC', 'IM', 'SL'];
const SOLUTIONS = ['Solución fisiológica 0,9%', 'Ringer lactato', 'Dextrosa 5%', 'Dextrosa 10%', 'Solución mixta (SF + SG 5%)'];
const GENERAL_CHIPS = [
  'Dieta general', 'Dieta hiposódica', 'Dieta para diabético', 'Dieta blanda', 'Ayuno', 'Reposo relativo en cama', 'Reposo absoluto',
  'Cabecera elevada a 30°', 'Control de signos vitales cada 6 h', 'Control de signos vitales cada 4 h', 'Control de diuresis y balance hídrico',
  'HGT cada 6 h', 'O2 por cánula nasal para SatO2 > 92%', 'Avisar si T° > 38°C, PAS < 90 o > 180 mmHg, o cambios de conciencia',
];

export const OrdersPanel: React.FC<{ value: DayOrders; onChange: (o: DayOrders) => void; /** Para avisar por alergia, interacciones y riñón. */ patient: Patient }> = ({ value, onChange, patient }) => {
  const [newGeneral, setNewGeneral] = useState('');
  const alerts = useMemo(() => rxAlerts(patient, value.meds.map(m => m.drug)), [patient, value.meds]);
  const set = (p: Partial<DayOrders>) => onChange({ ...value, ...p });
  const updMed = (id: number | string, p: object) => set({ meds: value.meds.map(m => (m.id === id ? { ...m, ...p } : m)) });
  const updHyd = (id: number | string, p: object) => set({ hydration: value.hydration.map(h => (h.id === id ? { ...h, ...p } : h)) });
  const addGeneral = (t: string) => {
    const x = t.trim();
    if (!x || value.general.some(g => norm(g) === norm(x))) return;
    set({ general: [...value.general, x] });
  };
  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <label className={labelCls + ' mb-0'}>1. Medicación — vías: EV endovenoso · ET endotubo · VOL volutrol · Y en Y · VO oral · SNG sonda nasogástrica · VVC vía venosa central · BG botón gástrico · NBZ nebulización · AC aerocámara (la vía también se puede escribir)</label>
          <button type="button" onClick={() => set({ meds: [...value.meds, { id: newId(), drug: '', dose: '', route: 'EV', freq: '', note: '' }] })} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Plus size={14} /> Agregar medicamento</button>
        </div>
        <div id="avisos-indicaciones" className="space-y-1.5 empty:hidden"><RxAlerts alerts={alerts} allergic={allergyState(patient.allergies) === 'si'} hasDrugs={value.meds.some(m => m.drug.trim())} /></div>
        {value.meds.length === 0 && <p className="text-xs text-slate-500">Sin medicación indicada.</p>}
        {value.meds.map(m => (
          <div key={m.id} className="space-y-1">
            <div className="grid grid-cols-12 gap-2 items-center">
              <input className={inputCls + ' col-span-12 sm:col-span-4'} placeholder="Medicamento y concentración" value={m.drug} onChange={e => updMed(m.id, { drug: e.target.value })} />
              <input className={inputCls + ' col-span-4 sm:col-span-2'} placeholder="Cant. (1 FCO)" value={m.dose} onChange={e => updMed(m.id, { dose: e.target.value })} />
              <input list="route-list" className={inputCls + ' col-span-4 sm:col-span-1'} placeholder="Vía" value={m.route} onChange={e => updMed(m.id, { route: e.target.value })} />
              <input className={inputCls + ' col-span-4 sm:col-span-2'} placeholder="Cada 12 HRS" value={m.freq} onChange={e => updMed(m.id, { freq: e.target.value })} />
              <input className={inputCls + ' col-span-11 sm:col-span-2'} placeholder="Obs. (día 3/7, etc.)" value={m.note} onChange={e => updMed(m.id, { note: e.target.value })} />
              <button type="button" onClick={() => set({ meds: value.meds.filter(x => x.id !== m.id) })} className="col-span-1 text-red-500" title="Quitar"><Trash2 size={16} /></button>
            </div>
            {m.dilution === undefined && m.rate === undefined ? (
              <button type="button" onClick={() => updMed(m.id, { dilution: '', rate: '' })} className="text-[11px] font-bold text-indigo-700 ml-1">+ Medicación especial (infusión: dilución y velocidad)</button>
            ) : (
              <div className="grid grid-cols-12 gap-2 items-center pl-3 border-l-2 border-indigo-300">
                <input className={inputCls + ' col-span-12 sm:col-span-6'} placeholder="Dilución (ej.: 1 ampolla diluida en 500 cc de SD 5%)" value={m.dilution || ''} onChange={e => updMed(m.id, { dilution: e.target.value })} />
                <input className={inputCls + ' col-span-11 sm:col-span-5'} placeholder="Velocidad (ej.: goteo a 10 cc/hr)" value={m.rate || ''} onChange={e => updMed(m.id, { rate: e.target.value })} />
                <button type="button" onClick={() => updMed(m.id, { dilution: undefined, rate: undefined })} className="col-span-1 text-slate-400 text-xs" title="Quitar infusión">✕</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <label className={labelCls + ' mb-0'}>2. Hidratación (puede cargar varias soluciones)</label>
          <button type="button" onClick={() => set({ hydration: [...value.hydration, { id: newId(), solution: '', volume: '', rate: '', note: '' }] })} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Plus size={14} /> Agregar solución</button>
        </div>
        {value.hydration.length === 0 && <p className="text-xs text-slate-500">Sin hidratación indicada.</p>}
        {value.hydration.map(h => (
          <div key={h.id} className="grid grid-cols-12 gap-2 items-center">
            <input list="sol-list" className={inputCls + ' col-span-12 sm:col-span-4'} placeholder="Solución" value={h.solution} onChange={e => updHyd(h.id, { solution: e.target.value })} />
            <input className={inputCls + ' col-span-4 sm:col-span-2'} placeholder="Volumen (500 ml)" value={h.volume} onChange={e => updHyd(h.id, { volume: e.target.value })} />
            <input className={inputCls + ' col-span-4 sm:col-span-2'} placeholder="Goteo a 21 macrogotas x'" value={h.rate} onChange={e => updHyd(h.id, { rate: e.target.value })} />
            <input className={inputCls + ' col-span-3 sm:col-span-3'} placeholder="Aditivos / obs. (KCl 20 mEq)" value={h.note} onChange={e => updHyd(h.id, { note: e.target.value })} />
            <button type="button" onClick={() => set({ hydration: value.hydration.filter(x => x.id !== h.id) })} className="col-span-1 text-red-500" title="Quitar"><Trash2 size={16} /></button>
          </div>
        ))}
        <datalist id="route-list">{ROUTES.map(r => <option key={r} value={r} />)}</datalist>
        <datalist id="sol-list">{SOLUTIONS.map(s => <option key={s} value={s} />)}</datalist>
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <label className={labelCls}>3. Medidas generales</label>
        <div className="flex flex-wrap gap-1.5">
          {GENERAL_CHIPS.map(c => (
            <button type="button" key={c} onClick={() => addGeneral(c)} className="px-2 py-1 rounded-full border border-slate-300 bg-white text-[11px] font-semibold hover:bg-indigo-50">+ {c}</button>
          ))}
        </div>
        {value.general.map((g, i) => (
          <div key={i} className="flex gap-2 items-center">
            <span className="text-xs text-slate-500 w-5">{i + 1}.</span>
            <input className={inputCls} value={g} onChange={e => set({ general: value.general.map((x, k) => (k === i ? e.target.value : x)) })} />
            <button type="button" onClick={() => set({ general: value.general.filter((_, k) => k !== i) })} className="text-red-500"><Trash2 size={16} /></button>
          </div>
        ))}
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Otra medida (Enter para agregar)" value={newGeneral} onChange={e => setNewGeneral(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addGeneral(newGeneral); setNewGeneral(''); } }} />
          <button type="button" onClick={() => { addGeneral(newGeneral); setNewGeneral(''); }} className="px-3 rounded-lg bg-slate-800 text-white text-xs font-bold">Agregar</button>
        </div>
      </div>
    </div>
  );
};

/** Ventana de indicaciones del día. */
export const OrdersModal: React.FC<{
  patient: Patient; title: string; dayLabel: string; initial: DayOrders; previous?: DayOrders; previousLabel?: string;
  onClose: () => void; onSave: (o: DayOrders) => void; onPrint: (o: DayOrders) => void;
}> = ({ patient, title, dayLabel, initial, previous, previousLabel, onClose, onSave, onPrint }) => {
  const [o, setO] = useState<DayOrders>(initial);
  const alerts = useMemo(() => rxAlerts(patient, o.meds.map(m => m.drug)), [patient, o.meds]);
  const clean = (): DayOrders => ({
    meds: o.meds.filter(m => m.drug.trim()),
    hydration: o.hydration.filter(h => h.solution.trim()),
    general: o.general.map(g => g.trim()).filter(Boolean),
  });
  return (
    <ModalShell
      wide
      title={`${title} — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        {previous ? <button type="button" onClick={() => { if (window.confirm('Se reemplazan las indicaciones actuales por las del día anterior. ¿Continuar?')) setO(cloneOrders(previous)); }} className="mr-auto px-3 py-2 border rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1"><Copy size={14} /> Traer indicaciones de {previousLabel || 'ayer'}</button> : null}
        <RxAlertCount n={alerts.count} targetId="avisos-indicaciones" />
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        <button type="button" onClick={() => onSave(clean())} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
        <button type="button" onClick={() => onPrint(clean())} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
      </>}
    >
      <div className="bg-white border rounded-xl p-3 text-sm"><b>{patient.fullName}</b> <span className="text-xs text-slate-500">· C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''} · {dayLabel}</span>
        {patient.allergies ? <div className="text-xs text-red-700 font-bold mt-1">Alergias: {patient.allergies}</div> : null}
      </div>
      <p className="text-[11px] text-slate-500">Las indicaciones del día anterior ya vienen copiadas: modifique, elimine o agregue lo que cambió.</p>
      <OrdersPanel value={o} onChange={setO} patient={patient} />
    </ModalShell>
  );
};

export type AdmissionWhen = { date: string; time: string };

/** Historia clínica de ingreso (día 0), con antecedentes patológicos, examen por sistemas y datos de urgencia. */
export const EntryModal: React.FC<{
  patient: Patient; admission: Admission; initial: AdmissionEntry; onClose: () => void;
  onSave: (e: AdmissionEntry, when: AdmissionWhen) => void; onPrint: (e: AdmissionEntry, when: AdmissionWhen) => void; attach?: AttachHooks;
}> = ({ patient, admission, initial, onClose, onSave, onPrint, attach }) => {
  const base = emptyEntry();
  // Fecha y hora de ingreso: se pueden corregir acá mismo durante 7 días desde que se cargó la internación.
  const [when, setWhen] = useState<AdmissionWhen>({ date: admission.date, time: admission.time });
  const [err, setErr] = useState('');
  const locked = admissionDateLocked(admission);
  const added = useRef<string[]>([]);
  const setDate = (date: string) => {
    setErr('');
    setWhen(w => ({ ...w, date }));
    if (attach && date && added.current.length) attach.onChange(redateAttachments(patient.attachments || [], added.current, date));
  };
  const photos = (note: string) => attach ? (
    <StudyPhotos patient={patient} onChange={attach.onChange} notify={attach.notify} date={when.date} admissionId={admission.id} note={note} onAdded={ids => { added.current = [...added.current, ...ids]; }} />
  ) : null;
  const go = (fn: (e: AdmissionEntry, w: AdmissionWhen) => void) => {
    if (!when.date) return setErr('Indique la fecha de ingreso.');
    if (dmyToIso(when.date) > dmyToIso(todayStr())) return setErr('La fecha de ingreso no puede ser posterior a hoy.');
    const firstEvo = admissionAfterEvolution({ date: when.date, evolutions: admission.evolutions });
    if (firstEvo) return setErr(`Ya hay una evolución del ${firstEvo}: la fecha de ingreso no puede ser posterior.`);
    fn(fin(), when);
  };
  const [e, setE] = useState<AdmissionEntry>({ ...base, ...initial, vitals: { ...base.vitals, ...initial.vitals }, systems: { ...base.systems, ...(initial.systems || {}) }, pathHistory: initial.pathHistory || [] });
  const patch = (p: Partial<AdmissionEntry>) => setE(prev => ({ ...prev, ...p }));
  const fin = (): AdmissionEntry => ({ ...e, diagnoses: e.diagnoses.filter(d => d.trim()), pathHistory: e.pathHistory.filter(r => r.condition.trim()) });
  const vf = (k: keyof AdmissionEntry['vitals'], label: string) => (
    <div><label className={labelCls}>{label}</label><input className={inputCls} value={e.vitals[k]} onChange={ev => patch({ vitals: { ...e.vitals, [k]: ev.target.value } })} /></div>
  );
  const updRow = (id: number | string, p: Partial<PastHistoryRow>) => patch({ pathHistory: e.pathHistory.map(r => (r.id === id ? { ...r, ...p } : r)) });
  return (
    <ModalShell
      wide
      title={`Historia clínica de ingreso — ${patient.fullName}`}
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
        {err && <span className="text-sm text-red-600 font-semibold">{err}</span>}
        <button type="button" onClick={() => go(onSave)} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
        <button type="button" onClick={() => go(onPrint)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
      </>}
    >
      <div className="bg-white border rounded-xl p-3 text-sm flex flex-wrap items-center justify-between gap-2">
        <span><b>{patient.fullName}</b> <span className="text-xs text-slate-500">· C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''}</span>{patient.allergies ? <span className="text-xs text-red-700 font-bold"> · Alergias: {patient.allergies}</span> : null}</span>
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600">Estado al ingreso:
          {(['Regular', 'Moderado', 'Grave'] as const).map(st => (
            <button key={st} type="button" onClick={() => patch({ state: e.state === st ? '' : st })} className={`px-2.5 py-1 rounded border ${e.state === st ? (st === 'Grave' ? 'bg-red-500 text-white border-red-500' : st === 'Moderado' ? 'bg-yellow-300 border-yellow-400' : 'bg-green-400 border-green-500') : 'bg-white text-slate-600'}`}>{st}</button>
          ))}
        </span>
      </div>

      <div className="bg-white border rounded-xl p-3 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <div><label className={labelCls}>Fecha de ingreso</label><DmyDate value={when.date} max={todayStr()} disabled={locked} onChange={setDate} /></div>
        <div><label className={labelCls}>Hora de ingreso</label><input type="time" className={inputCls + (locked ? ' bg-slate-100 text-slate-500' : '')} disabled={locked} value={when.time} onChange={ev => setWhen(w => ({ ...w, time: ev.target.value }))} /></div>
        <p className={`col-span-2 text-[11px] rounded-lg px-3 py-1.5 ${locked ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-800'}`}>
          {locked ? 'La fecha de ingreso ya no se puede cambiar: pasaron más de 7 días desde que se cargó la internación.' : `Si el paciente ingresó otro día, corrija la fecha. Se puede cambiar hasta el ${admissionDateEditableUntil(admission) || todayStr()}.`}
        </p>
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div><DictLabel label="Motivo de consulta / internación" value={e.motive} onChange={v => patch({ motive: v })} /><input className={inputCls} value={e.motive} onChange={ev => patch({ motive: ev.target.value })} /></div>
        <DictArea rows={5} label="Enfermedad actual" value={e.hpi} onChange={v => patch({ hpi: v })} />
        <DictArea label="Antecedentes de la enfermedad actual" placeholder="Ej.: contacto con enfermos, ingestas, viajes, tratamientos recibidos antes de consultar…" value={e.antecedents} onChange={v => patch({ antecedents: v })} />
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <label className={labelCls + ' mb-0'}>Antecedentes patológicos previos (tratamiento que recibe o recibió y hace cuánto)</label>
          <button type="button" onClick={() => patch({ pathHistory: [...e.pathHistory, { id: newId(), condition: '', treatment: '', since: '' }] })} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Plus size={14} /> Agregar antecedente</button>
        </div>
        <p className="text-[11px] text-slate-500">Es la misma lista de antecedentes de la ficha del paciente: lo que agregue, cambie o elimine aquí también se guarda allí.</p>
        {e.pathHistory.length === 0 && <p className="text-xs text-slate-500">Sin antecedentes cargados. Agregue uno (ej.: HTA — Losartán 50 mg c/24 h — hace 10 años).</p>}
        {e.pathHistory.map(r => (
          <div key={r.id} className="grid grid-cols-12 gap-2 items-center">
            <input className={inputCls + ' col-span-12 sm:col-span-3'} placeholder="Enfermedad (ej.: HTA, DM2, ACV)" value={r.condition} onChange={ev => updRow(r.id, { condition: ev.target.value })} />
            <input className={inputCls + ' col-span-12 sm:col-span-3'} placeholder="Tratamiento que recibe o recibió" value={r.treatment} onChange={ev => updRow(r.id, { treatment: ev.target.value })} />
            <input className={inputCls + ' col-span-6 sm:col-span-2'} placeholder="Hace cuánto" value={r.since} onChange={ev => updRow(r.id, { since: ev.target.value })} />
            <select className={inputCls + ' col-span-5 sm:col-span-3'} value={r.adherence || ''} onChange={ev => updRow(r.id, { adherence: ev.target.value as '' | 'Regular' | 'Irregular' })}><option value="">Cumplimiento: —</option><option value="Regular">Trat. regular</option><option value="Irregular">Trat. irregular</option></select>
            <button type="button" onClick={() => patch({ pathHistory: e.pathHistory.filter(x => x.id !== r.id) })} className="col-span-1 text-red-500" title="Quitar"><Trash2 size={16} /></button>
          </div>
        ))}
        <DictArea rows={2} label="Otros antecedentes (quirúrgicos, alergias, hábitos, familiares)" value={e.pathOther} onChange={v => patch({ pathOther: v })} />
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <div className="text-xs font-bold text-slate-600">Signos vitales y examen físico</div>
        <div className="grid grid-cols-3 md:grid-cols-7 gap-2">{vf('pa', 'PA')}{vf('pulse', 'Pulso')}{vf('fr', 'FR')}{vf('temp', 'Temp')}{vf('so2', 'SO2')}{vf('hgt', 'HGT')}{vf('weight', 'Peso (kg)')}</div>
        <div className="border border-slate-200 rounded-lg p-2 bg-slate-50/60">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-bold text-slate-700">Estado general / cabeza y cuello</label>
            <span className="flex items-center gap-2">
              <button type="button" onClick={() => patch({ exam: NORMAL_EXAM_GENERAL })} className="text-[11px] font-bold text-emerald-700 hover:underline">Normal</button>
              <DictateButton value={e.exam} onChange={v => patch({ exam: v })} label="Estado general / cabeza y cuello" />
            </span>
          </div>
          <textarea rows={2} className={inputCls} value={e.exam} onChange={ev => patch({ exam: ev.target.value })} />
        </div>
        <SystemsExamEditor value={e.systems} onChange={v => patch({ systems: v })} />
      </div>

      <EncounterDataEditor value={e.research} onChange={r => patch({ research: r })} askHeight
        weight={e.vitals.weight} respRate={e.vitals.fr} systolic={(e.vitals.pa || '').split('/')[0]} />

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <label className={labelCls}>Diagnósticos de ingreso</label>
        <DxListEditor value={e.diagnoses} onChange={v => patch({ diagnoses: v })} />
      </div>

      <div className="bg-white border rounded-xl p-4 grid md:grid-cols-3 gap-3">
        <DictArea label="Laboratorio" value={e.labs} onChange={v => patch({ labs: v })} below={photos('Laboratorio')} />
        <DictArea label="Imágenes" value={e.imaging} onChange={v => patch({ imaging: v })} below={photos('Imágenes')} />
        <DictArea label="Interconsultas" value={e.consults} onChange={v => patch({ consults: v })} />
        <div className="md:col-span-3"><DictArea rows={2} label="Estudios solicitados al ingreso" value={e.pendingStudies} onChange={v => patch({ pendingStudies: v })} /></div>
        <div className="md:col-span-3"><DictArea label="Plan / conducta" value={e.plan} onChange={v => patch({ plan: v })} /></div>
      </div>
    </ModalShell>
  );
};
