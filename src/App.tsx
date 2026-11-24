import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Stethoscope, HardHat, BedDouble, ArrowRight, HeartPulse, Settings, Download,
  AlertTriangle, CheckCircle, RefreshCw, CloudOff, Loader2, Cloud, LogIn,
} from 'lucide-react';
import { ClinicalApp } from './components/ClinicalApp';
import { OccupationalModule } from './components/OccupationalModule';
import { HospitalModule, HospitalFocus } from './components/HospitalModule';
import { SettingsModal } from './components/SettingsModal';
import type { Patient } from './types/clinical';
import type { CompanyPreset } from './types/occupational';
import { DoctorContext, DoctorProfile, mergeDoctor } from './config/doctor';
import {
  loadDb, saveDb, restoreDb, downloadBackup, normalizePatient, stripDemoData, DbSnapshot, onLocalChange,
} from './services/dbService';
import { DriveSync, RemoteChanges, SyncStatus } from './services/driveSync';
import { googleConfigured, savedEmail } from './services/googleAuth';
import { mergeById, mergePatient } from './utils/merge';
import { timeStr } from './utils/format';
import { backfillPatient } from './utils/episodes';

type Module = 'home' | 'clinical' | 'occupational' | 'hospital';
type SaveState = { state: 'idle' | 'saving' | 'saved' | 'error' | 'conflict'; at?: string; message?: string };
type Data = { patients: Patient[]; companies: CompanyPreset[]; settings: DoctorProfile };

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

