import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

const mainScript = (doc: Document) => doc.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') || '';

/**
 * Aviso de versión nueva. En el celular la app instalada queda abierta de fondo por días y sigue con la
 * versión con la que se abrió: al volver a ella (y cada 30 minutos) se mira si se publicó otra.
 * Nunca recarga sola, para no perder lo que se está escribiendo.
 */
export const UpdateNotice: React.FC = () => {
  const [fresh, setFresh] = useState('');
  const [hidden, setHidden] = useState('');
  useEffect(() => {
    const mine = mainScript(document);
    if (!mine) return; // en desarrollo no hay archivos publicados
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        // Con ?v= tampoco responde la copia guardada en el equipo (sw.js).
        const r = await fetch(`/?v=${last}`, { cache: 'no-store' });
        if (!r.ok) return;
        const now = mainScript(new DOMParser().parseFromString(await r.text(), 'text/html'));
        setFresh(now && now !== mine ? now : '');
      } catch { /* sin internet: se mira la próxima vez */ }
    };
    void check();
    const t = setInterval(check, 30 * 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('online', check); };
  }, []);
  if (!fresh || fresh === hidden) return null;
  return (
    <div role="status" data-testid="version-nueva" className="fixed z-[65] top-[calc(8px+env(safe-area-inset-top))] inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[440px] rounded-2xl bg-night-900 text-white shadow-2xl p-3 flex items-center gap-3 print:hidden">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-bold">Hay una versión nueva de Vitafolio</div>
        <div className="text-xs text-slate-300">Guarde lo que esté escribiendo y actualice.</div>
      </div>
      <button onClick={() => window.location.reload()} className="h-10 px-4 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold flex items-center gap-1.5 shrink-0"><RefreshCw size={16} /> Actualizar</button>
      <button onClick={() => setHidden(fresh)} className="p-1.5 text-slate-300 hover:text-white" aria-label="Cerrar"><X size={18} /></button>
    </div>
  );
};
