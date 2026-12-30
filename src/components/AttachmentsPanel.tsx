import React, { useEffect, useRef, useState } from 'react';
import { Camera, Smartphone, ChevronLeft, ChevronRight, Cloud, CloudOff, Download, FileText, FlaskConical, Loader2, Paperclip, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Attachment, Patient } from '../types/clinical';
import { allowedType, fileState, getFile, prepareFile, removeFile, saveFile } from '../services/attachments';
import { isTouchDevice } from '../services/pdfShare';
import { todayStr } from '../utils/format';
import { logAccess } from '../services/accessLog';
import { PhonePhotoQR } from './PhonePhotoQR';
import { BeforeAfter } from './BeforeAfter';
import { ImageReportModal } from './ImageReportModal';
import { aliveReports, reportOf, studyLabel } from '../data/imageReport';
import type { ImageReport } from '../data/imageReport';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;

const KINDS: { id: Attachment['kind']; label: string }[] = [
  { id: 'foto', label: 'Foto clínica' },
  { id: 'estudio', label: 'Estudio' },
  { id: 'documento', label: 'Documento' },
  { id: 'otro', label: 'Otro' },
];
const kindLabel = (k: Attachment['kind']) => KINDS.find(x => x.id === k)?.label || 'Otro';
const isImage = (a: Attachment) => /^image\//.test(a.type);
const sizeLabel = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const newId = () => `adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/**
 * Fotos y estudios adjuntos del paciente.
 * `date` = fecha de la consulta o del día de internación: lo que se adjunta lleva esa fecha y se muestra primero.
 */
export const AttachmentsPanel: React.FC<{
  patient: Patient;
  onChange: (list: Attachment[]) => void;
  notify: Notify;
  date?: string;                     // dd/mm/aaaa
  admissionId?: string | number;
  title?: string;
  showAll?: boolean;                 // ficha del paciente: todos los adjuntos juntos
  emptyText?: string;
  /** «Leer valores»: pasa un informe de laboratorio (foto o PDF) al laboratorio del paciente. */
  onReadLab?: (a: Attachment) => void;
  /** «Hacer informe»: el médico informa el estudio de la foto o el PDF. */
  onReports?: (list: ImageReport[]) => void;
}> = ({ patient, onChange, notify, date = todayStr(), admissionId, title = 'Fotos y estudios adjuntos', showAll, emptyText, onReadLab, onReports }) => {
  const [report, setReport] = useState<{ attachment?: Attachment; reportId?: string } | null>(null);
  const linked = new Set((patient.labResults || []).filter(r => !r.deleted).flatMap(r => r.attachmentIds || []));
  const all = (patient.attachments || []).filter(a => !a.deleted).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const here = showAll ? all : all.filter(a => (admissionId != null ? String(a.admissionId) === String(admissionId) : a.date === date));
  const others = all.filter(a => !here.includes(a));
  const [showOthers, setShowOthers] = useState(false);
  const [busy, setBusy] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [qr, setQr] = useState(false);
  const [compare, setCompare] = useState(false);
  const imgCount = all.filter(isImage).length;
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(patient.attachments || []);
  latest.current = patient.attachments || [];
  const touch = isTouchDevice();

  const add = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setBusy(n => n + list.length);
    const added: Attachment[] = [];
    for (const f of list) {
      try {
        const p = await prepareFile(f);
        const id = newId();
        await saveFile(id, patient.id, p.blob);
        const now = new Date().toISOString();
        added.push({
          id, name: p.name, type: p.type, size: p.size, thumb: p.thumb,
          kind: /^image\//.test(p.type) ? 'foto' : /pdf/.test(p.type) ? 'estudio' : 'documento',
          note: '', date, ...(admissionId != null ? { admissionId } : {}), createdAt: now, editedAt: now,
        });
      } catch (e) {
        notify((e as Error)?.message || `No se pudo adjuntar ${f.name}.`, 'error');
      } finally { setBusy(n => n - 1); }
    }
    if (added.length) {
      onChange([...latest.current, ...added]);
      notify(added.length === 1 ? 'Archivo adjuntado.' : `${added.length} archivos adjuntados.`, 'success');
    }
  };

  const update = (id: string, patch: Partial<Attachment>) =>
    onChange(latest.current.map(a => (a.id === id ? { ...a, ...patch, editedAt: new Date().toISOString() } : a)));
  const remove = (a: Attachment) => {
    if (!window.confirm(`¿Borrar "${a.note || a.name}"? Se borra de este equipo y del Drive.`)) return;
    update(a.id, { deleted: true, thumb: undefined });
    void removeFile(a.id);
    setViewer(null);
  };

  // Pegar una captura con Ctrl+V mientras el panel está en pantalla (PC).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return;
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length) { e.preventDefault(); void add(files); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  /** Informes cuya imagen se borró: se siguen viendo desde la ficha. */
  const orphans = onReports && showAll ? aliveReports(patient).filter(r => !r.attachmentIds.some(id => all.some(a => a.id === id))) : [];
  const shown = showOthers ? [...here, ...others] : here;
  const card = (a: Attachment) => (
    <AttachmentCard key={a.id} a={a} patientId={patient.id} onOpen={() => setViewer(shown.indexOf(a))} onPatch={p => update(a.id, p)} onRemove={() => remove(a)}
      inLab={linked.has(a.id)} onReadLab={onReadLab && (isImage(a) || /pdf/.test(a.type)) ? () => onReadLab(a) : undefined}
      report={reportOf(patient, a.id)} onReport={onReports && (isImage(a) || /pdf/.test(a.type)) ? () => setReport({ attachment: a }) : undefined} />
  );

  return (
    <section
      className={`bg-white rounded-xl border p-4 space-y-3 transition ${drag ? 'border-teal-500 ring-2 ring-teal-200' : 'border-slate-200'}`}
      data-testid="adjuntos"
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2"><Paperclip size={16} className="text-teal-600" /> {title}{all.length ? <span className="text-xs font-semibold text-slate-500">({all.length})</span> : null}</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => camRef.current?.click()} className="bg-teal-700 hover:bg-teal-800 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Camera size={15} /> {touch ? 'Tomar foto' : 'Foto'}</button>
          {showAll && imgCount >= 2 && <button type="button" onClick={() => setCompare(true)} className="border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold">Antes y después</button>}
          {!touch && <button type="button" onClick={() => setQr(true)} className="bg-night-900 hover:bg-night-800 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Smartphone size={15} /> Foto con el celular</button>}
          <button type="button" onClick={() => fileRef.current?.click()} className="border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Paperclip size={15} /> Adjuntar archivo</button>
        </div>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Tomar foto" onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
        <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.txt" multiple className="hidden" aria-label="Adjuntar archivo" onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
      </div>
      {compare && <BeforeAfter patient={patient} onClose={() => setCompare(false)} />}
      {qr && <PhonePhotoQR patient={patient} onClose={() => setQr(false)} />}
      {!touch ? <p className="text-[11px] text-slate-500 -mt-1">También puede arrastrar archivos acá o pegar una captura con Ctrl+V.</p> : null}

      {busy > 0 ? <p className="text-xs text-teal-800 flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> Guardando {busy} archivo(s)…</p> : null}

      {here.length ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">{here.map(card)}</div>
      ) : (
        <p className="text-xs text-slate-400">{emptyText || <>{showAll ? 'Todavía no hay adjuntos.' : admissionId != null ? 'Sin adjuntos en esta internación.' : 'Sin adjuntos en esta fecha.'} Fotos de lesiones, resultados de laboratorio, placas, informes…</>}</p>
      )}

      {others.length ? (
        <div>
          <button type="button" onClick={() => setShowOthers(!showOthers)} className="text-xs font-bold text-teal-700 hover:underline">
            {showOthers ? 'Ocultar los anteriores' : `Ver adjuntos anteriores del paciente (${others.length})`}
          </button>
          {showOthers ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-2">{others.map(card)}</div> : null}
        </div>
      ) : null}

      {orphans.length ? (
        <div className="text-xs space-y-1">
          <div className="font-bold text-slate-700">Informes sin imagen</div>
          {orphans.map(r => <button key={r.id} type="button" onClick={() => setReport({ reportId: r.id })} className="flex items-center gap-1 text-teal-700 font-semibold hover:underline"><FileText size={13} /> <span>{studyLabel(r)}</span> <span>{r.date}</span></button>)}
        </div>
      ) : null}
      {report && onReports ? <ImageReportModal patient={patient} attachment={report.attachment} reportId={report.reportId} onChange={onReports} onClose={() => setReport(null)} notify={notify} /> : null}

      {viewer !== null && shown[viewer] ? (
        <AttachmentViewer list={shown} index={viewer} patientId={patient.id} onIndex={setViewer} onClose={() => setViewer(null)} onRemove={remove} />
      ) : null}
    </section>
  );
};

const AttachmentCard: React.FC<{ a: Attachment; patientId: string; onOpen: () => void; onPatch: (p: Partial<Attachment>) => void; onRemove: () => void; inLab?: boolean; onReadLab?: () => void; report?: ImageReport; onReport?: () => void }> = ({ a, onOpen, onPatch, onRemove, inLab, onReadLab, report, onReport }) => {
  const [state, setState] = useState<'local' | 'subido' | 'remoto' | ''>('');
  useEffect(() => {
    let alive = true;
    const check = () => fileState(a.id).then(s => alive && setState(s)).catch(() => undefined);
    void check();
    window.addEventListener('careapp:files-uploaded', check);
    return () => { alive = false; window.removeEventListener('careapp:files-uploaded', check); };
  }, [a.id]);
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50" data-testid="adjunto">
      <button type="button" onClick={onOpen} className="relative aspect-[4/3] bg-slate-100 flex items-center justify-center overflow-hidden" title="Ver" aria-label={`Ver ${a.note || a.name}`}>
        {a.thumb ? <img src={a.thumb} alt={a.note || a.name} className="w-full h-full object-cover" /> : (
          <span className="flex flex-col items-center gap-1 text-slate-500 px-2 text-center"><FileText size={30} className={/pdf/.test(a.type) ? 'text-red-600' : 'text-slate-500'} /><span className="text-[10px] break-all line-clamp-2">{a.name}</span></span>
        )}
        <span className="absolute top-1 left-1 bg-white/90 text-[10px] font-bold text-slate-700 rounded px-1.5 py-0.5">{a.date}</span>
        {state === 'local' ? <span className="absolute top-1 right-1 bg-amber-100 text-amber-800 rounded p-0.5" title="Guardado en este equipo; falta subirlo a Drive"><CloudOff size={12} /></span> : null}
        {state === 'subido' ? <span className="absolute top-1 right-1 bg-white/90 text-teal-700 rounded p-0.5" title="Guardado también en su Drive"><Cloud size={12} /></span> : null}
      </button>
      <div className="p-2 space-y-1.5">
        <input value={a.note || ''} onChange={e => onPatch({ note: e.target.value })} placeholder="Descripción (ej.: Rx tórax)" aria-label="Descripción del adjunto" className="w-full border border-slate-200 rounded-md px-2 py-1 text-xs bg-white" />
        <div className="flex items-center gap-1">
          <select value={a.kind} onChange={e => onPatch({ kind: e.target.value as Attachment['kind'] })} aria-label="Tipo de adjunto" className="flex-1 min-w-0 border border-slate-200 rounded-md px-1 py-1 text-[11px] bg-white">
            {KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <button type="button" onClick={onRemove} className="p-1 text-slate-400 hover:text-red-600" title="Borrar" aria-label={`Borrar ${a.note || a.name}`}><Trash2 size={14} /></button>
        </div>
        {inLab ? <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1"><FlaskConical size={12} /> Valores en Laboratorio</div>
          : onReadLab ? <button type="button" onClick={onReadLab} className="w-full text-[11px] font-bold text-blue-700 ring-1 ring-blue-200 rounded-md py-1 flex items-center justify-center gap-1 hover:bg-blue-50"><FlaskConical size={12} /> Leer valores de laboratorio</button> : null}
        {onReport && !inLab ? (
          <button type="button" onClick={onReport} data-testid="hacer-informe" className={'w-full text-[11px] font-bold rounded-md py-1 flex items-center justify-center gap-1 ring-1 ' + (report?.status === 'confirmado' ? 'text-emerald-800 ring-emerald-300 bg-emerald-50' : report ? 'text-amber-800 ring-amber-300 bg-amber-50' : 'text-slate-700 ring-slate-300 bg-white hover:bg-slate-50')}>
            <FileText size={12} /> {report?.status === 'confirmado' ? 'Ver informe' : report ? 'Informe en borrador' : 'Hacer informe'}
          </button>
        ) : null}
      </div>
    </div>
  );
};

const AttachmentViewer: React.FC<{ list: Attachment[]; index: number; patientId: string; onIndex: (i: number) => void; onClose: () => void; onRemove: (a: Attachment) => void }> = ({ list, index, patientId, onIndex, onClose, onRemove }) => {
  const a = list[index];
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    let alive = true;
    let made = '';
    setUrl(''); setErr(''); setZoom(false);
    logAccess('Abrió adjunto', { patientId, detail: a.note || a.name });
    getFile(a.id, patientId)
      .then(b => { if (!alive) return; made = URL.createObjectURL(b.type ? b : new Blob([b], { type: allowedType(a.name, a.type) || 'application/octet-stream' })); setUrl(made); })
      .catch(e => alive && setErr((e as Error)?.message || String(e)));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [a.id, a.type, patientId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowRight' && index < list.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [index, list.length, onClose, onIndex]);

  const btn = 'p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10';
  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/95 flex flex-col" data-testid="visor-adjunto" role="dialog" aria-label="Ver adjunto">
      <div className="flex items-center gap-2 px-3 py-2 text-white">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm truncate">{a.note || a.name}</div>
          <div className="text-[11px] text-white/60">{kindLabel(a.kind)} · {a.date} · {sizeLabel(a.size)} · {index + 1} de {list.length}</div>
        </div>
        {isImage(a) && url ? <button type="button" onClick={() => setZoom(!zoom)} className={btn} title={zoom ? 'Ajustar a la pantalla' : 'Ver en tamaño real'}>{zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}</button> : null}
        {url ? <a href={url} download={a.name} className={btn} title="Descargar"><Download size={18} /></a> : null}
        <button type="button" onClick={() => onRemove(a)} className={btn} title="Borrar"><Trash2 size={18} /></button>
        <button type="button" onClick={onClose} className={btn} title="Cerrar" aria-label="Cerrar visor"><X size={20} /></button>
      </div>
      <div className={`flex-1 min-h-0 relative flex ${zoom ? 'overflow-auto' : 'items-center justify-center overflow-hidden'} p-2`}>
        {err ? <p className="text-sm text-white/80 max-w-md text-center m-auto">{err}</p> : !url ? <Loader2 size={28} className="animate-spin text-white/70 m-auto" /> :
          isImage(a) ? <img src={url} alt={a.note || a.name} onClick={() => setZoom(!zoom)} className={zoom ? 'max-w-none cursor-zoom-out' : 'max-w-full max-h-full object-contain cursor-zoom-in'} /> :
          /pdf/.test(a.type) ? <iframe src={url} title={a.name} className="w-full h-full bg-white rounded" /> :
          <a href={url} download={a.name} className="m-auto bg-white text-slate-900 rounded-xl px-4 py-3 text-sm font-bold flex items-center gap-2"><Download size={16} /> Descargar {a.name}</a>}
        {index > 0 ? <button type="button" onClick={() => onIndex(index - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-2" aria-label="Anterior"><ChevronLeft size={22} /></button> : null}
        {index < list.length - 1 ? <button type="button" onClick={() => onIndex(index + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-2" aria-label="Siguiente"><ChevronRight size={22} /></button> : null}
      </div>
    </div>
  );
};

/**
 * Botón "Foto" junto a un cuadro de laboratorio o imágenes (internación).
 * Lo que se adjunta queda en los adjuntos del paciente, con la fecha del día y la descripción indicada,
 * y se muestra en miniatura debajo del cuadro.
 */
export const StudyPhotos: React.FC<{
  patient: Patient;
  onChange: (list: Attachment[]) => void;
  notify: Notify;
  date: string;                      // dd/mm/aaaa
  admissionId: string | number;
  note: string;                      // "Laboratorio" | "Imágenes"
  onAdded?: (ids: string[]) => void;
}> = ({ patient, onChange, notify, date, admissionId, note, onAdded }) => {
  const [busy, setBusy] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(patient.attachments || []);
  latest.current = patient.attachments || [];
  const list = (patient.attachments || [])
    .filter(a => !a.deleted && String(a.admissionId) === String(admissionId) && a.date === date && (a.note || '').startsWith(note))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const add = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    setBusy(n => n + arr.length);
    const added: Attachment[] = [];
    for (const f of arr) {
      try {
        const p = await prepareFile(f);
        const id = newId();
        await saveFile(id, patient.id, p.blob);
        const now = new Date().toISOString();
        added.push({ id, name: p.name, type: p.type, size: p.size, thumb: p.thumb, kind: 'estudio', note, date, admissionId, createdAt: now, editedAt: now });
      } catch (e) {
        notify((e as Error)?.message || `No se pudo adjuntar ${f.name}.`, 'error');
      } finally { setBusy(n => n - 1); }
    }
    if (added.length) {
      onChange([...latest.current, ...added]);
      onAdded?.(added.map(a => a.id));
      notify(added.length === 1 ? 'Foto guardada.' : `${added.length} archivos adjuntados.`, 'success');
    }
  };
  const remove = (a: Attachment) => {
    if (!window.confirm(`¿Borrar "${a.note || a.name}"? Se borra de este equipo y del Drive.`)) return;
    onChange(latest.current.map(x => (x.id === a.id ? { ...x, deleted: true, thumb: undefined, editedAt: new Date().toISOString() } : x)));
    void removeFile(a.id);
    setViewer(null);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 mt-1.5">
      <button type="button" onClick={() => fileRef.current?.click()} className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg border border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100 flex items-center gap-1.5" title="Saque una foto del resultado o elija una foto o PDF guardado">
        {busy > 0 ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />} Cargar foto o PDF
      </button>
      <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" multiple className="hidden" aria-label={`Foto de ${note.toLowerCase()}`} onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
      {list.map((a, i) => (
        <span key={a.id} className="relative" data-testid="foto-estudio">
          <button type="button" onClick={() => setViewer(i)} className="w-14 h-14 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center" title="Ver" aria-label={`Ver ${a.note || a.name}`}>
            {a.thumb ? <img src={a.thumb} alt={a.note || a.name} className="w-full h-full object-cover" /> : <FileText size={22} className={/pdf/.test(a.type) ? 'text-red-600' : 'text-slate-500'} />}
          </button>
          <button type="button" onClick={() => remove(a)} className="absolute -top-1.5 -right-1.5 bg-white border border-slate-300 rounded-full p-0.5 text-slate-500 hover:text-red-600" title="Borrar" aria-label={`Borrar ${a.note || a.name}`}><X size={11} /></button>
        </span>
      ))}
      {viewer !== null && list[viewer] ? (
        <AttachmentViewer list={list} index={viewer} patientId={patient.id} onIndex={setViewer} onClose={() => setViewer(null)} onRemove={remove} />
      ) : null}
    </div>
  );
};

/** Cambia la fecha de los adjuntos indicados (cuando se corrige la fecha del día en el que se sacaron). */
export function redateAttachments(list: Attachment[], ids: string[], date: string): Attachment[] {
  if (!ids.length) return list;
  const now = new Date().toISOString();
  return list.map(a => (ids.includes(a.id) && a.date !== date ? { ...a, date, editedAt: now } : a));
}
