import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, FileUp, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Attachment, Patient } from '../types/clinical';
import { LAB_DEFS, LAB_BY_KEY, LAB_GROUPS, level, refText } from '../data/labs';
import type { LabResult } from '../data/labs';
import { getFile, prepareFile, removeFile, saveFile } from '../services/attachments';
import type { PreparedFile } from '../services/attachments';
import { nameMismatch, readLabReport, readerEngine } from '../services/labReader';
import type { LabReading } from '../services/labReader';
import { engineInfo } from '../services/aiEngines';
import { ModalShell } from './HospitalShared';
import { todayStr } from '../utils/format';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white';
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const CELL = { ok: 'bg-emerald-50 text-emerald-900', near: 'bg-amber-50 text-amber-900', far: 'bg-rose-50 text-rose-900 font-bold', none: '' } as const;

/** `removedIds`: adjuntos que ya estaban en la ficha y se borraron al guardar (para ahorrar espacio). */
export interface LabReadSaved { result: LabResult; attachments: Attachment[]; removedIds?: string[] }

/** Marca como borrados los adjuntos que se quitaron al pasar el laboratorio a la ficha. */
export const dropAttachments = (list: Attachment[] = [], ids: string[] = []) =>
  ids.length ? list.map(a => (ids.includes(a.id) ? { ...a, deleted: true, thumb: undefined, editedAt: new Date().toISOString() } : a)) : list;

/**
 * Foto o PDF de un laboratorio → la IA lee los valores → el médico confirma → queda en el laboratorio
 * del paciente (un solo lugar que ven la consulta, la ficha, la internación y los seguimientos)
 * y el informe queda adjunto en Fotos del paciente.
 */
