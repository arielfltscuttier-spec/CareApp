import React, { useEffect, useState } from 'react';
import { LogoMark } from './Logo';
import { AcceptBox } from './Legal';
import { acceptNow } from '../data/legal';
import { appLocale, getLang, setLocale, type Lang } from '../i18n';
import { Fingerprint, Settings2, Plus, Building2, Stethoscope, Trash2, X, Save, LogOut, Loader2, ShieldCheck } from 'lucide-react';
import type { DoctorProfile, Letterhead } from '../config/doctor';
import { fileToResizedDataUrl } from '../utils/format';
import { cameBackToUnlock, fetchEmail, getAccessToken, hasValidToken, preloadGoogle, savedEmail, takeRedirectResult, unlockWithGoogle } from '../services/googleAuth';
import { PracticeEditor } from './PracticeEditor';
import { placeSettings } from '../config/practice';
import { biometricAvailable, enableLock, lockEnabled, lockOwner, markUnlocked, unlockWithBiometrics } from '../services/appLock';

/* ------------------------------------------------------------------ */
/* Piezas comunes                                                      */
/* ------------------------------------------------------------------ */

export const Brand: React.FC<{ big?: boolean }> = ({ big }) => (
  <div className={`flex items-center gap-3 ${big ? 'flex-col text-center' : ''}`}>
    <LogoMark size={big ? 72 : 36} />
    <div>
      <div className={`font-display font-extrabold text-slate-900 ${big ? 'text-3xl' : 'text-[15px]'}`}>Vitafolio</div>
      {big ? <p className="text-sm text-slate-500 mt-1">Historia clínica y estadísticas para tu consultorio</p> : null}
    </div>
  </div>
);

export const Screen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center px-4 py-10">
    <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-sm p-7 flex flex-col gap-6">{children}</div>
  </div>
);

export const GoogleG: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

const friendlyError = (e: any): string => {
  const m = String(e?.message || e || '');
  if (/NotAllowed|cancel|abort|timed out/i.test(m) || e?.name === 'NotAllowedError') return 'Se canceló o no se reconoció. Prueba de nuevo.';
  if (!navigator.onLine) return 'No hay internet. La primera entrada necesita conexión.';
  return m || 'No se pudo completar. Prueba de nuevo.';
};

/* ------------------------------------------------------------------ */
/* 1. Entrada con Google (primera vez en el equipo)                    */
/* ------------------------------------------------------------------ */

export const LoginScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'login' | 'bio'>('login');
  const [email, setEmail] = useState('');
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    preloadGoogle();
    // Volvió de Google por redirección (iPhone, app instalada): seguir solo.
    const back = takeRedirectResult();
    if (back === '1' && hasValidToken()) void login();
    else if (back.startsWith('error:')) setError(back.includes('access_denied') ? 'No se dio permiso en Google. Vuelva a intentarlo y acepte los permisos.' : `Google respondió: ${back.slice(6)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async () => {
    setBusy(true);
    setError('');
    try {
      const token = await getAccessToken(true);
      const mail = await fetchEmail(token);
      setEmail(mail);
      markUnlocked();
      if (await biometricAvailable()) setStep('bio');
      else onDone();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const activate = async () => {
    setBusy(true);
    setError('');
    try {
      await enableLock(email);
      onDone();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'bio') {
    return (
      <Screen>
        <div className="flex flex-col items-center text-center gap-3">
          <div className="h-16 w-16 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center"><Fingerprint size={36} /></div>
          <h1 className="text-2xl font-extrabold text-slate-900">¿Entrar con tu huella la próxima vez?</h1>
          <p className="text-sm text-slate-600">En este equipo vas a poder abrir Vitafolio con la huella, la cara o el PIN, sin volver a poner tu correo.</p>
        </div>
        {error ? <p className="text-sm text-red-600 text-center">{error}</p> : null}
        <div className="flex flex-col gap-2">
          <button onClick={activate} disabled={busy} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-60">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Fingerprint size={18} />} Activar huella
          </button>
          <button onClick={onDone} className="text-slate-600 hover:text-slate-900 font-semibold text-sm py-2">Ahora no</button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <Brand big />
      <div className="flex flex-col gap-3">
        <AcceptBox checked={accepted} onChange={setAccepted} />
        <button onClick={() => { acceptNow(getLang()); void login(); }} disabled={busy || !accepted} className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold rounded-xl py-3 flex items-center justify-center gap-2.5 disabled:opacity-60">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <GoogleG />} Entrar con Google
        </button>
        {error ? <p className="text-sm text-red-600 text-center">{error}</p> : null}
        <p className="text-xs text-slate-500 text-center leading-relaxed">
          Tus pacientes se guardan en tu propio Google Drive, en una carpeta privada de la app. Vitafolio no ve el resto de tus archivos.
        </p>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('careapp:secretary-setup'))} className="text-sm font-semibold text-indigo-700 hover:underline mt-1">
          Soy secretaria de un médico
        </button>
        <LangSwitch />
      </div>
    </Screen>
  );
};

/** Elegir idioma antes de entrar (después se cambia en Configuración). */
const LangSwitch: React.FC = () => {
  const [lang, setLang] = useState<Lang>(getLang());
  // Antes de entrar: portugués = reales y español = guaraníes (después se cambia en Configuración).
  const pick = (l: Lang) => { setLang(l); void setLocale({ lang: l, currency: l === 'pt' ? 'BRL' : 'PYG' }); };
  return (
    <div className="flex justify-center gap-1 text-xs mt-1" translate="no" role="group" aria-label="Idioma / Idioma">
      {(['es', 'pt'] as Lang[]).map(l => (
        <button key={l} type="button" onClick={() => pick(l)} aria-pressed={lang === l}
          className={`px-3 py-1.5 rounded-full border font-semibold ${lang === l ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
          {l === 'es' ? 'Español' : 'Português'}
        </button>
      ))}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 1b. Desbloqueo con huella (entradas siguientes)                     */
