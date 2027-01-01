import { countsAsDisease, isStanding } from '../data/problemStatus';
import React, { useEffect, useRef, useState } from 'react';
import { Plus, Printer, Sparkles, Trash2, Pencil, X, Repeat, Repeat2, Columns2, Boxes, PenLine, Receipt, HeartPulse } from 'lucide-react';
import { PackagesPanel } from './PackagesPanel';
import { LotsModal } from './LotsModal';
import { SignaturePad } from './SignaturePad';
import type { SessionPackage } from '../types/packages';
import { expiringLots } from '../types/packages';
import { TouchUpSection } from './TouchUpSection';
import { nextApplication, touchUpsOf } from '../utils/touchUps';
import { isoDay, todayWorkplace } from '../config/practice';
import { FaceMap } from './FaceMap';
import { BeforeAfter } from './BeforeAfter';
import type { Attachment, Patient } from '../types/clinical';
import {
  AESTHETIC_QUESTIONS, AestheticLang, AestheticPayment, AestheticRecord, FILLER_REGIONS, FillerRow, TOXIN_REGIONS, ToxinRow, YesNo,
} from '../types/aesthetic';
import { useDoctor } from '../config/doctor';
import { DocumentModal } from './DocumentModal';
import { AestheticDocument } from './documents/AestheticDocument';
import { AttachmentsPanel } from './AttachmentsPanel';
import { ModalShell } from './HospitalShared';
import { isoToDisplay, safeFileName } from '../utils/format';
import { logAccess } from '../services/accessLog';
import { isPt } from '../i18n';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const NEG_ALLERGY = /^(ninguna|niega|negad|no refiere|sin alerg|no registr|s\/d|nega|nenhuma)/i;

/** Completa la anamnesis estética con lo que ya está cargado en la ficha del paciente. */
export function anamnesisFromPatient(p: Patient): AestheticRecord['anamnesis'] {
  const out: AestheticRecord['anamnesis'] = {};
  AESTHETIC_QUESTIONS.forEach(([k]) => (out[k] = { a: '', d: '' }));
  const ants = (p.structuredAntecedents || []).filter(countsAsDisease);
  const text = (a: (typeof ants)[number]) => `${a.name} ${a.code || ''}`;
  const find = (re: RegExp) => ants.filter(a => re.test(text(a)));
  const set = (k: string, list: typeof ants, withMed = false) => {
    if (!list.length) return;
    out[k] = { a: 'si', d: list.map(a => `${a.name}${withMed && a.medication ? ` (${a.medication})` : ''}`).join('; ') };
  };
  const treated = ants.filter(a => isStanding(a) && a.treatment && a.medication);
  if (treated.length) out.tratamiento = { a: 'si', d: treated.map(a => `${a.name}: ${a.medication}`).join('; ') };
  set('cirugias', find(/cirug|operad|ectom|plast[ií]a|ces[aá]rea|laparot|hernio|^Z9[0-8]/i));
  set('cardio', find(/card|isquem|infarto|\biam\b|coronari|arritm|fibrilaci|valvul|^I(0[5-9]|2|3|4|5)/i));
  set('hta', find(/hipertens|\bhta\b|^I1[0-5]/i), true);
  set('protesis', find(/pr[oó]tesis valv|marcapaso|v[aá]lvula prot|^Z95/i));
  set('diabetes', find(/diabet|\bdm\b|^E1[0-4]/i), true);
  set('convulsiones', find(/epilep|convuls|^G40|^G41/i));
  set('renal', find(/renal|nefr|\berc\b|^N1[78]/i));
  set('coagulacion', find(/coagul|hemofil|trombofil|anticoag|warfar|^D6[5-8]/i), true);
  const allergies = String(p.allergies || '').trim();
  if (allergies) out.alergiaMed = NEG_ALLERGY.test(allergies) ? { a: 'no', d: '' } : { a: 'si', d: allergies };
  return out;
}

export const PRODUCTS = ['Botox', 'Dysport', 'Xeomin', 'Botulift', 'Nabota', 'Juvederm Voluma', 'Juvederm Volift', 'Juvederm Volbella', 'Restylane', 'Restylane Lyft', 'Belotero', 'Rennova', 'Sculptra', 'Radiesse'];

