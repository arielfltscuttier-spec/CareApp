import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2, Pencil, Wallet, X, Copy } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { PERSONAL_PLACE, ddmmToIso, formatGs, isoDay, listPlaces, moneyNumber, newId, parseGs, placeName, typingMoney } from '../config/practice';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, Expense, deleteExpense, listExpenses, saveExpense } from '../services/expenses';
import { GroupedBars, RankBars, SERIES } from './charts';
import { logAccess } from '../services/accessLog';
import { monthsShort } from '../i18n';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const ddmm = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
const monthLabel = (ym: string) => `${monthsShort()[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
function prevMonths(ym: string, n: number): string[] {
  const [y, m] = ym.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

interface Totals { atConsult: number; insurerPaid: number; insurerPending: number; other: number; expenses: number; aesthetic: number }

/**
 * Caja del consultorio: lo que entró (consultas cobradas, seguros que pagaron y otros ingresos),
 * lo que se gastó, y el resultado del mes.
 */
export const CashModule: React.FC<{ patients: Patient[]; notify: Notify }> = ({ patients, notify }) => {
  const profile = useDoctor();
  const [month, setMonth] = useState(isoDay().slice(0, 7));
  const [place, setPlace] = useState('todos');
  const [moves, setMoves] = useState<Expense[]>([]);
  const [editing, setEditing] = useState<Expense | null>(null);

  const reload = useCallback(() => { void listExpenses().then(setMoves).catch(() => undefined); }, []);
  useEffect(() => {
    reload();
    window.addEventListener('careapp:expenses-changed', reload);
    return () => window.removeEventListener('careapp:expenses-changed', reload);
  }, [reload]);

  const inPlace = (pid?: string) => place === 'todos' || (pid || PERSONAL_PLACE) === place;
  const movePlaceOk = (e: Expense) => place === 'todos' || !e.placeId || e.placeId === place;

  /** Totales por mes de todo lo que hay (para el gráfico y el mes elegido). */
  const byMonth = useMemo(() => {
    const m = new Map<string, Totals>();
    const get = (k: string) => { if (!m.has(k)) m.set(k, { atConsult: 0, insurerPaid: 0, insurerPending: 0, other: 0, expenses: 0, aesthetic: 0 }); return m.get(k)!; };
    for (const p of patients) for (const h of p.history || []) {
      if (!inPlace(h.placeId)) continue;
      const iso = ddmmToIso(h.date);
      const amt = Number(h.costTotal) || 0;
      if (!iso || !amt) continue;
      const t = get(iso.slice(0, 7));
      if (!h.paysLater) t.atConsult += amt;
      else if (h.paidAt) t.insurerPaid += amt;
      else t.insurerPending += amt;
    }
    // Pagos de las fichas de estética (se cobran en el consultorio particular).
    if (inPlace(PERSONAL_PLACE)) for (const p of patients) for (const r of p.aesthetic || []) {
      if (r.deleted) continue;
      for (const pg of r.payments || []) {
        const amt = parseGs(pg.amount);
        if (pg.date && amt) get(pg.date.slice(0, 7)).aesthetic += amt;
      }
    }
    // Paquetes de sesiones (también van como estética).
    if (inPlace(PERSONAL_PLACE)) for (const p of patients) for (const k of p.packages || []) {
      if (k.deleted) continue;
      for (const pg of k.payments || []) {
        const amt = parseGs(pg.amount);
        if (pg.date && amt) get(pg.date.slice(0, 7)).aesthetic += amt;
      }
    }
    for (const e of moves) {
      if (!movePlaceOk(e)) continue;
      const t = get(e.date.slice(0, 7));
      if (e.kind === 'ingreso') t.other += e.amount; else t.expenses += e.amount;
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, moves, place]);

  const t = byMonth.get(month) || { atConsult: 0, insurerPaid: 0, insurerPending: 0, other: 0, expenses: 0, aesthetic: 0 };
  const income = t.atConsult + t.insurerPaid + t.other + t.aesthetic;
  const result = income - t.expenses;
  const last = prevMonths(month, 6);
  const monthMoves = moves.filter(e => e.date.startsWith(month) && movePlaceOk(e));
  const monthExpenses = monthMoves.filter(e => e.kind !== 'ingreso');

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of monthExpenses) m.set(e.category, (m.get(e.category) || 0) + e.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
  }, [monthExpenses]);

  const byPlace = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of patients) for (const h of p.history || []) {
      const iso = ddmmToIso(h.date);
      if (!iso.startsWith(month) || !inPlace(h.placeId) || (h.paysLater && !h.paidAt)) continue;
      const k = place === 'todos' ? placeName(profile, h.placeId) : h.coverageName || 'Particular';
      m.set(k, (m.get(k) || 0) + (Number(h.costTotal) || 0));
    }
    return [...m.entries()].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, month, place, profile]);

  const newMove = (kind: 'gasto' | 'ingreso'): Expense => {
    const now = new Date().toISOString();
    const today = isoDay();
    return { id: newId('g'), kind, date: today.startsWith(month) ? today : `${month}-01`, category: kind === 'ingreso' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0], description: '', amount: 0, placeId: place === 'todos' ? '' : place, createdAt: now, editedAt: now };
  };

  const copyFixed = async () => {
    const prev = prevMonths(month, 2)[0];
    const fixed = moves.filter(e => e.date.startsWith(prev) && e.kind !== 'ingreso');
    if (!fixed.length) return notify(`No hay gastos cargados en ${monthLabel(prev)} para copiar.`, 'info');
    const now = new Date().toISOString();
    for (const e of fixed) {
      const day = Math.min(Number(e.date.slice(8, 10)) || 1, 28);
      await saveExpense({ ...e, id: newId('g'), date: `${month}-${String(day).padStart(2, '0')}`, createdAt: now });
    }
    notify(`Se copiaron ${fixed.length} gasto(s) de ${monthLabel(prev)}. Revise los montos.`, 'success');
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const resumen = [
      { Concepto: 'Cobrado en consulta', 'Monto (Gs.)': t.atConsult },
      { Concepto: 'Cobrado a seguros', 'Monto (Gs.)': t.insurerPaid },
      { Concepto: 'Estética', 'Monto (Gs.)': t.aesthetic },
      { Concepto: 'Otros ingresos', 'Monto (Gs.)': t.other },
      { Concepto: 'TOTAL INGRESOS', 'Monto (Gs.)': income },
      { Concepto: 'TOTAL GASTOS', 'Monto (Gs.)': t.expenses },
      { Concepto: 'RESULTADO', 'Monto (Gs.)': result },
      { Concepto: 'Seguros pendientes de pago (no sumado)', 'Monto (Gs.)': t.insurerPending },
    ];
    const ws1 = XLSX.utils.json_to_sheet(resumen); ws1['!cols'] = [{ wch: 40 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Resumen');
    const consults = patients.flatMap(p => (p.history || []).filter(h => ddmmToIso(h.date).startsWith(month) && inPlace(h.placeId) && Number(h.costTotal)).map(h => ({
      Fecha: h.date, Paciente: p.fullName, Lugar: placeName(profile, h.placeId), Cobertura: h.coverageName || 'Particular',
      'Monto (Gs.)': Number(h.costTotal) || 0, Estado: !h.paysLater ? 'Cobrado en consulta' : h.paidAt ? `Pagó el seguro ${ddmm(h.paidAt)}` : 'Seguro pendiente',
    }))).sort((a, b) => ddmmToIso(a.Fecha).localeCompare(ddmmToIso(b.Fecha)));
    const ws2 = XLSX.utils.json_to_sheet(consults); ws2['!cols'] = [{ wch: 11 }, { wch: 30 }, { wch: 24 }, { wch: 16 }, { wch: 14 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Consultas');
    const aes = patients.flatMap(p => (p.aesthetic || []).filter(r => !r.deleted).flatMap(r => (r.payments || []).filter(pg => pg.date?.startsWith(month) && parseGs(pg.amount)).map(pg => ({
      Fecha: ddmm(pg.date), Paciente: p.fullName, Procedimientos: r.plan.join(', '), 'Forma de pago': pg.method, 'Recibido por': pg.receivedBy, 'Monto (Gs.)': parseGs(pg.amount),
    })))).concat(patients.flatMap(p => (p.packages || []).filter(k => !k.deleted).flatMap(k => (k.payments || []).filter(pg => pg.date?.startsWith(month) && parseGs(pg.amount)).map(pg => ({
      Fecha: ddmm(pg.date), Paciente: p.fullName, Procedimientos: `Paquete: ${k.name} (${k.sessions} sesiones)`, 'Forma de pago': pg.method, 'Recibido por': pg.receivedBy, 'Monto (Gs.)': parseGs(pg.amount),
    }))))).sort((a, b) => a.Fecha.split('/').reverse().join('').localeCompare(b.Fecha.split('/').reverse().join('')));
    if (aes.length) { const wsA = XLSX.utils.json_to_sheet(aes); wsA['!cols'] = [{ wch: 11 }, { wch: 30 }, { wch: 34 }, { wch: 16 }, { wch: 16 }, { wch: 14 }]; XLSX.utils.book_append_sheet(wb, wsA, 'Estética'); }
    const ws3 = XLSX.utils.json_to_sheet(monthMoves.map(e => ({ Fecha: ddmm(e.date), Tipo: e.kind === 'ingreso' ? 'Ingreso' : 'Gasto', Categoría: e.category, Detalle: e.description, Lugar: e.placeId ? placeName(profile, e.placeId) : 'General', 'Monto (Gs.)': e.amount })));
    ws3['!cols'] = [{ wch: 11 }, { wch: 8 }, { wch: 30 }, { wch: 34 }, { wch: 24 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Gastos y otros ingresos');
    XLSX.writeFile(wb, `Caja_${month}${place !== 'todos' ? '_' + placeName(profile, place).replace(/\s+/g, '-') : ''}.xlsx`);
    logAccess('Exportó la caja a Excel', { detail: month });
  };

  const tile = (label: string, value: number, cls: string, sub?: string) => (
    <div className={`rounded-2xl p-4 ${cls}`}>
      <div className="text-lg sm:text-2xl font-display font-extrabold tabular-nums">{formatGs(value)}</div>
      <div className="text-xs opacity-75">{label}</div>
      {sub && <div className="text-[11px] opacity-60 mt-0.5">{sub}</div>}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto w-full p-4 md:p-6 flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Caja</h1>
        <p className="text-sm text-slate-500">Lo que entró y lo que salió en el mes. Las consultas se suman solas; los gastos los carga usted.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm" aria-label="Mes" />
        <select value={place} onChange={e => setPlace(e.target.value)} className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-sm" aria-label="Lugar">
          <option value="todos">Todos los lugares</option>
          {listPlaces(profile).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="flex-1" />
        <button onClick={exportExcel} className="border border-slate-300 bg-white text-slate-700 text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-1.5"><Download size={16} /> Excel</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tile('ingresos cobrados', income, 'bg-teal-50 text-teal-900', `consultas ${formatGs(t.atConsult)} · seguros ${formatGs(t.insurerPaid)}${t.aesthetic ? ` · estética ${formatGs(t.aesthetic)}` : ''}${t.other ? ` · otros ${formatGs(t.other)}` : ''}`)}
        {tile('gastos', t.expenses, 'bg-orange-50 text-orange-900', `${monthExpenses.length} gasto(s) cargado(s)`)}
        {tile(result >= 0 ? 'resultado (ganancia)' : 'resultado (pérdida)', result, result >= 0 ? 'bg-white border border-slate-200 text-slate-900' : 'bg-red-50 text-red-900', t.insurerPending ? `aparte, seguros por cobrar: ${formatGs(t.insurerPending)}` : undefined)}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-4 min-w-0">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Últimos 6 meses</h2>
          <GroupedBars
            ariaLabel="Ingresos cobrados y gastos de los últimos 6 meses"
            labels={last.map(monthLabel)}
            format={formatGs}
            series={[
              { name: 'Ingresos cobrados', color: SERIES[0], values: last.map(k => { const x = byMonth.get(k); return x ? x.atConsult + x.insurerPaid + x.other + x.aesthetic : 0; }) },
              { name: 'Gastos', color: SERIES[1], values: last.map(k => byMonth.get(k)?.expenses || 0) },
            ]}
          />
        </section>
        <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-4 min-w-0">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-2">{place === 'todos' ? 'Cobrado por lugar' : 'Cobrado por cobertura'}</h2>
            {byPlace.length ? <RankBars rows={byPlace} format={formatGs} total={byPlace.reduce((s, r) => s + r.value, 0)} /> : <p className="text-xs text-slate-500">Sin consultas cobradas este mes.</p>}
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-2">Gastos por tipo</h2>
            {byCategory.length ? <RankBars rows={byCategory} format={formatGs} color={SERIES[1]} total={t.expenses} /> : <p className="text-xs text-slate-500">Todavía no cargó gastos este mes.</p>}
          </div>
        </section>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 mr-auto">Gastos y otros ingresos de {monthLabel(month)}</h2>
          <button onClick={() => void copyFixed()} className="border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-xl px-3 py-2 flex items-center gap-1.5" title="Copia los gastos del mes anterior (alquiler, sueldos…) para no cargarlos de nuevo"><Copy size={14} /> Copiar del mes anterior</button>
          <button onClick={() => setEditing(newMove('ingreso'))} className="border border-teal-700 text-teal-800 bg-white text-xs font-semibold rounded-xl px-3 py-2 flex items-center gap-1.5"><Plus size={14} /> Otro ingreso</button>
          <button onClick={() => setEditing(newMove('gasto'))} className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl px-3 py-2 flex items-center gap-1.5"><Plus size={14} /> Cargar gasto</button>
        </div>
        {monthMoves.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Wallet size={30} className="text-slate-300" />
            No hay gastos cargados en este mes.
            <span className="text-xs">Cargue el alquiler, los sueldos, los insumos… Use "Otro ingreso" para el sueldo de un lugar público o las guardias.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Concepto</th><th className="px-3 py-2 hidden sm:table-cell">Lugar</th><th className="px-3 py-2 text-right">Monto</th><th className="px-3 py-2 w-20" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthMoves.map(e => (
                  <tr key={e.id}>
                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">{ddmm(e.date)}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{e.category}{e.kind === 'ingreso' && <span className="ml-1.5 text-[10px] font-bold rounded-full px-1.5 py-0.5 bg-teal-100 text-teal-800 align-middle">INGRESO</span>}</div>
                      {e.description && <div className="text-xs text-slate-500">{e.description}</div>}
                    </td>
                    <td className="px-3 py-2 hidden sm:table-cell text-xs text-slate-600">{e.placeId ? placeName(profile, e.placeId) : 'General'}</td>
                    <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap font-semibold ${e.kind === 'ingreso' ? 'text-teal-800' : 'text-slate-900'}`}>{e.kind === 'ingreso' ? '+' : '−'} {moneyNumber(e.amount)}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-right">
                      <button onClick={() => setEditing(e)} className="p-1.5 text-slate-500 hover:text-teal-800" aria-label="Editar"><Pencil size={15} /></button>
                      <button onClick={() => { if (window.confirm(`¿Borrar "${e.category}" de ${formatGs(e.amount)}?`)) void deleteExpense(e).then(() => notify('Borrado.', 'success')); }} className="p-1.5 text-slate-500 hover:text-red-700" aria-label="Borrar"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && <MoveEditor move={editing} isNew={!moves.some(m => m.id === editing.id)} onClose={() => setEditing(null)} onSave={async (e, prevDate) => { await saveExpense(e, prevDate); setEditing(null); notify(e.kind === 'ingreso' ? 'Ingreso guardado.' : 'Gasto guardado.', 'success'); }} />}
    </div>
  );
};

