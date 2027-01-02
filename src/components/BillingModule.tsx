import React, { useMemo, useState } from 'react';
import { Download, Printer, CheckCheck, Undo2, Receipt, ListChecks } from 'lucide-react';
import { AttendanceExportModal } from './AttendanceExportModal';
import { MoneyInput } from './MoneyInput';
import * as XLSX from 'xlsx';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { formatGs, isoDay, moneyNumber, parseGs } from '../config/practice';
import { KIND_LABEL, markPaid, payItems, payState, setAdmissionFee, type PayItem, type PayKind } from '../services/payments';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;

const ddmm = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
const KIND_CLS: Record<PayKind, string> = { consulta: 'bg-teal-50 text-teal-800', internacion: 'bg-indigo-50 text-indigo-800', cirugia: 'bg-violet-50 text-violet-800' };
const card = 'bg-white rounded-2xl shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70';
const sel_ = 'bg-white ring-1 ring-slate-200 rounded-full px-4 py-2.5 text-sm';

/**
 * Cobros pendientes: consultas que paga el seguro después, internaciones y cirugías (particulares
 * o por seguro), por mes, lugar y seguro. Se marca lo que ya se cobró.
 */
export const BillingModule: React.FC<{ patients: Patient[]; onSavePatients: (p: Patient[]) => void; notify: Notify }> = ({ patients, onSavePatients, notify }) => {
  const profile = useDoctor();
  const [month, setMonth] = useState(isoDay().slice(0, 7));
  const [kind, setKind] = useState<'todas' | PayKind>('todas');
  const [place, setPlace] = useState('todos');
  const [coverage, setCoverage] = useState('todas');
  const [state, setState] = useState<'todas' | 'pendientes' | 'pagadas'>('todas');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [showList, setShowList] = useState(false);

  const allRows = useMemo<PayItem[]>(
    () => payItems(patients, profile).filter(i => !i.atVisit && i.iso.startsWith(month)),
    [patients, profile, month],
  );
  const places = useMemo(() => [...new Set(allRows.map(r => r.place).filter(Boolean))].sort(), [allRows]);
  const coverages = useMemo(() => [...new Set(allRows.filter(r => place === 'todos' || r.place === place).map(r => r.coverage || 'Sin seguro cargado'))].sort(), [allRows, place]);

  const rows = allRows.filter(r =>
    (kind === 'todas' || r.kind === kind) &&
    (place === 'todos' || r.place === place) &&
    (coverage === 'todas' || (r.coverage || 'Sin seguro cargado') === coverage) &&
    (state === 'todas' || (state === 'pagadas' ? !!r.paidAt : !r.paidAt)));
  const pending = rows.filter(r => !r.paidAt).reduce((s, r) => s + r.amount, 0);
  const paid = rows.filter(r => r.paidAt).reduce((s, r) => s + r.amount, 0);
  const allSel = rows.length > 0 && rows.every(r => sel.has(r.key));

  const mark = (paidAt: string | undefined) => {
    const keys = new Set(rows.filter(r => sel.has(r.key)).map(r => r.key));
    if (!keys.size) return notify('Marque primero las atenciones en la lista.', 'info');
    onSavePatients(markPaid(patients, keys, paidAt));
    setSel(new Set());
    notify(paidAt ? `${keys.size} atención(es) marcadas como cobradas.` : `${keys.size} atención(es) vuelven a pendiente.`, 'success');
  };

  const sheetRows = () =>
    rows.map(r => ({
      Fecha: ddmm(r.iso),
      Paciente: r.patient.fullName,
      'C.I.': r.patient.id,
      Atención: KIND_LABEL[r.kind],
      Lugar: r.place,
      Cobertura: r.coverage || 'Sin seguro cargado',
      Detalle: r.detail,
      'Monto (Gs.)': r.amount,
      Estado: payState(r),
    }));

  const fileLabel = () => [month, place !== 'todos' ? place : '', coverage !== 'todas' ? coverage : ''].filter(Boolean).join('_').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]/g, '').replace(/\s+/g, '-');

  const downloadExcel = () => {
    const ws = XLSX.utils.json_to_sheet(sheetRows());
    ws['!cols'] = [{ wch: 11 }, { wch: 32 }, { wch: 12 }, { wch: 12 }, { wch: 26 }, { wch: 18 }, { wch: 30 }, { wch: 14 }, { wch: 22 }];
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cobros');
    XLSX.writeFile(wb, `Cobros_${fileLabel()}.xlsx`);
  };

  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return notify('El navegador bloqueó la ventana de impresión.', 'error');
    const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    const body = sheetRows()
      .map(r => `<tr><td>${esc(r.Fecha)}</td><td>${esc(r.Paciente)}</td><td>${esc(r['C.I.'])}</td><td>${esc(r.Atención)}</td><td>${esc(r.Lugar)}</td><td>${esc(r.Cobertura)}</td><td>${esc(r.Detalle)}</td><td class="n">${moneyNumber(r['Monto (Gs.)'])}</td><td>${esc(r.Estado)}</td></tr>`)
      .join('');
    const [y, m] = month.split('-');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Cobros</title><style>
      body{font-family:Arial,sans-serif;font-size:12px;margin:24px;color:#111}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 12px;color:#444}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left}th{background:#eef2fb}.n{text-align:right}
      tfoot td{font-weight:bold}</style></head><body>
      <h1>Control de cobros · ${m}/${y}</h1>
      <p>${esc(profile.name)}${place !== 'todos' ? ' · ' + esc(place) : ''}${coverage !== 'todas' ? ' · ' + esc(coverage) : ''}</p>
      <table><thead><tr><th>Fecha</th><th>Paciente</th><th>C.I.</th><th>Atención</th><th>Lugar</th><th>Cobertura</th><th>Detalle</th><th class="n">Monto Gs.</th><th>Estado</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><td colspan="7">Total ${rows.length} · Pendiente ${formatGs(pending)} · Cobrado ${formatGs(paid)}</td><td class="n">${moneyNumber(pending + paid)}</td><td></td></tr></tfoot></table></body></html>`);
    w.document.close();
    // Sin script dentro de la hoja: la política de seguridad (public/_headers) no permite scripts en línea.
    const go = () => { w.focus(); w.print(); };
    if (w.document.readyState === 'complete') go(); else w.addEventListener('load', go);
  };

  const reset = () => setSel(new Set());

  return (
    <div className="max-w-6xl mx-auto w-full p-4 md:p-6 lg:py-10 flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-night-900">Cobros</h1>
          <p className="text-sm md:text-base text-slate-500 mt-1">Lo que te tienen que pagar seguros y sanatorios: consultas, internaciones y cirugías.</p>
        </div>
        <button onClick={() => setShowList(true)} className="bg-white ring-1 ring-slate-200 hover:ring-teal-500 text-slate-700 text-sm font-semibold rounded-full px-4 py-2.5 inline-flex items-center gap-1.5"><ListChecks size={16} className="text-teal-700" /> Excel de pacientes atendidos</button>
        {showList && <AttendanceExportModal patients={patients} onClose={() => setShowList(false)} />}
      </div>

      <div className="flex flex-wrap gap-2">
        <input type="month" value={month} onChange={e => { setMonth(e.target.value); reset(); }} className={sel_} aria-label="Mes" />
        <div className="flex bg-white ring-1 ring-slate-200 rounded-full p-1">
          {(['todas', 'consulta', 'internacion', 'cirugia'] as const).map(k => (
            <button key={k} onClick={() => { setKind(k); reset(); }} className={`px-3.5 py-1.5 rounded-full text-sm font-semibold ${kind === k ? 'bg-teal-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
              {k === 'todas' ? 'Todo' : KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <select value={place} onChange={e => { setPlace(e.target.value); setCoverage('todas'); reset(); }} className={sel_} aria-label="Lugar">
          <option value="todos">Todos los lugares</option>
          {places.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={coverage} onChange={e => { setCoverage(e.target.value); reset(); }} className={sel_} aria-label="Seguro">
          <option value="todas">Todos los seguros</option>
          {coverages.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={state} onChange={e => setState(e.target.value as typeof state)} className={sel_} aria-label="Estado">
          <option value="todas">Pendientes y cobradas</option>
          <option value="pendientes">Solo pendientes</option>
          <option value="pagadas">Solo cobradas</option>
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3 md:gap-4">
        <div className={`${card} p-4 md:p-5`}><div className="text-xs md:text-[13px] font-semibold text-slate-500">Pendiente</div><div className="text-lg sm:text-2xl md:text-[28px] font-display font-extrabold text-amber-600 tabular-nums mt-1 truncate">{formatGs(pending)}</div></div>
        <div className={`${card} p-4 md:p-5`}><div className="text-xs md:text-[13px] font-semibold text-slate-500">Cobrado</div><div className="text-lg sm:text-2xl md:text-[28px] font-display font-extrabold text-emerald-600 tabular-nums mt-1 truncate">{formatGs(paid)}</div></div>
        <div className={`${card} p-4 md:p-5`}><div className="text-xs md:text-[13px] font-semibold text-slate-500">Atenciones</div><div className="text-lg sm:text-2xl md:text-[28px] font-display font-extrabold text-night-900 tabular-nums mt-1">{rows.length}</div></div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => mark(isoDay())} className="bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold rounded-full px-5 py-2.5 flex items-center gap-1.5 shadow-md shadow-teal-600/25"><CheckCheck size={16} /> Marcar cobradas</button>
        <button onClick={() => mark(undefined)} className="bg-white ring-1 ring-slate-200 text-slate-700 text-sm font-semibold rounded-full px-4 py-2.5 flex items-center gap-1.5"><Undo2 size={16} /> Volver a pendiente</button>
        <span className="flex-1" />
        <button onClick={downloadExcel} disabled={!rows.length} className="bg-white ring-1 ring-slate-200 text-slate-700 text-sm font-semibold rounded-full px-4 py-2.5 flex items-center gap-1.5 disabled:opacity-50"><Download size={16} /> Excel</button>
        <button onClick={print} disabled={!rows.length} className="bg-white ring-1 ring-slate-200 text-slate-700 text-sm font-semibold rounded-full px-4 py-2.5 flex items-center gap-1.5 disabled:opacity-50"><Printer size={16} /> Imprimir</button>
      </div>

      <div className={`${card} overflow-hidden`}>
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Receipt size={30} className="text-slate-300" />
            No hay cobros pendientes ni cobrados en este mes.
            <span className="text-xs">Aparecen las consultas de seguros que pagan después, las internaciones y las cirugías cargadas en la ficha.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                <tr>
                  <th className="px-3 py-2.5 w-8"><input type="checkbox" className="accent-teal-700 h-4 w-4" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map(r => r.key)))} aria-label="Marcar todas" /></th>
                  <th className="px-3 py-2.5">Fecha</th>
                  <th className="px-3 py-2.5">Paciente</th>
                  <th className="px-3 py-2.5 hidden md:table-cell">Atención</th>
                  <th className="px-3 py-2.5 hidden sm:table-cell">Lugar y seguro</th>
                  <th className="px-3 py-2.5 text-right">Monto</th>
                  <th className="px-3 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(r => (
                  <tr key={r.key} className={sel.has(r.key) ? 'bg-teal-50/60' : ''}>
                    <td className="px-3 py-2.5"><input type="checkbox" className="accent-teal-700 h-4 w-4" checked={sel.has(r.key)} onChange={() => setSel(s => { const n = new Set(s); n.has(r.key) ? n.delete(r.key) : n.add(r.key); return n; })} aria-label={`Marcar ${r.patient.fullName}`} /></td>
                    <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{ddmm(r.iso)}</td>
                    <td className="px-3 py-2.5"><div className="font-semibold text-slate-900">{r.patient.fullName}</div><div className="text-xs text-slate-500">C.I. {r.patient.id}<span className="md:hidden"> · {KIND_LABEL[r.kind]}</span></div></td>
                    <td className="px-3 py-2.5 hidden md:table-cell"><span className={`text-[11px] font-bold rounded-full px-2.5 py-1 ${KIND_CLS[r.kind]}`}>{KIND_LABEL[r.kind]}</span><div className="text-xs text-slate-500 mt-1">{r.detail}</div></td>
                    <td className="px-3 py-2.5 hidden sm:table-cell"><div>{r.place || '—'}</div><div className="text-xs text-slate-500">{r.coverage || 'Sin seguro cargado'}</div></td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {r.kind === 'internacion'
                        ? <MoneyInput value={r.amount} onChange={() => undefined} onBlur={e => { const n = parseGs(e.currentTarget.value); if (n !== r.amount) onSavePatients(setAdmissionFee(patients, r.patient.id, r.id, n)); }} className="w-28 text-right bg-transparent border-b border-dashed border-slate-300 focus:border-teal-600 outline-none" title="Honorario de la internación (si lo deja vacío se calcula con el precio por día del seguro)" aria-label="Honorario de la internación" />
                        : moneyNumber(r.amount)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.paidAt ? <span className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-emerald-50 text-emerald-700">Cobrado {ddmm(r.paidAt)}</span> : <span className="text-[11px] font-bold rounded-full px-2.5 py-1 bg-amber-50 text-amber-700">Pendiente</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