/** Nueva ficha igual a la anterior (procedimientos, productos, dosis, lotes y puntos), con fecha de hoy y sin pagos. */
function repeatRecord(p: Patient, prev: AestheticRecord): AestheticRecord {
  const base = newRecord(p, prev.lang);
  const today = base.date;
  return {
    ...base, course: prev.course, address: prev.address || base.address, email: prev.email, doc2: prev.doc2, complaint: prev.complaint,
    plan: [...prev.plan], filler: prev.filler.map(f => ({ ...f })), toxin: prev.toxin.map(t => ({ ...t })),
    fillerDate: prev.filler.length ? today : undefined, toxinDate: prev.toxin.length ? today : undefined,
    toxinBrand: prev.toxinBrand, toxinLot: prev.toxinLot,
    points: (prev.points || []).map((x, i) => ({ ...x, id: `pt${Date.now().toString(36)}${i}` })),
  };
}

function newRecord(p: Patient, lang: AestheticLang): AestheticRecord {
  const now = new Date().toISOString();
  return {
    id: uid('aes'), date: isoToday(), placeId: todayWorkplace(), lang, address: p.origin || '', plan: [], payments: [], filler: [], toxin: [],
    anamnesis: anamnesisFromPatient(p), createdAt: now, editedAt: now,
  };
}

// Fichas empezadas y no guardadas: quedan en este equipo hasta que se guarden o se descarten (como el borrador de la consulta).
const draftKey = (patientId: string) => `careapp_aes_draft_${patientId}`;
function rawDrafts(patientId: string): AestheticRecord[] {
  try { const l = JSON.parse(localStorage.getItem(draftKey(patientId)) || '[]'); return Array.isArray(l) ? l.filter(x => x?.id) : []; } catch { return []; }
}
function readDrafts(p: Patient): AestheticRecord[] {
  return rawDrafts(p.id).flatMap(d => {
    const saved = (p.aesthetic || []).find(x => x.id === d.id);
    if (saved?.deleted) return [];
    // Los retoques se pueden cargar también desde la lista: si la guardada es más nueva, valen los suyos.
    return [saved && saved.editedAt > d.editedAt ? { ...d, touchUps: saved.touchUps, nextMonths: saved.nextMonths, nextDate: saved.nextDate } : d];
  });
}
function putDraft(patientId: string, id: string, r: AestheticRecord | null) {
  try {
    const list = [...rawDrafts(patientId).filter(x => x.id !== id), ...(r ? [r] : [])];
    if (list.length) localStorage.setItem(draftKey(patientId), JSON.stringify(list)); else localStorage.removeItem(draftKey(patientId));
  } catch { /* sin espacio */ }
}