const MoveEditor: React.FC<{ move: Expense; isNew: boolean; onClose: () => void; onSave: (e: Expense, prevDate?: string) => Promise<void> }> = ({ move, isNew, onClose, onSave }) => {
  const profile = useDoctor();
  const [f, setF] = useState(move);
  const [amount, setAmount] = useState(move.amount ? moneyNumber(move.amount) : '');
  const income = f.kind === 'ingreso';
  const cats = income ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const n = parseGs(amount);
    if (!n) return;
    void onSave({ ...f, amount: n, description: f.description.trim() }, isNew ? undefined : move.date);
  };
  const input = 'w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={e => e.stopPropagation()} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 flex flex-col gap-3 shadow-xl">
        <div className="flex items-center">
          <h3 className="text-lg font-bold text-slate-900 mr-auto">{isNew ? (income ? 'Otro ingreso' : 'Cargar gasto') : income ? 'Editar ingreso' : 'Editar gasto'}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <label className="text-xs font-semibold text-slate-600">Monto (Gs.)
          <input autoFocus inputMode="decimal" value={amount} onChange={e => setAmount(typingMoney(e.target.value))} className={`${input} text-lg font-bold tabular-nums mt-1`} placeholder="0" required />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-slate-600">Fecha
            <input type="date" value={f.date} onChange={e => e.target.value && setF({ ...f, date: e.target.value })} className={`${input} mt-1`} required />
          </label>
          <label className="text-xs font-semibold text-slate-600">Lugar
            <select value={f.placeId || ''} onChange={e => setF({ ...f, placeId: e.target.value })} className={`${input} mt-1`}>
              <option value="">General</option>
              {listPlaces(profile).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <label className="text-xs font-semibold text-slate-600">Tipo
          <select value={f.category} onChange={e => setF({ ...f, category: e.target.value })} className={`${input} mt-1`}>
            {[...new Set([...cats, f.category])].map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Detalle (opcional)
          <input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} className={`${input} mt-1`} placeholder={income ? 'Ej.: guardias de noviembre' : 'Ej.: guantes y jeringas'} />
        </label>
        <button type="submit" className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-xl px-4 py-2.5 mt-1">Guardar</button>
      </form>
    </div>
  );
};
