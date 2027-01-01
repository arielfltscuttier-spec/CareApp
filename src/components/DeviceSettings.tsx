import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Fingerprint, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { LOCK_MINUTES, biometricAvailable, enableLock, lockEnabled, lockMinutes, setLockMinutes } from '../services/appLock';
import { savedEmail } from '../services/googleAuth';
import { uploadPending } from '../services/attachments';
import { pendingHere, requestWipe } from '../services/deviceWipe';
import type { PendingHere } from '../services/deviceWipe';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const minutesLabel = (n: number) => (n === 0 ? 'No bloquear solo' : n === 60 ? '1 hora' : `${n} minutos`);

/** Configuración > Este equipo: bloqueo por falta de uso y limpieza de una PC compartida. */
export const DeviceSettings: React.FC<{ notify: Notify; onSync: () => void; onDownloadBackup: () => void }> = ({ notify, onSync, onDownloadBackup }) => {
  const [lockOn, setLockOn] = useState(lockEnabled);
  const [minutes, setMinutes] = useState(lockMinutes);
  const [canBio, setCanBio] = useState(false);
  const [wiping, setWiping] = useState(false);
  useEffect(() => { void biometricAvailable().then(setCanBio); }, []);

  const activate = async () => {
    try { await enableLock(savedEmail()); setLockOn(true); notify('Listo: este equipo pide la huella o el PIN para entrar.', 'success'); }
    catch { notify('Se canceló o no se reconoció. Prueba de nuevo.', 'error'); }
  };

  return (
    <section className="space-y-3 scroll-mt-32" id="cfg-equipo">
      <h3 className="font-bold text-sm text-slate-900 border-b pb-1">Este equipo</h3>
      {lockOn ? (
        <div>
          <p className="text-xs font-bold text-slate-700 mb-1.5">Bloquear la pantalla si nadie la usa por:</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Bloquear la pantalla si nadie la usa por:">
            {LOCK_MINUTES.map(n => (
              <button key={n} type="button" aria-pressed={minutes === n} onClick={() => { setLockMinutes(n); setMinutes(n); }}
                className={`px-3.5 py-2 rounded-full text-xs font-bold border ${minutes === n ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{minutesLabel(n)}</button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">Al desbloquear, sigue donde estaba. No se pierde lo escrito.</p>
        </div>
      ) : canBio && savedEmail() ? (
        <button type="button" onClick={activate} className="bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5"><Fingerprint size={14} /> Pedir huella o PIN para entrar</button>
      ) : <p className="text-xs text-slate-600">Este equipo no tiene huella ni PIN para bloquear la app. Bloquee la PC cuando se levante.</p>}
      <button type="button" onClick={() => setWiping(true)} className="border border-red-300 text-red-700 hover:bg-red-50 font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5" data-testid="limpiar-equipo">
        <Trash2 size={14} /> Cerrar sesión y limpiar este equipo
      </button>
      {wiping && <WipeModal onClose={() => setWiping(false)} onSync={onSync} onDownloadBackup={onDownloadBackup} />}
    </section>
  );
};

const WipeModal: React.FC<{ onClose: () => void; onSync: () => void; onDownloadBackup: () => void }> = ({ onClose, onSync, onDownloadBackup }) => {
  const [left, setLeft] = useState<PendingHere | null>(null);
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState(false);
  const count = useCallback(() => { pendingHere().then(p => { setLeft(p); setFailed(false); }).catch(() => setFailed(true)); }, []);
  useEffect(() => { count(); const t = setInterval(count, 2000); return () => clearInterval(t); }, [count]);
  const total = left ? left.records + left.files + left.drafts : 0;
  const risky = failed || total > 0;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Limpiar este equipo" className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3" onClick={e => e.stopPropagation()}>
        <h2 className="font-extrabold text-lg text-slate-900">Limpiar este equipo</h2>
        <p className="text-sm text-slate-700">Borra de este equipo los pacientes, los archivos, las claves de IA y la sesión. Lo guardado en su Google Drive y en sus otros equipos no se toca.</p>
        {!left && !failed ? <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Revisando…</p> : risky ? (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2 text-sm text-red-900" data-testid="limpiar-pendientes">
            <p className="font-bold flex items-center gap-1.5"><AlertTriangle size={16} /> Hay datos que están solo en este equipo</p>
            {left ? <ul className="list-disc pl-5">
              {left.records > 0 && <li>{`Cambios sin subir a Drive: ${left.records}`}</li>}
              {left.files > 0 && <li>{`Archivos sin subir a Drive (no van en el respaldo): ${left.files}`}</li>}
              {left.drafts > 0 && <li>{`Consultas o fichas a medio escribir: ${left.drafts}`}</li>}
            </ul> : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { onSync(); void uploadPending(); }} className="bg-teal-700 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"><RefreshCw size={14} /> Subir a Drive ahora</button>
              <button type="button" onClick={onDownloadBackup} className="border border-slate-300 bg-white text-slate-800 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"><Download size={14} /> Descargar respaldo</button>
            </div>
            <label className="flex items-start gap-2 text-xs font-semibold"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} className="mt-0.5" /> Limpiar igual. Entiendo que esos datos se pierden.</label>
          </div>
        ) : <p className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">Todo está guardado en su Google Drive.</p>}
        <p className="text-xs text-slate-500">Si la PC es compartida, cierre también su cuenta de Google en el navegador.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-bold text-slate-600">Cancelar</button>
          <button type="button" onClick={requestWipe} disabled={(!left && !failed) || (risky && !sure)} className="bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-bold rounded-xl px-4 py-2" data-testid="limpiar-confirmar">Cerrar sesión y limpiar</button>
        </div>
      </div>
    </div>
  );
};
