import React, { useState } from 'react';
import { Package, Plus, Check, Undo2, Wallet, Trash2, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { SessionPackage } from '../types/packages';
import { formatGs, parseGs } from '../config/practice';
import { isoToDisplay } from '../utils/format';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const input = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400 bg-white';
const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-xs font-semibold border ${on ? 'bg-fuchsia-600 border-fuchsia-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`;

export const PACKAGE_NAMES = ['Depilación láser', 'Limpieza facial', 'Peeling', 'Mesoterapia', 'Bioestimulador', 'Radiofrecuencia', 'Drenaje linfático', 'Hilos tensores', 'Microagujas'];
const METHODS = ['Efectivo', 'Tarjeta', 'Transferencia', 'PIX', 'QR'];

const paidOf = (k: SessionPackage) => (k.payments || []).reduce((s, p) => s + parseGs(p.amount), 0);

/** Paquetes de sesiones del paciente: cuántas hizo, cuántas le quedan y cuánto pagó. */
export const PackagesPanel: React.FC<{ patient: Patient; onSave: (list: SessionPackage[]) => void; notify: Notify }> = ({ patient, onSave, notify }) => {
  const all = patient.packages || [];
  const list = all.filter(k => !k.deleted).sort((a, b) => (a.used.length >= a.sessions ? 1 : 0) - (b.used.length >= b.sessions ? 1 : 0) || b.createdAt.localeCompare(a.createdAt));
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [n, setN] = useState({ name: '', sessions: 5, price: '', first: '', method: 'Efectivo' });
  const [pay, setPay] = useState({ amount: '', method: 'Efectivo' });

  const put = (k: SessionPackage) => onSave(all.some(x => x.id === k.id) ? all.map(x => (x.id === k.id ? { ...k, editedAt: new Date().toISOString() } : x)) : [...all, k]);
  const create = () => {
    if (!n.name.trim() || !(n.sessions > 0)) { notify('Elija el tratamiento y las sesiones.', 'error'); return; }
    const now = new Date().toISOString();
    put({
      id: uid('paq'), name: n.name.trim(), sessions: n.sessions, used: [], price: n.price.trim(),
      payments: parseGs(n.first) ? [{ id: uid('pg'), date: isoToday(), amount: n.first.trim(), method: n.method, receivedBy: '' }] : [],
      createdAt: now, editedAt: now,
    });
    setCreating(false); setN({ name: '', sessions: 5, price: '', first: '', method: 'Efectivo' });
    notify('Paquete creado.', 'success');
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4" data-testid="paquetes">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 flex items-center gap-2"><Package size={18} className="text-fuchsia-600" /> Paquetes de sesiones ({list.length})</h3>
        {!creating ? <button onClick={() => setCreating(true)} className="h-10 px-4 rounded-full ring-1 ring-fuchsia-300 text-fuchsia-700 bg-white hover:bg-fuchsia-50 text-sm font-bold flex items-center gap-1.5"><Plus size={16} /> Nuevo paquete</button> : null}
      </div>

      {creating ? (
        <div className="mt-3 rounded-xl bg-fuchsia-50/60 border border-fuchsia-200 p-3 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">{PACKAGE_NAMES.map(x => <button key={x} type="button" className={chip(n.name === x)} onClick={() => setN({ ...n, name: x })}>{x}</button>)}</div>
          <input className={input} placeholder="Otro tratamiento (escriba)" value={PACKAGE_NAMES.includes(n.name) ? '' : n.name} onChange={e => setN({ ...n, name: e.target.value })} />
          <div>
            <span className="block text-xs font-bold text-slate-600 mb-1">Sesiones</span>
            <div className="flex flex-wrap gap-1.5 items-center">
              {[3, 4, 5, 6, 8, 10].map(x => <button key={x} type="button" className={chip(n.sessions === x)} onClick={() => setN({ ...n, sessions: x })}>{x}</button>)}
              <input type="number" min={1} className={input + ' w-20'} value={n.sessions} onChange={e => setN({ ...n, sessions: Math.max(1, Number(e.target.value) || 1) })} aria-label="Sesiones" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Precio total</span><input className={input} value={n.price} onChange={e => setN({ ...n, price: e.target.value })} placeholder="1.500.000" /></label>
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Paga hoy (opcional)</span><input className={input} value={n.first} onChange={e => setN({ ...n, first: e.target.value })} placeholder="500.000" /></label>
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Forma de pago</span><select className={input} value={n.method} onChange={e => setN({ ...n, method: e.target.value })}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="px-3 py-1.5 rounded-lg border text-sm font-bold text-slate-600">Cancelar</button>
            <button type="button" onClick={create} className="px-4 py-1.5 rounded-lg bg-fuchsia-600 text-white text-sm font-bold" data-testid="paquete-crear">Crear paquete</button>
          </div>
        </div>
      ) : null}

      {!list.length && !creating ? <p className="text-xs text-slate-500 mt-2">Por ejemplo, 5 sesiones de depilación: marque cada sesión hecha y los pagos. Los pagos entran en la Caja.</p> : null}
      <ul className="mt-2 divide-y divide-slate-100">
        {list.map(k => {
          const done = k.used.length >= k.sessions;
          const paid = paidOf(k), price = parseGs(k.price), owes = price > paid ? price - paid : 0;
          return (
            <li key={k.id} className={`py-3 space-y-2 ${done ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">{k.name} <span className="text-sm font-semibold text-fuchsia-700">· {k.used.length} de {k.sessions}{done ? ' · terminado' : ''}</span></div>
                  <div className="flex gap-1 mt-1" aria-label={`${k.used.length} de ${k.sessions} sesiones`}>
                    {Array.from({ length: k.sessions }, (_, i) => <span key={i} title={k.used[i] ? isoToDisplay(k.used[i].date) : 'Pendiente'} className={`h-3 w-6 rounded-full ${i < k.used.length ? 'bg-fuchsia-600' : 'bg-slate-200'}`} />)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {price ? <>Precio {formatGs(price)} · pagó {formatGs(paid)}{owes ? <b className="text-amber-700"> · debe {formatGs(owes)}</b> : <b className="text-green-700"> · pagado</b>}</> : paid ? <>Pagó {formatGs(paid)}</> : 'Sin precio cargado'}
                    {k.used.length ? ` · última sesión ${isoToDisplay(k.used[k.used.length - 1].date)}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!done ? <button onClick={() => { put({ ...k, used: [...k.used, { date: isoToday() }] }); notify(`Sesión ${k.used.length + 1} de ${k.sessions} marcada.`, 'success'); }} className="px-3 py-2 rounded-full bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-xs font-bold flex items-center gap-1" data-testid="paquete-sesion"><Check size={14} /> Hizo una sesión hoy</button> : null}
                  {k.used.length ? <button onClick={() => put({ ...k, used: k.used.slice(0, -1) })} className="px-2.5 py-2 rounded-full ring-1 ring-slate-200 text-xs font-bold text-slate-600 flex items-center gap-1" title="Deshacer la última sesión"><Undo2 size={13} /></button> : null}
                  <button onClick={() => { setPaying(paying === k.id ? null : k.id); setPay({ amount: owes ? String(owes) : '', method: 'Efectivo' }); }} className="px-3 py-2 rounded-full ring-1 ring-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1"><Wallet size={14} /> Cobrar</button>
                  <button onClick={() => { if (window.confirm(`¿Borrar el paquete de ${k.name}?`)) put({ ...k, deleted: true }); }} className="px-2.5 py-2 rounded-full ring-1 ring-red-100 text-red-500" aria-label="Borrar paquete"><Trash2 size={13} /></button>
                </div>
              </div>
              {paying === k.id ? (
                <div className="flex flex-wrap items-end gap-2 bg-slate-50 rounded-lg p-2">
                  <label className="block"><span className="block text-[11px] font-bold text-slate-600">Monto</span><input className={input + ' w-36'} value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} autoFocus /></label>
                  <label className="block"><span className="block text-[11px] font-bold text-slate-600">Forma</span><select className={input} value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></label>
                  <button onClick={() => { if (!parseGs(pay.amount)) return; put({ ...k, payments: [...(k.payments || []), { id: uid('pg'), date: isoToday(), amount: pay.amount.trim(), method: pay.method, receivedBy: '' }] }); setPaying(null); notify('Pago guardado (entra en la Caja).', 'success'); }} className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold">Guardar pago</button>
                  <button onClick={() => setPaying(null)} className="p-1.5 text-slate-400" aria-label="Cerrar"><X size={15} /></button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
