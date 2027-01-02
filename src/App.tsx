import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogoMark } from './components/Logo';
import {
  Stethoscope, HardHat, BedDouble, ArrowRight, HeartPulse, Settings, Download,
  AlertTriangle, CheckCircle, RefreshCw, CloudOff, Loader2, Cloud, LogIn, MapPin, CalendarDays, Receipt, FlaskConical,
  Wallet, BarChart3, House, Ellipsis, X as XIcon, TrendingUp, TrendingDown, UserPlus, CalendarPlus, Search,
  Camera, Mic, FileText, UserRoundCheck, CircleHelp, Inbox,
} from 'lucide-react';
import { Baby, Pencil } from 'lucide-react';
import { newbornDue, NEWBORN_MONTHS } from './data/newborn';
import { formatGs, placeSettings } from './config/practice';
import { PhoneCapture } from './components/PhoneCapture';
import { IntakeImportModal, IntakeSendModal, IntakeTabletOverlay } from './components/IntakeModals';
import { arrivedIntake, arrivedReview, clearArrivedIntake, clearArrivedReview } from './services/intakeInbox';
import { BookingConfirmModal, ReviewImportModal } from './components/BookingModals';
import type { ReviewAnswers } from './data/booking';
import { newId } from './config/practice';
import { decodeData, emptyAnswers } from './data/intake';
import type { IntakeAnswers, IntakeRecord } from './data/intake';
import { QuickPatientPicker } from './components/QuickPatientPicker';
import { ReactivateModal, reactivateList } from './components/ReactivateModal';
import { photoTarget, setPhotoTarget } from './services/phonePhoto';
import { LoginScreen, UnlockScreen, PlaceEditor, WorkplaceScreen, PERSONAL_ID } from './components/EntryScreens';
import { lockEnabled, isUnlocked, clearSession } from './services/appLock';
import { IdleLock } from './components/IdleLock';
import { ClinicalApp } from './components/ClinicalApp';
import { OccupationalModule } from './components/OccupationalModule';
import { HospitalModule, HospitalFocus } from './components/HospitalModule';
import { SettingsModal } from './components/SettingsModal';
import { ResearchIntro, ResearchPlanModal } from './components/ResearchSetup';
import { SpecialtyIntro } from './components/SpecialtyPicker';
import { LegalGate, LegalPage } from './components/Legal';
import { LEGAL_VERSION, clearLocalAcceptance, legalFromHash, localAcceptance } from './data/legal';
import { LicenseBanner } from './components/LicenseBanner';
import { HelpModal } from './components/HelpModal';
import { InboxModule } from './components/InboxModule';
import { checkMailbox, rememberCheck } from './services/feedback';
import { blockReason, cachedLicense, countPatients, fetchLicense, setCurrentLicense } from './services/license';
import type { LicenseStatus } from './services/license';
import { applySpecialties, guessSpecialties } from './config/specialties';
import { ResearchExportModal } from './components/ResearchExportModal';
import { AgendaModule } from './components/AgendaModule';
import { CalculatorsPanel } from './components/CalculatorsPanel';
import { GlobalDictation } from './components/GlobalDictation';
import { UpdateNotice } from './components/UpdateNotice';
import { SecretaryRoot, readSecretaryLink } from './components/SecretaryApp';
import { startAttachmentUploader } from './services/attachments';
import { syncDoctorShare } from './services/doctorShare';
import { logAccess, setActor } from './services/accessLog';
import { BillingModule } from './components/BillingModule';
import { CashModule } from './components/CashModule';
import { StatsModule } from './components/StatsModule';
import { isoDay } from './config/practice';
import type { Patient } from './types/clinical';
import type { CompanyPreset } from './types/occupational';
import type { Appointment } from './types/agenda';
import { appLocale, setLocale } from './i18n';
import { DoctorContext, DoctorProfile, mergeDoctor, profileIncomplete } from './config/doctor';
import {
  loadDb, saveDb, restoreDb, downloadBackup, normalizePatient, stripDemoData, DbSnapshot, onLocalChange,
} from './services/dbService';
import { DriveSync, RemoteChanges, SyncStatus } from './services/driveSync';
import { syncAiPrefs } from './services/aiEngines';
import { googleConfigured, savedEmail, getAccessToken, hasValidToken, onToken, signOut, usesRedirectLogin, trySilentReconnect } from './services/googleAuth';
import { mergeById, mergePatient } from './utils/merge';
import { timeStr } from './utils/format';
import { reconcileAll } from './utils/problems';

const SS_WORKPLACE = 'careapp_workplace_today';
type Entry = 'login' | 'unlock' | 'workplace' | 'app';

function readWorkplace(): string | null {
  try {
    return sessionStorage.getItem(SS_WORKPLACE);
  } catch {
    return null;
  }
}

function initialEntry(): Entry {
  if (googleConfigured() && !savedEmail()) return 'login';
  if (lockEnabled() && !isUnlocked()) return 'unlock';
  if (!readWorkplace()) return 'workplace';
  return 'app';
}

type Module = 'home' | 'clinical' | 'occupational' | 'hospital' | 'agenda' | 'billing' | 'cash' | 'stats' | 'inbox';
type SaveState = { state: 'idle' | 'saving' | 'saved' | 'error' | 'conflict'; at?: string; message?: string };
type Data = { patients: Patient[]; companies: CompanyPreset[]; settings: DoctorProfile; appointments: Appointment[] };

const LS_LAST_BACKUP = 'medigestion_last_backup';

/** Datos que la versión anterior guardaba en el navegador (se rescatan una sola vez). */
function readLegacyBrowserData(): { patients: Patient[]; companies: CompanyPreset[]; logo: string } | null {
  try {
    const rawP = localStorage.getItem('medigestion_pro_patients');
    const rawC = localStorage.getItem('medigestion_saved_companies');
    const logo = localStorage.getItem('medigestion_logo') || '';
    const patients: Patient[] = rawP ? JSON.parse(rawP) : [];
    const companies: CompanyPreset[] = rawC ? JSON.parse(rawC) : [];
    if (!Array.isArray(patients) || !Array.isArray(companies)) return null;
    const cleaned = stripDemoData(patients.map(normalizePatient), companies);
    if (cleaned.patients.length === 0 && cleaned.companies.length === 0 && !logo) return null;
    return { ...cleaned, logo };
  } catch {
    return null;
  }
}

function lastBackupLabel(): string {
  try {
    const iso = localStorage.getItem(LS_LAST_BACKUP);
    if (!iso) return 'nunca';
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
  } catch {
    return 'nunca';
  }
}

function backupIsOverdue(): boolean {
  try {
    const iso = localStorage.getItem(LS_LAST_BACKUP);
    if (!iso) return true;
    return Date.now() - new Date(iso).getTime() > 7 * 86400000;
  } catch {
    return true;
  }
}

