import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, X, Download, Building2 } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import type { OccupationalEvaluation } from '../types/occupational';
import { isoToDisplay, safeFileName, todayStr } from '../utils/format';

export interface CompanyReportRow {
  nombre: string;
  ci: string;
  edad: string;
  resolucion: string;
  recEmpresa: string;
  recTrabajador: string;
  pendiente: boolean; // true = borrador sin dictamen
}

const companyKey = (name: string) => (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.,;]/g, '').replace(/\s+/g, ' ').trim();

/** Empresas con evaluaciones, con la cantidad de trabajadores evaluados (dictamen emitido) y borradores. */
export function listCompanies(patients: Patient[]): { key: string; name: string; done: number; drafts: number }[] {
  const map = new Map<string, { key: string; name: string; workers: Set<string>; draftWorkers: Set<string> }>();
  patients.forEach(p => (p.occupationalHistory || []).forEach(e => {
    const k = companyKey(e.companyName);
    if (!k) return;
    if (!map.has(k)) map.set(k, { key: k, name: e.companyName.trim().replace(/\s+/g, ' '), workers: new Set(), draftWorkers: new Set() });
    (e.status === 'draft' || !e.aptitude ? map.get(k)!.draftWorkers : map.get(k)!.workers).add(p.id);
  }));
  return Array.from(map.values())
    .map(c => ({ key: c.key, name: c.name, done: c.workers.size, drafts: Array.from(c.draftWorkers).filter(id => !c.workers.has(id)).length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Una fila por trabajador: su evaluación más reciente con dictamen para esa empresa (o borrador si se pide incluirlos). */
export function buildCompanyRows(patients: Patient[], key: string, includeDrafts: boolean): CompanyReportRow[] {
  const rows: CompanyReportRow[] = [];
  patients.forEach(p => {
    const evs: OccupationalEvaluation[] = (p.occupationalHistory || []).filter(e => companyKey(e.companyName) === key);
    if (!evs.length) return;
    const done = evs.find(e => e.status !== 'draft' && e.aptitude);
    const ev = done || (includeDrafts ? evs[0] : undefined);
    if (!ev) return;
    const res = ev.aptitude
      ? [`${ev.aptitude}${ev.reviewDate ? ` (${isoToDisplay(ev.reviewDate)})` : ''}`, ev.restrictionsDetail?.trim()].filter(Boolean).join(': ')
      : 'PENDIENTE (sin dictamen)';
    rows.push({
      nombre: p.fullName, ci: p.id, edad: patientAgeLabel(p), resolucion: res,
      recEmpresa: (ev.employerRecommendations || '').trim(), recTrabajador: (ev.workerRecommendations || '').trim(),
      pendiente: !done,
    });
  });
  return rows.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export const CompanyReportModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  patients: Patient[];
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}> = ({ isOpen, onClose, patients, notify }) => {
  const companies = useMemo(() => listCompanies(patients), [patients]);
  const [key, setKey] = useState('');
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [forWorker, setForWorker] = useState(false); // estas recomendaciones nombran enfermedades: no van a la empresa salvo que el médico lo pida
  const rows = useMemo(() => (key ? buildCompanyRows(patients, key, includeDrafts) : []), [patients, key, includeDrafts]);
  const company = companies.find(c => c.key === key);
  if (!isOpen) return null;

  const download = () => {
    if (!company || !rows.length) return notify('No hay trabajadores evaluados para exportar.', 'error');
    const header = ['N°', 'Nombre', 'N° de cédula', 'Edad', 'Resolución de la evaluación', 'Recomendaciones para la empresa', ...(forWorker ? ['Recomendaciones para el trabajador'] : [])];
    const aoa = [header, ...rows.map((r, i) => [i + 1, r.nombre, r.ci, r.edad ? Number(r.edad) || r.edad : '', r.resolucion, r.recEmpresa, ...(forWorker ? [r.recTrabajador] : [])])];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    (ws as any)['!cols'] = [{ wch: 5 }, { wch: 34 }, { wch: 15 }, { wch: 7 }, { wch: 34 }, { wch: 55 }, { wch: 55 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Evaluaciones');
    const d = todayStr().replace(/\//g, '-');
    XLSX.writeFile(wb, `Evaluaciones_${safeFileName(company.name)}_${d}.xlsx`);
    notify(`Excel de ${company.name} descargado: ${rows.length} trabajador(es).`, 'success');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 flex justify-center items-center z-50 p-3">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold"><FileSpreadsheet size={18} className="text-emerald-400" /> Excel de evaluados por empresa</div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800" title="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4 overflow-auto">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1"><Building2 size={14} /> Seleccione la empresa</label>
            <select value={key} onChange={e => setKey(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5 text-sm">
              <option value="">— Elegir empresa —</option>
              {companies.map(c => <option key={c.key} value={c.key}>{c.name} — {c.done} evaluado(s){c.drafts ? `, ${c.drafts} sin dictamen` : ''}</option>)}
            </select>
            {companies.length === 0 && <p className="text-xs text-slate-500 mt-1">Todavía no hay evaluaciones con empresa cargada.</p>}
          </div>
          {company && company.drafts > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={includeDrafts} onChange={e => setIncludeDrafts(e.target.checked)} />
              Incluir también los {company.drafts} trabajador(es) que todavía no tienen dictamen (figuran como PENDIENTE)
            </label>
          )}
          {company && (
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={forWorker} onChange={e => setForWorker(e.target.checked)} />
              <span>Incluir las recomendaciones para el trabajador. Nombran enfermedades: no envíe ese archivo a la empresa.</span>
            </label>
          )}
          {company && (
            <div className="border border-slate-200 rounded-lg overflow-auto max-h-[45vh]">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 sticky top-0"><tr className="text-left">
                  <th className="p-2">#</th><th className="p-2">Nombre</th><th className="p-2">C.I.</th><th className="p-2">Edad</th><th className="p-2">Resolución</th><th className="p-2">Rec. empresa</th>{forWorker && <th className="p-2">Rec. trabajador</th>}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.ci} className={`border-t align-top ${r.pendiente ? 'bg-amber-50' : ''}`}>
                      <td className="p-2">{i + 1}</td><td className="p-2 font-semibold">{r.nombre}</td><td className="p-2">{r.ci}</td><td className="p-2">{r.edad}</td>
                      <td className="p-2 font-bold">{r.resolucion}</td><td className="p-2">{r.recEmpresa}</td>{forWorker && <td className="p-2">{r.recTrabajador}</td>}
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><td colSpan={forWorker ? 7 : 6} className="p-4 text-center text-slate-500">Sin trabajadores con dictamen para esta empresa.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="px-5 py-3 border-t bg-slate-50 flex justify-between items-center">
          <span className="text-xs text-slate-500">{company ? `${rows.length} trabajador(es) en el archivo` : 'Elija una empresa para ver la lista'}</span>
          <button onClick={download} disabled={!company || !rows.length} className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm px-5 py-2.5 rounded-xl flex items-center gap-2">
            <Download size={16} /> Descargar Excel
          </button>
        </div>
      </div>
    </div>
  );
};
