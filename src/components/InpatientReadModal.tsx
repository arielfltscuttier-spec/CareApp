import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, ChevronDown, ClipboardPaste, Copy, FileUp, Loader2, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import type { Attachment, Patient } from '../types/clinical';
import type { Admission } from '../types/hospital';
import { LAB_BY_KEY } from '../data/labs';
import { prepareFile, saveFile } from '../services/attachments';
import type { PreparedFile } from '../services/attachments';
import { nameMismatch, readerEngine } from '../services/labReader';
import { engineInfo } from '../services/aiEngines';
import { batches, canAccept, acceptDoubt, hasDoubt, joinReadings, readSheets, readText, splitText } from '../services/inpatientReader';
import type { InpatientReading } from '../services/inpatientReader';
import {
  acceptIn, admissionDate, alreadySame, applySheets, currentMeds, currentOrders, currentText, dateFieldLocked, doubtsOf, labAlreadySaved, medsMode, modeOf, ordersMode, previousOrders, problemsOf, sheetsFrom,
} from '../utils/inpatientSheets';
import type { Ctx, Mode, Sheet, SheetField } from '../utils/inpatientSheets';
import { todayStr } from '../utils/format';
import { anonymize } from './ConsultDictation';
import { MedsEditor, ModalShell, inputCls } from './HospitalShared';
import { RxAlerts } from './RxAlerts';
import { rxAlerts } from '../utils/rxAlerts';
import { allergyState } from '../utils/allergies';
import { DmyDate } from './InpatientEditors';
import { OrdersPanel, cloneOrders } from './OrdersEditor';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const KIND_TITLE: Record<Sheet['kind'], string> = { admission: 'Datos del ingreso', entry: 'Historia clínica de ingreso', day: 'Evolución e indicaciones', lab: 'Laboratorio', discharge: 'Alta' };
const doubtCls = ' ring-2 ring-amber-400 bg-amber-50';

