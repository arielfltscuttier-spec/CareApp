import React, { useRef, useState } from 'react';
import { Camera, Check, CloudUpload, FlaskConical, Images, Loader2 } from 'lucide-react';
import { LabReadModal } from './LabReadModal';
import type { LabReadSaved } from './LabReadModal';
import type { Attachment, Patient } from '../types/clinical';
import { attachFile } from '../services/attachments';
import { todayStr } from '../utils/format';

const LABELS = ['Lesión', 'Estudio', 'Receta o informe', 'Antes', 'Después'];

/**
 * Pantalla del celular para sacar fotos de un paciente (abierta desde el QR de la PC o desde
 * "Foto" en la versión para celular). Botones grandes, casi sin letras.
 */
export const PhoneCapture: React.FC<{
  patient: Patient | null;
  waiting: boolean;                 // todavía sincronizando: el paciente puede no haber llegado
  onAdd: (patientId: string, list: Attachment[]) => void;
  /** Foto de laboratorio leída y confirmada: valores al laboratorio del paciente + informe a sus fotos. */
  onLab?: (patientId: string, r: LabReadSaved) => void;
  onClose: () => void;
  notify: (m: string, t?: 'success' | 'error' | 'info') => void;
}> = ({ patient, waiting, onAdd, onLab, onClose, notify }) => {
  const [labOpen, setLabOpen] = useState(false);
  const [labDone, setLabDone] = useState(0);
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(0);
  const [done, setDone] = useState<Attachment[]>([]);

  const add = async (files: FileList | null) => {
    if (!patient || !files?.length) return;
    const list = Array.from(files);
    setBusy(n => n + list.length);
    const added: Attachment[] = [];
    for (const f of list) {
      try { added.push(await attachFile(f, patient.id, todayStr(), { note: label })); }
      catch (e) { notify((e as Error)?.message || 'No se pudo guardar la foto.', 'error'); }
      finally { setBusy(n => n - 1); }
    }
    if (added.length) {
      onAdd(patient.id, added);
      setDone(d => [...d, ...added]);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-night-900 text-white flex flex-col">
      <div className="px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-white/60">Fotos para la ficha de</div>
        <div className="font-display text-2xl font-extrabold leading-tight mt-1">
          {patient ? patient.fullName : waiting ? 'Buscando al paciente…' : 'Paciente no encontrado'}
        </div>
        {!patient && (
          <p className="text-sm text-white/70 mt-2">
            {waiting ? 'Se están bajando los datos de tu Drive. Esperá unos segundos.' : 'Este celular no tiene a ese paciente. Revisá que esté conectado con la misma cuenta de Google que la PC.'}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto bg-[#f5f7fb] text-slate-900 rounded-t-3xl px-5 pt-5 pb-6 flex flex-col gap-4">
        {patient && (<>
          <div className="flex flex-wrap gap-2">
            {LABELS.map(l => (
              <button key={l} onClick={() => setLabel(label === l ? '' : l)}
                className={`h-10 px-4 rounded-full text-sm font-semibold ring-1 ${label === l ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white ring-slate-200 text-slate-700'}`}>{l}</button>
            ))}
          </div>
          <button onClick={() => camRef.current?.click()} disabled={busy > 0}
            className="h-40 rounded-3xl bg-teal-600 active:bg-teal-800 text-white flex flex-col items-center justify-center gap-2 shadow-lg shadow-teal-600/30 disabled:opacity-60">
            {busy > 0 ? <Loader2 size={44} className="animate-spin" /> : <Camera size={48} />}
            <span className="text-xl font-extrabold">{busy > 0 ? 'Guardando…' : 'Sacar foto'}</span>
          </button>
          {onLab && (
            <button onClick={() => setLabOpen(true)} disabled={busy > 0}
              className="h-16 rounded-2xl bg-night-900 text-white flex items-center justify-center gap-2 text-base font-bold">
              <FlaskConical size={22} /> Foto de laboratorio: leer valores
            </button>
          )}
          {labDone > 0 && <div className="text-sm font-bold text-emerald-700 text-center">{labDone === 1 ? 'Laboratorio guardado. Aparece en la PC en unos segundos.' : `${labDone} laboratorios guardados.`}</div>}
                    <button onClick={() => galRef.current?.click()} disabled={busy > 0}
            className="h-16 rounded-2xl bg-white ring-1 ring-slate-200 text-slate-800 flex items-center justify-center gap-2 text-base font-bold">
            <Images size={22} /> Elegir de la galería
          </button>
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Sacar foto" onChange={e => { void add(e.target.files); e.target.value = ''; }} />
          <input ref={galRef} type="file" accept="image/*,application/pdf" multiple className="hidden" aria-label="Elegir de la galería" onChange={e => { void add(e.target.files); e.target.value = ''; }} />

          {done.length > 0 && (
            <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-4">
              <div className="text-sm font-bold text-emerald-700 flex items-center gap-1.5"><CloudUpload size={18} /> {done.length === 1 ? '1 foto enviada a la ficha' : `${done.length} fotos enviadas a la ficha`}</div>
              <p className="text-xs text-slate-500 mt-1">Aparecen en la PC en unos segundos.</p>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {done.map(a => (
                  <div key={a.id} className="aspect-square rounded-xl bg-slate-100 overflow-hidden">
                    {a.thumb ? <img src={a.thumb} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 p-1 text-center">{a.name}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>)}
        {labOpen && patient && onLab && (
          <LabReadModal patient={patient} notify={notify} attachDate={todayStr()} onClose={() => setLabOpen(false)}
            onSave={r => { onLab(patient.id, r); setLabDone(n => n + 1); }} />
        )}
        <div className="flex-1" />
        <button onClick={onClose} className="h-14 rounded-2xl bg-night-900 text-white text-base font-bold flex items-center justify-center gap-2 mb-[env(safe-area-inset-bottom)]">
          <Check size={20} /> Listo
        </button>
      </div>
    </div>
  );
};
