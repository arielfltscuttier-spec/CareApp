import React, { useMemo, useState } from 'react';
import { Boxes, MessageCircle, Plus, Search, Trash2 } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { ProductLot } from '../types/packages';
import { daysToExpiry } from '../types/packages';
import { ModalShell } from './HospitalShared';
import { useDoctor } from '../config/doctor';
import { waLink } from '../services/pdfShare';
import { isoToDisplay } from '../utils/format';

const input = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-fuchsia-400 bg-white';
const norm = (s: string) => (s || '').toLowerCase().replace(/[\s.\-/]/g, '');

export const saveLots = (list: ProductLot[]) => window.dispatchEvent(new CustomEvent('careapp:lots', { detail: list }));

export function expiryBadge(expiry: string): { text: string; cls: string } {
  const d = daysToExpiry(expiry);
  if (d === null) return { text: 'sin fecha', cls: 'bg-slate-100 text-slate-600' };
  if (d < 0) return { text: 'vencido', cls: 'bg-red-100 text-red-700' };
  if (d <= 60) return { text: `vence en ${d} días`, cls: 'bg-amber-100 text-amber-800' };
  return { text: 'vigente', cls: 'bg-green-100 text-green-700' };
}

/** En qué pacientes se usó un lote (puntos de la cara, rellenos y toxina). */
export function lotUses(patients: Patient[], lot: string) {
  const q = norm(lot);
  const out: Array<{ p: Patient; date: string; product: string }> = [];
  if (!q) return out;
  for (const p of patients) for (const r of p.aesthetic || []) {
    if (r.deleted) continue;
    const products = new Set<string>();
    for (const x of r.points || []) if (norm(x.lot) === q) products.add(x.product || 'Producto');
    for (const f of r.filler || []) if (f.lot && norm(f.lot) === q) products.add(f.product || 'Relleno');
    if (r.toxinLot && norm(r.toxinLot) === q) products.add(r.toxinBrand || 'Toxina');
    if ((r.touchUps || []).some(t => t.done && t.lot && norm(t.lot) === q)) products.add('Retoque');
    if (products.size) out.push({ p, date: r.date, product: [...products].join(', ') });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Lotes de productos, sus vencimientos y en quién se usó cada uno. */
export const LotsModal: React.FC<{ patients: Patient[]; products: string[]; onClose: () => void; startSearch?: string }> = ({ patients, products, onClose, startSearch = '' }) => {
  const profile = useDoctor();
  const all = profile.lots || [];
  const lots = all.filter(l => !l.deleted).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  const [f, setF] = useState({ product: '', lot: '', expiry: '', qty: '' });
  const [q, setQ] = useState(startSearch);
  const uses = useMemo(() => lotUses(patients, q), [patients, q]);
  const add = () => {
    if (!f.product.trim() || !f.lot.trim()) return;
    saveLots([...all, { id: `lote${Date.now().toString(36)}`, product: f.product.trim(), lot: f.lot.trim(), expiry: f.expiry, qty: f.qty.trim(), editedAt: new Date().toISOString() }]);
    setF({ product: f.product, lot: '', expiry: '', qty: '' });
  };
  const put = (l: ProductLot) => saveLots(all.map(x => (x.id === l.id ? { ...l, editedAt: new Date().toISOString() } : x)));
  return (
    <ModalShell title="Lotes y vencimientos" onClose={onClose} wide>
      <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2" data-testid="lotes">
        <h4 className="font-bold text-slate-900 flex items-center gap-2"><Boxes size={17} className="text-fuchsia-600" /> Productos en el consultorio</h4>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label className="col-span-2 sm:col-span-1"><span className="block text-[11px] font-bold text-slate-600">Producto</span><input className={input} list="lot-products" value={f.product} onChange={e => setF({ ...f, product: e.target.value })} /></label>
          <label><span className="block text-[11px] font-bold text-slate-600">Lote</span><input className={input} value={f.lot} onChange={e => setF({ ...f, lot: e.target.value })} /></label>
          <label><span className="block text-[11px] font-bold text-slate-600">Vence (mes)</span><input type="month" className={input} value={f.expiry} onChange={e => setF({ ...f, expiry: e.target.value })} /></label>
          <label><span className="block text-[11px] font-bold text-slate-600">Quedan</span><input className={input} value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} placeholder="2 frascos" /></label>
          <button type="button" onClick={add} className="h-9 rounded-lg bg-fuchsia-600 text-white text-sm font-bold flex items-center justify-center gap-1" data-testid="lote-agregar"><Plus size={15} /> Agregar</button>
        </div>
        <datalist id="lot-products">{products.map(p => <option key={p} value={p} />)}</datalist>
        {lots.length ? (
          <ul className="divide-y divide-slate-100">
            {lots.map(l => {
              const b = expiryBadge(l.expiry);
              const n = lotUses(patients, l.lot).length;
              return (
                <li key={l.id} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-slate-900 min-w-[8rem]">{l.product}</span>
                  <span className="font-mono text-slate-700">Lote {l.lot}</span>
                  <span className="text-slate-500">{l.expiry ? `vence ${l.expiry.split('-').reverse().join('/')}` : ''}</span>
                  <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${b.cls}`}>{b.text}</span>
                  <input className="border border-slate-200 rounded px-2 py-0.5 text-xs w-28" value={l.qty || ''} onChange={e => put({ ...l, qty: e.target.value })} placeholder="Quedan" aria-label={`Quedan de ${l.lot}`} />
                  <button type="button" onClick={() => setQ(l.lot)} className="text-xs font-bold text-teal-700 ml-auto">Usado en {n} paciente{n === 1 ? '' : 's'}</button>
                  <button type="button" onClick={() => { if (window.confirm(`¿Quitar el lote ${l.lot}?`)) put({ ...l, deleted: true }); }} className="p-1 text-red-400" aria-label="Quitar lote"><Trash2 size={14} /></button>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-xs text-slate-500">Cargue cada caja o frasco con su lote y vencimiento. Al marcar puntos en la cara, el lote se elige de esta lista y avisa si está vencido.</p>}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
        <h4 className="font-bold text-slate-900 flex items-center gap-2"><Search size={16} className="text-teal-700" /> ¿En quién usé este lote?</h4>
        <input className={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Escriba el número de lote (por ejemplo, si el laboratorio avisa un problema)" data-testid="lote-buscar" />
        {q.trim() ? (uses.length ? (
          <ul className="divide-y divide-slate-100" data-testid="lote-usos">
            {uses.map((u, i) => (
              <li key={i} className="py-1.5 flex flex-wrap items-center gap-2 text-sm">
                <b>{u.p.fullName}</b><span className="text-slate-500">{isoToDisplay(u.date)} · {u.product}</span>
                {u.p.phone ? <a href={waLink(u.p.phone, `Hola ${u.p.fullName.split(/\s+/)[0]}, le escribimos de parte de ${profile.name} por el tratamiento del ${isoToDisplay(u.date)}.`)} target="_blank" rel="noreferrer" className="ml-auto text-xs font-bold text-green-700 flex items-center gap-1"><MessageCircle size={14} /> Escribirle</a> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-slate-500">Ningún paciente tiene cargado ese lote.</p>) : null}
      </div>
    </ModalShell>
  );
};
