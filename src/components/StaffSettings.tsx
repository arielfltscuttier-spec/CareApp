import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import type { DoctorProfile, StaffMember } from '../config/doctor';
import { logAccess, readLog } from '../services/accessLog';
import { getAccessToken, savedEmail } from '../services/googleAuth';
import { buildShared, createSharedFile, shareWith, unshare } from '../services/sharedOffice';
import { shareStatus } from '../services/doctorShare';
import type { ShareStatus } from '../services/doctorShare';
import type { LogEntry } from '../services/accessLog';
import { appLocale } from '../i18n';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-sm';

/** Configuración > Equipo de trabajo: secretarias (con su Gmail) y registro de accesos. */
export const StaffSettings: React.FC<{ profile: DoctorProfile; onSave: (p: DoctorProfile) => void; notify: Notify }> = ({ profile, onSave, notify }) => {
  const staff = profile.staff || [];
  const [nu, setNu] = useState({ name: '', email: '' });
  const [busy, setBusy] = useState('');
  const [showLog, setShowLog] = useState(false);
  const [st, setSt] = useState<ShareStatus>(shareStatus());
  useEffect(() => {
    const h = (e: Event) => setSt((e as CustomEvent).detail);
    window.addEventListener('careapp:share-status', h);
    return () => window.removeEventListener('careapp:share-status', h);
  }, []);

  const ensureFile = async (token: string) => {
    if (profile.sharedFileId) return profile.sharedFileId;
    return createSharedFile(token, profile.name, buildShared([], [], profile, savedEmail(), [], ''));
  };

  const add = async () => {
    const email = nu.email.trim().toLowerCase();
    if (!nu.name.trim()) return notify('Escriba el nombre de la secretaria.', 'error');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return notify('Escriba el correo de Gmail de la secretaria.', 'error');
    if (staff.some(x => x.email === email && x.active)) return notify('Esa cuenta ya tiene acceso.', 'info');
    setBusy('add');
    try {
      const token = await getAccessToken(true);
      const fileId = await ensureFile(token);
      const permissionId = await shareWith(token, fileId, email, profile.name);
      const old = staff.find(x => x.email === email);
      const m: StaffMember = old
        ? { ...old, name: nu.name.trim(), active: true, permissionId }
        : { id: `sec-${Date.now().toString(36)}`, name: nu.name.trim(), email, role: 'secretaria', active: true, permissionId, createdAt: new Date().toISOString() };
      onSave({ ...profile, sharedFileId: fileId, staff: old ? staff.map(x => (x.id === old.id ? m : x)) : [...staff, m] });
      setNu({ name: '', email: '' });
      logAccess('Dio acceso a secretaria', { detail: `${m.name} (${email})` });
      window.dispatchEvent(new CustomEvent('careapp:share-now'));
      notify(`Listo. ${m.name} recibe un correo de Google con el archivo del consultorio.`, 'success');
    } catch (e) {
      notify('No se pudo compartir: ' + ((e as Error)?.message || e), 'error');
    } finally { setBusy(''); }
  };

  const revoke = async (m: StaffMember) => {
    if (!window.confirm(`¿Quitar el acceso de ${m.name}? Deja de ver la agenda y los cobros enseguida.`)) return;
    setBusy(m.id);
    try {
      const token = await getAccessToken(true);
      if (profile.sharedFileId && m.permissionId) await unshare(token, profile.sharedFileId, m.permissionId);
      onSave({ ...profile, staff: staff.map(x => (x.id === m.id ? { ...x, active: false, permissionId: undefined } : x)) });
      logAccess('Quitó acceso a secretaria', { detail: `${m.name} (${m.email})` });
      notify(`${m.name} ya no tiene acceso.`, 'success');
    } catch (e) {
      notify('No se pudo quitar el acceso: ' + ((e as Error)?.message || e), 'error');
    } finally { setBusy(''); }
  };

  return (
    <section className="space-y-3" id="ajustes-equipo">
      <h3 className="font-bold text-sm text-slate-900 border-b pb-1 flex items-center gap-2"><Users size={16} className="text-teal-700" /> Secretaria y registro de accesos</h3>
      <p className="text-xs text-slate-600">
        La secretaria usa Vitafolio en su propia PC o celular, con su cuenta de Google. Ve y carga <b>la agenda, los datos personales de los pacientes y los cobros</b>.
        <b> No ve la historia clínica</b>, ni internaciones, ni documentos. Todo lo que hace queda en el registro de accesos.
      </p>
      <p className="text-[11px] text-slate-500">
        Mientras la app de Google esté "en prueba", agregue también su Gmail en Google Cloud &gt; Google Auth Platform &gt; Público &gt; Usuarios de prueba.
      </p>

      {staff.length ? (
        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
          {staff.map(m => (
            <div key={m.id} className="p-3 flex flex-wrap items-center gap-2 text-sm">
              <div className="min-w-0">
                <div className={`font-semibold ${m.active ? 'text-slate-900' : 'text-slate-400'}`}>{m.name} {m.active ? null : <span className="text-[11px] font-normal">(sin acceso)</span>}</div>
                <div className="text-xs text-slate-500">{m.email}</div>
              </div>
              <div className="ml-auto">
                {m.active
                  ? <button type="button" disabled={!!busy} onClick={() => revoke(m)} className="text-xs font-bold text-red-600 hover:text-red-800 disabled:opacity-50">{busy === m.id ? 'Quitando…' : 'Quitar acceso'}</button>
                  : <button type="button" disabled={!!busy} onClick={() => setNu({ name: m.name, email: m.email })} className="text-xs font-bold text-teal-700">Volver a dar acceso</button>}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {staff.some(m => m.active) ? (
        <p className="text-[11px] text-slate-500">
          {st.state === 'ok' ? `Archivo del consultorio al día (${new Date(st.at).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })}).` : st.state === 'error' ? `Problema con el archivo del consultorio: ${st.message}` : 'El archivo del consultorio se actualiza solo cada minuto.'}
        </p>
      ) : null}

      <div className="bg-white border border-dashed border-slate-300 rounded-xl p-3 space-y-2">
        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5"><UserPlus size={14} /> Dar acceso a una secretaria</div>
        <div className="grid sm:grid-cols-2 gap-2">
          <input placeholder="Nombre" value={nu.name} onChange={e => setNu({ ...nu, name: e.target.value })} className={inputCls} aria-label="Nombre de la secretaria" />
          <input type="email" placeholder="Correo de Gmail" value={nu.email} onChange={e => setNu({ ...nu, email: e.target.value })} className={inputCls} aria-label="Gmail de la secretaria" />
        </div>
        <button type="button" disabled={!!busy} onClick={add} className="bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold px-4 py-2 rounded-lg">{busy === 'add' ? 'Compartiendo…' : 'Dar acceso'}</button>
      </div>

      <button type="button" onClick={() => setShowLog(true)} className="border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5"><ShieldCheck size={15} /> Ver registro de accesos</button>
      {showLog ? <AccessLogModal onClose={() => setShowLog(false)} /> : null}
    </section>
  );
};

const fmt = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const AccessLogModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [rows, setRows] = useState<LogEntry[] | null>(null);
  const [q, setQ] = useState('');
  const [who, setWho] = useState('todos');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => { readLog().then(setRows).catch(() => setRows([])); }, []);
  const users = useMemo(() => [...new Set((rows || []).map(r => r.user))], [rows]);
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = (rows || []).filter(r =>
    (who === 'todos' || r.user === who) &&
    (!from || r.at.slice(0, 10) >= from) && (!to || r.at.slice(0, 10) <= to) &&
    (!q || norm(`${r.patient || ''} ${r.patientId || ''} ${r.action} ${r.detail || ''}`).includes(norm(q))));

  const excel = () => {
    const data = list.map(r => ({ 'Fecha y hora': fmt(r.at), Usuario: r.user, Rol: r.role === 'medico' ? 'Médico' : 'Secretaria', Equipo: r.device, Acción: r.action, Paciente: r.patient || '', 'C.I.': r.patientId || '', Detalle: r.detail || '' }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.length ? data : [{ aviso: 'Sin movimientos con ese filtro' }]), 'Accesos');
    XLSX.writeFile(wb, `Registro_accesos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-3" data-testid="registro-accesos">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-start gap-3">
          <div className="flex-1">
            <h3 className="font-bold text-slate-900 flex items-center gap-2"><ShieldCheck size={18} className="text-teal-700" /> Registro de accesos</h3>
            <p className="text-xs text-slate-500">Quién abrió, cargó, imprimió o exportó datos de pacientes, desde qué equipo y cuándo. No se puede borrar.</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-800 p-1" aria-label="Cerrar registro"><X size={20} /></button>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar paciente, C.I. o acción" aria-label="Buscar en el registro" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-[180px] bg-white" />
          <select value={who} onChange={e => setWho(e.target.value)} aria-label="Usuario" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white">
            <option value="todos">Todos</option>
            {users.map(u => <option key={u}>{u}</option>)}
          </select>
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} aria-label="Desde" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white" />
          <input type="date" value={to} onChange={e => setTo(e.target.value)} aria-label="Hasta" className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white" />
          <button onClick={excel} className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"><Download size={14} /> Excel</button>
        </div>
        <div className="flex-1 overflow-auto">
          {rows === null ? <p className="p-6 text-sm text-slate-500">Cargando…</p> : list.length === 0 ? <p className="p-6 text-sm text-slate-500">Sin movimientos.</p> : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr>{['Fecha y hora', 'Usuario', 'Acción', 'Paciente', 'Equipo'].map(h => <th key={h} className="text-left font-semibold px-3 py-2">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.slice(0, 1000).map(r => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{fmt(r.at)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.user}{r.role === 'secretaria' ? <span className="ml-1 text-[10px] bg-indigo-50 text-indigo-700 rounded px-1">sec.</span> : null}</td>
                    <td className="px-3 py-2">{r.action}{r.detail ? <span className="text-slate-500"> · {r.detail}</span> : null}</td>
                    <td className="px-3 py-2">{r.patient || ''}{r.patientId ? <span className="text-slate-400"> ({r.patientId})</span> : null}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">{r.device}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {list.length > 1000 ? <p className="px-4 py-2 text-[11px] text-slate-500 border-t">Se muestran los 1000 más recientes. El Excel tiene todos.</p> : null}
      </div>
    </div>
  );
};
