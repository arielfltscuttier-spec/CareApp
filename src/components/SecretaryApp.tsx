import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogoMark } from './Logo';
import { AlertTriangle, CalendarDays, CheckCircle, Cloud, CloudOff, Loader2, LogOut, Pencil, Phone, Plus, Receipt, RefreshCw, Search, Users, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import { DoctorContext, mergeDoctor } from '../config/doctor';
import { AgendaModule, waNumber } from './AgendaModule';
import { BillingModule } from './BillingModule';
import { Brand, GoogleG, Screen } from './EntryScreens';
import { GOOGLE_APP_ID, GOOGLE_PICKER_KEY, fetchEmail, getAccessToken, signOut } from '../services/googleAuth';
import { asPatients, mergeForSecretary, modifiedTime, readShared, sharedPatient, writeShared } from '../services/sharedOffice';
import type { SharedOffice, SharedPatient } from '../services/sharedOffice';
import { getMeta, setMeta } from '../services/localStore';
import { logAccess, readLog, setActor } from '../services/accessLog';
import { calculateAgeFromBirthDate } from '../types/clinical';
import { isoToDisplay } from '../utils/format';
import { appLocale } from '../i18n';
import { Baby, Check, IdCard } from 'lucide-react';
import { NEWBORN_MONTHS, isProvisionalId, isProvisionalName, motherLabel, newbornDue, newbornPending, provisionalId, provisionalName, todayIso } from '../data/newborn';

const LS_LINK = 'careapp_secretaria';
export interface SecretaryLink { fileId: string; email: string; doctor: string }

export function readSecretaryLink(): SecretaryLink | null {
  try { const s = localStorage.getItem(LS_LINK); return s ? JSON.parse(s) : null; } catch { return null; }
}
const saveLink = (l: SecretaryLink | null) => { try { if (l) localStorage.setItem(LS_LINK, JSON.stringify(l)); else localStorage.removeItem(LS_LINK); } catch { /* */ } };

// ------------------------------------------------------------------
// Selector de archivos de Google
// ------------------------------------------------------------------
let pickerLoad: Promise<void> | null = null;
function loadPicker(): Promise<void> {
  if ((window as any).google?.picker) return Promise.resolve();
  if (!pickerLoad) {
    pickerLoad = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = () => (window as any).gapi.load('picker', { callback: () => resolve(), onerror: () => reject(new Error('No se pudo abrir el selector de Google.')) });
      s.onerror = () => { pickerLoad = null; reject(new Error('No se pudo cargar el selector de Google. Revise la conexión.')); };
      document.head.appendChild(s);
    });
  }
  return pickerLoad;
}

