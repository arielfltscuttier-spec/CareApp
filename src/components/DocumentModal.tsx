import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { PrintPortal } from './PrintPortal';
import { printWithTitle } from '../utils/format';
import { LetterheadContext, useDoctor } from '../config/doctor';

const LH_KEY = 'medigestion_letterhead';

export interface DocTab {
  id: string;
  label: string;
}

interface DocumentModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  tabs?: DocTab[];
  activeTab?: string;
  onTab?: (id: string) => void;
  document: React.ReactNode;
  fileTitle: string; // nombre sugerido del PDF
  extraActions?: React.ReactNode;
  accent?: 'teal' | 'amber';
  /** false = el documento tiene su propio encabezado y no admite cambiar de membrete. */
  letterheads?: boolean;
  /** Membrete sugerido al abrir (id). Si no se indica se recuerda el último usado. */
  defaultLetterhead?: string;
  /** Formulario al costado de la vista previa (no se imprime). */
  sidePanel?: React.ReactNode;
}

export const DocumentModal: React.FC<DocumentModalProps> = ({
  title,
  subtitle,
  onClose,
  tabs,
  activeTab,
  onTab,
  document: doc,
  fileTitle,
  extraActions,
  accent = 'teal',
  letterheads = true,
  defaultLetterhead,
  sidePanel,
}) => {
  const profile = useDoctor();
  const [lhId, setLhId] = useState<string>(() => {
    if (defaultLetterhead) return defaultLetterhead;
    try { return localStorage.getItem(LH_KEY) || 'personal'; } catch { return 'personal'; }
  });
  const lhList = profile.letterheads || [];
  const lh = letterheads ? lhList.find(l => l.id === lhId) || null : null;
  const chooseLh = (id: string) => {
    setLhId(id);
    try { localStorage.setItem(LH_KEY, id); } catch { /* ignorar */ }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const primary = accent === 'amber' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-600 hover:bg-teal-700';
  const tabActive = accent === 'amber' ? 'text-amber-700 border-amber-600' : 'text-teal-700 border-teal-600';

  return (
    <div className="fixed inset-0 bg-slate-950/75 flex justify-center items-center z-50 p-2 md:p-4 print:hidden">
      <div className={'bg-white rounded-2xl w-full shadow-2xl flex flex-col max-h-[95vh] overflow-hidden ' + (sidePanel ? 'max-w-[1300px]' : 'max-w-[1000px]')}>
        <div className="bg-slate-900 text-white p-4 px-6 flex justify-between items-center">
          <div>
            <h3 className="text-base font-bold">{title}</h3>
            {subtitle ? <p className="text-[11px] text-slate-400">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800" title="Cerrar (Esc)">
            <X size={20} />
          </button>
        </div>

        {tabs && tabs.length > 0 ? (
          <div className="flex border-b border-slate-200 bg-slate-50 px-6 pt-3 gap-2 flex-wrap">
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => onTab && onTab(t.id)}
                className={`px-4 py-2 text-xs font-bold rounded-t-lg border-t-2 transition ${
                  activeTab === t.id ? `bg-white ${tabActive}` : 'text-slate-500 hover:text-slate-800 border-transparent'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}

        {sidePanel ? (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            <div className="md:w-80 shrink-0 overflow-auto p-4 border-b md:border-b-0 md:border-r border-slate-200 max-h-[40vh] md:max-h-none">{sidePanel}</div>
            <div className="doc-preview-wrap flex-1 min-h-0">
              <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
            </div>
          </div>
        ) : (
          <div className="doc-preview-wrap flex-1 min-h-0">
            <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
          </div>
        )}

        <div className="p-3.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2">
          <p className="text-[11px] text-slate-500 max-w-md">
            Para guardar en <b>PDF</b>: pulse “Imprimir” y en <i>Destino</i> elija <b>“Guardar como PDF”</b>.
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            {letterheads && lhList.length > 0 ? (
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                Membrete:
                <select value={lh ? lh.id : 'personal'} onChange={e => chooseLh(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white font-semibold">
                  <option value="personal">Personal ({profile.name})</option>
                  {lhList.map(l => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {extraActions}
            <button onClick={onClose} className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold">
              Cerrar
            </button>
            <button
              onClick={() => printWithTitle(fileTitle)}
              className={`${primary} text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5`}
            >
              <Printer size={15} /> Imprimir / Guardar PDF
            </button>
          </div>
        </div>
      </div>
      <PrintPortal>
        <LetterheadContext.Provider value={lh}>{doc}</LetterheadContext.Provider>
      </PrintPortal>
    </div>
  );
};