export default function App() {
  const [activeModule, setActiveModule] = useState<Module>('home');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [companies, setCompanies] = useState<CompanyPreset[]>([]);
  const [settings, setSettings] = useState<DoctorProfile>(mergeDoctor());
  const [saveState, setSaveState] = useState<SaveState>({ state: 'idle' });
  const [showSettings, setShowSettings] = useState(false);
  const [hospitalFocus, setHospitalFocus] = useState<HospitalFocus | null>(null);
  const [hospitalKey, setHospitalKey] = useState(0);
  const openHospital = useCallback((f?: HospitalFocus) => {
    setHospitalFocus(f || null);
    setHospitalKey(k => k + 1);
    setActiveModule('hospital');
  }, []);
  const [backupTick, setBackupTick] = useState(0);
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; type: string }>>([]);

  const latest = useRef<Data>({ patients: [], companies: [], settings: mergeDoctor() });
  const revisionRef = useRef(0);
  const localVersion = useRef(0);
  const savedVersion = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);

  const applySnapshot = useCallback((snap: DbSnapshot) => {
    latest.current = { patients: snap.patients, companies: snap.companies, settings: snap.settings };
    revisionRef.current = snap.revision;
    localVersion.current = 0;
    savedVersion.current = 0;
    setPatients(snap.patients);
    setCompanies(snap.companies);
    setSettings(snap.settings);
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
      const next: Data = { ...latest.current, ...patch };
      latest.current = next;
      setPatients(next.patients);
      setCompanies(next.companies);
      setSettings(next.settings);
      localVersion.current += 1;
      flush();
    },
    [flush]
  );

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
    latest.current = { patients, companies, settings: nextSettings };
    setPatients(patients);
    setCompanies(companies);
    setSettings(nextSettings);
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

  // Sincroniza al abrir, cada minuto, al volver a la app, al recuperar internet y poco después de cada guardado.
  useEffect(() => {
    if (loadState !== 'ready' || !syncRef.current) return;
    if (savedEmail()) syncNow(false);
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const offChange = onLocalChange(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => syncNow(false), 4000);
    });
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible') syncNow(false);
    }, 60000);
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
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [loadState, syncNow]);

  // Una sola vez por paciente: los diagnósticos ya cargados pasan a su lista de antecedentes
  useEffect(() => {
    if (loadState !== 'ready') return;
    if (!patients.some(p => !p.antecedentsBackfilled)) return;
    persist({ patients: latest.current.patients.map(backfillPatient) });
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

  const handleSavePatients = useCallback((list: Patient[]) => persist({ patients: list }), [persist]);
  const handleSaveCompanies = useCallback((list: CompanyPreset[]) => persist({ companies: list }), [persist]);

  const handleDownloadBackup = () => {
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
    const snap = await restoreDb(json);
    applySnapshot(snap);
    setSaveState({ state: 'saved', at: timeStr() });
    notify(`Respaldo restaurado: ${snap.patients.length} pacientes.`, 'success');
    syncNow(false);
  };

  // ------------------------------------------------------------------
  // Pantallas de estado
  // ------------------------------------------------------------------
  if (loadState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 gap-3">
        <Loader2 className="animate-spin" size={22} /> Cargando MediGestión…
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
      <span className="text-amber-300 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Guardando…</span>
    ) : saveState.state === 'error' ? (
      <button onClick={() => flush()} className="text-red-300 flex items-center gap-1.5 font-bold" title={saveState.message}>
        <CloudOff size={13} /> No se pudo guardar — reintentar
      </button>
    ) : saveState.state === 'conflict' ? (
      <span className="text-red-300 font-bold">Datos desactualizados</span>
    ) : (
      <span className="text-emerald-300 flex items-center gap-1.5">
        <CheckCircle size={13} /> {saveState.state === 'saved' ? `Guardado ${saveState.at}` : 'Datos al día'}
      </span>
    );

  const syncBadge = !syncRef.current ? null : syncStatus.state === 'syncing' ? (
    <span className="text-sky-300 flex items-center gap-1.5" title={syncStatus.email}><Loader2 size={13} className="animate-spin" /> Sincronizando…</span>
  ) : syncStatus.state === 'ok' ? (
    <button onClick={() => syncNow(true)} className="text-sky-300 flex items-center gap-1.5" title={`Google Drive: ${syncStatus.email}. Clic para sincronizar ahora.`}>
      <Cloud size={13} /> {syncStatus.pending > 0 ? `${syncStatus.pending} por subir` : `Drive ${timeStr(new Date(syncStatus.at))}`}
    </button>
  ) : syncStatus.state === 'offline' ? (
    <span className="text-slate-400 flex items-center gap-1.5" title="Sin internet: se guarda en este equipo y se sube al volver la conexión.">
      <CloudOff size={13} /> Sin internet{syncStatus.pending > 0 ? ` (${syncStatus.pending} por subir)` : ''}
    </span>
  ) : syncStatus.state === 'error' ? (
    <button onClick={() => syncNow(true)} className="text-red-300 flex items-center gap-1.5 font-bold" title={syncStatus.message}>
      <CloudOff size={13} /> Error de Drive — reintentar
    </button>
  ) : (
    <button
      onClick={() => syncNow(true)}
      className="bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 font-sans"
      title="Guardar y sincronizar sus pacientes en su propio Google Drive"
    >
      <LogIn size={14} /> {syncStatus.state === 'needs-login' && syncStatus.email ? 'Reconectar Google' : 'Conectar Google Drive'}
    </button>
  );

  return (
    <DoctorContext.Provider value={settings}>
      <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
        <header className="bg-slate-950 text-white border-b border-slate-800 px-3.5 py-2.5 sticky top-0 z-40 flex flex-wrap items-center justify-between shadow-lg gap-2">
          <button onClick={() => setActiveModule('home')} className="flex items-center gap-3 text-left">
            <div className="h-8 w-8 bg-teal-500 rounded-lg flex items-center justify-center text-slate-950 font-extrabold text-sm">MG</div>
            <div>
              <span className="font-bold text-sm tracking-wide block leading-none">MediGestión PRO</span>
              <span className="text-[10px] text-slate-400 font-mono">
                {settings.name}{settings.license ? ` • RM ${settings.license}` : ''}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveModule('clinical')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${activeModule === 'clinical' ? 'bg-teal-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <Stethoscope size={14} /> Consultorio
            </button>
            <button
              onClick={() => setActiveModule('occupational')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${activeModule === 'occupational' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <HardHat size={14} /> Salud laboral
            </button>
            <button
              onClick={() => openHospital()}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${activeModule === 'hospital' ? 'bg-indigo-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <BedDouble size={14} /> Internación
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            {saveBadge}
            {syncBadge}
            <button
              onClick={() => setShowSettings(true)}
              className="bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 font-sans"
              title="Datos del médico, logo, firma y respaldos"
            >
              <Settings size={14} /> Configuración
            </button>
          </div>
        </header>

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
                Los datos fueron modificados desde otra pestaña o ventana. Para no pisar información, recargue los datos del disco. Use una sola pestaña de MediGestión.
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

        <main className="flex-1">
          {activeModule === 'home' && (
            <div className="max-w-5xl mx-auto p-6 md:p-12 flex flex-col justify-center min-h-[80vh]">
              <div className="text-center mb-8">
                <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">Gestión clínica y salud ocupacional</h1>
                <p className="text-sm text-slate-600 mt-2">
                  {patients.length} {patients.length === 1 ? 'paciente registrado' : 'pacientes registrados'} • {syncStatus.state === 'ok' || syncStatus.state === 'syncing' || syncStatus.state === 'offline' ? `Sincronizado con Google Drive (${syncStatus.email})` : 'Datos guardados en este equipo'}
                </p>
              </div>

              {backupIsOverdue() && patients.length > 0 && (
                <div className="max-w-4xl mx-auto w-full mb-6 bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-900">
                    <b>Respaldo pendiente.</b> Último respaldo descargado: {lastBackupLabel()}. Si la computadora falla, sin respaldo se pierden los pacientes.
                  </div>
                  <button onClick={handleDownloadBackup} className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5">
                    <Download size={14} /> Descargar respaldo
                  </button>
                </div>
              )}

              <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full">
                <button
                  onClick={() => setActiveModule('clinical')}
                  className="text-left bg-white border-2 border-slate-200 hover:border-teal-500 rounded-3xl p-8 shadow-sm hover:shadow-xl transition cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    <div className="h-16 w-16 bg-teal-50 text-teal-600 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-teal-600 group-hover:text-white transition">
                      <HeartPulse size={36} />
                    </div>
                    <span className="text-xs font-bold text-teal-700 tracking-wider uppercase font-mono">Consultorio</span>
                    <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-3">Atención médica al paciente</h2>
                    <p className="text-xs text-slate-600 leading-relaxed mb-5">
                      Fichas de pacientes, consulta con signos vitales y CIE-10, recetas, solicitud de estudios, resumen de consulta e historia clínica completa para imprimir en A4.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between font-bold text-teal-700 text-sm">
                    <span>Ingresar al consultorio</span>
                    <ArrowRight size={18} />
                  </div>
                </button>

                <button
                  onClick={() => setActiveModule('occupational')}
                  className="text-left bg-white border-2 border-slate-200 hover:border-amber-500 rounded-3xl p-8 shadow-sm hover:shadow-xl transition cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    <div className="h-16 w-16 bg-amber-50 text-amber-700 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-amber-600 group-hover:text-white transition">
                      <HardHat size={36} />
                    </div>
                    <span className="text-xs font-bold text-amber-800 tracking-wider uppercase font-mono">Salud ocupacional</span>
                    <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-3">Evaluación médica laboral</h2>
                    <p className="text-xs text-slate-600 leading-relaxed mb-5">
                      Ficha por bloques (ingreso, periódico, egreso), empresas guardadas, importación de nómina desde Excel y certificado de aptitud de 2 hojas A4 con doble firma.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between font-bold text-amber-800 text-sm">
                    <span>Ingresar a salud ocupacional</span>
                    <ArrowRight size={18} />
                  </div>
                </button>

                <button
                  onClick={() => openHospital()}
                  className="text-left bg-white border-2 border-slate-200 hover:border-indigo-500 rounded-3xl p-8 shadow-sm hover:shadow-xl transition cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    <div className="h-16 w-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-indigo-600 group-hover:text-white transition">
                      <BedDouble size={36} />
                    </div>
                    <span className="text-xs font-bold text-indigo-700 tracking-wider uppercase font-mono">Sanatorio</span>
                    <h2 className="text-2xl font-bold text-slate-900 mt-1 mb-3">Internación y pre-quirúrgico</h2>
                    <p className="text-xs text-slate-600 leading-relaxed mb-5">
                      Evolución diaria de internados, alta con órdenes de estudios y receta, constancia de internación y evaluación pre-operatoria, con membrete del sanatorio.
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between font-bold text-indigo-700 text-sm">
                    <span>Ingresar a internación</span>
                    <ArrowRight size={18} />
                  </div>
                </button>
              </div>
            </div>
          )}

          {activeModule === 'clinical' && (
            <ClinicalApp patients={patients} onSavePatients={handleSavePatients} notify={notify} onOpenHospital={openHospital} />
          )}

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
            lastBackupLabel={backupTick >= 0 ? lastBackupLabel() : ''}
            notify={notify}
          />
        )}

        <div className="fixed top-14 right-4 z-[70] flex flex-col gap-2 pointer-events-none print:hidden">
          {toasts.map(t => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl text-white font-medium text-xs max-w-sm ${
                t.type === 'error' ? 'bg-red-600' : t.type === 'success' ? 'bg-teal-600' : 'bg-slate-800'
              }`}
            >
              {t.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
              {t.message}
            </div>
          ))}
        </div>
      </div>
    </DoctorContext.Provider>
  );
}
