import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { adminList, adminSet, cachedLicense, effective } from '../services/license';
import type { AdminAccount, LicenseStatus } from '../services/license';
import { savedEmail } from '../services/googleAuth';

const inputCls = 'border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white';
const dmy = (iso?: string) => { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return isNaN(+d) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const plusMonths = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

export function planText(raw: LicenseStatus | null): string {
  const s = effective(raw);
  if (!s || s.mode !== 'managed') return '';
  if (s.plan === 'lifetime') return 'Licencia de por vida';
  if (s.plan === 'blocked') return 'Cuenta suspendida';
  if (s.plan === 'paid') return s.active ? `Suscripción al día hasta el ${dmy(s.until)}` : `Suscripción vencida el ${dmy(s.until)}`;
  return s.active ? `Prueba gratis hasta el ${dmy(s.trialEnds)} · ${s.patients || 0} de ${s.patientLimit} pacientes` : `Prueba gratis terminada · ${s.patients || 0} pacientes`;
}

/** "Mi cuenta" para todos, y la lista de cuentas para el administrador. */
export const AccountsSection: React.FC = () => {
  const mine = cachedLicense(savedEmail());
  if (!mine || mine.mode !== 'managed') return null;
  return (
    <div className="border border-slate-200 rounded-xl p-3 space-y-2">
      <div className="font-bold text-xs text-slate-800">Mi cuenta</div>
      <p className="text-sm text-slate-700">{planText(mine)}</p>
      {mine.admin && <AdminList />}
    </div>
  );
};

const AdminList: React.FC = () => {
  const [rows, setRows] = useState<AdminAccount[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [email, setEmail] = useState('');
  const [until, setUntil] = useState(plusMonths(1));
  const load = () => { setErr(''); adminList().then(setRows).catch(e => setErr(e.message)); };
  useEffect(load, []);
  const act = async (mail: string, plan: 'paid' | 'lifetime' | 'trial' | 'blocked', u?: string) => {
    setBusy(mail + plan); setErr('');
    try { await adminSet(mail, plan, u); load(); } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  return (
    <div className="border-t border-slate-200 pt-2 space-y-2">
      <div className="flex items-center justify-between">
        <div className="font-bold text-xs text-slate-800">Cuentas de médicos (solo administrador)</div>
        <button type="button" onClick={load} className="text-xs text-teal-700 font-bold flex items-center gap-1"><RefreshCw size={12} /> Actualizar</button>
      </div>
      <p className="text-[11px] text-slate-500">Cuando un médico le paga, ponga hasta qué fecha y pulse "Pagó". Las cuentas nuevas aparecen solas cuando entran por primera vez.</p>
      <div className="flex flex-wrap gap-2 items-center">
        <input className={inputCls + ' flex-1 min-w-[180px]'} placeholder="Gmail del médico" value={email} onChange={e => setEmail(e.target.value)} />
        <label className="text-xs text-slate-600 flex items-center gap-1">hasta <input type="date" className={inputCls} value={until} onChange={e => setUntil(e.target.value)} /></label>
        <button type="button" disabled={!email || !!busy} onClick={() => act(email.trim(), 'paid', until)} className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold disabled:opacity-40">Pagó</button>
        <button type="button" disabled={!email || !!busy} onClick={() => act(email.trim(), 'lifetime')} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold disabled:opacity-40">De por vida</button>
      </div>
      {err && <p className="text-xs text-red-700">{err}</p>}
      {!rows ? <p className="text-xs text-slate-500">{err ? '' : 'Cargando…'}</p> : rows.length === 0 ? <p className="text-xs text-slate-500">Todavía no entró ningún médico.</p> : (
        <div className="max-h-64 overflow-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
          {rows.map(r => (
            <div key={r.email} className="p-2 text-xs flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[180px]">
                <div className="font-semibold text-slate-800">{r.email}</div>
                <div className={effective(r)?.active ? 'text-slate-600' : 'text-red-700'}>{planText(r)} · desde {dmy(r.start)}</div>
              </div>
              <button type="button" disabled={!!busy} onClick={() => act(r.email || '', 'paid', until)} className="px-2 py-1 rounded border border-teal-300 text-teal-800 font-bold">Pagó hasta {dmy(until)}</button>
              <button type="button" disabled={!!busy} onClick={() => act(r.email || '', 'trial')} className="px-2 py-1 rounded border border-slate-300">Prueba de nuevo</button>
              {r.plan !== 'lifetime' && <button type="button" disabled={!!busy} onClick={() => act(r.email || '', 'lifetime')} className="px-2 py-1 rounded border border-slate-300">De por vida</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