/** Sección "Estética" de la ficha del paciente: lista de fichas, edición e impresión. */
export const AestheticPanel: React.FC<{ patient: Patient; allPatients?: Patient[]; onSavePackages?: (list: SessionPackage[]) => void; onOpenDoc?: (templateId: string) => void; onSave: (list: AestheticRecord[]) => void; onSaveAttachments: (list: Attachment[]) => void; notify: Notify }> = ({ patient, allPatients, onSavePackages, onOpenDoc, onSave, onSaveAttachments, notify }) => {
  const profile = useDoctor();
  const list = (patient.aesthetic || []).filter(r => !r.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const [edit, setEdit] = useState<AestheticRecord | null>(null);
  const [print, setPrint] = useState<AestheticRecord | null>(null);
  const [touch, setTouch] = useState<AestheticRecord | null>(null);
  const [drafts, setDrafts] = useState<AestheticRecord[]>(() => readDrafts(patient));
  useEffect(() => setDrafts(readDrafts(patient)), [patient, edit]);
  const [compare, setCompare] = useState(false);
  const [lotsOpen, setLotsOpen] = useState(false);
  const expiring = expiringLots(profile.lots, 60).length;
  const photos = (patient.attachments || []).filter(a => !a.deleted && /^image\//.test(a.type));
  const defLang: AestheticLang = (isPt() || profile.country === 'BR') ? 'pt' : 'es';

  const save = (r: AestheticRecord, andPrint = false) => {
    const rec = { ...r, plan: r.plan.map(s => s.trim()).filter(Boolean), touchUps: touchUpsOf(r), editedAt: new Date().toISOString() };
    const all = patient.aesthetic || [];
    onSave(all.some(x => x.id === rec.id) ? all.map(x => (x.id === rec.id ? rec : x)) : [...all, rec]);
    logAccess('Guardó ficha de estética', { patient: patient.fullName });
    if (edit) putDraft(patient.id, r.id, null);
    setEdit(null);
    setTouch(null);
    notify('Ficha de estética guardada.', 'success');
    if (andPrint) setPrint(rec);
  };
  const remove = (r: AestheticRecord) => {
    if (!window.confirm(`¿Borrar la ficha de estética del ${isoToDisplay(r.date)}?`)) return;
    onSave((patient.aesthetic || []).map(x => (x.id === r.id ? { ...x, deleted: true, editedAt: new Date().toISOString() } : x)));
  };

  return (
    <div className="space-y-4">
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 flex items-center gap-2"><Sparkles size={18} className="text-fuchsia-600" /> Estética ({list.length})</h3>
        <div className="flex flex-wrap gap-2">
          {onOpenDoc ? <button onClick={() => onOpenDoc('presupuesto')} className="h-10 px-4 rounded-full ring-1 ring-slate-200 bg-white hover:bg-slate-50 text-sm font-bold flex items-center gap-1.5" data-testid="abrir-presupuesto"><Receipt size={16} /> Presupuesto</button> : null}
          {onOpenDoc ? <button onClick={() => onOpenDoc('cuidados-procedimiento')} className="h-10 px-4 rounded-full ring-1 ring-slate-200 bg-white hover:bg-slate-50 text-sm font-bold flex items-center gap-1.5"><HeartPulse size={16} /> Cuidados</button> : null}
          <button onClick={() => setLotsOpen(true)} className="h-10 px-4 rounded-full ring-1 ring-slate-200 bg-white hover:bg-slate-50 text-sm font-bold flex items-center gap-1.5" data-testid="abrir-lotes"><Boxes size={16} /> Lotes{expiring ? <span className="ml-0.5 rounded-full bg-amber-500 text-white text-[11px] px-1.5">{expiring}</span> : null}</button>
          {photos.length >= 2 && <button onClick={() => setCompare(true)} className="h-10 px-4 rounded-full ring-1 ring-slate-200 bg-white hover:bg-slate-50 text-sm font-bold flex items-center gap-1.5"><Columns2 size={16} /> Antes y después</button>}
          {list.length > 0 && <button onClick={() => setEdit(repeatRecord(patient, list[0]))} className="h-10 px-4 rounded-full ring-1 ring-fuchsia-300 text-fuchsia-700 bg-white hover:bg-fuchsia-50 text-sm font-bold flex items-center gap-1.5"><Repeat2 size={16} /> Repetir la última</button>}
          <button onClick={() => setEdit(newRecord(patient, defLang))} className="h-10 px-4 rounded-full bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-sm font-bold flex items-center gap-1.5"><Plus size={16} /> Nueva ficha</button>
        </div>
      </div>
      {edit ? null : drafts.map(draft => (
        <div key={draft.id} className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center gap-2 text-sm" data-testid="borrador-estetica">
          <span className="mr-auto text-amber-900"><b>Hay una ficha sin guardar</b> · <span>{isoToDisplay(draft.date)}</span></span>
          <button onClick={() => setEdit(draft)} className="h-10 px-4 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold">Seguir y guardar</button>
          <button onClick={() => { if (window.confirm('¿Descartar la ficha sin guardar?')) { putDraft(patient.id, draft.id, null); setDrafts(readDrafts(patient)); } }} className="h-10 px-4 rounded-full ring-1 ring-amber-300 bg-white text-sm font-bold">Descartar</button>
        </div>
      ))}
      {list.length === 0 ? (
        <p className="text-xs text-slate-500 mt-2">Rellenos, toxina botulínica y otros procedimientos. Los datos del paciente y su anamnesis se completan solos; la cara sale en blanco para marcar a mano y después puede subir la foto.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {list.map(r => (
            <li key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <b>{isoToDisplay(r.date)}</b>
                <span className="text-slate-600"> · {r.plan.length ? r.plan.join(', ') : 'sin procedimientos cargados'}</span>
                {r.toxin.length || r.filler.length ? <span className="text-xs text-slate-500"> · {r.filler.length ? `relleno en ${r.filler.length} zona(s)` : ''}{r.filler.length && r.toxin.length ? ', ' : ''}{r.toxin.length ? `toxina ${r.toxin.reduce((s, x) => s + (parseFloat(x.units.replace(',', '.')) || 0), 0)} U` : ''}</span> : null}
                <div className="flex flex-wrap gap-1.5 mt-1 empty:hidden">
                  {touchUpsOf(r).map(t => <span key={t.id} className={`text-xs font-semibold rounded-full px-2 py-0.5 ${t.done ? 'bg-emerald-50 text-emerald-700' : t.date < isoDay() ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}><span>{t.done ? 'Retoque hecho' : 'Retoque previsto'}</span> <span>{isoToDisplay(t.date)}</span></span>)}
                  {nextApplication(r) ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-fuchsia-50 text-fuchsia-700"><span>Próxima aplicación</span> <span>{isoToDisplay(nextApplication(r))}</span></span> : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setTouch(r)} className="px-2.5 py-1.5 rounded-lg border border-fuchsia-300 text-fuchsia-700 text-xs font-bold flex items-center gap-1 hover:bg-fuchsia-50"><Repeat size={13} /> Retoque</button>
                <button onClick={() => setPrint(r)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold flex items-center gap-1 hover:bg-slate-50"><Printer size={13} /> Imprimir</button>
                <button onClick={() => setEdit(drafts.find(d => d.id === r.id) || r)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold flex items-center gap-1 hover:bg-slate-50"><Pencil size={13} /> Abrir</button>
                <button onClick={() => remove(r)} className="px-2 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50" aria-label="Borrar ficha"><Trash2 size={13} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {compare && <BeforeAfter patient={patient} onClose={() => setCompare(false)} />}
      {lotsOpen && <LotsModal patients={allPatients || [patient]} products={PRODUCTS} onClose={() => setLotsOpen(false)} />}
      {touch && (
        <ModalShell title={`Retoque · ${patient.fullName}`} onClose={() => setTouch(null)} footer={<>
          <button onClick={() => setTouch(null)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancelar</button>
          <button onClick={() => save(touch)} className="px-4 py-2 text-sm font-bold rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 text-white">Guardar</button>
        </>}>
          <TouchUpSection rec={touch} onChange={patch => setTouch(x => (x ? { ...x, ...patch } : x))} />
        </ModalShell>
      )}
      {edit && <AestheticEditor patient={patient} rec={edit} onClose={changed => { setEdit(null); if (changed) notify('La ficha todavía no está guardada: quedó como borrador.', 'info'); }} onSave={save} onSaveAttachments={onSaveAttachments} notify={notify} />}
      {print && (
        <DocumentModal
          title="Ficha de estética"
          subtitle={`${patient.fullName} · ${isoToDisplay(print.date)}`}
          onClose={() => setPrint(null)}
          document={<AestheticDocument patient={patient} profile={profile} rec={print} />}
          place={{ placeId: print.placeId }}
          onRememberPlace={placeId => { onSave((patient.aesthetic || []).map(x => (x.id === print.id ? { ...x, placeId, editedAt: new Date().toISOString() } : x))); setPrint({ ...print, placeId }); }}
          fileTitle={safeFileName(`Ficha_estetica_${patient.fullName}_${isoToDisplay(print.date)}`)}
          sendTo={{ name: patient.fullName, phone: patient.phone, what: 'la ficha de estética' }}
          extraActions={
            <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold" role="group" aria-label="Idioma del documento">
              {(['es', 'pt'] as AestheticLang[]).map(l => (
                <button key={l} onClick={() => setPrint({ ...print, lang: l })} className={`px-2.5 py-1.5 ${print.lang === l ? 'bg-fuchsia-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}>{l === 'es' ? 'Español' : 'Português'}</button>
              ))}
            </div>
          }
        />
      )}
    </div>
    {onSavePackages ? <PackagesPanel patient={patient} onSave={onSavePackages} notify={notify} /> : null}
    </div>
  );
};

const YesNoPick: React.FC<{ value: YesNo; onChange: (v: YesNo) => void }> = ({ value, onChange }) => (
  <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs font-bold shrink-0">
    {([['si', 'Sí'], ['no', 'No']] as Array<[YesNo, string]>).map(([v, l]) => (
      <button key={v} type="button" onClick={() => onChange(value === v ? '' : v)} className={`px-2.5 py-1 ${value === v ? (v === 'si' ? 'bg-amber-500 text-white' : 'bg-teal-600 text-white') : 'bg-white text-slate-600 hover:bg-slate-50'}`}>{l}</button>
    ))}
  </div>
);

const AestheticEditor: React.FC<{
  patient: Patient; rec: AestheticRecord; onClose: (changed: boolean) => void; onSave: (r: AestheticRecord, andPrint?: boolean) => void;
  onSaveAttachments: (list: Attachment[]) => void; notify: Notify;
}> = ({ patient, rec, onClose, onSave, onSaveAttachments, notify }) => {
  const [r, setR] = useState<AestheticRecord>(() => ({ ...rec, plan: Array.from({ length: 8 }, (_, i) => rec.plan[i] || '') }));
  const set = (patch: Partial<AestheticRecord>) => setR(prev => ({ ...prev, ...patch }));
  // Cada cambio queda en el borrador: cerrar con la X, «Cancelar» o recargar la página no pierde lo escrito.
  const start = useRef(r);
  const wasDraft = useRef(rawDrafts(patient.id).some(d => d.id === rec.id));
  const changed = r !== start.current;
  useEffect(() => { if (r !== start.current) putDraft(patient.id, r.id, r); }, [r, patient.id]);
  const close = () => onClose(changed || wasDraft.current);
  const pt = r.lang === 'pt' ? 1 : 0;
  const [signing, setSigning] = useState(false);
  const [extraF, setExtraF] = useState('');
  const [extraT, setExtraT] = useState('');
  const [moreF, setMoreF] = useState<string[]>(() => rec.filler.map(f => f.region).filter(x => !FILLER_REGIONS.some(y => y[0] === x)));
  const [moreT, setMoreT] = useState<string[]>(() => rec.toxin.map(f => f.region).filter(x => !TOXIN_REGIONS.some(y => y[0] === x)));
  const fillerRegions = [...FILLER_REGIONS.map(x => x[0]), ...moreF];
  const toxinRegions = [...TOXIN_REGIONS.map(x => x[0]), ...moreT];
  const addRegion = (txt: string, list: string[], setList: (v: string[]) => void, clear: () => void) => {
    const t = txt.trim();
    if (t && !list.includes(t)) setList([...list, t]);
    clear();
  };
  const regionLabel = (list: Array<[string, string]>, region: string) => list.find(x => x[0] === region)?.[pt] || region;
  const setFiller = (region: string, patch: Partial<FillerRow>) => setR(prev => {
    const cur = prev.filler.find(f => f.region === region) || { region, product: '', volume: '' };
    const next = { ...cur, ...patch };
    const rest = prev.filler.filter(f => f.region !== region);
    return { ...prev, filler: next.product.trim() || next.volume.trim() ? [...rest, next].sort((a, b) => fillerRegions.indexOf(a.region) - fillerRegions.indexOf(b.region)) : rest };
  });
  const setToxin = (region: string, units: string) => setR(prev => {
    const rest = prev.toxin.filter(f => f.region !== region);
    const row: ToxinRow = { region, units };
    return { ...prev, toxin: units.trim() ? [...rest, row].sort((a, b) => toxinRegions.indexOf(a.region) - toxinRegions.indexOf(b.region)) : rest };
  });
  const setPay = (id: string, patch: Partial<AestheticPayment>) => set({ payments: r.payments.map(p => (p.id === id ? { ...p, ...patch } : p)) });
  const totalUnits = r.toxin.reduce((s, x) => s + (parseFloat(x.units.replace(',', '.')) || 0), 0);

  return (
    <ModalShell
      title={`Ficha de estética · ${patient.fullName}`}
      onClose={close}
      wide
      footer={
        <>
          <button onClick={close} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg">Cancelar</button>
          <button onClick={() => onSave({ ...r, plan: r.plan })} className="px-4 py-2 text-sm font-bold rounded-lg border border-fuchsia-300 text-fuchsia-700 hover:bg-fuchsia-50">Guardar</button>
          <button onClick={() => onSave({ ...r, plan: r.plan }, true)} className="px-4 py-2 text-sm font-bold rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 text-white flex items-center gap-1.5"><Printer size={15} /> Guardar e imprimir</button>
        </>
      }
    >
      <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label><span className={labelCls}>Fecha</span><input type="date" className={inputCls} value={r.date} onChange={e => set({ date: e.target.value })} /></label>
          <label><span className={labelCls}>Idioma de la ficha</span>
            <select className={inputCls} value={r.lang} onChange={e => set({ lang: e.target.value as AestheticLang })}><option value="es">Español</option><option value="pt">Português</option></select>
          </label>
          <label className="col-span-2"><span className={labelCls}>Curso (si atiende en un curso o capacitación)</span><input className={inputCls} value={r.course || ''} onChange={e => set({ course: e.target.value })} /></label>
          <label className="col-span-2"><span className={labelCls}>Dirección</span><input className={inputCls} value={r.address || ''} onChange={e => set({ address: e.target.value })} /></label>
          <label><span className={labelCls}>E-mail</span><input type="email" className={inputCls} value={r.email || ''} onChange={e => set({ email: e.target.value })} /></label>
          <label><span className={labelCls}>{pt ? 'CPF' : 'Otro documento (CPF…)'}</span><input className={inputCls} value={r.doc2 || ''} onChange={e => set({ doc2: e.target.value })} /></label>
        </div>
        <p className="text-[11px] text-slate-500">Nombre, documento, nacimiento, sexo y teléfono se toman de la ficha del paciente.</p>
        <label className="block"><span className={labelCls}>Motivo / queja principal</span><input className={inputCls} value={r.complaint || ''} onChange={e => set({ complaint: e.target.value })} /></label>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3">
        <h4 className="font-bold text-sm text-slate-900 mb-2">Planificación y procedimientos a realizar</h4>
        <div className="grid sm:grid-cols-2 gap-2">
          {r.plan.map((v, i) => (
            <label key={i} className="flex items-center gap-2 text-sm"><b className="w-5 text-right text-slate-500">{i + 1})</b><input className={inputCls} value={v} onChange={e => set({ plan: r.plan.map((x, j) => (j === i ? e.target.value : x)) })} /></label>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3">
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-bold text-sm text-slate-900">Presupuesto y forma de pago</h4>
          <button onClick={() => set({ payments: [...r.payments, { id: uid('pg'), date: isoToday(), amount: '', method: '', receivedBy: '' }] })} className="text-xs font-bold text-fuchsia-700 flex items-center gap-1"><Plus size={14} /> Agregar pago</button>
        </div>
        {r.payments.length === 0 ? <p className="text-xs text-slate-500">Sin pagos cargados (en la hoja salen renglones en blanco).</p> : (
          <div className="space-y-2">
            {r.payments.map(p => (
              <div key={p.id} className="grid grid-cols-2 sm:grid-cols-[130px_1fr_1fr_1fr_auto] gap-2 items-center">
                <input type="date" className={inputCls} value={p.date} onChange={e => setPay(p.id, { date: e.target.value })} aria-label="Fecha del pago" />
                <input className={inputCls} value={p.amount} onChange={e => setPay(p.id, { amount: e.target.value })} placeholder="Valor (ej. R$ 1.200)" aria-label="Valor" />
                <input className={inputCls} value={p.method} onChange={e => setPay(p.id, { method: e.target.value })} placeholder="Forma de pago" list="aes-methods" aria-label="Forma de pago" />
                <input className={inputCls} value={p.receivedBy} onChange={e => setPay(p.id, { receivedBy: e.target.value })} placeholder="Recibido por" aria-label="Recibido por" />
                <button onClick={() => set({ payments: r.payments.filter(x => x.id !== p.id) })} className="p-2 text-red-600 hover:bg-red-50 rounded-lg justify-self-start" aria-label="Quitar pago"><X size={15} /></button>
              </div>
            ))}
            <datalist id="aes-methods">{['Efectivo', 'Tarjeta de crédito', 'Tarjeta de débito', 'Transferencia', 'PIX', 'Cuotas'].map(m => <option key={m} value={m} />)}</datalist>
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3">
        <h4 className="font-bold text-sm text-slate-900 mb-1">Rostro y cuerpo: tocá donde aplicaste</h4>
        <p className="text-[11px] text-slate-500 mb-3">Elegí el gesto y el ángulo (o el cuerpo). Cada toque deja un punto con el producto, la dosis y el lote. Tocá un punto para cambiarlo o borrarlo.</p>
        <FaceMap points={r.points || []} onChange={pts => set({ points: pts })}
          products={[...new Set([...(patient.aesthetic || []).flatMap(x => (x.points || []).map(p => p.product)), r.toxinBrand || '', ...PRODUCTS].map(x => x.trim()).filter(Boolean))]} />
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="bg-white rounded-xl border border-slate-200 p-3">
          <h4 className="font-bold text-sm text-slate-900 mb-2">Relleno con ácido hialurónico</h4>
          <label className="block mb-2"><span className={labelCls}>Fecha de aplicación</span><input type="date" className={inputCls} value={r.fillerDate || ''} onChange={e => set({ fillerDate: e.target.value })} /></label>
          <div className="grid grid-cols-[1fr_1fr_80px] gap-1.5 text-xs font-bold text-slate-500 mb-1"><span>Región</span><span>Producto</span><span>Volumen</span></div>
          <div className="space-y-1.5">
            {fillerRegions.map(reg => { const f = r.filler.find(x => x.region === reg); return (
              <div key={reg} className="grid grid-cols-[1fr_1fr_80px] gap-1.5 items-center">
                <span className="text-xs text-slate-700">{regionLabel(FILLER_REGIONS, reg)}</span>
                <input className={inputCls} value={f?.product || ''} onChange={e => setFiller(reg, { product: e.target.value })} aria-label={`Producto ${reg}`} />
                <input className={inputCls} value={f?.volume || ''} onChange={e => setFiller(reg, { volume: e.target.value })} placeholder="ml" aria-label={`Volumen ${reg}`} />
              </div>
            ); })}
          </div>
          <div className="flex gap-2 mt-2">
            <input className={inputCls} value={extraF} onChange={e => setExtraF(e.target.value)} placeholder="Otra región…" />
            <button onClick={() => addRegion(extraF, moreF, setMoreF, () => setExtraF(''))} className="px-3 text-xs font-bold text-fuchsia-700 border border-fuchsia-200 rounded-lg">Agregar</button>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-3">
          <h4 className="font-bold text-sm text-slate-900 mb-2">Toxina botulínica</h4>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <label><span className={labelCls}>Fecha de aplicación</span><input type="date" className={inputCls} value={r.toxinDate || ''} onChange={e => set({ toxinDate: e.target.value })} /></label>
            <label><span className={labelCls}>Marca</span><input className={inputCls} value={r.toxinBrand || ''} onChange={e => set({ toxinBrand: e.target.value })} /></label>
            <label><span className={labelCls}>Lote</span><input className={inputCls} value={r.toxinLot || ''} onChange={e => set({ toxinLot: e.target.value })} /></label>
          </div>
          <div className="space-y-1.5">
            {toxinRegions.map(reg => (
              <div key={reg} className="grid grid-cols-[1fr_90px] gap-1.5 items-center">
                <span className="text-xs text-slate-700">{regionLabel(TOXIN_REGIONS, reg)}</span>
                <input className={inputCls} inputMode="decimal" value={r.toxin.find(x => x.region === reg)?.units || ''} onChange={e => setToxin(reg, e.target.value)} placeholder="U" aria-label={`Unidades ${reg}`} />
              </div>
            ))}
            <div className="grid grid-cols-[1fr_90px] gap-1.5 items-center font-bold text-sm border-t pt-1.5"><span>Total de unidades</span><span className="px-2.5">{totalUnits || '—'}</span></div>
          </div>
          <div className="flex gap-2 mt-2">
            <input className={inputCls} value={extraT} onChange={e => setExtraT(e.target.value)} placeholder="Otro músculo o zona…" />
            <button onClick={() => addRegion(extraT, moreT, setMoreT, () => setExtraT(''))} className="px-3 text-xs font-bold text-fuchsia-700 border border-fuchsia-200 rounded-lg">Agregar</button>
          </div>
        </section>
      </div>

      <TouchUpSection rec={r} onChange={set} />

      <section className="bg-white rounded-xl border border-slate-200 p-3">
        <h4 className="font-bold text-sm text-slate-900">Anamnesis</h4>
        <p className="text-[11px] text-slate-500 mb-2">Lo que ya figura en la ficha del paciente (antecedentes, alergias, medicación) viene completado. Revíselo con el paciente.</p>
        <div className="divide-y divide-slate-100">
          {AESTHETIC_QUESTIONS.map(([k, es, ptq, detail]) => {
            const a = r.anamnesis[k] || { a: '' as YesNo, d: '' };
            const setA = (patch: Partial<typeof a>) => set({ anamnesis: { ...r.anamnesis, [k]: { ...a, ...patch } } });
            if (k === 'embarazo' && patient.gender === 'M') return null;
            return (
              <div key={k} className="py-1.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                <span className="text-sm text-slate-800 sm:w-1/2">{pt ? ptq : es}</span>
                <YesNoPick value={a.a} onChange={v => setA({ a: v })} />
                {detail || a.d ? <input className={inputCls} value={a.d} onChange={e => setA({ d: e.target.value })} placeholder="Detalle" aria-label={`Detalle: ${es}`} /> : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3" data-testid="firma-estetica">
        <div className="mr-auto">
          <div className="font-bold text-slate-900 text-sm">Consentimiento firmado</div>
          <div className="text-xs text-slate-500">{r.signature ? `Firmó en pantalla el ${new Date(r.signature.at).toLocaleString()}` : 'El paciente lee el consentimiento y firma con el dedo en la tablet o el celular.'}</div>
        </div>
        {r.signature ? <img src={r.signature.img} alt="Firma del paciente" className="h-12 border-b border-slate-400" /> : null}
        <button type="button" onClick={() => setSigning(true)} className="h-10 px-4 rounded-full ring-1 ring-fuchsia-300 text-fuchsia-700 bg-white hover:bg-fuchsia-50 text-sm font-bold flex items-center gap-1.5"><PenLine size={16} /> {r.signature ? 'Firmar de nuevo' : 'Firmar en pantalla'}</button>
        {r.signature ? <button type="button" onClick={() => set({ signature: undefined })} className="text-xs font-bold text-red-600">Quitar</button> : null}
        {signing ? <SignaturePad who={patient.fullName} onClose={() => setSigning(false)} onDone={img => { set({ signature: { img, at: new Date().toISOString() } }); setSigning(false); }} /> : null}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-3">
        <label className="block"><span className={labelCls}>Observaciones</span><textarea rows={3} className={inputCls} value={r.notes || ''} onChange={e => set({ notes: e.target.value })} /></label>
      </section>

      <AttachmentsPanel
        patient={patient}
        onChange={onSaveAttachments}
        notify={notify}
        admissionId={`aes:${r.id}`}
        date={isoToDisplay(r.date)}
        title="Foto de la ficha marcada y fotos antes / después"
        emptyText="Después de marcar la cara a mano en la hoja impresa, sáquele una foto y súbala acá. También puede subir fotos de antes y después."
      />
    </ModalShell>
  );
};