async function pickSharedFile(token: string): Promise<string | null> {
  if (!GOOGLE_PICKER_KEY) throw new Error('Falta configurar la clave del selector de Google en esta versión de CareApp (VITE_GOOGLE_PICKER_KEY). Avísele al médico.');
  await loadPicker();
  const g = (window as any).google;
  return new Promise(resolve => {
    const view = new g.picker.DocsView(g.picker.ViewId.DOCS).setMimeTypes('application/json').setQuery('CareApp - Consultorio');
    const picker = new g.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token).setDeveloperKey(GOOGLE_PICKER_KEY).setAppId(GOOGLE_APP_ID)
      .setLocale(appLocale() === 'pt-BR' ? 'pt-BR' : 'es').setTitle('Elija el archivo del consultorio que le compartió el médico')
      .setCallback((d: any) => {
        if (d.action === g.picker.Action.PICKED) resolve(d.docs?.[0]?.id || null);
        else if (d.action === g.picker.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}

// ------------------------------------------------------------------
// Pantalla de ingreso de la secretaria
// ------------------------------------------------------------------
const SecretarySetup: React.FC<{ onDone: (l: SecretaryLink) => void; onBack: () => void }> = ({ onDone, onBack }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const start = async () => {
    setBusy(true); setErr('');
    try {
      const token = await getAccessToken(true);
      const email = await fetchEmail(token);
      const id = await pickSharedFile(token);
      if (!id) { setBusy(false); return; }
      const { data } = await readShared(token, id);
      const link = { fileId: id, email, doctor: data.doctor?.name || 'Médico' };
      saveLink(link);
      await setMeta('sharedCache', data);
      onDone(link);
    } catch (e) {
      setErr((e as Error)?.message || String(e));
    } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Brand big />
      <div className="flex flex-col gap-3 text-center">
        <h2 className="font-bold text-slate-900">Entrar como secretaria</h2>
        <p className="text-sm text-slate-600">Entre con su cuenta de Google y elija el archivo <b>"CareApp - Consultorio de…"</b> que le compartió el médico (le llegó por correo). Se hace una sola vez.</p>
        <button onClick={start} disabled={busy} className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold rounded-xl py-3 flex items-center justify-center gap-2.5 disabled:opacity-60">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <GoogleG />} Entrar con Google y elegir el consultorio
        </button>
        {err ? <p className="text-sm text-red-600">{err}</p> : null}
        <p className="text-xs text-slate-500">Va a ver la agenda, los datos personales de los pacientes y los cobros. La historia clínica queda solo con el médico.</p>
        <button onClick={onBack} className="text-sm font-semibold text-slate-500 hover:underline">Volver (soy el médico)</button>
      </div>
    </Screen>
  );
};

// ------------------------------------------------------------------
// App de la secretaria
// ------------------------------------------------------------------
type Tab = 'agenda' | 'pacientes' | 'cobros';
type Sync = { state: 'ok'; at: string } | { state: 'syncing' } | { state: 'offline' } | { state: 'login' } | { state: 'error'; message: string };
type Toast = { id: number; message: string; type: string };

export const SecretaryRoot: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [link, setLink] = useState<SecretaryLink | null>(readSecretaryLink);
  if (!link) return <SecretarySetup onDone={setLink} onBack={onBack} />;
  return <SecretaryApp link={link} onExit={() => { saveLink(null); setLink(null); onBack(); }} />;
};

const SecretaryApp: React.FC<{ link: SecretaryLink; onExit: () => void }> = ({ link, onExit }) => {
  const [shared, setShared] = useState<SharedOffice | null>(null);
  const [tab, setTab] = useState<Tab>('agenda');
  const [sync, setSync] = useState<Sync>({ state: 'syncing' });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const cur = useRef<SharedOffice | null>(null);
  const dirty = useRef(false);
  const pushTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);

  const me = shared?.team?.find(m => m.email.toLowerCase() === link.email.toLowerCase());
  useEffect(() => { setActor({ id: link.email, name: me?.name || link.email, role: 'secretaria' }); }, [link.email, me?.name]);

  const show = (s: SharedOffice) => { cur.current = s; setShared(s); void setMeta('sharedCache', s); };

  /** Trae lo último del archivo y, si hay cambios de la secretaria, los escribe. */
  const exchange = useCallback(async () => {
    if (!navigator.onLine) { setSync({ state: 'offline' }); return; }
    let token: string;
    try { token = await getAccessToken(false); } catch { setSync({ state: 'login' }); return; }
    setSync({ state: 'syncing' });
    try {
      for (let i = 0; i < 3; i++) {
        const { data, modified } = await readShared(token, link.fileId);
        const local = cur.current;
        const wasDirty = dirty.current;
        if (!local || !wasDirty) { show(local ? mergeForSecretary(local, data) : data); break; }
        const mine = (await readLog()).filter(e => e.role === 'secretaria');
        const merged = mergeForSecretary({ ...local, log: [...(local.log || []), ...mine] }, data);
        if ((await modifiedTime(token, link.fileId)) !== modified) continue;
        await writeShared(token, link.fileId, merged);
        dirty.current = false;
        show(cur.current === local ? merged : mergeForSecretary(cur.current!, merged));
        break;
      }
      setSync({ state: 'ok', at: new Date().toISOString() });
    } catch (e: any) {
      if (e?.status === 404 || e?.status === 403) setSync({ state: 'error', message: 'Ya no tiene acceso al consultorio. Hable con el médico.' });
      else setSync({ state: navigator.onLine ? 'error' : 'offline', message: e?.message || String(e) } as Sync);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link.fileId]);

  useEffect(() => {
    let alive = true;
    getMeta<SharedOffice>('sharedCache').then(c => { if (alive && c && !cur.current) show(c); });
    void exchange();
    const t = setInterval(() => void exchange(), 30000);
    const on = () => void exchange();
    window.addEventListener('online', on);
    logAccess('Entró a CareApp (secretaria)');
    return () => { alive = false; clearInterval(t); window.removeEventListener('online', on); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<SharedOffice>) => {
    if (!cur.current) return;
    show({ ...cur.current, ...patch });
    dirty.current = true;
    clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void exchange(), 1500);
  };

  const profile = useMemo(() => mergeDoctor(shared?.settings || {}), [shared?.settings]);
  const patients = useMemo(() => (shared ? asPatients(shared) : []), [shared]);

  const savePatientsFromModule = (list: Patient[]) => {
    if (!cur.current) return;
    const now = new Date().toISOString();
    const byId = new Map(list.map(p => [p.id, p]));
    update({
      patients: cur.current.patients.map(sp => {
        const p = byId.get(sp.id);
        if (!p) return sp;
        const h = sharedPatient(p).history.map(x => ({ ...x, editedAt: x.editedAt || now }));
        return { ...sp, history: h };
      }),
    });
    logAccess('Marcó cobros de seguros');
  };
  const saveAppointments = (list: Appointment[]) => { update({ appointments: list }); logAccess('Modificó la agenda'); };
  const savePatient = (p: SharedPatient, isNew: boolean) => {
    if (!cur.current) return;
    const now = new Date().toISOString();
    const item = { ...p, infoEditedAt: now, ...(isNew ? { createdAt: now } : {}) };
    update({ patients: isNew ? [...cur.current.patients, item] : cur.current.patients.map(x => (x.id === p.id ? { ...x, ...item, history: x.history } : x)) });
    logAccess(isNew ? 'Creó paciente' : 'Editó datos del paciente', { patientId: p.id, patient: p.fullName });
    notify(isNew ? 'Paciente registrado.' : 'Datos guardados.', 'success');
  };

  const exit = () => {
    if (!window.confirm('¿Salir? Para volver a entrar tendrá que elegir de nuevo el archivo del consultorio.')) return;
    signOut();
    onExit();
  };

  const badge = (() => {
    if (sync.state === 'ok') return <span className="flex items-center gap-1 text-teal-700"><Cloud size={14} /> Al día {new Date(sync.at).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })}</span>;
    if (sync.state === 'syncing') return <span className="flex items-center gap-1 text-slate-500"><Loader2 size={14} className="animate-spin" /> Actualizando…</span>;
    if (sync.state === 'offline') return <span className="flex items-center gap-1 text-amber-700"><CloudOff size={14} /> Sin internet</span>;
    if (sync.state === 'login') return <button onClick={async () => { try { await getAccessToken(true); void exchange(); } catch { /* */ } }} className="flex items-center gap-1 text-amber-700 font-bold"><RefreshCw size={14} /> Conectar con Google</button>;
    return <span className="flex items-center gap-1 text-red-600" title={sync.message}><AlertTriangle size={14} /> {sync.message.slice(0, 60)}</span>;
  })();

  return (
    <DoctorContext.Provider value={profile}>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white/95 backdrop-blur border-b border-slate-200 px-3.5 py-2.5 sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <LogoMark size={36} />
            <div>
              <span className="font-display font-extrabold text-[15px] block leading-none">Consultorio de {shared?.doctor?.name || link.doctor}</span>
              <span className="text-[11px] text-slate-500">Secretaria: {me?.name || link.email}</span>
            </div>
          </div>
          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl max-w-full overflow-x-auto">
            {([['agenda', 'Agenda', CalendarDays], ['pacientes', 'Pacientes', Users], ['cobros', 'Cobros', Receipt]] as const).map(([k, l, Icon]) => (
              <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 ${tab === k ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Icon size={14} /> {l}</button>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-xs font-medium">
            {badge}
            <button onClick={exit} className="text-slate-500 hover:text-slate-900 flex items-center gap-1" title="Salir"><LogOut size={14} /> Salir</button>
          </div>
        </header>
        <main className="flex-1">
          {!shared ? (
            <div className="p-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2"><Loader2 className="animate-spin" /> Abriendo el consultorio…</div>
          ) : tab === 'agenda' ? (
            <AgendaModule appointments={shared.appointments} patients={patients} onSave={saveAppointments}
              onSaveProfile={() => notify('Los horarios y precios los cambia el médico desde su CareApp.', 'info')}
              onOpenPatient={id => { setFocusId(id); setTab('pacientes'); }} notify={notify} />
          ) : tab === 'cobros' ? (
            <BillingModule patients={patients} onSavePatients={savePatientsFromModule} notify={notify} />
          ) : (
            <PatientDirectory patients={shared.patients} appointments={shared.appointments} focusId={focusId} onSave={savePatient} />
          )}
        </main>
        <div className="fixed top-14 right-4 z-[70] flex flex-col gap-2 pointer-events-none">
          {toasts.map(t => (
            <div key={t.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl text-white font-medium text-xs max-w-sm ${t.type === 'error' ? 'bg-red-600' : t.type === 'success' ? 'bg-teal-600' : 'bg-slate-800'}`}>
              {t.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />} {t.message}
            </div>
          ))}
        </div>
      </div>
    </DoctorContext.Provider>
  );
};

// ------------------------------------------------------------------
// Pacientes (solo datos personales)
// ------------------------------------------------------------------
const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600 bg-white';
const empty: SharedPatient = { id: '', fullName: '', gender: 'F', birthDate: '', age: '', phone: '', origin: '', history: [] };
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const PatientDirectory: React.FC<{ patients: SharedPatient[]; appointments: Appointment[]; focusId: string | null; onSave: (p: SharedPatient, isNew: boolean) => void }> = ({ patients, appointments, focusId, onSave }) => {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ p: SharedPatient; isNew: boolean } | null>(null);
  const [err, setErr] = useState('');
  const [doc, setDoc] = useState<{ kind: '' | 'rn' | 'sin'; motherName: string; motherId: string }>({ kind: '', motherName: '', motherId: '' });
  const openEdit = (p: SharedPatient, isNew: boolean) => {
    setEdit({ p, isNew });
    setDoc({ kind: p.newborn && !p.newborn.doneAt ? p.newborn.kind || 'rn' : '', motherName: p.newborn?.motherName || '', motherId: p.newborn?.motherId || '' });
  };
  useEffect(() => { const p = focusId && patients.find(x => x.id === focusId); if (p) openEdit(p, false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [focusId]);
  const today = new Date().toISOString().slice(0, 10);
  const list = patients
    .filter(p => !q || norm(`${p.fullName} ${p.id} ${p.phone} ${p.newborn?.motherName || ''} ${p.newborn?.motherId || ''}`).includes(norm(q)))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .slice(0, 200);
  const next = (id: string) => appointments.filter(a => a.patientId === id && !a.deleted && a.date >= today && a.status !== 'cancelado').sort((a, b) => a.date.localeCompare(b.date))[0];

  const save = () => {
    if (!edit) return;
    const p = { ...edit.p, id: edit.p.id.trim(), fullName: edit.p.fullName.trim() };
    if (doc.kind) {
      const rn = doc.kind === 'rn';
      if (rn && !doc.motherName.trim()) { setErr('Ingrese el nombre de la madre.'); return; }
      if (!rn && !p.fullName && !doc.motherName.trim()) { setErr('Ingrese el nombre del paciente o el de la madre o tutor.'); return; }
      if (edit.isNew && !p.id) p.id = provisionalId(doc.motherId.trim(), patients.map(x => x.id), rn ? 'RN' : 'SD');
      if (!p.fullName) p.fullName = rn ? provisionalName(doc.motherName) : `Paciente de ${doc.motherName.trim()}`;
      const done = !isProvisionalId(p.id) && (!rn || !isProvisionalName(p.fullName));
      p.newborn = { kind: rn ? undefined : 'sin', motherName: doc.motherName.trim(), motherId: doc.motherId.trim() || undefined, since: edit.p.newborn?.since || todayIso(), remindAt: edit.p.newborn?.remindAt, doneAt: done ? todayIso() : undefined };
    }
    if (!p.id || !p.fullName) { setErr('Complete la C.I. y el nombre.'); return; }
    if (edit.isNew && patients.some(x => x.id === p.id)) { setErr('Ya hay un paciente con esa C.I.'); return; }
    const age = calculateAgeFromBirthDate(p.birthDate);
    onSave({ ...p, age: age !== '' ? age : p.age }, edit.isNew);
    setEdit(null); setErr('');
  };

  return (
    <div className="max-w-4xl mx-auto w-full p-4 md:p-6 space-y-4" data-testid="pacientes-secretaria">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Pacientes</h1>
          <p className="text-sm text-slate-500">{patients.length} pacientes · solo datos personales</p>
        </div>
        <button onClick={() => { openEdit({ ...empty }, true); setErr(''); }} className="bg-indigo-700 hover:bg-indigo-800 text-white font-semibold rounded-xl px-4 py-2.5 text-sm flex items-center gap-1.5"><Plus size={16} /> Nuevo paciente</button>
      </div>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre, C.I. o teléfono" className={inputCls + ' pl-9'} aria-label="Buscar paciente" />
      </div>
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {list.length === 0 ? <p className="p-6 text-sm text-slate-500 text-center">Sin pacientes.</p> : list.map(p => {
          const n = next(p.id);
          const wa = waNumber(p.phone);
          return (
            <div key={p.id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-0 flex-1 basis-48">
                <div className="font-semibold text-sm text-slate-900 flex flex-wrap items-center gap-1.5">{p.fullName}{newbornPending(p as unknown as Patient) && (p.newborn?.kind === 'sin'
                  ? <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-900">Sin documento</span>
                  : <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${newbornDue(p as unknown as Patient) ? 'bg-amber-100 text-amber-900' : 'bg-pink-100 text-pink-800'}`}>{newbornDue(p as unknown as Patient) ? 'RN · actualizar datos' : 'RN'}</span>)}</div>
                <div className="text-xs text-slate-500">{p.newborn && newbornPending(p as unknown as Patient) && motherLabel(p.newborn) ? `${motherLabel(p.newborn)} · ` : ''}C.I. {p.id}{p.age !== '' && p.age != null ? ` · ${p.age} años` : ''}{p.phone ? ` · ${p.phone}` : ''}</div>
              </div>
              {n ? <span className="text-[11px] bg-indigo-50 text-indigo-800 rounded-full px-2 py-0.5 font-semibold">Turno {isoToDisplay(n.date)}{n.time ? ` ${n.time}` : ''}</span> : null}
              {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="p-2 text-slate-500 hover:text-green-700" title="WhatsApp" aria-label={`WhatsApp de ${p.fullName}`}><Phone size={16} /></a> : null}
              <button onClick={() => { openEdit(p, false); setErr(''); logAccess('Abrió datos del paciente', { patientId: p.id, patient: p.fullName }); }} className="p-2 text-slate-500 hover:text-indigo-700" aria-label={`Editar ${p.fullName}`}><Pencil size={16} /></button>
            </div>
          );
        })}
      </div>

      {edit ? (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">{edit.isNew ? 'Nuevo paciente' : 'Datos del paciente'}</h3>
              <button onClick={() => setEdit(null)} className="text-slate-400 hover:text-slate-800" aria-label="Cerrar"><X size={20} /></button>
            </div>
            {(edit.isNew || edit.p.newborn) && (
              <div className="flex flex-wrap gap-2" data-testid="sin-documento">
                {([['rn', 'Recién nacido (RN)', Baby, 'pink'], ['sin', 'No tiene / no porta documento', IdCard, 'amber']] as const).map(([k, label, Icon, c]) => (
                  <button key={k} type="button" disabled={!edit.isNew && edit.p.newborn?.kind !== (k === 'sin' ? 'sin' : undefined)} onClick={() => setDoc(d => ({ ...d, kind: d.kind === k ? '' : k }))}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 ${doc.kind === k ? (c === 'pink' ? 'bg-pink-50 border-pink-400 text-pink-900' : 'bg-amber-50 border-amber-400 text-amber-900') : 'bg-white border-slate-200 text-slate-700'}`}>
                    <Icon size={16} /> {label} {doc.kind === k && <Check size={14} />}
                  </button>
                ))}
              </div>
            )}
            {doc.kind && (
              <div className={`grid sm:grid-cols-2 gap-3 border rounded-xl p-3 ${doc.kind === 'rn' ? 'bg-pink-50/60 border-pink-200' : 'bg-amber-50/60 border-amber-200'}`}>
                <label className="text-xs font-semibold text-slate-700">{doc.kind === 'rn' ? 'Nombre de la madre *' : 'Nombre de la madre o tutor'}<input className={inputCls} value={doc.motherName} onChange={e => setDoc({ ...doc, motherName: e.target.value })} /></label>
                <label className="text-xs font-semibold text-slate-700">{doc.kind === 'rn' ? 'C.I. de la madre' : 'C.I. de la madre o tutor'}<input className={inputCls} inputMode="numeric" value={doc.motherId} onChange={e => setDoc({ ...doc, motherId: e.target.value })} /></label>
                <p className="sm:col-span-2 text-[11px] text-slate-600">{doc.kind === 'rn'
                  ? `Si el bebé todavía no tiene nombre o C.I., deje esos datos en blanco: se guarda como «${provisionalName(doc.motherName.trim() || '…')}». A los ${NEWBORN_MONTHS} meses CareApp le avisa para cargar el nombre y la C.I. del bebé.`
                  : 'La ficha se guarda con el nombre y, si los carga, los datos de la madre o tutor. Hasta que traiga su documento, la ficha le recuerda que falta la C.I.'}</p>
                {!edit.isNew && <p className="sm:col-span-2 text-[11px] font-semibold text-slate-700">Cuando traiga la C.I., avise al médico para que la cargue en la ficha: los turnos pasan solos a la C.I. nueva.</p>}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700">{doc.kind && edit.isNew ? 'C.I. (si ya tiene)' : 'C.I.'}<input className={inputCls} value={edit.p.id} disabled={!edit.isNew} onChange={e => setEdit({ ...edit, p: { ...edit.p, id: e.target.value } })} /></label>
              <label className="text-xs font-semibold text-slate-700">Nombre completo<input className={inputCls} value={edit.p.fullName} onChange={e => setEdit({ ...edit, p: { ...edit.p, fullName: e.target.value } })} /></label>
              <label className="text-xs font-semibold text-slate-700">Sexo
                <select className={inputCls} value={edit.p.gender} onChange={e => setEdit({ ...edit, p: { ...edit.p, gender: e.target.value as SharedPatient['gender'] } })}>
                  <option value="F">Femenino</option><option value="M">Masculino</option><option value="O">Otro</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700">Fecha de nacimiento<input type="date" className={inputCls} value={edit.p.birthDate || ''} onChange={e => setEdit({ ...edit, p: { ...edit.p, birthDate: e.target.value } })} /></label>
              <label className="text-xs font-semibold text-slate-700">Celular<input className={inputCls} inputMode="tel" value={edit.p.phone} onChange={e => setEdit({ ...edit, p: { ...edit.p, phone: e.target.value } })} /></label>
              <label className="text-xs font-semibold text-slate-700">Procedencia<input className={inputCls} value={edit.p.origin} onChange={e => setEdit({ ...edit, p: { ...edit.p, origin: e.target.value } })} /></label>
            </div>
            {err ? <p className="text-xs text-red-600 font-semibold">{err}</p> : null}
            <p className="text-[11px] text-slate-500">La historia clínica, alergias y antecedentes los ve y carga solo el médico.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEdit(null)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
              <button onClick={save} className="px-5 py-2 rounded-xl text-sm font-bold bg-indigo-700 text-white">Guardar</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