/* ------------------------------------------------------------------ */

export const UnlockScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = lockOwner() || savedEmail();

  // iPhone / app instalada: se volvió de Google para desbloquear.
  useEffect(() => { if (cameBackToUnlock()) void withGoogle(); else preloadGoogle(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const unlock = async () => {
    setBusy(true);
    setError('');
    try {
      await unlockWithBiometrics();
      onDone();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const withGoogle = async () => {
    setBusy(true);
    setError('');
    try {
      await unlockWithGoogle(email);
      markUnlocked();
      onDone();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Brand big />
      <div className="flex flex-col items-center gap-4">
        <p className="text-sm text-slate-600">Hola de nuevo{email ? <>, <b className="text-slate-800">{email}</b></> : null}</p>
        <button onClick={unlock} disabled={busy} aria-label="Entrar con huella" className="h-24 w-24 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-700 flex items-center justify-center transition disabled:opacity-60">
          {busy ? <Loader2 size={40} className="animate-spin" /> : <Fingerprint size={52} />}
        </button>
        <button onClick={unlock} disabled={busy} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-xl py-3 w-full disabled:opacity-60">Entrar con huella</button>
        {error ? <p className="text-sm text-red-600 text-center">{error}</p> : null}
        <button onClick={withGoogle} disabled={busy} className="text-slate-600 hover:text-slate-900 font-semibold text-sm flex items-center gap-2">
          <GoogleG /> Entrar con la cuenta de Google
        </button>
      </div>
    </Screen>
  );
};

/* ------------------------------------------------------------------ */
/* 2. ¿Dónde trabajas hoy?                                             */
/* ------------------------------------------------------------------ */

export const PERSONAL_ID = 'personal';

const ImagePick: React.FC<{ label: string; value?: string; onChange: (v: string) => void; hint?: string; max?: number; onError: (m: string) => void }> = ({ label, value, onChange, hint, max = 800, onError }) => (
  <div className="flex flex-col gap-1.5 min-w-0">
    <div className="text-xs font-semibold text-slate-700">{label}</div>
    <div className="h-20 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex items-center justify-center overflow-hidden">
      {value ? <img src={value} alt={label} className="max-h-20 max-w-full object-contain" /> : <span className="text-[11px] text-slate-400">Sin imagen</span>}
    </div>
    <div className="flex gap-1.5">
      <label className="flex-1 cursor-pointer bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold px-3 py-1.5 rounded-lg text-center">
        {value ? 'Cambiar' : 'Subir foto'}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async e => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              onChange(await fileToResizedDataUrl(f, max));
            } catch (err: any) {
              onError(err?.message || 'No se pudo cargar la imagen.');
            }
          }}
        />
      </label>
      {value ? (
        <button onClick={() => onChange('')} className="px-2.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50" aria-label={`Quitar ${label}`}>
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
    {hint ? <p className="text-[11px] text-slate-500 leading-snug">{hint}</p> : null}
  </div>
);

const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white';
const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
    {label}
    {children}
  </label>
);

export const PlaceEditor: React.FC<{
  profile: DoctorProfile;
  placeId: string;
  initialTab?: 'membrete' | 'atencion';
  onSave: (p: DoctorProfile) => void;
  onClose: () => void;
  notify: (m: string, t?: 'info' | 'success' | 'error') => void;
}> = ({ profile, placeId, initialTab = 'membrete', onSave, onClose, notify }) => {
  const [form, setForm] = useState<DoctorProfile>(profile);
  const [tab, setTab] = useState<'membrete' | 'atencion'>(initialTab);
  const practice = placeSettings(form, placeId, false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isPersonal = placeId === PERSONAL_ID;
  const lh = form.letterheads.find(l => l.id === placeId);
  const set = (patch: Partial<DoctorProfile>) => setForm(f => ({ ...f, ...patch }));
  const setLh = (patch: Partial<Letterhead>) => setForm(f => ({ ...f, letterheads: f.letterheads.map(l => (l.id === placeId ? { ...l, ...patch } : l)) }));
  const err = (m: string) => notify(m, 'error');

  const save = () => {
    onSave(form);
    notify('Lugar guardado.', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-auto rounded-t-3xl sm:rounded-3xl shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{isPersonal ? 'Consultorio particular' : lh?.name || 'Lugar de trabajo'}</h2>
          <button onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-sm font-semibold">
            {([['membrete', 'Membrete y firma'], ['atencion', 'Atención y precios']] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`py-1.5 rounded-lg ${tab === k ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="p-5 flex flex-col gap-5">
          {tab === 'atencion' ? (
            <PracticeEditor value={practice} onChange={v => setForm(f => ({ ...f, places: { ...(f.places || {}), [placeId]: v } }))} />
          ) : null}
          {tab !== 'membrete' ? null : isPersonal ? (
            <>
              <p className="text-sm text-slate-600">Tu membrete personal: sale en recetas e informes cuando trabajas en tu consultorio.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Nombre completo (con título)"><input className={inputCls} value={form.name} onChange={e => set({ name: e.target.value })} /></Field>
                <Field label="Especialidad"><input className={inputCls} value={form.specialty} onChange={e => set({ specialty: e.target.value })} /></Field>
                <Field label="Registro profesional N°"><input className={inputCls} value={form.license} onChange={e => set({ license: e.target.value })} /></Field>
                <Field label="Teléfono"><input className={inputCls} value={form.phone} onChange={e => set({ phone: e.target.value })} /></Field>
                <Field label="Dirección"><input className={inputCls} value={form.address} onChange={e => set({ address: e.target.value })} /></Field>
                <Field label="Ciudad"><input className={inputCls} value={form.city} onChange={e => set({ city: e.target.value })} /></Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <ImagePick label="Logo del consultorio" value={form.logo} onChange={v => set({ logo: v })} max={500} onError={err} />
                <ImagePick label="Tu firma" value={form.signature} onChange={v => set({ signature: v })} max={700} onError={err} hint="Foto de tu firma sobre papel blanco. Se usa en todos los lugares que no tengan una firma propia." />
              </div>
            </>
          ) : lh ? (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Nombre del lugar"><input className={inputCls} value={lh.name} onChange={e => setLh({ name: e.target.value })} placeholder="Hospital, sanatorio, clínica…" /></Field>
                <Field label="Título del membrete"><input className={inputCls} value={lh.title} onChange={e => setLh({ title: e.target.value })} placeholder="Ej.: SANATORIO CLINIC CENTER" /></Field>
              </div>
              <Field label="Líneas debajo del título (dirección, teléfono, servicio)">
                <textarea rows={2} className={inputCls} value={lh.lines} onChange={e => setLh({ lines: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <ImagePick label="Logo izquierdo" value={lh.logo} onChange={v => setLh({ logo: v })} max={1000} onError={err} />
                <ImagePick label="Logo derecho" value={lh.logoRight} onChange={v => setLh({ logoRight: v })} max={1000} onError={err} />
              </div>
              <ImagePick
                label="Firma para este lugar (opcional)"
                value={lh.signature}
                onChange={v => setLh({ signature: v })}
                max={700}
                onError={err}
                hint="Déjala vacía para usar tu firma personal."
              />
            </>
          ) : null}

          {tab === 'membrete' ? <div className="border-t border-slate-200 pt-4 grid sm:grid-cols-[1fr_1.2fr] gap-4 items-start">
            <ImagePick label="Tu sello personal" value={form.stamp} onChange={v => set({ stamp: v })} max={600} onError={err} />
            <p className="text-xs text-slate-500 leading-relaxed sm:pt-6">
              El sello es siempre el tuyo: una foto de tu sello físico. Se carga una sola vez y sale al lado de la firma en todos los lugares.
            </p>
          </div> : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!isPersonal ? (
              confirmDelete ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600">¿Quitar este lugar?</span>
                  <button onClick={() => { onSave({ ...form, letterheads: form.letterheads.filter(l => l.id !== placeId) }); onClose(); }} className="text-white bg-red-600 rounded-lg px-3 py-1.5 font-semibold">Quitar</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-slate-600 font-semibold px-2">No</button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="text-xs font-semibold text-red-600">Quitar este lugar</button>
              )
            ) : <span />}
            <button onClick={save} className="bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm px-5 py-2.5 rounded-xl flex items-center gap-2">
              <Save size={16} /> Guardar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const WorkplaceScreen: React.FC<{
  profile: DoctorProfile;
  current: string | null;
  onChoose: (id: string) => void;
  onSaveProfile: (p: DoctorProfile) => void;
  onSignOut: () => void;
  notify: (m: string, t?: 'info' | 'success' | 'error') => void;
}> = ({ profile, current, onChoose, onSaveProfile, onSignOut, notify }) => {
  const [editing, setEditing] = useState<string | null>(null);
  const [canBio, setCanBio] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioOn, setBioOn] = useState(lockEnabled());
  const email = savedEmail();

  useEffect(() => {
    biometricAvailable().then(setCanBio);
  }, []);

  const places: Array<{ id: string; name: string; sub: string; logo?: string; logoRight?: string }> = [
    { id: PERSONAL_ID, name: 'Consultorio particular', sub: profile.address || profile.city || 'Tu membrete personal', logo: profile.logo },
    ...profile.letterheads.map(l => ({ id: l.id, name: l.name, sub: (l.lines || '').split('\n')[0] || l.title || 'Membrete del lugar', logo: l.logo, logoRight: l.logoRight })),
  ];

  const addPlace = () => {
    const id = 'lh' + Date.now();
    onSaveProfile({ ...profile, letterheads: [...profile.letterheads, { id, name: 'Nuevo lugar', title: '', lines: '', logo: '', logoRight: '' }] });
    setEditing(id);
  };

  const activateBio = async () => {
    setBioBusy(true);
    try {
      await enableLock(email);
      setBioOn(true);
      notify('Listo: la próxima vez entras con la huella.', 'success');
    } catch (e) {
      notify(friendlyError(e), 'error');
    } finally {
      setBioBusy(false);
    }
  };

  const today = new Date().toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <Brand />
        <button onClick={onSignOut} className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1.5">
          <LogOut size={14} /> Cerrar sesión
        </button>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900">¿Dónde trabajas hoy?</h1>
          <p className="text-sm text-slate-500 mt-1 first-letter:uppercase">{today}. Lo que imprimas va a salir con el membrete de ese lugar.</p>
        </div>

        {canBio && !bioOn && email ? (
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-sm text-teal-900">
              <ShieldCheck size={22} className="text-teal-700 shrink-0" />
              <span>Activa la entrada con huella en este equipo para no poner tu correo cada vez.</span>
            </div>
            <button onClick={activateBio} disabled={bioBusy} className="bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl px-4 py-2 flex items-center gap-2 disabled:opacity-60">
              {bioBusy ? <Loader2 size={16} className="animate-spin" /> : <Fingerprint size={16} />} Activar huella
            </button>
          </div>
        ) : null}

        <div className="grid sm:grid-cols-2 gap-3">
          {places.map(p => (
            <div key={p.id} className={`bg-white border rounded-2xl flex items-stretch overflow-hidden transition ${current === p.id ? 'border-teal-600 ring-2 ring-teal-600/20' : 'border-slate-200 hover:border-teal-600'}`}>
              <button onClick={() => onChoose(p.id)} className="flex-1 min-w-0 text-left p-4 flex items-center gap-3">
                <div className="h-12 w-12 shrink-0 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center overflow-hidden">
                  {p.logo || p.logoRight ? (
                    <img src={p.logoRight || p.logo} alt="" className="max-h-12 max-w-12 object-contain" />
                  ) : p.id === PERSONAL_ID ? (
                    <Stethoscope size={24} />
                  ) : (
                    <Building2 size={24} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-slate-900 leading-tight">{p.name}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{p.sub}</div>
                </div>
              </button>
              <button onClick={() => setEditing(p.id)} className="px-3 border-l border-slate-100 text-slate-500 hover:text-teal-700 hover:bg-teal-50" aria-label={`Configurar ${p.name}`} title="Configurar membrete y firma">
                <Settings2 size={20} />
              </button>
            </div>
          ))}
          <button onClick={addPlace} className="border-2 border-dashed border-slate-300 hover:border-teal-600 hover:text-teal-700 text-slate-500 rounded-2xl p-4 flex items-center justify-center gap-2 font-semibold text-sm">
            <Plus size={18} /> Agregar lugar
          </button>
        </div>

        {!profile.stamp ? (
          <p className="text-xs text-slate-500">Todavía no cargaste tu sello personal. Toca el engranaje de cualquier lugar para subir la foto del sello.</p>
        ) : null}
      </main>

      {editing ? <PlaceEditor profile={profile} placeId={editing} onSave={onSaveProfile} onClose={() => setEditing(null)} notify={notify} /> : null}
    </div>
  );
};
