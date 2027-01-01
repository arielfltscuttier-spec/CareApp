import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Settings, Stethoscope } from 'lucide-react';
import { MEDICAL_AIS, engineInfo } from '../services/aiEngines';
import type { EngineId } from '../services/aiEngines';

type Notify = (msg: string, kind?: 'success' | 'error' | 'info') => void;

/** Copia el caso (sin nombre ni C.I.) y abre la página de esa IA, en un solo toque. */
export async function openAiWeb(id: EngineId, externalCase: () => string | null, notify?: Notify) {
  const info = engineInfo(id);
  const text = externalCase();
  if (!info?.web || !text) return;
  try {
    await navigator.clipboard.writeText(text);
    notify?.(`Caso copiado sin nombre ni C.I. Pegue el texto en ${info.name} (Ctrl+V).`, 'success');
  } catch {
    notify?.('No se pudo copiar el caso al portapapeles.', 'error');
  }
  window.open(info.web, '_blank', 'noopener');
}

/** Botones para llevar el caso a una IA que responde en su propia página. */
export const AiWebButtons: React.FC<{ ids: EngineId[]; externalCase: () => string | null; notify?: Notify }> = ({ ids, externalCase, notify }) => (
  <div className="text-xs space-y-1.5">
    <div className="font-semibold text-slate-600">Llevar el caso a:</div>
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
      {ids.map(id => (
        <button key={id} type="button" onClick={() => void openAiWeb(id, externalCase, notify)}
          className="px-3 py-2 rounded-lg border border-violet-300 bg-violet-50 text-violet-900 font-bold hover:bg-violet-100 flex items-center justify-center gap-1">
          {engineInfo(id)?.name} <ExternalLink size={12} />
        </button>
      ))}
    </div>
  </div>
);

/** Botón «IA médicas» de la barra de la consulta: siempre las cuatro, sin tener que bajar ni marcarlas antes. */
export const MedicalAiMenu: React.FC<{ externalCase: () => string | null; notify?: Notify }> = ({ externalCase, notify }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={box} className="relative" data-testid="ia-medicas">
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} title="Copia el caso sin nombre ni C.I. y abre la IA médica"
        className="px-3 py-2 rounded-lg border border-violet-300 bg-violet-50 text-violet-900 text-xs font-bold flex items-center gap-1 hover:bg-violet-100">
        <Stethoscope size={14} /> IA médicas
      </button>
      {open && (
        <div className="fixed inset-x-3 bottom-24 z-[62] sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1 sm:w-64 sm:z-40 bg-white rounded-xl shadow-xl ring-1 ring-slate-200 p-1.5">
          {MEDICAL_AIS.map(e => (
            <button key={e.id} type="button" onClick={() => { setOpen(false); void openAiWeb(e.id, externalCase, notify); }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-violet-50">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-1">{e.name} <ExternalLink size={12} className="text-slate-400" /></span>
              <span className="block text-[11px] text-slate-500">{e.note}</span>
            </button>
          ))}
          <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('careapp:open-settings', { detail: 'ia' })); }}
            className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-500 flex items-center gap-1 border-t border-slate-100"><Settings size={12} /> Elegir IA</button>
        </div>
      )}
    </div>
  );
};
