import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import type { Attachment, Patient } from '../types/clinical';
import { getFile } from '../services/attachments';

const isoOf = (a: Attachment) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(a.date || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : a.createdAt.slice(0, 10); };
const label = (a: Attachment) => `${a.date}${a.note ? ` · ${a.note}` : ''}`;

/** Carga la foto entera (del equipo o de Drive) y devuelve su dirección para mostrarla. */
function usePhoto(a: Attachment | undefined, patientId: string) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!a) return;
    let alive = true;
    let made = '';
    setUrl(a.thumb || null);
    setErr('');
    getFile(a.id, patientId)
      .then(b => { if (!alive) return; made = URL.createObjectURL(b); setUrl(made); })
      .catch(e => { if (alive) setErr((e as Error).message); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [a, patientId]);
  return { url, err };
}

/**
 * Antes y después: dos fotos del paciente una sobre otra, con una barra para deslizar.
 * Elige sola la primera foto marcada "Antes" (o la más vieja) y la última "Después" (o la más nueva).
 */
export const BeforeAfter: React.FC<{ patient: Patient; onClose: () => void }> = ({ patient, onClose }) => {
  const photos = useMemo(
    () => (patient.attachments || []).filter(a => !a.deleted && /^image\//.test(a.type)).sort((a, b) => isoOf(a).localeCompare(isoOf(b)) || a.createdAt.localeCompare(b.createdAt)),
    [patient.attachments],
  );
  const firstBefore = photos.find(a => /antes/i.test(a.note || '')) || photos[0];
  const lastAfter = [...photos].reverse().find(a => /despu[eé]s|depois/i.test(a.note || '')) || photos[photos.length - 1];
  const [beforeId, setBeforeId] = useState(firstBefore?.id);
  const [afterId, setAfterId] = useState(lastAfter?.id);
  const [pos, setPos] = useState(50);
  const before = usePhoto(photos.find(a => a.id === beforeId), patient.id);
  const after = usePhoto(photos.find(a => a.id === afterId), patient.id);

  const strip = (which: 'antes' | 'despues') => (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {photos.map(a => {
        const on = (which === 'antes' ? beforeId : afterId) === a.id;
        return (
          <button key={a.id} onClick={() => (which === 'antes' ? setBeforeId(a.id) : setAfterId(a.id))} title={label(a)}
            className={`shrink-0 w-16 h-16 rounded-xl overflow-hidden ring-2 ${on ? (which === 'antes' ? 'ring-slate-900' : 'ring-fuchsia-600') : 'ring-transparent opacity-70'}`}>
            {a.thumb ? <img src={a.thumb} alt="" className="w-full h-full object-cover" /> : <span className="text-[10px]">{a.date}</span>}
          </button>
        );
      })}
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-night-950 flex flex-col text-white">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-3">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-white/60">Antes y después</div>
          <div className="font-display text-lg sm:text-xl font-extrabold truncate">{patient.fullName}</div>
        </div>
        <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10" aria-label="Cerrar"><X size={22} /></button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center px-3">
        <div className="relative h-full max-h-full aspect-[3/4] max-w-full rounded-2xl overflow-hidden bg-black select-none" data-testid="before-after">
          {after.url && <img src={after.url} alt="Después" className="absolute inset-0 w-full h-full object-contain" draggable={false} />}
          {before.url && <img src={before.url} alt="Antes" className="absolute inset-0 w-full h-full object-contain" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />}
          {(!before.url || !after.url) && !before.err && !after.err && <Loader2 className="absolute inset-0 m-auto animate-spin" />}
          <div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.5)] pointer-events-none" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-10 w-10 rounded-full bg-white text-night-900 flex items-center justify-center font-bold shadow-lg">⇆</span>
          </div>
          <span className="absolute top-3 left-3 text-xs font-bold bg-black/60 rounded-full px-2.5 py-1">Antes</span>
          <span className="absolute top-3 right-3 text-xs font-bold bg-fuchsia-600/90 rounded-full px-2.5 py-1">Después</span>
          <input type="range" min={0} max={100} value={pos} onChange={e => setPos(Number(e.target.value))} aria-label="Deslizar entre antes y después"
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize" />
        </div>
      </div>
      {(before.err || after.err) && <p className="text-center text-sm text-amber-300 px-4 mt-2">{before.err || after.err}</p>}

      <div className="px-4 sm:px-6 py-3 grid sm:grid-cols-2 gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div><div className="text-xs font-bold text-white/70 mb-1.5">Antes</div>{strip('antes')}</div>
        <div><div className="text-xs font-bold text-fuchsia-300 mb-1.5">Después</div>{strip('despues')}</div>
      </div>
    </div>,
    document.body,
  );
};
