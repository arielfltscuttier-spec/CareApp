import React, { useMemo, useState } from 'react';
import { Download, Printer, CheckCheck, Undo2, Receipt, ListChecks } from 'lucide-react';
import { AttendanceExportModal } from './AttendanceExportModal';
import * as XLSX from 'xlsx';
import type { ConsultationRecord, Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { PERSONAL_PLACE, ddmmToIso, formatGs, isoDay, listPlaces, moneyNumber, placeName, placeSettings } from '../config/practice';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;

interface Row {
  key: string;
  patient: Patient;
  rec: ConsultationRecord;
  iso: string;
  amount: number;
}

const ddmm = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');

/**
 * Planillas de control de cobro: las consultas que pagan los seguros y prepagas
 * después, por lugar, cobertura y mes. Se marca lo que ya se cobró.
 */
export const BillingModule: React.FC<{ patients: Patient[]; onSavePatients: (p: Patient[]) => void; notify: Notify }> = ({ patients, onSavePatients, notify }) => {
  const profile = useDoctor();
  const [month, setMonth] = useState(isoDay().slice(0, 7));
  const [place, setPlace] = useState('todos');
  const [coverage, setCoverage] = useState('todas');
  const [state, setState] = useState<'todas' | 'pendientes' | 'pagadas'>('todas');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [showList, setShowList] = useState(false);

  const allRows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const p of patients) {
      for (const rec of p.history || []) {
        if (!rec.paysLater) continue;
        const iso = ddmmToIso(rec.date);
        if (!iso.startsWith(month)) continue;
        out.push({ key: `${p.id}|${rec.id}`, patient: p, rec, iso, amount: Number(rec.costTotal) || 0 });
      }
    }
    return out.sort((a, b) => a.iso.localeCompare(b.iso) || a.patient.fullName.localeCompare(b.patient.fullName));
  }, [patients, month]);

  const coverages = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of allRows) if (place === 'todos' || (r.rec.placeId || PERSONAL_PLACE) === place) m.set(r.rec.coverageId || r.rec.coverageName || '?', r.rec.coverageName || 'Seguro');
    return [...m.entries()];
  }, [allRows, place]);

  const rows = allRows.filter(
    r =>
      (place === 'todos' || (r.rec.placeId || PERSONAL_PLACE) === place) &&
      (coverage === 'todas' || (r.rec.coverageId || r.rec.coverageName) === coverage) &&
      (state === 'todas' || (state === 'pagadas' ? !!r.rec.paidAt : !r.rec.paidAt))
  );
  const pending = rows.filter(r => !r.rec.paidAt).reduce((s, r) => s + r.amount, 0);
  const paid = rows.filter(r => r.rec.paidAt).reduce((s, r) => s + r.amount, 0);
  const allSel = rows.length > 0 && rows.every(r => sel.has(r.key));

  const mark = (paidAt: string | undefined) => {
    const keys = new Set(rows.filter(r => sel.has(r.key)).map(r => r.key));
    if (!keys.size) return notify('Marque primero las consultas en la lista.', 'info');
    const now = new Date().toISOString();
    const next = patients.map(p => {
      if (!(p.history || []).some(h => keys.has(`${p.id}|${h.id}`))) return p;
      return {
        ...p,
        updatedAt: now,
        history: p.history.map(h => (keys.has(`${p.id}|${h.id}`) ? { ...h, paidAt, editedAt: now } : h)),
      };
    });
    onSavePatients(next);
    setSel(new Set());
    notify(paidAt ? `${keys.size} consulta(s) marcadas como cobradas.` : `${keys.size} consulta(s) vuelven a pendiente.`, 'success');
  };

  const sheetRows = () =>
    rows.map(r => ({
      Fecha: ddmm(r.iso),
      Paciente: r.patient.fullName,
      'C.I.': r.patient.id,
      Lugar: placeName(profile, r.rec.placeId),
      Cobertura: r.rec.coverageName || '',
      Tipo: (r.rec.visitType === 'control' ? 'Control' : 'Consulta') + (r.rec.modality && r.rec.modality !== 'presencial' ? (r.rec.modality === 'domicilio' ? ' (domicilio)' : ' (telemática)') : ''),
      'Monto (Gs.)': r.amount,
      Estado: r.rec.paidAt ? `Cobrado ${ddmm(r.rec.paidAt)}` : 'Pendiente',
    }));

  const fileLabel = () => {
    const parts = [month, place !== 'todos' ? placeName(profile, place) : '', coverage !== 'todas' ? coverages.find(c => c[0] === coverage)?.[1] || '' : ''];
    return parts.filter(Boolean).join('_').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]/g, '').replace(/\s+/g, '-');
  };

  const downloadExcel = () => {
    const ws = XLSX.utils.json_to_sheet(sheetRows());
    ws['!cols'] = [{ wch: 11 }, { wch: 32 }, { wch: 12 }, { wch: 28 }, { wch: 18 }, { wch: 10 }, { wch: 14 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Planilla');
    XLSX.writeFile(wb, `Planilla_cobros_${fileLabel()}.xlsx`);
  };

  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return notify('El navegador bloqueó la ventana de impresión.', 'error');
    const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    const body = sheetRows()
      .map(r => `<tr><td>${r.Fecha}</td><td>${esc(r.Paciente)}</td><td>${esc(r['C.I.'])}</td><td>${esc(r.Cobertura)}</td><td>${r.Tipo}</td><td class="n">${moneyNumber(r['Monto (Gs.)'])}</td><td>${r.Estado}</td></tr>`)
      .join('');
    const [y, m] = month.split('-');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Planilla de cobros</title><style>
      body{font-family:Arial,sans-serif;font-size:12px;margin:24px;color:#111}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 12px;color:#444}
      table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left}th{background:#eef5f4}.n{text-align:right}
      tfoot td{font-weight:bold}</style></head><body>
      <h1>Planilla de control de cobros · ${m}/${y}</h1>
      <p>${esc(profile.name)}${place !== 'todos' ? ' · ' + esc(placeName(profile, place)) : ''}${coverage !== 'todas' ? ' · ' + esc(coverages.find(c => c[0] === coverage)?.[1] || '') : ''}</p>
      <table><thead><tr><th>Fecha</th><th>Paciente</th><th>C.I.</th><th>Cobertura</th><th>Tipo</th><th class="n">Monto Gs.</th><th>Estado</th></tr></thead>
      <tbody>${body}</tbody><tfoot><tr><td colspan="5">Total ${rows.length} consultas · Pendiente ${formatGs(pending)} · Cobrado ${formatGs(paid)}</td><td class="n">${moneyNumber(pending + paid)}</td><td></td></tr></tfoot></table>
      <script>window.onload=()=>{window.print()}</script></body></html>`);
    w.document.close();
  };

  const privatePlaces = listPlaces(profile).filter(p => placeSettings(profile, p.id).kind === 'privado');

  return (
    <div className="max-w-5xl mx-auto w-full p-4 md:p-6 flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Cobros de seguros</h1>
        <p className="text-sm text-slate-500">Consultas que pagan los seguros y prepagas después. Marca las que ya te pagaron.</p>
        <button onClick={() => setShowList(true)} className="mt-2 border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-sm font-semibold rounded-xl px-3 py-1.5 inline-flex items-center gap-1.5"><ListChecks size={16} /> Lista de pacientes atendidos (consultorio e internados)</button>
        {showList && <AttendanceExportModal patients={patients} onClose={() => setShowList(false)} />}
      </div>

      <div className="flex flex-wrap gap-2">
        <input type="month" value={month} onChange={e => { setMonth(e.target.value); setSel(new Set()); }} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm" aria-label="Mes" />
        <select value={place} onChange={e => { setPlace(e.target.value); setCoverage('todas'); setSel(new Set()); }} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm">
          <option value="todos">Todos los lugares</option>
          {privatePlaces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={coverage} onChange={e => { setCoverage(e.target.value); setSel(new Set()); }} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm">
          <option value="todas">Todos los seguros</option>
          {coverages.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select value={state} onChange={e => setState(e.target.value as any)} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm">
          <option value="todas">Pendientes y cobradas</option>
          <option value="pendientes">Solo pendientes</option>
          <option value="pagadas">Solo cobradas</option>
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-amber-50 rounded-2xl p-4"><div className="text-lg sm:text-2xl font-display font-extrabold text-amber-800 tabular-nums">{formatGs(pending)}</div><div className="text-xs text-amber-900/70">pendiente</div></div>
        <div className="bg-teal-50 rounded-2xl p-4"><div className="text-lg sm:text-2xl font-display font-extrabold text-teal-800 tabular-nums">{formatGs(paid)}</div><div className="text-xs text-teal-900/70">cobrado</div></div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4"><div className="text-lg sm:text-2xl font-display font-extrabold text-slate-900 tabular-nums">{rows.length}</div><div className="text-xs text-slate-500">consultas</div></div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => mark(isoDay())} className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-1.5"><CheckCheck size={16} /> Marcar cobradas</button>
        <button onClick={() => mark(undefined)} className="border border-slate-300 bg-white text-slate-700 text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-1.5"><Undo2 size={16} /> Volver a pendiente</button>
        <span className="flex-1" />
        <button onClick={downloadExcel} disabled={!rows.length} className="border border-slate-300 bg-white text-slate-700 text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-1.5 disabled:opacity-50"><Download size={16} /> Excel</button>
        <button onClick={print} disabled={!rows.length} className="border border-slate-300 bg-white text-slate-700 text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-1.5 disabled:opacity-50"><Printer size={16} /> Imprimir</button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Receipt size={30} className="text-slate-300" />
            No hay consultas de seguros en este mes.
            <span className="text-xs">Aparecen aquí las consultas guardadas con una cobertura marcada como "paga después".</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                <tr>
                  <th className="px-3 py-2 w-8"><input type="checkbox" className="accent-teal-700 h-4 w-4" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map(r => r.key)))} aria-label="Marcar todas" /></th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Paciente</th>
                  <th className="px-3 py-2 hidden sm:table-cell">Cobertura</th>
                  <th className="px-3 py-2 hidden sm:table-cell">Tipo</th>
                  <th className="px-3 py-2 text-right">Monto</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(r => (
                  <tr key={r.key} className={sel.has(r.key) ? 'bg-teal-50/60' : ''}>
                    <td className="px-3 py-2"><input type="checkbox" className="accent-teal-700 h-4 w-4" checked={sel.has(r.key)} onChange={() => setSel(s => { const n = new Set(s); n.has(r.key) ? n.delete(r.key) : n.add(r.key); return n; })} aria-label={`Marcar ${r.patient.fullName}`} /></td>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">{ddmm(r.iso)}</td>
                    <td className="px-3 py-2"><div className="font-semibold text-slate-900">{r.patient.fullName}</div><div className="text-xs text-slate-500">C.I. {r.patient.id}{place === 'todos' ? ` · ${placeName(profile, r.rec.placeId)}` : ''}</div></td>
                    <td className="px-3 py-2 hidden sm:table-cell">{r.rec.coverageName}</td>
                    <td className="px-3 py-2 hidden sm:table-cell capitalize">{r.rec.visitType || 'consulta'}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{moneyNumber(r.amount)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.rec.paidAt ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-teal-100 text-teal-800">Cobrado {ddmm(r.rec.paidAt)}</span> : <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">Pendiente</span>}</td>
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