export const LabReadModal: React.FC<{
  patient: Patient;
  onClose: () => void;
  onSave: (s: LabReadSaved) => void;
  notify: Notify;
  /** Archivos ya elegidos (p. ej. desde el celular). */
  files?: File[];
  /** Adjuntos que ya están en la ficha (botón «Leer valores»). */
  attachments?: Attachment[];
  /** Fecha (dd/mm/aaaa) con que se guarda el adjunto nuevo: la de la consulta o el día de la internación. */
  attachDate?: string;
  admissionId?: string | number;
}> = ({ patient, onClose, onSave, notify, files, attachments, attachDate, admissionId }) => {
  const [prepared, setPrepared] = useState<PreparedFile[]>([]);
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState<LabReading | null>(null);
  const [date, setDate] = useState('');
  const [lab, setLab] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState<{ name: string; value: string; unit?: string }[]>([]);
  const [addKey, setAddKey] = useState('');
  /** Acordado: los valores quedan en Laboratorio y la foto se borra para ahorrar espacio (se puede desmarcar). */
  const [dropPhoto, setDropPhoto] = useState(true);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const engine = readerEngine();
  const started = useRef(false);

  const fromAttachments = () => Promise.all((attachments || []).map(a => getFile(a.id, patient.id)));
  const reread = async () => {
    if (prepared.length) return read(prepared.map(p => p.blob));
    setError(''); setBusy('Abriendo el archivo…');
    try { await read(await fromAttachments()); } catch (e: any) { setError(e?.message || String(e)); setBusy(''); }
  };

  const read = async (blobs: Blob[]) => {
    setError(''); setBusy('Leyendo el informe…');
    try {
      const r = await readLabReport(blobs);
      setReading(r); setDate(r.date || ''); setLab(r.lab); setValues(r.values); setExtra(r.extra);
      if (!Object.keys(r.values).length && !r.extra.length) setError('No se encontraron resultados en la imagen. Pruebe con una foto más nítida y derecha, o cargue los valores a mano.');
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally { setBusy(''); }
  };

  const takeFiles = async (list: File[]) => {
    if (!list.length) return;
    setBusy('Preparando…');
    try {
      const p = await Promise.all(list.map(prepareFile));
      setPrepared(prev => [...prev, ...p]);
      await read([...prepared, ...p].map(x => x.blob));
    } catch (e: any) { setError(e?.message || String(e)); setBusy(''); }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (files?.length) void takeFiles(files);
    else if (attachments?.length) {
      setBusy('Abriendo el archivo…');
      fromAttachments().then(read, e => { setError(e?.message || String(e)); setBusy(''); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!date) { notify('Ponga la fecha de toma de la muestra.', 'error'); return; }
    const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => String(v).trim()));
    const ex = extra.filter(x => x.name.trim() && x.value.trim());
    if (!Object.keys(clean).length && !ex.length) { notify('No hay valores para guardar.', 'error'); return; }
    setBusy('Guardando…');
    try {
      const now = new Date().toISOString();
      const newAtt: Attachment[] = [];
      for (const p of dropPhoto ? [] : prepared) {
        const id = `adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFile(id, patient.id, p.blob);
        newAtt.push({
          id, name: p.name, type: p.type, size: p.size, thumb: p.thumb, kind: 'estudio', note: `Laboratorio${lab ? ` · ${lab}` : ''}`,
          date: attachDate || todayStr(), ...(admissionId != null ? { admissionId } : {}), createdAt: now, editedAt: now,
        });
      }
      const result: LabResult = {
        id: `lab${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date, values: clean, lab: lab.trim() || undefined,
        ...(ex.length ? { extra: ex } : {}), attachmentIds: dropPhoto ? [] : [...(attachments || []).map(a => a.id), ...newAtt.map(a => a.id)],
        source: 'foto', createdAt: now, editedAt: now,
      };
      const removedIds = dropPhoto ? (attachments || []).map(a => a.id) : [];
      for (const id of removedIds) void removeFile(id);
      onSave({ result, attachments: newAtt, removedIds });
      notify(dropPhoto ? 'Laboratorio guardado en la ficha del paciente. La foto se borró para ahorrar espacio.' : 'Laboratorio guardado en la ficha del paciente.', 'success');
      onClose();
    } catch (e: any) { notify(e?.message || String(e), 'error'); setBusy(''); }
  };

  const keys = LAB_DEFS.filter(d => values[d.key] !== undefined).map(d => d.key);
  const missing = LAB_DEFS.filter(d => !d.auto && values[d.key] === undefined);
  const mismatch = reading && nameMismatch(reading.patientName, patient.fullName);
  const hasFiles = prepared.length > 0 || (attachments?.length || 0) > 0;

  return (
    <ModalShell title="Leer laboratorio de una foto o PDF" onClose={onClose} wide
      footer={reading ? <>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold">Cancelar</button>
        <button type="button" disabled={!!busy} onClick={save} className="px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60">Guardar en el laboratorio</button>
      </> : undefined}>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void takeFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={e => { void takeFiles(Array.from(e.target.files || [])); e.target.value = ''; }} />

      {!engine && <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-sm text-amber-900">Para leer el laboratorio hace falta una IA. Elíjala en Configuración &gt; Motor de IA.</div>}

      {!hasFiles && !busy && (
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" disabled={!engine} onClick={() => camRef.current?.click()} className="h-24 rounded-2xl bg-night-900 text-white font-bold flex flex-col items-center justify-center gap-1 disabled:opacity-50"><Camera size={26} /> Sacar foto</button>
          <button type="button" disabled={!engine} onClick={() => fileRef.current?.click()} className="h-24 rounded-2xl bg-white ring-1 ring-slate-300 font-bold flex flex-col items-center justify-center gap-1 disabled:opacity-50"><FileUp size={26} /> Elegir foto o PDF</button>
          <p className="sm:col-span-2 text-xs text-slate-500">Puede elegir varias fotos del mismo informe (una por hoja). La IA lee los valores y usted los revisa antes de guardar.</p>
        </div>
      )}

      {busy && <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Loader2 size={18} className="animate-spin" /> {busy}{engine && busy.startsWith('Leyendo') ? <span className="text-slate-400 font-normal">({engineInfo(engine)?.name})</span> : null}</div>}
      {error && <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 p-3 text-sm text-rose-900">{error}</div>}

      {hasFiles && !busy && !reading && (
        <div className="flex gap-2">
          <button type="button" onClick={() => void reread()} disabled={!engine} className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center gap-1"><Sparkles size={15} /> Volver a leer</button>
          <button type="button" onClick={() => fileRef.current?.click()} className="px-4 py-2 rounded-full ring-1 ring-slate-300 text-sm font-bold flex items-center gap-1"><Plus size={15} /> Agregar otra hoja</button>
        </div>
      )}

      {reading && (
        <div className="space-y-3">
          {mismatch && (
            <div className="rounded-xl bg-amber-50 ring-1 ring-amber-300 p-3 text-sm text-amber-900 flex gap-2"><AlertTriangle size={18} className="shrink-0" />
              <span><span>El informe dice</span> <b>«{reading.patientName}»</b>. <span>Revise que sea de este paciente antes de guardar.</span></span></div>
          )}
          <div className="grid sm:grid-cols-[180px_1fr_auto] gap-2 items-end">
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Fecha de toma</span>
              <input type="date" max={isoToday()} className={inputCls + (date ? '' : ' ring-2 ring-amber-400')} value={date} onChange={e => setDate(e.target.value)} /></label>
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Laboratorio</span>
              <input className={inputCls} value={lab} onChange={e => setLab(e.target.value)} /></label>
            {prepared.length > 0 && <button type="button" onClick={() => fileRef.current?.click()} className="h-9 px-3 rounded-full ring-1 ring-slate-300 text-xs font-bold flex items-center gap-1"><Plus size={13} /> Otra hoja</button>}
          </div>

          {LAB_GROUPS.map(g => {
            const ks = keys.filter(k => LAB_BY_KEY[k].group === g);
            if (!ks.length) return null;
            return (
              <div key={g} className="rounded-xl bg-white ring-1 ring-slate-200 overflow-hidden">
                <div className="px-3 py-1.5 bg-slate-50 text-xs font-bold text-slate-600">{g}</div>
                <div className="divide-y divide-slate-100">
                  {ks.map(k => {
                    const d = LAB_BY_KEY[k];
                    const n = parseFloat(String(values[k]).replace(',', '.'));
                    const lv = level(d, Number.isFinite(n) ? n : undefined, patient.gender, patient.targets?.values);
                    return (
                      <div key={k} className={`grid grid-cols-[1fr_110px_auto] gap-2 items-center px-3 py-1.5 ${CELL[lv]}`}>
                        <div className="text-sm"><b>{d.label}</b> <span className="text-xs text-slate-500">{d.unit}</span><div className="text-[11px] text-slate-400">{refText(d, patient.gender)}</div></div>
                        <input inputMode="decimal" aria-label={d.label} className={inputCls + ' text-right font-bold'} value={values[k]} onChange={e => setValues(v => ({ ...v, [k]: e.target.value }))} />
                        <button type="button" aria-label="Quitar" onClick={() => setValues(v => { const n = { ...v }; delete n[k]; return n; })} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 size={15} /></button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex gap-2 items-center">
            <select value={addKey} onChange={e => setAddKey(e.target.value)} className={inputCls + ' max-w-xs'} aria-label="Agregar análisis">
              <option value="">Agregar un análisis que faltó…</option>
              {missing.map(d => <option key={d.key} value={d.key}>{d.label} ({d.unit})</option>)}
            </select>
            <button type="button" disabled={!addKey} onClick={() => { setValues(v => ({ ...v, [addKey]: '' })); setAddKey(''); }} className="h-9 px-3 rounded-full ring-1 ring-slate-300 text-xs font-bold disabled:opacity-50">Agregar</button>
          </div>

          {extra.length > 0 && (
            <div className="rounded-xl bg-white ring-1 ring-slate-200 overflow-hidden">
              <div className="px-3 py-1.5 bg-slate-50 text-xs font-bold text-slate-600">Otros resultados del informe</div>
              <div className="divide-y divide-slate-100">
                {extra.map((x, i) => (
                  <div key={i} className="grid grid-cols-[1fr_140px_auto] gap-2 items-center px-3 py-1.5">
                    <input className={inputCls} value={x.name} onChange={e => setExtra(l => l.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} aria-label="Análisis" />
                    <input className={inputCls} value={`${x.value}${x.unit ? ` ${x.unit}` : ''}`} onChange={e => setExtra(l => l.map((y, j) => (j === i ? { ...y, value: e.target.value, unit: '' } : y)))} aria-label="Resultado" />
                    <button type="button" aria-label="Quitar" onClick={() => setExtra(l => l.filter((_, j) => j !== i))} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="text-[11px] text-slate-500">Leído por {reading.source}. Revise los valores: la IA puede equivocarse.</p>
          <label className="flex items-start gap-2 rounded-xl bg-slate-50 ring-1 ring-slate-200 p-3 text-sm cursor-pointer" data-testid="lab-borrar-foto">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={dropPhoto} onChange={e => setDropPhoto(e.target.checked)} />
            <span><b>Borrar la foto al guardar</b> <span className="block text-xs text-slate-500">Los valores quedan en Laboratorio. Desmarque si quiere conservar la foto del informe.</span></span>
          </label>
        </div>
      )}
    </ModalShell>
  );
};