function greeting(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function todayLong(d = new Date()): string {
  return d.toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "Dra. Ana María Souza Lima" -> "Dra. Souza" (apellido paterno aproximado). */
function doctorShortName(full: string): string {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const title = /^(dr|dra)\.?$/i.test(parts[0]) ? parts.shift()! : '';
  if (parts.length === 0) return title;
  const last = parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1];
  return title ? `${title} ${last}` : parts[0];
}

const MODULE_TITLES: Record<string, string> = {
  home: 'Inicio', clinical: 'Pacientes', agenda: 'Agenda', hospital: 'Internación', occupational: 'Salud laboral',
  billing: 'Cobros', cash: 'Caja', stats: 'Estadísticas', inbox: 'Mensajes de médicos',
};

/** "Dra. Laura Benítez" -> "LB". */
function initials(full: string): string {
  const parts = String(full || '').replace(/^(dr|dra)\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || 'Dr';
}

function ddmmyyyy(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function homeStats(patients: Patient[]) {
  const today = ddmmyyyy();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = ddmmyyyy(y);
  const monthSuffix = today.slice(2); // "/mm/aaaa"
  let consultsToday = 0, consultsYesterday = 0, paidToday = 0, paidYesterday = 0;
  let activeAdmissions = 0;
  let occupationalMonth = 0;
  for (const p of patients) {
    for (const c of p.history || []) {
      const cobrado = c.paysLater ? 0 : Number(c.costTotal) || 0;
      if (c.date === today) { consultsToday++; paidToday += cobrado; }
      else if (c.date === yesterday) { consultsYesterday++; paidYesterday += cobrado; }
    }
    for (const a of p.admissions || []) if (a.status === 'active') activeAdmissions++;
    for (const o of p.occupationalHistory || []) if (String(o.date || '').endsWith(monthSuffix)) occupationalMonth++;
  }
  return { consultsToday, consultsYesterday, paidToday, paidYesterday, activeAdmissions, occupationalMonth };
}

/** Cambio frente a ayer, para las tarjetas de números: "+20% vs. ayer". */
function delta(now: number, before: number): { text: string; up: boolean } | null {
  if (!before && !now) return null;
  if (!before) return { text: 'nuevo hoy', up: true };
  const pct = Math.round(((now - before) / before) * 100);
  return { text: `${pct > 0 ? '+' : ''}${pct}% vs. ayer`, up: pct >= 0 };
}

const APPT_STATUS: Record<string, { label: string; cls: string }> = {
  pendiente: { label: 'Pendiente', cls: 'bg-amber-50 text-amber-700' },
  confirmado: { label: 'Confirmado', cls: 'bg-emerald-50 text-emerald-700' },
  atendido: { label: 'Atendido', cls: 'bg-teal-50 text-teal-800' },
  'no-vino': { label: 'No vino', cls: 'bg-red-50 text-red-700' },
  cancelado: { label: 'Cancelado', cls: 'bg-slate-100 text-slate-500' },
};

/** Páginas públicas de privacidad y términos (#privacidad, #terminos, #paciente): se leen sin entrar. */
const legalPage = legalFromHash(window.location.hash);
if (legalPage) window.addEventListener('hashchange', () => window.location.reload()); // pasar de un texto a otro

/** Si este equipo es de la secretaria, abre su versión (agenda, pacientes y cobros); si no, la del médico. */
export default function App() {
  return <><UpdateNotice /><Root /></>;
}

function Root() {
  const [sec, setSec] = useState(() => !!readSecretaryLink());
  useEffect(() => {
    const h = () => setSec(true);
    window.addEventListener('careapp:secretary-setup', h);
    return () => window.removeEventListener('careapp:secretary-setup', h);
  }, []);
  if (legalPage) return <LegalPage id={legalPage} />;
  if (sec) return <SecretaryRoot onBack={() => setSec(false)} />;
  return <IdleLock><DoctorApp /></IdleLock>;
}

function DoctorApp() {
  const [activeModule, setActiveModule] = useState<Module>('home');
  const [showMore, setShowMore] = useState(false);
  const [entry, setEntry] = useState<Entry>(initialEntry);
  const [photoFor, setPhotoFor] = useState<string | null>(photoTarget);
  const [workplace, setWorkplace] = useState<string | null>(readWorkplace);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [companies, setCompanies] = useState<CompanyPreset[]>([]);
  const [settings, setSettings] = useState<DoctorProfile>(mergeDoctor());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [saveState, setSaveState] = useState<SaveState>({ state: 'idle' });
  const [showSettings, setShowSettings] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<string | undefined>();
  const [placeEdit, setPlaceEdit] = useState<string | null>(null);
  const [showResearch, setShowResearch] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [askResearch, setAskResearch] = useState(false);
  // Plantillas de documentos y especialidad elegida (se guardan en la configuración y se sincronizan)
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => { startAttachmentUploader(); void syncAiPrefs(); }, []);
  // Idioma y moneda: lo elegido en Configuración; si nunca eligió, Brasil = portugués y reales.
  useEffect(() => {
    const br = settings.country === 'BR';
    void setLocale({
      lang: settings.language || (br ? 'pt' : undefined),
      currency: settings.currency || (br ? 'BRL' : settings.country ? 'PYG' : undefined),
      country: settings.country || '',
    });
  }, [settings.language, settings.currency, settings.country]);
  // En el registro de accesos, el médico figura con su nombre.
  useEffect(() => { setActor({ id: 'medico', name: settings.name || 'Médico', role: 'medico' }); }, [settings.name]);
  // Consultorio compartido con la secretaria: cada minuto, al pedirlo y unos segundos después de cada cambio.
  useEffect(() => {
    const run = () => void syncDoctorShare(() => latest.current, patch => persistRef.current(patch));
    const t = setInterval(run, 60000);
    let soon: number | undefined;
    const later = () => { clearTimeout(soon); soon = window.setTimeout(run, 4000); };
    window.addEventListener('careapp:data-changed', later);
    window.addEventListener('careapp:share-now', run);
    window.addEventListener('online', run);
    const first = setTimeout(run, 8000);
    return () => { clearInterval(t); clearTimeout(first); clearTimeout(soon); window.removeEventListener('careapp:data-changed', later); window.removeEventListener('careapp:share-now', run); window.removeEventListener('online', run); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const tpl = (e: Event) => persist({ settings: { ...settingsRef.current, docTemplates: (e as CustomEvent).detail } });
    const spec = (e: Event) => persist({ settings: { ...settingsRef.current, docSpecialty: (e as CustomEvent).detail } });
    const lots = (e: Event) => persist({ settings: { ...settingsRef.current, lots: (e as CustomEvent).detail } });
    window.addEventListener('careapp:lots', lots);
    const phrases = (e: Event) => persist({ settings: { ...settingsRef.current, phrases: (e as CustomEvent).detail } });
    window.addEventListener('careapp:phrases', phrases);
    // Seguro nuevo cargado desde el final de la consulta.
    const ins = (e: Event) => persist({ settings: { ...settingsRef.current, insurers: [...(settingsRef.current.insurers || []), (e as CustomEvent).detail] } });
    window.addEventListener('careapp:add-insurer', ins);
    // Un lugar que se tomó por público (por su nombre) y en realidad cobra.
    const priv = (e: Event) => {
      const id = (e as CustomEvent).detail as string;
      const own = placeSettings(settingsRef.current, id, false);
      persist({ settings: { ...settingsRef.current, places: { ...(settingsRef.current.places || {}), [id]: { ...own, kind: 'privado', coverages: own.coverages.length ? own.coverages : [{ id: 'particular', name: 'Particular', consult: settingsRef.current.defaultFee || 0, control: settingsRef.current.defaultFee || 0, paysLater: false }] } } } });
    };
    window.addEventListener('careapp:place-private', priv);
    window.addEventListener('careapp:doc-templates', tpl);
    window.addEventListener('careapp:doc-specialty', spec);
    return () => { window.removeEventListener('careapp:place-private', priv); window.removeEventListener('careapp:add-insurer', ins); window.removeEventListener('careapp:lots', lots); window.removeEventListener('careapp:phrases', phrases); window.removeEventListener('careapp:doc-templates', tpl); window.removeEventListener('careapp:doc-specialty', spec); };
  });
  useEffect(() => {
    const h = (e: Event) => { setSettingsFocus((e as CustomEvent).detail); setShowSettings(true); };
    window.addEventListener('careapp:open-settings', h);
    // Completar el membrete de un lugar desde la vista previa de un documento.
    const place = (e: Event) => setPlaceEdit((e as CustomEvent).detail);
    window.addEventListener('careapp:edit-place', place);
    return () => { window.removeEventListener('careapp:open-settings', h); window.removeEventListener('careapp:edit-place', place); };
  }, []);
  const [clinicalFocus, setClinicalFocus] = useState<{ id?: string; n: number; create?: boolean; action?: 'dictate' | 'recipe' }>({ n: 0 });
  // Ficha previa: mandarla, llenarla en este equipo o revisar la que llegó por WhatsApp.
  const [intakeSend, setIntakeSend] = useState<{ name?: string; phone?: string; patientId?: string } | null>(null);
  const [intakeTablet, setIntakeTablet] = useState<{ name?: string; phone?: string; patientId?: string } | null>(null);
  const [intakeReview, setIntakeReview] = useState<{ a: IntakeAnswers; via: IntakeRecord['via']; patientId?: string } | null>(null);
  const [confirmAppt, setConfirmAppt] = useState<Appointment | null>(null);
  const [reviewIn, setReviewIn] = useState<ReviewAnswers | null>(null);
  useEffect(() => {
    const check = () => {
      const code = arrivedIntake();
      if (code) decodeData<IntakeAnswers>(code).then(a => setIntakeReview({ a: emptyAnswers(a), via: 'whatsapp' })).catch(() => { clearArrivedIntake(); });
      const rv = arrivedReview();
      if (rv) decodeData<ReviewAnswers>(rv).then(setReviewIn).catch(() => { clearArrivedReview(); });
    };
    check();
    const h = (e: Event) => setIntakeSend((e as CustomEvent).detail || {});
    window.addEventListener('careapp:intake', h);
    window.addEventListener('careapp:intake-arrived', check);
    return () => { window.removeEventListener('careapp:intake', h); window.removeEventListener('careapp:intake-arrived', check); };
  }, []);
  /** Celular: botón grande tocado (Paciente, Foto, Dictar, Receta) que espera elegir paciente. */
  const [showReactivate, setShowReactivate] = useState(false);
  const [quick, setQuick] = useState<null | 'paciente' | 'foto' | 'dictar' | 'receta'>(null);
  const [hospitalFocus, setHospitalFocus] = useState<HospitalFocus | null>(null);
  const [hospitalKey, setHospitalKey] = useState(0);
  const openHospital = useCallback((f?: HospitalFocus) => {
    setHospitalFocus(f || null);
    setHospitalKey(k => k + 1);
    setActiveModule('hospital');
  }, []);
  const [backupTick, setBackupTick] = useState(0);
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; type: string }>>([]);

  const latest = useRef<Data>({ patients: [], companies: [], settings: mergeDoctor(), appointments: [] });
  const persistRef = useRef<(patch: Partial<Data>) => void>(() => undefined);
  const revisionRef = useRef(0);
  const localVersion = useRef(0);
  const savedVersion = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const blockedAt = useRef(0); // si la licencia frenó un guardado, no mostrar "guardado" justo después
  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    if (type === 'success' && Date.now() - blockedAt.current < 2000) return;
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);

  const applySnapshot = useCallback((snap: DbSnapshot) => {
    latest.current = { patients: snap.patients, companies: snap.companies, settings: snap.settings, appointments: snap.appointments };
    revisionRef.current = snap.revision;
    localVersion.current = 0;
    savedVersion.current = 0;
    setPatients(snap.patients);
    setCompanies(snap.companies);
    setSettings(snap.settings);
    setAppointments(snap.appointments);
  }, []);

  // ------------------------------------------------------------------
  // Guardado en el servidor (cola: nunca se mezclan dos guardados a la vez)
  // ------------------------------------------------------------------
  const flush = useCallback(() => {
    queue.current = queue.current.then(async () => {
      if (savedVersion.current >= localVersion.current) return;
      const versionToSave = localVersion.current;
      const snap = latest.current;
      setSaveState(prev => (prev.state === 'conflict' ? prev : { state: 'saving' }));
      const res = await saveDb(snap, revisionRef.current);
      if (res.ok) {
        revisionRef.current = res.revision;
        savedVersion.current = versionToSave;
        if (savedVersion.current >= localVersion.current) {
          setSaveState({ state: 'saved', at: timeStr() });
        } else {
          flush();
        }
        return;
      }
      const fail = res as { conflict?: boolean; error?: string };
      if (fail.conflict) {
        try {
          localStorage.setItem('medigestion_conflict_copy', JSON.stringify(snap));
        } catch {
          /* sin espacio: ignorar */
        }
        setSaveState({ state: 'conflict', message: 'Los datos cambiaron en otra ventana del programa.' });
        return;
      }
      setSaveState({ state: 'error', message: fail.error || 'No se pudo guardar.' });
      if (retryTimer.current) clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => flush(), 8000);
    });
  }, []);

  const persist = useCallback(
    (patch: Partial<Data>) => {
      // Todo lo que se guarda pasa por acá: los diagnósticos de cualquier hoja llegan a la lista única de antecedentes.
      const next: Data = { ...latest.current, ...patch, ...(patch.patients ? { patients: reconcileAll(patch.patients) } : {}) };
      latest.current = next;
      setPatients(next.patients);
      setCompanies(next.companies);
      setSettings(next.settings);
      setAppointments(next.appointments);
      localVersion.current += 1;
      flush();
      if (patch.patients || patch.appointments) window.dispatchEvent(new CustomEvent('careapp:data-changed'));
    },
    [flush]
  );
  persistRef.current = persist;

  // ------------------------------------------------------------------
  // Sincronización con el Google Drive del médico (entre PC, tablet y celular)
  // ------------------------------------------------------------------
  const applyRemote = useCallback((base: Data, ch: RemoteChanges) => {
    revisionRef.current = ch.snapshot.revision;
    const cur = latest.current;
    const remote = new Map(ch.snapshot.patients.map(p => [p.id, p]));
    const baseById = new Map(base.patients.map(p => [p.id, p]));
    const seen = new Set<string>();
    const patients: Patient[] = [];
    for (const p of cur.patients) {
      seen.add(p.id);
      if (!ch.patientIds.has(p.id)) {
        patients.push(p);
        continue;
      }
      const r = remote.get(p.id);
      if (baseById.get(p.id) === p) {
        if (r) patients.push(r); // sin cambios en pantalla: se toma lo de Drive (si no existe, se borró en otro equipo)
      } else {
        // Se editó en pantalla mientras llegaban cambios: se unen las dos versiones.
        patients.push(r ? mergePatient({ ...p, updatedAt: new Date().toISOString() }, r) : p);
      }
    }
    for (const id of ch.patientIds) {
      const r = remote.get(id);
      if (r && !seen.has(id) && !baseById.has(id)) patients.push(r);
    }
    const companies = !ch.companies
      ? cur.companies
      : cur.companies === base.companies
        ? ch.snapshot.companies
        : mergeById(cur.companies, ch.snapshot.companies);
    const nextSettings = ch.settings && cur.settings === base.settings ? ch.snapshot.settings : cur.settings;
    const nextAppointments = !ch.appointments
      ? cur.appointments
      : cur.appointments === base.appointments
        ? ch.snapshot.appointments
        : mergeById(cur.appointments, ch.snapshot.appointments);
    latest.current = { patients, companies, settings: nextSettings, appointments: nextAppointments };
    setPatients(patients);
    setCompanies(companies);
    setSettings(nextSettings);
    setAppointments(nextAppointments);
  }, []);

  const syncRef = useRef<DriveSync<Data> | null>(null);
  if (!syncRef.current && googleConfigured()) {
    syncRef.current = new DriveSync<Data>({
      runExclusive: fn => {
        const p = queue.current.then(fn);
        queue.current = p.then(
          () => undefined,
          () => undefined
        );
        return p;
      },
      capture: () => latest.current,
      apply: (base, ch) => applyRemote(base, ch),
    });
  }
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'off' });
  useEffect(() => syncRef.current?.subscribe(setSyncStatus), []);

  const syncNow = useCallback((interactive = false) => {
    syncRef.current?.sync(interactive).catch(() => undefined);
  }, []);
  // Cuando llega un permiso nuevo de Google, sincronizar enseguida.
  useEffect(() => onToken(() => setTimeout(() => syncNow(false), 0)), [syncNow]);

  // El permiso de Google dura 1 hora. Sin permiso este equipo deja de unirse con los demás
  // (por eso el celular mostraba menos pacientes que la PC). Se renueva solo:
  // - iPhone / app instalada: al abrir la app, ida y vuelta a Google sin mostrar nada.
  //   Recién cuando ya se entró: en la entrada o con la pantalla bloqueada cortaría el ingreso.
  const inside = entry !== 'login' && entry !== 'unlock';
  useEffect(() => {
    if (inside) trySilentReconnect();
  }, [inside]);
  // - PC y navegadores con ventanita: en el próximo toque del médico (Google la cierra sola si ya dio permiso).
  const lastAutoRenew = useRef(0);
  useEffect(() => {
    if (syncStatus.state !== 'needs-login' || !savedEmail() || usesRedirectLogin()) return;
    const onTap = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('.idle-lock')) return; // está desbloqueando: no abrir otra ventana de Google
      if (Date.now() - lastAutoRenew.current < 10 * 60_000) return;
      lastAutoRenew.current = Date.now();
      syncNow(true);
    };
    document.addEventListener('click', onTap, true);
    return () => document.removeEventListener('click', onTap, true);
  }, [syncStatus.state, syncNow]);

  // ------------------------------------------------------------------
  // Carga inicial
  // ------------------------------------------------------------------
  const loadAll = useCallback(async () => {
    setLoadState('loading');
    try {
      const snap = await loadDb();
      applySnapshot(snap);
      setSaveState({ state: 'idle' });

      // Rescate único de datos que quedaron en este navegador con la versión anterior
      if (snap.patients.length === 0) {
        const legacy = readLegacyBrowserData();
        if (legacy && (legacy.patients.length > 0 || legacy.companies.length > 0)) {
          const settingsWithLogo = legacy.logo && !snap.settings.logo ? { ...snap.settings, logo: legacy.logo } : snap.settings;
          persist({ patients: legacy.patients, companies: legacy.companies, settings: settingsWithLogo });
          try {
            const backupCopy = localStorage.getItem('medigestion_pro_patients');
            if (backupCopy) localStorage.setItem('medigestion_pro_patients_migrado', backupCopy);
            localStorage.removeItem('medigestion_pro_patients');
            localStorage.removeItem('medigestion_saved_companies');
          } catch {
            /* ignorar */
          }
          setTimeout(() => notify(`Se recuperaron ${legacy.patients.length} pacientes que estaban guardados en este navegador.`, 'success'), 400);
        }
      }
      setLoadState('ready');
    } catch (e: any) {
      setLoadError(e?.message || 'No se pudieron leer los datos guardados en este equipo.');
      setLoadState('error');
    }
  }, [applySnapshot, persist, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Sincroniza al abrir, cada 3 minutos (y revisa cambios cada pocos segundos), al volver a la app, al recuperar internet y poco después de cada guardado.
  useEffect(() => {
    if (loadState !== 'ready' || !syncRef.current) return;
    if (savedEmail()) syncNow(false);
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const offChange = onLocalChange(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => syncNow(false), 1500);
    });
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible') syncNow(false);
    }, 180000);
    // Revisión rápida: cada 8 segundos pregunta a Drive si otro equipo guardó algo (cada 3 s
    // mientras la PC espera una foto del celular). Así lo cargado en el celular aparece enseguida.
    let fastUntil = 0;
    let lastQuick = 0;
    const onFast = (e: Event) => { const d = (e as CustomEvent).detail; fastUntil = Date.now() + (typeof d === 'number' ? d : 120000); };
    window.addEventListener('careapp:fast-sync', onFast);
    const quick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const every = Date.now() < fastUntil ? 3000 : 8000;
      if (Date.now() - lastQuick < every) return;
      lastQuick = Date.now();
      void syncRef.current?.quickCheck();
    }, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncNow(false);
    };
    const onOnline = () => syncNow(false);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      offChange();
      if (debounce) clearTimeout(debounce);
      clearInterval(tick);
      clearInterval(quick);
      window.removeEventListener('careapp:fast-sync', onFast);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [loadState, syncNow]);

  // Fichas que llegan de otro equipo, de un respaldo o de una versión anterior: se ponen al día solo con lo que falta
  useEffect(() => {
    if (loadState !== 'ready') return;
    const list = reconcileAll(latest.current.patients);
    if (list !== latest.current.patients) persist({ patients: list });
  }, [loadState, patients, persist]);

  // Aviso si se intenta cerrar con cambios sin guardar
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (savedVersion.current < localVersion.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // Licencia: prueba gratis (7 días o 35 pacientes), pago o de por vida. Al vencer, solo lectura.
  const [license, setLicense] = useState<LicenseStatus | null>(() => cachedLicense(savedEmail()));
  const licenseRef = useRef(license);
  licenseRef.current = license;
  setCurrentLicense(license);
  const patientCount = useMemo(() => countPatients(patients), [patients]);
  const checkLicense = useCallback(async () => {
    if (!hasValidToken()) return;
    const s = await fetchLicense(countPatients(latest.current.patients));
    if (s) setLicense(s);
  }, []);
  // Política de privacidad y términos: lo aceptado al entrar pasa a la configuración del médico (y a sus otros equipos).
  const [legalLater, setLegalLater] = useState(false);
  const settled = loadState === 'ready' && syncStatus.state !== 'syncing' && (syncStatus.state !== 'off' || !syncRef.current);
  const legalPending = settings.legalAccepted?.version !== LEGAL_VERSION;
  // Se pregunta recién después de unirse una vez con Drive: quizá ya aceptó en otro equipo.
  const [synced, setSynced] = useState(false);
  const linked = loadState === 'ready' && (syncStatus.state === 'ok' || !syncRef.current);
  useEffect(() => { if (linked) setSynced(true); }, [linked]);
  const askLegal = synced && legalPending && !legalLater;
  useEffect(() => {
    if (!settled || entry === 'login' || entry === 'unlock') return;
    const a = localAcceptance();
    if (a && legalPending) persist({ settings: { ...settingsRef.current, legalAccepted: a } });
    if (a) clearLocalAcceptance();
  }, [settled, legalPending, entry, persist]);

  useEffect(() => { if (loadState === 'ready') void checkLicense(); }, [loadState, patientCount, checkLicense]);
  useEffect(() => onToken(() => void checkLicense()), [checkLicense]);
  useEffect(() => { const t = setInterval(() => void checkLicense(), 30 * 60000); return () => clearInterval(t); }, [checkLicense]);

  // Ayuda y buzón: el médico ve si le respondieron; el administrador, cuántos mensajes nuevos hay.
  const [showHelp, setShowHelp] = useState(false);
  const [mailbox, setMailbox] = useState({ admin: false, count: 0 });
  const updateMailCount = useCallback((admin: boolean, count: number) => { setMailbox({ admin, count }); rememberCheck(savedEmail(), { admin, count }); }, []);
  useEffect(() => {
    if (loadState !== 'ready') return;
    const run = () => void checkMailbox(savedEmail()).then(m => { if (m) setMailbox(m); });
    run();
    const off = onToken(run);
    const t = setInterval(run, 10 * 60000);
    return () => { off(); clearInterval(t); };
  }, [loadState]);

  const handleSavePatients = useCallback((list: Patient[]) => {
    const why = blockReason(licenseRef.current, countPatients(latest.current.patients), countPatients(list));
    if (why) { blockedAt.current = Date.now(); notify(why, 'error'); setPatients([...latest.current.patients]); return; }
    persist({ patients: list });
  }, [persist, notify]);
  /** La C.I. de un paciente cambió (p. ej. el recién nacido ya tiene la suya): sus turnos pasan a la C.I. nueva. */
  const handleRenamePatient = useCallback((from: string, to: string) => {
    const appts = latest.current.appointments || [];
    if (!appts.some(a => a.patientId === from)) return;
    persist({ appointments: appts.map(a => (a.patientId === from ? { ...a, patientId: to } : a)) });
  }, [persist]);
  const handleSaveCompanies = useCallback((list: CompanyPreset[]) => persist({ companies: list }), [persist]);

  const handleDownloadBackup = () => {
    logAccess('Descargó respaldo completo');
    downloadBackup().catch(e => notify(`No se pudo descargar el respaldo: ${e?.message || e}`, 'error'));
    try {
      localStorage.setItem(LS_LAST_BACKUP, new Date().toISOString());
    } catch {
      /* ignorar */
    }
    setBackupTick(t => t + 1);
    notify('Respaldo descargado. Guárdelo en un pendrive o en su nube.', 'success');
  };

  const handleRestore = async (json: unknown) => {
    logAccess('Restauró un respaldo');
    const { snapshot: snap, added, merged } = await restoreDb(json);
    applySnapshot(snap);
    setSaveState({ state: 'saved', at: timeStr() });
    notify(`Respaldo unido: ${added} pacientes nuevos y ${merged} completados. No se borró ninguno. Total: ${snap.patients.length} pacientes.`, 'success');
    syncNow(false);
  };

  // ------------------------------------------------------------------
  // Pantallas de estado
  // ------------------------------------------------------------------
  if (loadState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 gap-3">
        <Loader2 className="animate-spin" size={22} /> Cargando Vitafolio…
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="bg-white max-w-lg rounded-2xl shadow-xl border border-red-200 p-8 text-center space-y-3">
          <CloudOff className="mx-auto text-red-500" size={40} />
          <h1 className="text-lg font-bold text-slate-900">No se pudieron cargar los datos</h1>
          <p className="text-sm text-slate-600">{loadError}</p>
          <p className="text-xs text-slate-500">
            Cierre otras pestañas de la app y vuelva a intentar. Sus datos no fueron modificados.
          </p>
          <button onClick={loadAll} className="bg-slate-900 text-white font-bold text-sm px-5 py-2 rounded-xl inline-flex items-center gap-2">
            <RefreshCw size={16} /> Reintentar
          </button>
        </div>
      </div>
    );
  }

  const saveBadge =
    saveState.state === 'saving' ? (
      <span className="text-amber-600 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Guardando…</span>
    ) : saveState.state === 'error' ? (
      <button onClick={() => flush()} className="text-red-600 flex items-center gap-1.5 font-semibold" title={saveState.message}>
        <CloudOff size={13} /> No se pudo guardar — reintentar
      </button>
    ) : saveState.state === 'conflict' ? (
      <span className="text-red-600 font-semibold">Datos desactualizados</span>
    ) : (
      <span className="text-teal-700 flex items-center gap-1.5">
        <CheckCircle size={13} /> {saveState.state === 'saved' ? `Guardado ${saveState.at}` : 'Datos al día'}
      </span>
    );

  const syncBadge = !syncRef.current ? null : syncStatus.state === 'syncing' ? (
    <span className="text-teal-700 flex items-center gap-1.5" title={syncStatus.email}><Loader2 size={13} className="animate-spin" /> Sincronizando…</span>
  ) : syncStatus.state === 'ok' ? (
    <button onClick={() => syncNow(true)} className="text-teal-700 flex items-center gap-1.5" title={`Google Drive: ${syncStatus.email}. Clic para sincronizar ahora.`}>
      <Cloud size={13} /> {syncStatus.pending > 0 ? `${syncStatus.pending} por subir` : `Drive ${timeStr(new Date(syncStatus.at))}`}
    </button>
  ) : syncStatus.state === 'offline' ? (
    <span className="text-slate-500 flex items-center gap-1.5" title="Sin internet: se guarda en este equipo y se sube al volver la conexión.">
      <CloudOff size={13} /> Sin internet{syncStatus.pending > 0 ? ` (${syncStatus.pending} por subir)` : ''}
    </span>
  ) : syncStatus.state === 'error' ? (
    <button onClick={() => syncNow(true)} className="text-red-600 flex items-center gap-1.5 font-semibold" title={syncStatus.message}>
      <CloudOff size={13} /> Error de Drive — reintentar
    </button>
  ) : (
    <button
      onClick={() => syncNow(true)}
      className="bg-teal-700 hover:bg-teal-800 text-white px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5"
      title="Guardar y sincronizar sus pacientes en su propio Google Drive"
    >
      <LogIn size={14} /> {syncStatus.state === 'needs-login' && syncStatus.email ? 'Reconectar Google' : 'Conectar Google Drive'}
    </button>
  );

  // ------------------------------------------------------------------
  // Pantallas de entrada: Google -> huella -> ¿dónde trabajas hoy?
  // ------------------------------------------------------------------
  const afterLogin = () => { logAccess('Entró a Vitafolio'); setEntry(readWorkplace() ? 'app' : 'workplace'); };
  if (entry === 'login') return <LoginScreen onDone={afterLogin} />;
  if (entry === 'unlock') return <UnlockScreen onDone={afterLogin} />;
  // Celular abierto desde el QR de la PC: solo la pantalla para sacar fotos de ese paciente.
  if (photoFor) {
    const target = patients.find(p => p.id === photoFor) || null;
    return (
      <>
        <PhoneCapture
          patient={target}
          waiting={loadState !== 'ready' || syncStatus.state === 'syncing' || syncStatus.state === 'off'}
          notify={notify}
          onAdd={(id, list) => handleSavePatients(latest.current.patients.map(p => (p.id === id ? { ...p, attachments: [...(p.attachments || []), ...list], updatedAt: new Date().toISOString() } : p)))}
          onLab={(id, r) => handleSavePatients(latest.current.patients.map(p => (p.id === id ? { ...p, labResults: [...(p.labResults || []), r.result], attachments: [...(p.attachments || []), ...r.attachments], updatedAt: new Date().toISOString() } : p)))}
          onClose={() => {
            setPhotoTarget(null);
            setPhotoFor(null);
            if (target) { setClinicalFocus(f => ({ n: f.n + 1, id: target.id })); setActiveModule('clinical'); }
          }}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }
  if (entry === 'workplace') {
    return (
      <>
        <WorkplaceScreen
          profile={settings}
          current={workplace}
          notify={notify}
          onSaveProfile={p => persist({ settings: p })}
          onChoose={id => {
            try {
              sessionStorage.setItem(SS_WORKPLACE, id);
            } catch {
              /* ignorar */
            }
            // Renovar el permiso de Google aprovechando el toque (si venció).
            if (googleConfigured() && savedEmail() && !hasValidToken() && navigator.onLine && !usesRedirectLogin()) {
              getAccessToken(true).catch(() => undefined);
            }
            setWorkplace(id);
            setEntry('app');
          }}
          onSignOut={() => {
            signOut();
            clearSession();
            window.location.reload();
          }}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const workplaceName =
    !workplace || workplace === PERSONAL_ID
      ? 'Consultorio particular'
      : settings.letterheads.find(l => l.id === workplace)?.name || 'Consultorio particular';

  const stats = homeStats(patients);
  const reactivateCount = reactivateList(patients, appointments, 6).length;
  const newbornsDue = patients.filter(p => newbornDue(p));
  const todayIso = isoDay();
  const todayAppts = appointments
    .filter(a => !a.deleted && a.date === todayIso && a.status !== 'cancelado')
    .sort((x, y) => (x.time || '99').localeCompare(y.time || '99') || (x.order || 0) - (y.order || 0));
  const apptsToday = todayAppts.length;
  const mailCountRow = mailbox.count > 0 && <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">{mailbox.count}</span>;
  const mailCount = mailbox.count > 0 && <span className="absolute right-1 top-1 lg:static lg:ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">{mailbox.count}</span>;

  return (
    <DoctorContext.Provider value={settings}>
      <div className="min-h-screen bg-[#f5f7fb] flex flex-col font-sans sm:pl-[76px] lg:pl-60">
        {/* Tablet y PC: menú lateral azul noche (en tablet solo íconos). En el celular, barra de abajo. */}
        <aside className="hidden sm:flex fixed inset-y-0 left-0 z-40 w-[76px] lg:w-60 bg-night-900 text-white flex-col print:hidden" aria-label="Menú">
          <button onClick={() => setActiveModule('home')} className="flex items-center gap-3 px-4 lg:px-5 h-[72px] shrink-0 text-left">
            <LogoMark size={44} className="shrink-0" />
            <span className="hidden lg:block font-display font-extrabold text-lg tracking-tight">Vitafolio</span>
          </button>
          <nav className="flex-1 overflow-y-auto px-3 lg:px-3.5 py-2 flex flex-col gap-1">
            {([
              ['home', 'Inicio', House],
              ['clinical', 'Pacientes', Stethoscope],
              ['agenda', 'Agenda', CalendarDays],
              ['hospital', 'Internación', BedDouble],
              ['occupational', 'Salud laboral', HardHat],
              ['billing', 'Cobros', Receipt],
              ['cash', 'Caja', Wallet],
              ['stats', 'Estadísticas', BarChart3],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => (key === 'hospital' ? openHospital() : setActiveModule(key))}
                title={label}
                className={`h-11 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3.5 text-sm font-semibold transition ${activeModule === key ? 'bg-teal-600 text-white shadow-lg shadow-black/20' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
              >
                <Icon size={20} strokeWidth={1.9} className="shrink-0" /> <span className="hidden lg:inline">{label}</span>
              </button>
            ))}
          </nav>
          <div className="px-3 lg:px-3.5 pb-4 pt-2 border-t border-white/10 flex flex-col gap-1">
            {mailbox.admin && (
              <button onClick={() => setActiveModule('inbox')} title="Mensajes de médicos" className={`relative h-11 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3.5 text-sm font-semibold ${activeModule === 'inbox' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                <Inbox size={20} strokeWidth={1.9} className="shrink-0" /> <span className="hidden lg:inline">Mensajes</span>{mailCount}
              </button>
            )}
            <button onClick={() => setShowHelp(true)} title="Ayuda" className="relative h-11 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
              <CircleHelp size={20} strokeWidth={1.9} className="shrink-0" /> <span className="hidden lg:inline">Ayuda</span>{!mailbox.admin && mailCount}
            </button>
            <button onClick={() => { setSettingsFocus(undefined); setShowSettings(true); }} title="Configuración" className="h-11 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
              <Settings size={20} strokeWidth={1.9} className="shrink-0" /> <span className="hidden lg:inline">Configuración</span>
            </button>
            <div className="flex items-center gap-3 px-1 lg:px-2 pt-2" title={settings.name}>
              <span className="h-10 w-10 mx-auto lg:mx-0 shrink-0 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold">{initials(settings.name)}</span>
              <span className="hidden lg:block min-w-0">
                <span className="block text-sm font-semibold truncate">{doctorShortName(settings.name) || 'Mi consultorio'}</span>
                <span className="block text-[11px] text-slate-400 truncate">{settings.specialty || workplaceName}</span>
              </span>
            </div>
          </div>
        </aside>

        <header className="bg-white/95 backdrop-blur text-slate-900 border-b border-slate-200/80 px-3.5 sm:px-6 py-2.5 sticky top-0 z-30 flex items-center justify-between gap-2">
          <button onClick={() => setActiveModule('home')} className="sm:hidden flex items-center gap-2.5 text-left min-w-0">
            <LogoMark size={34} />
            <span className="font-display font-extrabold text-[16px] leading-none">Vitafolio</span>
          </button>
          <span className="hidden sm:block font-display font-bold text-slate-900 text-[15px]">{MODULE_TITLES[activeModule]}</span>

          <div className="flex items-center gap-x-3 gap-y-1.5 text-xs font-medium min-w-0">
            <span className="hidden md:contents">{saveBadge}{syncBadge}</span>
            <button
              onClick={() => setEntry('workplace')}
              className="bg-teal-50 hover:bg-teal-100 text-teal-800 px-3 py-2 rounded-full font-semibold flex items-center gap-1.5 max-w-[150px] sm:max-w-[220px]"
              title="Cambiar el lugar de trabajo de hoy (membrete y firma)"
            >
              <MapPin size={14} className="shrink-0" /> <span className="truncate">{workplaceName}</span>
            </button>
            <button
              onClick={() => { setSettingsFocus(undefined); setShowSettings(true); }}
              className="sm:hidden bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 h-9 w-9 rounded-full flex items-center justify-center"
              aria-label="Configuración"
            >
              <Settings size={16} />
            </button>
          </div>
        </header>
        <LicenseBanner status={license} patients={patientCount} />

        {saveState.state === 'error' && (
          <div className="bg-red-600 text-white text-xs font-bold px-4 py-2 flex items-center gap-2">
            <AlertTriangle size={15} /> Los últimos cambios NO se guardaron en el disco ({saveState.message}). No cierre esta página; se reintenta automáticamente.
          </div>
        )}

        {saveState.state === 'conflict' && (
          <div className="fixed inset-0 z-[60] bg-slate-950/80 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md p-6 space-y-3 text-center shadow-2xl">
              <AlertTriangle className="mx-auto text-amber-500" size={36} />
              <h2 className="font-bold text-slate-900">Hay otra ventana del programa abierta</h2>
              <p className="text-sm text-slate-600">
                Los datos fueron modificados desde otra pestaña o ventana. Para no pisar información, recargue los datos. Use una sola pestaña de Vitafolio.
              </p>
              <p className="text-[11px] text-slate-500">Se guardó una copia de lo último que tenía en pantalla dentro de este navegador por seguridad.</p>
              <button
                onClick={loadAll}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm px-5 py-2 rounded-xl inline-flex items-center gap-2"
              >
                <RefreshCw size={16} /> Recargar datos
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 pb-20 sm:pb-0">
          {activeModule === 'home' && (
            <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 md:py-10 flex flex-col gap-6">
              <div>
                <h1 className="text-3xl md:text-4xl font-extrabold text-night-900">{greeting()}{doctorShortName(settings.name) ? `, ${doctorShortName(settings.name)}` : ''}</h1>
                <p className="text-sm md:text-base text-slate-500 mt-1.5 first-letter:uppercase">
                  {todayLong()} · {patients.length} {patients.length === 1 ? 'paciente' : 'pacientes'}
                </p>
              </div>

              {profileIncomplete(settings) && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="text-sm text-amber-900 flex-1">
                    <b>Complete sus datos.</b> Su nombre, especialidad y registro profesional salen impresos en recetas, informes y certificados.
                  </p>
                  <button onClick={() => { setSettingsFocus(undefined); setShowSettings(true); }} className="shrink-0 bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold rounded-xl px-4 py-2">
                    Completar mis datos
                  </button>
                </div>
              )}

              {/* Celular: versión reducida con cuatro botones grandes. */}
              <div className="sm:hidden grid grid-cols-2 gap-3">
                {([
                  ['paciente', 'Paciente', Search, 'bg-teal-600 shadow-teal-600/30'],
                  ['foto', 'Foto', Camera, 'bg-night-900 shadow-night-900/30'],
                  ['dictar', 'Dictar', Mic, 'bg-violet-600 shadow-violet-600/30'],
                  ['receta', 'Receta', FileText, 'bg-emerald-600 shadow-emerald-600/30'],
                ] as const).map(([k, label, Icon, cls]) => (
                  <button key={k} onClick={() => setQuick(k)} className={`h-32 rounded-3xl text-white flex flex-col items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition ${cls}`}>
                    <Icon size={38} strokeWidth={2.2} />
                    <span className="text-lg font-extrabold">{label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                {[
                  { n: String(apptsToday), label: 'Turnos hoy', Icon: CalendarDays, d: null, go: () => setActiveModule('agenda') },
                  { n: String(stats.consultsToday), label: 'Atendidos hoy', Icon: Stethoscope, d: delta(stats.consultsToday, stats.consultsYesterday), go: () => setActiveModule('clinical') },
                  { n: String(stats.activeAdmissions), label: 'Internados', Icon: BedDouble, d: null, go: () => openHospital() },
                  { n: formatGs(stats.paidToday), label: 'Cobrado hoy', Icon: Wallet, d: delta(stats.paidToday, stats.paidYesterday), go: () => setActiveModule('cash') },
                ].map((s, i) => (
                  <button key={s.label} onClick={s.go} className={`${i > 1 ? 'max-sm:hidden ' : ''}text-left bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 hover:ring-teal-300 transition flex flex-col gap-2 min-w-0`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs md:text-[13px] font-semibold text-slate-500">{s.label}</span>
                      <span className="h-8 w-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0"><s.Icon size={17} /></span>
                    </span>
                    <b className="block font-display text-xl sm:text-2xl md:text-[28px] leading-tight font-extrabold text-night-900 tabular-nums truncate">{s.n}</b>
                    {s.d ? (
                      <span className={`text-[11px] md:text-xs font-semibold flex items-center gap-1 ${s.d.up ? 'text-emerald-600' : 'text-red-600'}`}>
                        {s.d.up ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {s.d.text}
                      </span>
                    ) : <span className="text-[11px] md:text-xs text-slate-400">Ver</span>}
                  </button>
                ))}
              </div>

              {syncRef.current && savedEmail() && (syncStatus.state === 'needs-login' || syncStatus.state === 'error') && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-red-900">
                    <b>Este equipo no se está sincronizando con Google Drive.</b> Por eso puede ver menos pacientes que en sus otros equipos. Toque «Conectar ahora» para unir los datos: no se borra nada.
                    {syncStatus.state === 'error' && <span className="block mt-1 text-red-700">{syncStatus.message}</span>}
                  </div>
                  <button onClick={() => syncNow(true)} className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5">
                    <RefreshCw size={14} /> Conectar ahora
                  </button>
                </div>
              )}

              {newbornsDue.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3" data-testid="rn-inicio">
                  <div className="text-xs text-amber-900 flex items-start gap-2">
                    <Baby size={18} className="shrink-0" />
                    <span><b>{`Recién nacidos para actualizar (${newbornsDue.length}).`}</b> {`Pasaron ${NEWBORN_MONTHS} meses y falta cargar su nombre o C.I.: ${newbornsDue.slice(0, 3).map(p => p.fullName).join(', ')}${newbornsDue.length > 3 ? '…' : ''}`}</span>
                  </div>
                  <button onClick={() => { setClinicalFocus(f => ({ id: newbornsDue[0].id, n: f.n + 1 })); setActiveModule('clinical'); }} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5">
                    <Pencil size={14} /> Actualizar datos
                  </button>
                </div>
              )}

              {backupIsOverdue() && patients.length > 0 && (syncStatus.state === 'off' || !savedEmail()) && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-900">
                    <b>Respaldo pendiente.</b> Último respaldo descargado: {lastBackupLabel()}. Conecte Google Drive o descargue un respaldo para no perder pacientes.
                  </div>
                  <button onClick={handleDownloadBackup} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5">
                    <Download size={14} /> Descargar respaldo
                  </button>
                </div>
              )}

              <div className="grid lg:grid-cols-[1.6fr_1fr] gap-4 md:gap-5">
                <section className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 min-w-0">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-bold text-night-900">Agenda de hoy</h2>
                    <button onClick={() => setActiveModule('agenda')} className="text-sm font-semibold text-teal-700 flex items-center gap-1">Ver agenda <ArrowRight size={15} /></button>
                  </div>
                  {todayAppts.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-500 flex flex-col items-center gap-3">
                      <CalendarDays size={30} className="text-slate-300" />
                      No hay turnos para hoy.
                      <button onClick={() => setActiveModule('agenda')} className="bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold rounded-full px-5 py-2.5 flex items-center gap-2"><CalendarPlus size={16} /> Dar un turno</button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {todayAppts.slice(0, 7).map(a => (
                        <li key={a.id}>
                          <button
                            onClick={() => (a.patientId ? (setClinicalFocus(f => ({ id: a.patientId, n: f.n + 1 })), setActiveModule('clinical')) : setActiveModule('agenda'))}
                            className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-slate-50 rounded-xl px-1.5"
                          >
                            <span className="w-12 shrink-0 text-sm font-bold text-slate-700 tabular-nums">{a.time || `#${a.order ?? ''}`}</span>
                            <span className="h-9 w-9 shrink-0 rounded-full bg-teal-50 text-teal-800 text-xs font-bold flex items-center justify-center">{initials(a.name)}</span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm font-semibold text-slate-900 truncate">{a.name}</span>
                              <span className="block text-xs text-slate-500">{a.visitType === 'control' ? 'Control' : 'Consulta'}</span>
                            </span>
                            <span className={`text-[11px] font-bold rounded-full px-2.5 py-1 ${APPT_STATUS[a.status]?.cls || ''}`}>{APPT_STATUS[a.status]?.label || a.status}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="max-sm:hidden bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70">
                  <h2 className="text-lg font-bold text-night-900 mb-3">Accesos rápidos</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Nuevo paciente', Icon: UserPlus, go: () => { setClinicalFocus(f => ({ n: f.n + 1, create: true })); setActiveModule('clinical'); } },
                      { label: 'Dar turno', Icon: CalendarPlus, go: () => setActiveModule('agenda') },
                      { label: 'Buscar paciente', Icon: Search, go: () => { setClinicalFocus(f => ({ n: f.n + 1 })); setActiveModule('clinical'); } },
                      { label: `Para reactivar (${reactivateCount})`, Icon: UserRoundCheck, go: () => setShowReactivate(true) },
                    ].map(q => (
                      <button key={q.label} onClick={q.go} className="h-28 md:h-32 rounded-2xl ring-1 ring-slate-200 hover:ring-teal-500 hover:bg-teal-50/60 transition flex flex-col items-center justify-center gap-2 text-center px-2">
                        <span className="h-11 w-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/25"><q.Icon size={21} /></span>
                        <span className="text-[13px] font-semibold text-slate-800 leading-tight">{q.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              <div className="max-sm:hidden grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                {[
                  { title: 'Consultorio', desc: 'Fichas, consultas y recetas', Icon: HeartPulse, go: () => setActiveModule('clinical') },
                  { title: 'Agenda', desc: 'Turnos y recordatorios', Icon: CalendarDays, go: () => setActiveModule('agenda') },
                  { title: 'Internación', desc: 'Evolución, alta y evaluación pre-quirúrgica', Icon: BedDouble, go: () => openHospital() },
                  { title: 'Salud laboral', desc: 'Empresas y aptitud', Icon: HardHat, go: () => setActiveModule('occupational') },
                  { title: 'Cobros de seguros', desc: 'Pendiente y cobrado', Icon: Receipt, go: () => setActiveModule('billing') },
                  { title: 'Estudios científicos', desc: settings.researchMode ? 'Su estudio y base anónima' : 'Desactivado', Icon: FlaskConical, go: () => (settings.researchMode ? setShowPlan(true) : setAskResearch(true)) },
                ].map(m => (
                  <button
                    key={m.title}
                    onClick={m.go}
                    className="text-left bg-white rounded-2xl p-4 md:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 hover:ring-teal-500 transition flex items-center gap-3 md:gap-4 group min-w-0"
                  >
                    <span className="h-11 w-11 md:h-12 md:w-12 shrink-0 bg-teal-50 text-teal-700 rounded-2xl flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition">
                      <m.Icon size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] md:text-base font-bold text-night-900 leading-tight">{m.title}</span>
                      <span className="hidden sm:block text-xs text-slate-500 mt-0.5 truncate">{m.desc}</span>
                    </span>
                    <ArrowRight size={18} className="hidden md:block text-slate-300 group-hover:text-teal-600 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeModule === 'clinical' && (
            <ClinicalApp key={clinicalFocus.n} initialPatientId={clinicalFocus.id} initialNewPatient={clinicalFocus.create} initialAction={clinicalFocus.action} patients={patients} onSavePatients={handleSavePatients} onRenamePatient={handleRenamePatient} notify={notify} onOpenHospital={openHospital} />
          )}

          {activeModule === 'agenda' && (
            <AgendaModule
              appointments={appointments}
              patients={patients}
              onSave={list => persist({ appointments: list })}
              onSaveProfile={p => persist({ settings: p })}
              onOpenPatient={id => { setClinicalFocus(f => ({ id, n: f.n + 1 })); setActiveModule('clinical'); }}
              notify={notify}
            />
          )}

          {activeModule === 'billing' && <BillingModule patients={patients} onSavePatients={handleSavePatients} notify={notify} />}
          {activeModule === 'cash' && <CashModule patients={patients} notify={notify} />}
          {activeModule === 'stats' && <StatsModule patients={patients} />}
          {activeModule === 'inbox' && mailbox.admin && <InboxModule onCount={n => updateMailCount(true, n)} />}

          {activeModule === 'hospital' && (
            <HospitalModule key={hospitalKey} patients={patients} onSavePatients={handleSavePatients} notify={notify} focus={hospitalFocus} />
          )}

          {activeModule === 'occupational' && (
            <OccupationalModule
              patients={patients}
              onSavePatient={handleSavePatients}
              companies={companies}
              onSaveCompanies={handleSaveCompanies}
              onBackToMainMenu={() => setActiveModule('home')}
              notify={notify}
            />
          )}
        </main>

        {/* Celular: barra de abajo con las secciones (en tablet y PC están arriba). */}
        <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)] print:hidden" aria-label="Secciones">
          {([
            ['home', 'Hoy', House],
            ['clinical', 'Pacientes', Stethoscope],
            ['foto', 'Foto', Camera],
            ['agenda', 'Agenda', CalendarDays],
          ] as const).map(([key, label, Icon]) => key === 'foto' ? (
            <button key={key} onClick={() => { setShowMore(false); setQuick('foto'); }} className="flex flex-col items-center gap-0.5 pb-2 text-[11px] font-semibold text-night-900">
              <span className="-mt-5 h-14 w-14 rounded-full bg-night-900 text-white flex items-center justify-center shadow-lg shadow-night-900/30 ring-4 ring-white"><Icon size={24} /></span>{label}
            </button>
          ) : (
            <button key={key} onClick={() => { setShowMore(false); setActiveModule(key); }} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${activeModule === key && !showMore ? 'text-teal-800' : 'text-slate-500'}`}>
              <span className={`px-4 py-1 rounded-full ${activeModule === key && !showMore ? 'bg-teal-50' : ''}`}><Icon size={20} /></span>{label}
            </button>
          ))}
          <button onClick={() => setShowMore(m => !m)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${showMore || ['occupational', 'hospital', 'billing', 'stats', 'cash', 'inbox'].includes(activeModule) ? 'text-teal-800' : 'text-slate-500'}`}>
            <span className={`px-4 py-1 rounded-full ${showMore ? 'bg-teal-50' : ''}`}>{showMore ? <XIcon size={20} /> : <Ellipsis size={20} />}</span>Más
          </button>
        </nav>
        {showMore && (
          <div className="sm:hidden fixed inset-0 z-[45] bg-slate-900/30" onClick={() => setShowMore(false)}>
            <div className="absolute inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] bg-white rounded-t-3xl p-4 flex flex-col gap-1 shadow-2xl" onClick={e => e.stopPropagation()}>
              <button onClick={() => { setShowMore(false); setShowReactivate(true); }} className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50">
                <UserRoundCheck size={20} /> Para reactivar ({reactivateCount})
              </button>
              {([
                ['cash', 'Caja', Wallet],
                ['billing', 'Cobros', Receipt],
                ['stats', 'Estadísticas', BarChart3],
                ['hospital', 'Internación', BedDouble],
                ['occupational', 'Salud laboral', HardHat],
              ] as const).map(([key, label, Icon]) => (
                <button key={key} onClick={() => { setShowMore(false); key === 'hospital' ? openHospital() : setActiveModule(key); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold ${activeModule === key ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <Icon size={20} /> {label}
                </button>
              ))}
              {mailbox.admin && (
                <button onClick={() => { setShowMore(false); setActiveModule('inbox'); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold ${activeModule === 'inbox' ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50'}`}>
                  <Inbox size={20} /> <span>Mensajes de médicos</span>{mailCountRow}
                </button>
              )}
              <button onClick={() => { setShowMore(false); setShowHelp(true); }} className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50">
                <CircleHelp size={20} /> <span>Ayuda</span>{!mailbox.admin && mailCountRow}
              </button>
              <div className="border-t border-slate-100 mt-2 pt-3 px-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium">{saveBadge}{syncBadge}</div>
            </div>
          </div>
        )}

        {showReactivate && (
          <ReactivateModal
            patients={patients}
            appointments={appointments}
            doctorName={doctorShortName(settings.name)}
            onClose={() => setShowReactivate(false)}
            onMarkContacted={id => handleSavePatients(latest.current.patients.map(p => (p.id === id ? { ...p, contactedAt: isoDay(), updatedAt: new Date().toISOString() } : p)))}
            onOpenPatient={id => { setShowReactivate(false); setClinicalFocus(f => ({ n: f.n + 1, id })); setActiveModule('clinical'); }}
          />
        )}

        {quick && (
          <QuickPatientPicker
            title={{ paciente: 'Abrir ficha', foto: '¿De quién es la foto?', dictar: 'Dictar consulta', receta: 'Repetir receta' }[quick]}
            patients={patients}
            appointments={appointments}
            onClose={() => setQuick(null)}
            onNew={quick === 'paciente' ? () => { setQuick(null); setClinicalFocus(f => ({ n: f.n + 1, create: true })); setActiveModule('clinical'); } : undefined}
            onPick={p => {
              const k = quick;
              setQuick(null);
              if (k === 'foto') { setPhotoFor(p.id); return; }
              setClinicalFocus(f => ({ n: f.n + 1, id: p.id, action: k === 'dictar' ? 'dictate' : k === 'receta' ? 'recipe' : undefined }));
              setActiveModule('clinical');
            }}
          />
        )}

        {placeEdit && <PlaceEditor profile={settings} placeId={placeEdit} onSave={p => persist({ settings: p })} onClose={() => setPlaceEdit(null)} notify={notify} />}

        {showHelp && (
          <HelpModal name={settings.name} specialty={settings.specialty} notify={notify} onClose={() => setShowHelp(false)}
            onSeen={() => { if (!mailbox.admin) updateMailCount(false, 0); }} />
        )}

        {showSettings && (
          <SettingsModal
            profile={settings}
            onClose={() => setShowSettings(false)}
            onSave={p => {
              persist({ settings: p });
              notify('Configuración guardada.', 'success');
            }}
            onDownloadBackup={handleDownloadBackup}
            onRestore={handleRestore}
            onSync={() => syncNow(true)}
            lastBackupLabel={backupTick >= 0 ? lastBackupLabel() : ''}
            notify={notify}
            focus={settingsFocus}
          />
        )}

        {askLegal && !localAcceptance() && (
          <LegalGate onLater={() => setLegalLater(true)} onAccept={a => { persist({ settings: { ...settingsRef.current, legalAccepted: a } }); clearLocalAcceptance(); }} />
        )}
        {settled && !askLegal && settings.specialties === undefined && (
          <SpecialtyIntro initial={guessSpecialties(settings)} onSave={ids => {
            persist({ settings: applySpecialties(settingsRef.current, ids) });
            notify('Listo. Las fichas de sus pacientes siguen a su especialidad.', 'success');
          }} />
        )}
        {(askResearch || (settled && !askLegal && settings.specialties !== undefined && settings.researchMode === undefined)) && (
          <ResearchIntro onAnswer={yes => {
            persist({ settings: { ...settingsRef.current, researchMode: yes } });
            setAskResearch(false);
            if (yes) setShowPlan(true);
            else notify('Listo. Si cambia de idea, lo activa en Configuración.', 'info');
          }} />
        )}
        {showPlan && (
          <ResearchPlanModal patients={patients} profile={settings} onClose={() => setShowPlan(false)}
            onSave={plan => { persist({ settings: { ...settingsRef.current, researchPlan: plan } }); setShowPlan(false); notify('Estudio guardado.', 'success'); }}
            onExport={() => { setShowPlan(false); setShowResearch(true); }} />
        )}
        {showResearch && <ResearchExportModal patients={patients} profile={settings} onClose={() => setShowResearch(false)} notify={notify} />}

        <CalculatorsPanel onSaveProfile={p => persist({ settings: p })} />
        <GlobalDictation notify={notify} />
        {intakeSend ? (
          <IntakeSendModal name={intakeSend.name} phone={intakeSend.phone} notify={notify} onClose={() => setIntakeSend(null)}
            onFillHere={() => { setIntakeTablet(intakeSend); setIntakeSend(null); }} />
        ) : null}
        {intakeTablet ? (
          <IntakeTabletOverlay name={intakeTablet.name} phone={intakeTablet.phone} onClose={() => setIntakeTablet(null)}
            onDone={a => { setIntakeReview({ a, via: 'tablet', patientId: intakeTablet.patientId }); setIntakeTablet(null); }} />
        ) : null}
        {intakeReview && loadState === 'ready' ? (
          <IntakeImportModal answers={intakeReview.a} via={intakeReview.via} preferId={intakeReview.patientId} patients={patients}
            onClose={() => { clearArrivedIntake(); setIntakeReview(null); }}
            onApply={(p, isNew, changes) => {
              const list = latest.current.patients;
              handleSavePatients(isNew ? [p, ...list] : list.map(x => (x.id === p.id ? p : x)));
              clearArrivedIntake();
              const bk = intakeReview.a.booking;
              if (bk) {
                const now = new Date().toISOString();
                const list = latest.current.appointments;
                const appt: Appointment = {
                  id: newId('t'), date: bk.date, time: bk.time || '', placeId: bk.placeId || 'personal', patientId: p.id, name: p.fullName, phone: p.phone,
                  order: bk.time ? undefined : list.filter(x => !x.deleted && x.date === bk.date && x.placeId === bk.placeId).length + 1,
                  visitType: 'consulta', modality: 'presencial', notes: 'Pedido por internet', status: 'pendiente', createdAt: now, editedAt: now,
                };
                persist({ appointments: [...list, appt] });
                setConfirmAppt(appt);
              }
              setIntakeReview(null);
              notify(isNew ? `Ficha de ${p.fullName} creada con la ficha previa.` : `Ficha previa cargada en ${p.fullName}${changes.length ? ` (${changes.join(', ')})` : ''}.`, 'success');
              setClinicalFocus(f => ({ n: f.n + 1, id: p.id }));
              setActiveModule('clinical');
            }} />
        ) : null}
        {confirmAppt ? (
          <BookingConfirmModal appt={confirmAppt} onClose={() => setConfirmAppt(null)}
            onSave={a => persist({ appointments: latest.current.appointments.map(x => (x.id === a.id ? a : x)) })} />
        ) : null}
        {reviewIn && loadState === 'ready' ? (
          <ReviewImportModal answers={reviewIn} patients={patients} onClose={() => { clearArrivedReview(); setReviewIn(null); }}
            onSave={p => { handleSavePatients(latest.current.patients.map(x => (x.id === p.id ? p : x))); clearArrivedReview(); setReviewIn(null); notify(`Opinión de ${p.fullName} guardada. Está en Estadísticas.`, 'success'); }} />
        ) : null}
        <ToastStack toasts={toasts} />
      </div>
    </DoctorContext.Provider>
  );
}

function ToastStack({ toasts }: { toasts: Array<{ id: number; message: string; type: string }> }) {
  return (
    <div className="fixed top-14 right-4 z-[70] flex flex-col gap-2 pointer-events-none print:hidden">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl text-white font-medium text-xs max-w-sm ${
            t.type === 'error' ? 'bg-red-600' : t.type === 'success' ? 'bg-emerald-600' : 'bg-slate-800'
          }`}
        >
          {t.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
          {t.message}
        </div>
      ))}
    </div>
  );
}
