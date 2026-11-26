import React, { useMemo, useState } from 'react';
import { logAccess } from '../services/accessLog';
import { Download, FlaskConical, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { buildResearchWorkbook, downloadResearchWorkbook } from '../services/researchExport';

const inputCls = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';

export const ResearchExportModal: React.FC<{ patients: Patient[]; profile: DoctorProfile; onClose: () => void; notify: (m: string, t?: 'info' | 'success' | 'error') => void }> = ({ patients, profile, onClose, notify }) => {
  const [from, setFrom] = useState(profile.researchPlan?.from || '');
  const [to, setTo] = useState(profile.researchPlan?.to || '');
  const [cie10, setCie10] = useState(profile.researchPlan?.cie10 || '');
  const f = { from: from || undefined, to: to || undefined, cie10: cie10.trim() || undefined };
  const preview = useMemo(() => buildResearchWorkbook(patients, profile, f), [patients, profile, from, to, cie10]); // eslint-disable-line react-hooks/exhaustive-deps
  const download = () => {
    const r = downloadResearchWorkbook(patients, profile, f);
    logAccess('Exportó base anónima para estudios', { detail: `${r.consults} consultas, ${r.admissions} internaciones` });
    notify(`Excel descargado: ${r.patients} pacientes, ${r.consults} consultas y ${r.admissions} internaciones, sin nombres ni C.I.`, 'success');
  };
  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center z-50 p-3" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg" onClick={e => e.stopPropagation()} role="dialog" aria-label="Base para estudios">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="font-bold text-slate-900 flex items-center gap-2"><FlaskConical size={18} className="text-teal-700" /> Base anónima para estudios</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900" title="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-xs text-slate-600">Arma un Excel con una fila por consulta y otra hoja con una fila por internación. Cada paciente sale con un código (PAC-001…), <b>sin nombre, C.I., teléfono ni textos libres</b>. Incluye una hoja "Diccionario" con la definición de cada columna.</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Desde</span><input type="date" className={inputCls} value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Hasta</span><input type="date" className={inputCls} value={to} onChange={e => setTo(e.target.value)} /></label>
          </div>
          <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Solo con diagnóstico CIE-10 (opcional)</span>
            <input className={inputCls} value={cie10} onChange={e => setCie10(e.target.value)} placeholder="ej.: J18 o E11, E14 (vacío = todos)" />
          </label>
          <div className="bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 text-xs text-teal-900" data-testid="research-preview">
            Saldrían <b>{preview.patients}</b> pacientes: <b>{preview.consults}</b> consultas y <b>{preview.admissions}</b> internaciones.
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cerrar</button>
          <button onClick={download} disabled={!preview.patients} className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-40"><Download size={15} /> Descargar Excel</button>
        </div>
      </div>
    </div>
  );
};
