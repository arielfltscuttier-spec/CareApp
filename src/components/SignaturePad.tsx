import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eraser, PenLine, X } from 'lucide-react';

/** Recorta el lienzo a lo dibujado y lo devuelve como PNG (fondo transparente). */
function trimmed(c: HTMLCanvasElement): string {
  const ctx = c.getContext('2d')!;
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return '';
  const pad = 8, out = document.createElement('canvas');
  const sw = x1 - x0 + pad * 2, sh = y1 - y0 + pad * 2;
  const scale = Math.min(1, 600 / sw); // firma liviana
  out.width = Math.round(sw * scale); out.height = Math.round(sh * scale);
  out.getContext('2d')!.drawImage(c, x0 - pad, y0 - pad, sw, sh, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** Ventana para firmar con el dedo o el lápiz (tablet, celular o mouse). */
export const SignaturePad: React.FC<{ title?: string; who?: string; onDone: (img: string) => void; onClose: () => void }> = ({ title = 'Firma del paciente', who, onDone, onClose }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const fit = () => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      const ctx = c.getContext('2d')!;
      ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f4a'; ctx.lineWidth = 2.6;
      setEmpty(true);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => { e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); drawing.current = true; last.current = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.beginPath(); ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#0b1f4a'; ctx.fill(); setEmpty(false); };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const p = pos(e), ctx = ref.current!.getContext('2d')!;
    ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last.current = p;
  };
  const up = () => { drawing.current = false; last.current = null; };
  const clear = () => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setEmpty(true); };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-slate-950/70 flex items-center justify-center p-2 sm:p-6" data-testid="firma-pantalla">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h3 className="font-extrabold text-slate-900 flex items-center gap-2"><PenLine size={18} className="text-teal-700" /> {title}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="p-3 sm:p-4">
          <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-slate-50">
            <canvas ref={ref} className="w-full h-56 sm:h-72 touch-none cursor-crosshair block" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} aria-label="Espacio para firmar" />
            <div className="pointer-events-none absolute left-6 right-6 bottom-10 border-b border-slate-400" />
            {empty ? <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-400 text-sm font-semibold">Firme aquí con el dedo</div> : null}
          </div>
          {who ? <p className="text-center text-sm text-slate-600 mt-2">{who}</p> : null}
        </div>
        <div className="flex justify-between gap-2 px-4 py-3 border-t">
          <button type="button" onClick={clear} className="px-4 py-2.5 rounded-full border font-bold text-slate-600 flex items-center gap-1.5"><Eraser size={16} /> Borrar</button>
          <button type="button" disabled={empty} onClick={() => { const img = trimmed(ref.current!); if (img) onDone(img); }} className="px-5 py-2.5 rounded-full bg-teal-700 disabled:opacity-40 text-white font-bold flex items-center gap-1.5"><Check size={16} /> Listo</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
