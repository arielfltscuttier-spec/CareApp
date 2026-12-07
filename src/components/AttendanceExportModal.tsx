import React, { useMemo, useState } from 'react';
import { Download, ListChecks, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { isoDay } from '../config/practice';
import { logAccess } from '../services/accessLog';
import { buildAttendance, downloadAttendance, listInsurers, type AttendanceFilter } from '../services/attendanceExport';

const inputCls = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const ddmm = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');

/**
 * Lista de pacientes atendidos para cobrar a los seguros: nombre, C.I., fecha y si fue en
 * consultorio o internado. Sin diagnósticos ni datos de la historia clínica.
 */
export const AttendanceExportModal: React.FC<{ patients: Patient[]; onClose: () => void }> = ({ patients, onClose }) => {
  const profile = useDoctor();
  const today = isoDay();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [insurer, setInsurer] = useState('todos');
  const [include, setInclude] = useState<AttendanceFilter['include']>('ambos');

  const insurers = useMemo(() => listInsurers(patients), [patients]);
  const filter: AttendanceFilter = { from, to, insurer, include };
  const { rows, stays } = useMemo(() => buildAttendance(patients, profile, filter), [patients, profile, from, to, insurer, include]); // eslint-disable-line react-hooks/exhaustive-deps
  const nCons = rows.filter(r => r.kind === 'consultorio').length;
  const nOps = rows.filter(r => r.kind === 'operado').length;
  const nPatients = new Set(rows.map(r => r.patientId)).size;
  const nDays = stays.reduce((s, x) => s + x.daysInPeriod, 0);
  const insurerName = insurer === 'todos' ? '' : insurers.find(i => i[0] === insurer)?.[1] || '';

  const download = () => {
    downloadAttendance(rows, stays, filter, insurerName);
    logAccess('Exportó lista de pacientes atendidos', { detail: `${ddmm(from)} – ${ddmm(to)}${insurerName ? ' · ' + insurerName : ''} · ${nPatients} pacientes` });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center z-50 p-3" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()} role="dialog" aria-label="Pacientes atendidos">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="font-bold text-slate-900 flex items-center gap-2"><ListChecks size={18} className="text-teal-700" /> Pacientes atendidos</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900" title="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto">
          <p className="text-xs text-slate-600">Lista con el nombre, la C.I. y la fecha de cada atención (consultorio, internado u operado), particular o por seguro, con el monto y si ya se cobró. Sirve para controlar los pagos con el sanatorio o el seguro. <b>No incluye diagnósticos ni datos de la historia clínica.</b></p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Desde</span><input type="date" className={inputCls} value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Hasta</span><input type="date" className={inputCls} value={to} onChange={e => setTo(e.target.value)} /></label>
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Seguro</span>
              <select className={inputCls} value={insurer} onChange={e => setInsurer(e.target.value)}>
                <option value="todos">Todos los seguros</option>
                {insurers.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            </label>
            <label className="block text-xs"><span className="font-bold text-slate-700 block mb-1">Tipo de atención</span>
              <select className={inputCls} value={include} onChange={e => setInclude(e.target.value as AttendanceFilter['include'])}>
                <option value="ambos">Todo (consultorio, internados y operados)</option>
                <option value="consultorio">Solo consultorio</option>
                <option value="internado">Solo internados</option>
                <option value="operado">Solo operados</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="bg-slate-50 rounded-xl p-2"><div className="text-xl font-extrabold text-slate-900 tabular-nums">{nPatients}</div><div className="text-[11px] text-slate-500">pacientes</div></div>
            <div className="bg-teal-50 rounded-xl p-2"><div className="text-xl font-extrabold text-teal-800 tabular-nums">{nCons}</div><div className="text-[11px] text-teal-900/70">consultas</div></div>
            <div className="bg-indigo-50 rounded-xl p-2"><div className="text-xl font-extrabold text-indigo-800 tabular-nums">{stays.length} · {nDays}</div><div className="text-[11px] text-indigo-900/70">internaciones · días</div></div>
            <div className="bg-violet-50 rounded-xl p-2"><div className="text-xl font-extrabold text-violet-800 tabular-nums">{nOps}</div><div className="text-[11px] text-violet-900/70">cirugías</div></div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            {rows.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">No hay atenciones en estas fechas.</div>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 text-left sticky top-0">
                    <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Paciente</th><th className="px-3 py-2">Tipo de atención</th><th className="px-3 py-2 hidden sm:table-cell">Seguro</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 tabular-nums whitespace-nowrap">{ddmm(r.iso)}</td>
                        <td className="px-3 py-1.5"><div className="font-semibold text-slate-900">{r.patientName}</div><div className="text-xs text-slate-500">C.I. {r.patientId}</div></td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {r.kind === 'consultorio'
                            ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-teal-100 text-teal-800">Consultorio</span>
                            : r.kind === 'operado'
                              ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-violet-100 text-violet-800">Operado</span>
                              : <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-indigo-100 text-indigo-800">Internado</span>}
                          <div className="text-[11px] text-slate-500 mt-0.5">{r.detail}</div>
                        </td>
                        <td className="px-3 py-1.5 hidden sm:table-cell">{r.insurer || <span className="text-slate-400">Sin seguro cargado</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500">El Excel trae cinco hojas: todas las atenciones por fecha, consultorio, internados (ingreso, alta, días y honorario), operados, y un resumen por seguro y lugar con lo cobrado y lo pendiente.</p>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cerrar</button>
          <button onClick={download} disabled={!rows.length && !stays.length} className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"><Download size={16} /> Descargar Excel</button>
        </div>
      </div>
    </div>
  );
};