/** Qué hacer cuando ya había algo escrito. */
const ModePick: React.FC<{ mode: Mode; onChange: (m: Mode) => void; canAdd?: boolean }> = ({ mode, onChange, canAdd }) => (
  <div className="flex gap-1">
    {([['keep', 'Dejar lo escrito'], ['use', 'Cambiar por lo leído'], ...(canAdd ? [['add', 'Sumar']] : [])] as [Mode, string][]).map(([m, label]) => (
      <button key={m} type="button" aria-pressed={mode === m} onClick={() => onChange(m)}
        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ring-1 ${mode === m ? 'bg-night-900 text-white ring-night-900' : 'bg-white text-slate-700 ring-slate-300'}`}>{label}</button>
    ))}
  </div>
);

/**
 * Fotos de las hojas en papel (o texto pegado) → la IA las reparte en la internación → el médico revisa
 * hoja por hoja → recién entonces pasa a la ficha.
 */
export const InpatientReadModal: React.FC<{
  patient: Patient;
  admission: Admission;
  isNew: boolean;
  onClose: () => void;
  onSave: (fn: (p: Patient) => Patient) => void;
  notify: Notify;
}> = ({ patient, admission, isNew, onClose, onSave, notify }) => {
  const [files, setFiles] = useState<PreparedFile[]>([]);
  const [text, setText] = useState('');
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  /** Partes que falta leer (posiciones de fotos o trozos de texto), para reintentar solo esas. */
  const [pending, setPending] = useState<{ at?: number[]; text?: string }[]>([]);
  const [reading, setReading] = useState<InpatientReading | null>(null);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [open, setOpen] = useState('');
  const [samePatient, setSamePatient] = useState(false);
  const [keepPhotos, setKeepPhotos] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const engine = readerEngine();
  const urls = useMemo(() => files.map(f => URL.createObjectURL(f.blob)), [files]);
  useEffect(() => () => urls.forEach(u => URL.revokeObjectURL(u)), [urls]);

  const ctx: Ctx = { patient, admission, isNew, sheets };
  /** Para los avisos: la ficha más las alergias que trajo la hoja, aunque todavía no estén guardadas. */
  const withAllergies = { ...patient, allergies: [patient.allergies, ...sheets.filter(s => s.include).flatMap(s => s.fields.filter(f => f.key === 'allergies').map(f => f.value))].filter(Boolean).join('; ') };
  const review = !!reading && !busy && !pending.length;

  const takeFiles = async (list: File[]) => {
    if (!list.length) return;
    setError(''); setBusy('Preparando…');
    try { const p = await Promise.all(list.map(prepareFile)); setFiles(prev => [...prev, ...p]); }
    catch (e: any) { setError(e?.message || String(e)); }
    finally { setBusy(''); }
  };

  const showReview = (r: InpatientReading) => {
    const next = sheetsFrom(r, isNew).map(s => (s.lab && labAlreadySaved(patient, s.lab) ? { ...s, include: false } : s));
    setSheets(next); setOpen(next.find(s => s.include)?.id || '');
    if (!next.some(s => s.kind !== 'admission' || s.fields.some(f => f.value))) setError('No se encontraron datos de internación. Pruebe con fotos más nítidas y derechas.');
  };

  const run = async (parts: { at?: number[]; text?: string }[], start: InpatientReading | null) => {
    setError('');
    let acc = start;
    const blobs = files.map(f => f.blob);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      setBusy(part.at ? `Leyendo hoja ${part.at[0] + 1}${part.at.length > 1 ? ` a ${part.at[part.at.length - 1] + 1}` : ''} de ${files.length}…` : 'Repartiendo el texto…');
      try {
        const r = part.at ? await readSheets(blobs, part.at, isNew ? '' : admission.date, acc) : await readText(part.text!, isNew ? '' : admission.date, acc);
        acc = acc ? joinReadings(acc, r) : r;
        setReading(acc);
      } catch (e: any) {
        setError(e?.message || String(e)); setPending(parts.slice(i)); setBusy('');
        return;
      }
    }
    setPending([]); setBusy('');
    if (acc) showReview(acc);
  };
  const start = () => run([...batches(files.map(f => f.blob)).map(at => ({ at })), ...splitText(anonymize(text, patient)).map(t => ({ text: t }))], null);

  const patch = (id: string, fn: (s: Sheet) => Sheet) => setSheets(l => l.map(s => (s.id === id ? fn(s) : s)));
  /** Cualquier cambio obliga a volver a marcar la hoja como revisada. */
  const edit = (id: string, p: Partial<Sheet>) => patch(id, s => ({ ...s, ...p, reviewed: false }));
  const editField = (s: Sheet, f: SheetField, p: Partial<SheetField>) => edit(s.id, { fields: s.fields.map(x => (x.key === f.key ? { ...x, ...p } : x)) });

  const status = (s: Sheet) => ({ doubts: doubtsOf(ctx, s), problems: problemsOf(ctx, s) });
  const included = sheets.filter(s => s.include);
  const ready = (s: Sheet) => { const st = status(s); return s.reviewed && !st.doubts.length && !st.problems.length; };
  const left = included.filter(s => !ready(s)).length;
  const otherNames = (reading?.patientNames || []).filter(n => !n.startsWith('[') && nameMismatch(n, patient.fullName));
  const canSave = included.length > 0 && !left && (!otherNames.length || samePatient);

  const markReviewed = (s: Sheet) => {
    patch(s.id, x => ({ ...x, reviewed: true }));
    const next = sheets.find(x => x.include && x.id !== s.id && !ready(x))?.id || '';
    setOpen(next);
    if (next) setTimeout(() => document.getElementById(next)?.scrollIntoView({ block: 'start' }), 0);
  };

  const close = () => {
    if ((files.length || text.trim() || reading) && !window.confirm('Se pierde lo leído que no guardó. ¿Cerrar?')) return;
    onClose();
  };

  const save = async () => {
    setBusy('Guardando…');
    try {
      const now = new Date().toISOString();
      const atts: Attachment[] = [];
      for (const f of keepPhotos ? files : []) {
        const id = `adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFile(id, patient.id, f.blob);
        atts.push({ id, name: f.name, type: f.type, size: f.size, thumb: f.thumb, kind: /pdf/.test(f.type) ? 'documento' : 'foto', note: 'Hoja de internación', date: admissionDate(ctx) || todayStr(), admissionId: admission.id, createdAt: now, editedAt: now });
      }
      // Se aplica sobre la ficha tal como está ahora, por si cambió desde otro equipo mientras se revisaba.
      onSave(p => applySheets({ ...ctx, patient: p, admission: p.admissions?.find(a => a.id === admission.id) || admission }, atts));
      notify('Internación cargada en la ficha del paciente.', 'success');
    } catch (e: any) { notify(e?.message || String(e), 'error'); setBusy(''); }
  };

  const renderField = (s: Sheet, f: SheetField) => {
    if (alreadySame(ctx, s, f)) return null;
    const cur = currentText(ctx, s, f);
    const mode = modeOf(ctx, s, f);
    const locked = dateFieldLocked(ctx, s, f);
    const doubt = mode !== 'keep' && hasDoubt(f.value);
    const cls = inputCls + (doubt ? doubtCls : '');
    const set = (value: string) => editField(s, f, { value });
    const wide = f.long || f.list || !!cur;
    return (
      <div key={f.key} className={wide ? 'col-span-2 md:col-span-4' : 'col-span-1'} data-field={f.key}>
        <span className="block text-xs font-bold text-slate-600 mb-1">{f.label}</span>
        {cur ? (
          <div className="rounded-lg bg-slate-100 p-2 mb-1 space-y-1.5 text-xs text-slate-700">
            <div className="whitespace-pre-line"><b>Ya escrito:</b> <span data-notr>{cur}</span></div>
            <div className="whitespace-pre-line"><b>Leído:</b> <span data-notr>{f.value}</span></div>
            {locked ? <p>La fecha de ingreso ya no se puede cambiar.</p> : <ModePick mode={mode} canAdd={f.long || f.list} onChange={m => editField(s, f, { mode: m })} />}
          </div>
        ) : null}
        {mode === 'keep' ? null
          : f.options ? <select aria-label={f.label} className={cls} value={f.value} onChange={e => set(e.target.value)}><option value="">Elegir…</option>{f.options.map(o => <option key={o} value={o}>{o}</option>)}</select>
          : f.key === 'date' ? <DmyDate value={f.value} max={todayStr()} onChange={set} />
          : f.key === 'time' ? <input type="time" aria-label={f.label} className={cls} value={f.value} onChange={e => set(e.target.value)} />
          : f.long || f.list ? <textarea aria-label={f.label} className={cls} rows={Math.min(8, Math.max(2, f.value.split('\n').length, Math.ceil(f.value.length / 90)))} value={f.value} onChange={e => set(e.target.value)} />
          : <input aria-label={f.label} className={cls} value={f.value} onChange={e => set(e.target.value)} />}
      </div>
    );
  };

  const renderLab = (s: Sheet) => {
    const l = s.lab!;
    const set = (p: Partial<typeof l>) => edit(s.id, { lab: { ...l, ...p } });
    return (
      <div className="space-y-2">
        <label className="block max-w-sm"><span className="block text-xs font-bold text-slate-600 mb-1">Laboratorio</span><input className={inputCls} value={l.lab} onChange={e => set({ lab: e.target.value })} /></label>
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
          {Object.entries(l.values).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[1fr_100px_28px] gap-2 items-center">
              <span className="text-sm"><b>{LAB_BY_KEY[k].label}</b> <span className="text-xs text-slate-500">{LAB_BY_KEY[k].unit}</span></span>
              <input aria-label={LAB_BY_KEY[k].label} inputMode="decimal" className={inputCls + ' text-right font-bold' + (hasDoubt(v) ? doubtCls : '')} value={v} onChange={e => set({ values: { ...l.values, [k]: e.target.value } })} />
              <button type="button" aria-label="Quitar" onClick={() => { const n = { ...l.values }; delete n[k]; set({ values: n }); }} className="text-slate-400 hover:text-red-600"><Trash2 size={15} /></button>
            </div>
          ))}
          {l.extra.map((x, i) => {
            const upd = (p: object) => set({ extra: l.extra.map((y, j) => (j === i ? { ...y, ...p } : y)) });
            return (
              <div key={i} className="grid grid-cols-[1fr_100px_28px] gap-2 items-center">
                <input aria-label="Análisis" className={inputCls + (hasDoubt(x.name) ? doubtCls : '')} value={x.name} onChange={e => upd({ name: e.target.value })} />
                <input aria-label="Resultado" className={inputCls + (hasDoubt(`${x.value}${x.unit || ''}`) ? doubtCls : '')} value={`${x.value}${x.unit ? ` ${x.unit}` : ''}`} onChange={e => upd({ value: e.target.value, unit: '' })} />
                <button type="button" aria-label="Quitar" onClick={() => set({ extra: l.extra.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600"><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSheet = (s: Sheet) => {
    const st = status(s);
    const isOpen = open === s.id && s.include;
    const ok = ready(s);
    const cur = currentOrders(ctx, s);
    const prev = s.kind === 'day' && !s.orders && !cur ? previousOrders(ctx, s) : undefined;
    const oMode = ordersMode(ctx, s);
    const medsNow = currentMeds(ctx, s);
    const title = s.kind === 'day' && !s.fields.length ? 'Indicaciones' : s.kind === 'day' && !s.orders ? 'Evolución' : KIND_TITLE[s.kind];
    const sameCount = s.fields.filter(f => alreadySame(ctx, s, f)).length;
    return (
      <section key={s.id} id={s.id} data-testid={`hoja-${s.kind}`} className={`scroll-mt-24 rounded-2xl bg-white ring-1 ${ok ? 'ring-emerald-300' : 'ring-slate-200'} ${s.include ? '' : 'opacity-60'}`}>
        <div className="flex items-center gap-2 p-3">
          <button type="button" disabled={!s.include} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : s.id)} className="flex-1 min-w-0 text-left flex items-center gap-2">
            <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
            <span className="min-w-0"><b className="text-sm text-slate-900">{title}</b>{s.kind !== 'admission' && s.kind !== 'entry' ? <span className="block text-xs text-slate-500">{s.date || 'Sin fecha'}{s.time ? ` · ${s.time}` : ''}</span> : null}</span>
          </button>
          {!s.include ? <span className="text-xs font-bold text-slate-500">No se carga</span>
            : ok ? <span className="text-xs font-bold text-emerald-700 flex items-center gap-1"><Check size={15} /> Revisada</span>
            : st.doubts.length ? <span className="text-xs font-bold text-amber-800 bg-amber-100 rounded-full px-2.5 py-1 whitespace-nowrap">{st.doubts.length === 1 ? '1 duda' : `${st.doubts.length} dudas`}</span>
            : <span className="text-xs font-bold text-slate-600 bg-slate-100 rounded-full px-2.5 py-1 whitespace-nowrap">Falta revisar</span>}
          {!(isNew && s.kind === 'admission') ? (
            <button type="button" onClick={() => edit(s.id, { include: !s.include })} className="text-xs font-bold text-slate-500 hover:text-slate-900 whitespace-nowrap">{s.include ? 'No cargar' : 'Cargar'}</button>
          ) : null}
        </div>

        {isOpen && (
          <div className="border-t border-slate-100 p-3 space-y-3">
            {s.pages.length > 0 && files.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {s.pages.filter(n => files[n - 1]).map(n => (
                  <button key={n} type="button" onClick={() => setZoom(n - 1)} className="rounded-lg ring-1 ring-slate-300 overflow-hidden bg-slate-50 text-[11px] font-bold text-slate-600">
                    {files[n - 1].thumb ? <img src={files[n - 1].thumb} alt="" className="h-16 w-14 object-cover" /> : null}<span className="block px-1.5 py-0.5">Hoja {n}</span>
                  </button>
                ))}
                <span className="text-xs text-slate-500">Toque la hoja para comparar.</span>
              </div>
            )}

            {st.doubts.length > 0 && (
              <div className="rounded-xl bg-amber-50 ring-1 ring-amber-300 p-3 space-y-2" data-testid="dudas">
                <p className="text-sm font-bold text-amber-900 flex items-center gap-1.5"><AlertTriangle size={16} /> La IA no leyó bien estos datos</p>
                {st.doubts.map((d, i) => (
                  <div key={i} className="flex items-start justify-between gap-2 text-sm text-amber-950">
                    <span className="min-w-0 break-words"><b>{d.where}:</b> <span data-notr>{d.text.length > 180 ? `…${d.text.slice(Math.max(0, d.text.search(/\[(¿|ilegible)/i) - 60)).slice(0, 180)}…` : d.text}</span></span>
                    {canAccept(d.text) ? <button type="button" title={acceptDoubt(d.text)} onClick={() => patch(s.id, x => ({ ...acceptIn(x, d.text), reviewed: false }))} className="shrink-0 rounded-full bg-white ring-1 ring-amber-400 px-2.5 py-1 text-xs font-bold">Está bien leído</button> : null}
                  </div>
                ))}
                <p className="text-xs text-amber-900">Corrija abajo lo que esté mal. Lo ilegible hay que escribirlo o borrarlo.</p>
              </div>
            )}

            {s.kind === 'discharge' && admission.status === 'active' ? <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 p-3 text-sm font-semibold text-rose-900">Al guardar esta hoja, el paciente queda dado de alta.</p> : null}
            {s.lab && labAlreadySaved(patient, s.lab) ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Este laboratorio ya está en la ficha. Si lo carga, queda repetido.</p> : null}

            {s.kind === 'day' || s.kind === 'lab' || s.kind === 'discharge' ? (
              <div className="grid grid-cols-2 gap-3 max-w-sm">
                <div><span className="block text-xs font-bold text-slate-600 mb-1">{s.kind === 'lab' ? 'Fecha de toma' : 'Fecha'}</span><DmyDate value={s.date} max={todayStr()} onChange={date => edit(s.id, { date })} /></div>
                {s.kind !== 'lab' ? <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Hora</span><input type="time" className={inputCls} value={s.time} onChange={e => edit(s.id, { time: e.target.value })} /></label> : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{s.fields.map(f => renderField(s, f))}</div>
            {sameCount > 0 && <p className="text-xs text-slate-500">{sameCount === 1 ? '1 dato ya estaba igual en la ficha.' : `${sameCount} datos ya estaban iguales en la ficha.`}</p>}

            {s.history?.length ? (
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-slate-600">Antecedentes patológicos (se suman a los de la ficha)</span>
                {s.history.map(h => {
                  const upd = (p: object) => edit(s.id, { history: s.history!.map(x => (x.id === h.id ? { ...x, ...p } : x)) });
                  return (
                    <div key={h.id} className="grid grid-cols-[1fr_1fr_28px] sm:grid-cols-[2fr_2fr_1fr_28px] gap-2 items-center">
                      <input aria-label="Enfermedad" placeholder="Enfermedad" className={inputCls + (hasDoubt(h.condition) ? doubtCls : '')} value={h.condition} onChange={e => upd({ condition: e.target.value })} />
                      <input aria-label="Tratamiento" placeholder="Tratamiento" className={inputCls + (hasDoubt(h.treatment) ? doubtCls : '')} value={h.treatment} onChange={e => upd({ treatment: e.target.value })} />
                      <input aria-label="Desde cuándo" placeholder="Desde cuándo" className={inputCls + ' max-sm:order-last max-sm:col-span-2' + (hasDoubt(h.since) ? doubtCls : '')} value={h.since} onChange={e => upd({ since: e.target.value })} />
                      <button type="button" aria-label="Quitar" onClick={() => edit(s.id, { history: s.history!.filter(x => x.id !== h.id) })} className="text-slate-400 hover:text-red-600"><Trash2 size={15} /></button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {prev ? (
              <button type="button" onClick={() => edit(s.id, { orders: cloneOrders(prev.orders) })} className="rounded-full bg-white ring-1 ring-slate-300 px-4 py-2 text-sm font-bold text-slate-800 flex items-center gap-2"><Copy size={15} /> Traer las indicaciones del {prev.date}</button>
            ) : null}
            {s.orders && cur ? (
              <div className="rounded-lg bg-slate-100 p-2 space-y-1.5 text-xs text-slate-700">
                <div><b>Ya hay indicaciones este día:</b> <span data-notr>{[...cur.meds.map(m => [m.drug, m.dose, m.route, m.freq].filter(Boolean).join(' ')), ...cur.hydration.map(h => h.solution), ...cur.general].join(' · ')}</span></div>
                <ModePick mode={oMode} canAdd onChange={m => edit(s.id, { ordersMode: m })} />
              </div>
            ) : null}
            {s.orders && oMode !== 'keep' ? <OrdersPanel value={s.orders} onChange={orders => edit(s.id, { orders })} patient={withAllergies} /> : null}

            {s.meds && medsNow.length ? (
              <div className="rounded-lg bg-slate-100 p-2 space-y-1.5 text-xs text-slate-700">
                <div><b>Ya hay receta de alta:</b> <span data-notr>{medsNow.map(m => m.drug).join(' · ')}</span></div>
                <ModePick mode={medsMode(ctx, s)} canAdd onChange={m => edit(s.id, { medsMode: m })} />
              </div>
            ) : null}
            {s.meds && medsMode(ctx, s) !== 'keep' ? <div><span className="block text-xs font-bold text-slate-600 mb-1">Receta de alta</span><div className="space-y-1.5 mb-2 empty:hidden"><RxAlerts alerts={rxAlerts(withAllergies, s.meds.map(m => m.drug), { skipDischarge: admission.id })} allergic={allergyState(withAllergies.allergies) === 'si'} hasDrugs={s.meds.length > 0} /></div><MedsEditor meds={s.meds} onChange={meds => edit(s.id, { meds })} /></div> : null}
            {s.lab ? renderLab(s) : null}

            {st.problems.map(x => <p key={x} className="text-sm font-semibold text-rose-700">{x}</p>)}
            <button type="button" disabled={st.doubts.length > 0 || st.problems.length > 0} onClick={() => markReviewed(s)} data-testid="hoja-revisada"
              className="w-full sm:w-auto rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"><Check size={16} /> Revisé esta hoja, está bien</button>
          </div>
        )}
      </section>
    );
  };

  return (
    <ModalShell title={`Foto de fichas → rellenar — ${patient.fullName}`} onClose={close} wide
      footer={review && sheets.length ? <>
        <span className="mr-auto self-center text-sm font-semibold text-slate-600">{left ? (left === 1 ? 'Falta revisar 1 hoja' : `Falta revisar ${left} hojas`) : 'Todo revisado'}</span>
        <button type="button" onClick={close} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold">Cancelar</button>
        <button type="button" disabled={!canSave} onClick={() => void save()} data-testid="guardar-internacion" className="px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-40">Guardar en la ficha</button>
      </> : undefined}>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" data-lectura-internacion onChange={e => { void takeFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" data-testid="hojas-archivo" onChange={e => { void takeFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />

      {!engine && <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-sm text-amber-900">Para leer las hojas hace falta una IA. Elíjala en Configuración &gt; Motor de IA.</div>}

      {!reading && !busy && !pending.length && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <button type="button" disabled={!engine} onClick={() => camRef.current?.click()} className="col-span-2 sm:col-span-1 h-24 rounded-2xl bg-teal-600 text-white font-bold flex flex-col items-center justify-center gap-1 disabled:opacity-50"><Camera size={28} /> {files.length ? 'Sacar otra foto' : 'Sacar foto'}</button>
            <button type="button" disabled={!engine} onClick={() => fileRef.current?.click()} className="h-24 rounded-2xl bg-white ring-1 ring-slate-300 font-bold flex flex-col items-center justify-center gap-1 text-sm disabled:opacity-50"><FileUp size={24} /> Elegir fotos o PDF</button>
            <button type="button" disabled={!engine} aria-pressed={pasting} onClick={() => setPasting(v => !v)} className={`h-24 rounded-2xl bg-white ring-1 font-bold flex flex-col items-center justify-center gap-1 text-sm disabled:opacity-50 ${pasting ? 'ring-teal-500' : 'ring-slate-300'}`}><ClipboardPaste size={24} /> Pegar texto</button>
          </div>
          <p className="text-xs text-slate-500">Una foto por hoja, derecha y con buena luz. Sirven el ingreso, las evoluciones, las indicaciones, el laboratorio y el alta, de uno o varios días. Las fotos van completas a la IA elegida, con el nombre si está escrito.</p>
          {pasting && <textarea aria-label="Texto de las hojas" rows={8} className={inputCls} placeholder="Pegue aquí el texto de las hojas (por ejemplo, el que le dio otra IA). El nombre y la C.I. del paciente se quitan antes de enviarlo." value={text} onChange={e => setText(e.target.value)} />}
          {files.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {files.map((f, i) => (
                <div key={urls[i]} className="relative rounded-xl ring-1 ring-slate-200 bg-white overflow-hidden">
                  <button type="button" onClick={() => setZoom(i)} className="block w-full" aria-label={`Ver hoja ${i + 1}`}>
                    {f.thumb ? <img src={f.thumb} alt="" className="w-full h-28 object-cover" /> : <span className="flex h-28 items-center justify-center p-2 text-xs break-all">{f.name}</span>}
                    <span className="block text-xs font-bold text-slate-600 py-1">Hoja {i + 1}</span>
                  </button>
                  <button type="button" aria-label="Quitar" onClick={() => setFiles(l => l.filter((_, j) => j !== i))} className="absolute top-1 right-1 rounded-full bg-white/90 p-1.5 text-red-600"><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
          {(files.length > 0 || text.trim()) && (
            <button type="button" disabled={!engine} onClick={() => void start()} data-testid="leer-hojas" className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50">
              <Sparkles size={20} /> {files.length === 0 ? 'Repartir el texto' : files.length === 1 ? 'Leer 1 hoja' : `Leer ${files.length} hojas`}
            </button>
          )}
        </div>
      )}

      {busy && <div role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Loader2 size={18} className="animate-spin" /> <span>{busy}</span>{engine && /^(Leyendo|Repartiendo)/.test(busy) ? <span className="text-slate-500 font-normal">({engineInfo(engine)?.name})</span> : null}</div>}
      {error && <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 p-3 text-sm text-rose-900">{error}</div>}
      {!busy && pending.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void run(pending, reading)} className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center gap-1.5"><RefreshCw size={15} /> Reintentar lo que faltó</button>
          {reading ? <button type="button" onClick={() => { setPending([]); setError('Quedaron hojas sin leer. Revise que no falte nada.'); showReview(reading); }} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold">Seguir con lo ya leído</button>
            : <button type="button" onClick={() => { setPending([]); setError(''); }} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold">Volver a las fotos</button>}
        </div>
      )}

      {review && (
        <div className="space-y-3">
          {otherNames.length > 0 && (
            <label className="flex items-start gap-2 rounded-xl bg-rose-50 ring-1 ring-rose-300 p-3 text-sm text-rose-900">
              <input type="checkbox" className="mt-0.5 h-5 w-5" checked={samePatient} onChange={e => setSamePatient(e.target.checked)} />
              <span><span>Las hojas dicen</span> <b data-notr>«{otherNames.join('», «')}»</b>. <b>Confirmo que son de este paciente.</b></span>
            </label>
          )}
          {sheets.map(renderSheet)}
          {files.length > 0 && (
            <label className="flex items-start gap-2 rounded-xl bg-white ring-1 ring-slate-200 p-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={keepPhotos} onChange={e => setKeepPhotos(e.target.checked)} />
              <span><b>Guardar también las fotos en la ficha</b> <span className="block text-xs text-slate-500">Si no lo marca, se guardan los datos y las fotos se descartan para ahorrar espacio.</span></span>
            </label>
          )}
          <p className="text-xs text-slate-500">Leído por {reading.source}. La IA puede equivocarse sin avisar: compare las dosis con la hoja.</p>
        </div>
      )}

      {zoom !== null && files[zoom] && (
        <div className="fixed inset-0 z-[90] bg-slate-950/90 flex flex-col" role="dialog" aria-label={`Hoja ${zoom + 1}`}>
          <div className="flex items-center justify-between p-3 text-white"><b>Hoja {zoom + 1}</b><button type="button" aria-label="Cerrar" onClick={() => setZoom(null)} className="p-2"><X size={24} /></button></div>
          <div className="flex-1 overflow-auto p-2">
            {/pdf/.test(files[zoom].type) ? <iframe title={`Hoja ${zoom + 1}`} src={urls[zoom]} className="w-full h-full bg-white" /> : <img src={urls[zoom]} alt={`Hoja ${zoom + 1}`} className="mx-auto max-w-none w-full sm:w-auto sm:max-w-full" />}
          </div>
        </div>
      )}
    </ModalShell>
  );
};
