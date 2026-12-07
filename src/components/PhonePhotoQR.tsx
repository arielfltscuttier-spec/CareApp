import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, Smartphone, X } from 'lucide-react';
import qrcode from 'qrcode-generator';
import type { Patient } from '../types/clinical';
import { fastSync, photoLink } from '../services/phonePhoto';

/**
 * Ventana de la PC: código QR para sacar la foto con el celular. Mientras está abierta la PC
 * revisa el Drive cada 3 segundos; cuando llega una foto nueva lo avisa.
 */
export const PhonePhotoQR: React.FC<{ patient: Patient; onClose: () => void }> = ({ patient, onClose }) => {
  const link = photoLink(patient.id);
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(link);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }, [link]);
  const alive = (patient.attachments || []).filter(a => !a.deleted);
  const startCount = useRef(alive.length);
  const arrived = Math.max(0, alive.length - startCount.current);
  const [, tick] = useState(0);

  useEffect(() => {
    fastSync();
    const t = setInterval(() => { fastSync(); tick(n => n + 1); }, 120000);
    return () => { clearInterval(t); fastSync(0); };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-night-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 relative" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100" aria-label="Cerrar"><X size={20} /></button>
        <div className="flex items-center gap-2 text-teal-700 font-bold text-sm"><Smartphone size={18} /> Foto con el celular</div>
        <h2 className="font-display text-2xl font-extrabold text-night-900 mt-1 pr-8">{patient.fullName}</h2>
        <div className="mt-4 mx-auto w-60 h-60 rounded-2xl ring-1 ring-slate-200 p-2 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <ol className="mt-4 space-y-1.5 text-sm text-slate-700">
          <li><b>1.</b> Abrí la cámara del celular y apuntá al código.</li>
          <li><b>2.</b> Tocá «Sacar foto».</li>
          <li><b>3.</b> La foto aparece acá sola en unos segundos.</li>
        </ol>
        <div className={`mt-4 rounded-2xl px-4 py-3 text-sm font-semibold flex items-center gap-2 ${arrived ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-600'}`}>
          {arrived ? <CheckCircle2 size={18} /> : <Loader2 size={18} className="animate-spin" />}
          {arrived ? (arrived === 1 ? '¡Llegó 1 foto!' : `¡Llegaron ${arrived} fotos!`) : 'Esperando fotos del celular…'}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">El celular tiene que estar conectado con la misma cuenta de Google que esta PC.</p>
        {arrived > 0 && <button onClick={onClose} className="mt-4 w-full h-12 rounded-full bg-teal-600 hover:bg-teal-800 text-white font-bold">Listo</button>}
      </div>
    </div>,
    document.body,
  );
};
