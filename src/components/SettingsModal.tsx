import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, Trash2, Download, RotateCcw, Save } from 'lucide-react';
import { getCurrency, getLang, isPt } from '../i18n';
import { COUNTRY_PRESETS, CountryCode, DoctorProfile, Letterhead } from '../config/doctor';
import { fileToResizedDataUrl } from '../utils/format';
import { AiEngineSettings } from './AiEngineSettings';
import { DeviceSettings } from './DeviceSettings';
import { StaffSettings } from './StaffSettings';
import { LegalLinks } from './Legal';
import { legalWhen } from '../data/legal';
import { InsurersEditor } from './InsurersEditor';
import { SpecialtyButtons } from './SpecialtyPicker';
import { applySpecialties } from '../config/specialties';
import { AccountsSection } from './AccountsAdmin';
import { LetterStylePicker } from './LetterStylePicker';

interface SettingsModalProps {
  profile: DoctorProfile;
  onClose: () => void;
  onSave: (p: DoctorProfile) => void;
  onDownloadBackup: () => void;
  onRestore: (json: unknown) => Promise<void>;
  onSync: () => void;
  lastBackupLabel: string;
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
  /** Sección a mostrar al abrir (ej. 'ia'). */
  focus?: string;
}

const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <label className="block text-xs">
    <span className="font-bold text-slate-700 block mb-1">{label}</span>
    {children}
    {hint ? <span className="text-[11px] text-slate-500 block mt-0.5">{hint}</span> : null}
  </label>
);

/** Botones de arriba para ir directo a cada parte de Configuración. */
const SECTIONS: Array<[string, string]> = [
  ['cfg-datos', 'Mis datos'], ['ajustes-seguros', 'Seguros y precios'], ['cfg-especialidad', 'Especialidades'],
  ['ajustes-membrete', 'Membretes'], ['cfg-ia', 'Motor de IA'], ['cfg-secretaria', 'Secretaria'], ['cfg-respaldos', 'Respaldos'], ['cfg-equipo', 'Este equipo'],
];

const inputCls = 'w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-sm';

export const SettingsModal: React.FC<SettingsModalProps> = ({ profile, onClose, onSave, onDownloadBackup, onRestore, onSync, lastBackupLabel, notify, focus }) => {
  useEffect(() => {
    if (focus === 'ia' || focus === 'seguros' || focus === 'membrete') setTimeout(() => document.getElementById(focus === 'ia' ? 'cfg-ia' : `ajustes-${focus}`)?.scrollIntoView({ block: 'start' }), 50);
  }, [focus]);
  const [form, setForm] = useState<DoctorProfile>(profile);
  const changed = JSON.stringify(form) !== JSON.stringify(profile);
  const saveAndClose = () => {
    // El equipo de trabajo se guarda en su propia sección: se conserva lo último guardado.
    onSave({ ...form, staff: profile.staff, sharedFileId: profile.sharedFileId });
    onClose();
  };
  const close = () => {
    if (changed && !window.confirm('Hay cambios sin guardar en Configuración (por ejemplo, seguros o precios). ¿Salir sin guardarlos?')) return;
    onClose();
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const [busy, setBusy] = useState(false);
  const restoreRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<DoctorProfile>) => setForm(prev => ({ ...prev, ...patch }));
  // Al elegir el país se sugieren sus textos legales (solo si estaban vacíos o eran los de otro país).
  const setCountry = (c: CountryCode) => setForm(prev => {
    const presets = Object.values(COUNTRY_PRESETS);
    const swap = (cur: string, k: 'legalHeader' | 'legalFooter') => (!cur.trim() || presets.some(p => p[k] === cur) ? COUNTRY_PRESETS[c][k] : cur);
    return { ...prev, country: c, legalHeader: swap(prev.legalHeader || '', 'legalHeader'), legalFooter: swap(prev.legalFooter || '', 'legalFooter') };
  });
  // Médico nuevo que eligió portugués: se sugiere Brasil (lo puede cambiar antes de guardar).
  useEffect(() => {
    if (!profile.country && isPt() && 'BR' in COUNTRY_PRESETS) setCountry('BR' as CountryCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickImage = async (file: File | undefined, key: 'logo' | 'signature') => {
    if (!file) return;
    try {
      const url = await fileToResizedDataUrl(file, key === 'logo' ? 500 : 700);
      set({ [key]: url } as Partial<DoctorProfile>);
    } catch (e: any) {
      notify(e?.message || 'No se pudo cargar la imagen.', 'error');
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const count = Array.isArray(json?.patients) ? json.patients.length : Array.isArray(json) ? json.length : 0;
      const ok = window.confirm(
        `Se van a UNIR los datos del archivo "${file.name}" (${count} pacientes) con los de este equipo.\n\nNo se borra ningún paciente: los que faltan se agregan y los que ya están se completan con lo del archivo.\n\n¿Continuar?`
      );
      if (!ok) return;
      setBusy(true);
      await onRestore(json);
      onClose();
    } catch (e: any) {
      notify(e?.message || 'El archivo no es un respaldo válido.', 'error');
    } finally {
      setBusy(false);
      if (restoreRef.current) restoreRef.current.value = '';
    }
  };

  const ImageBox: React.FC<{ label: string; value: string; k: 'logo' | 'signature'; hint: string }> = ({ label, value, k, hint }) => (
    <div className="border border-slate-200 rounded-xl p-3 space-y-2">
      <div className="font-bold text-xs text-slate-700">{label}</div>
      <div className="h-24 bg-slate-50 border border-dashed border-slate-300 rounded-lg flex items-center justify-center overflow-hidden">
        {value ? <img src={value} alt={label} className="max-h-24 max-w-full object-contain" /> : <span className="text-[11px] text-slate-400">Sin imagen</span>}
      </div>
      <div className="flex gap-2">
        <label className="flex-1 cursor-pointer bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5">
          <Upload size={13} /> Subir imagen
          <input type="file" accept="image/*" className="hidden" onChange={e => pickImage(e.target.files?.[0], k)} />
        </label>
        {value ? (
          <button onClick={() => set({ [k]: '' } as Partial<DoctorProfile>)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100" title="Quitar">
            <Trash2 size={14} />
          </button>
        ) : null}
      </div>
      <p className="text-[11px] text-slate-500">{hint}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10">
          <div className="bg-slate-900 text-white px-6 py-4 flex justify-between items-center">
            <div>
              <h2 className="font-bold text-base">Configuración del consultorio y respaldos</h2>
              <p className="text-xs text-slate-300" data-testid="version"><span>Versión publicada el</span> <span>{new Date(__BUILD_AT__).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
            </div>
            <button onClick={close} className="text-slate-300 hover:text-white p-1 rounded hover:bg-slate-800" aria-label="Cerrar">
              <X size={20} />
            </button>
          </div>
          <nav className="bg-white border-b border-slate-200 px-4 py-2 flex gap-1.5 overflow-x-auto" aria-label="Secciones de Configuración" data-testid="cfg-secciones">
            {SECTIONS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => jump(id)} className="shrink-0 text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-800">{label}</button>
            ))}
          </nav>
        </div>

        <div className="p-6 space-y-6">
          <section className="space-y-3 scroll-mt-32" id="cfg-datos">
            <h3 className="font-bold text-sm text-slate-900 border-b pb-1">Datos que salen impresos en recetas, informes y certificados</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="País donde atiende" hint="Sugiere los textos legales del certificado laboral y la lista de medicamentos (Brasil: RENAME, y también la de Paraguay). Puede cambiar los textos abajo.">
                <select className={inputCls} value={form.country || ''} onChange={e => setCountry(e.target.value as CountryCode)}>
                  <option value="" disabled>Elegir…</option>
                  {(Object.keys(COUNTRY_PRESETS) as CountryCode[]).map(c => <option key={c} value={c}>{COUNTRY_PRESETS[c].label}</option>)}
                </select>
              </Field>
              <Field label="Idioma de la app (Idioma do app)" hint="Cambia toda la pantalla, los documentos y el dictado por voz. Los datos de sus pacientes no se traducen.">
                <select className={inputCls} value={form.language || getLang()} onChange={e => set({ language: e.target.value as 'es' | 'pt' })}>
                  <option value="es" translate="no">Español</option>
                  <option value="pt" translate="no">Português (Brasil)</option>
                </select>
              </Field>
              <Field label="Moneda" hint="Para precios, cobros, caja y estadísticas. Cambiar la moneda no convierte los montos ya cargados.">
                <select className={inputCls} value={form.currency || (form.country === 'BR' ? 'BRL' : form.country ? 'PYG' : getCurrency())} onChange={e => set({ currency: e.target.value as 'PYG' | 'BRL' })}>
                  <option value="PYG" translate="no">Guaraníes / Guaranis (Gs.)</option>
                  <option value="BRL" translate="no">Reales / Reais (R$)</option>
                </select>
              </Field>
              <Field label="Nombre completo (con título)">
                <input className={inputCls} value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Ej.: Dra. Ana Souza" />
              </Field>
              <Field label="Especialidad">
                <input className={inputCls} value={form.specialty} onChange={e => set({ specialty: e.target.value })} placeholder="Ej.: Clínica médica" />
              </Field>
              <Field label="Registro profesional N°">
                <input className={inputCls} value={form.license} onChange={e => set({ license: e.target.value })} />
              </Field>
              <Field label="Título en certificados laborales">
                <input className={inputCls} value={form.occupationalTitle} onChange={e => set({ occupationalTitle: e.target.value })} />
              </Field>
              <Field label="Ciudad / país">
                <input className={inputCls} value={form.city} onChange={e => set({ city: e.target.value })} />
              </Field>
              <Field label="Dirección del consultorio">
                <input className={inputCls} value={form.address} onChange={e => set({ address: e.target.value })} placeholder="Calle y número" />
              </Field>
              <Field label="Teléfono">
                <input className={inputCls} value={form.phone} onChange={e => set({ phone: e.target.value })} />
              </Field>
              <Field label="Correo electrónico">
                <input className={inputCls} value={form.email} onChange={e => set({ email: e.target.value })} />
              </Field>
              <Field label={`Arancel de consulta por defecto (${(form.currency || (form.country === 'BR' ? 'BRL' : form.country ? 'PYG' : getCurrency())) === 'BRL' ? 'R$' : 'Gs.'})`}>
                <input type="number" step="any" className={inputCls} value={form.defaultFee} onChange={e => set({ defaultFee: Number(e.target.value) || 0 })} />
              </Field>
            </div>
            <div className="border-2 border-emerald-300 bg-emerald-50/50 rounded-xl p-3 scroll-mt-32" id="ajustes-seguros">
              <InsurersEditor value={form.insurers || []} onChange={v => set({ insurers: v })} />
            </div>
            <div className="border border-teal-200 bg-teal-50/40 rounded-xl p-3 space-y-2 scroll-mt-32" id="cfg-especialidad">
              <div>
                <div className="font-bold text-xs text-slate-800">Mis especialidades</div>
                <p className="text-[11px] text-slate-500">Deciden qué fichas ve en cada paciente (por ejemplo, la ficha estética o el seguimiento de crónicos), y qué calculadoras y documentos aparecen primero. La primera que marque es la principal. Si quita una, lo ya cargado en sus pacientes no se borra.</p>
              </div>
              <SpecialtyButtons value={form.specialties || []} onChange={v => setForm(f => applySpecialties(f, v))} />
            </div>
            <AccountsSection />
            <label className="flex items-start gap-2 text-sm bg-teal-50/60 border border-teal-200 rounded-xl p-3 cursor-pointer">
              <input type="checkbox" className="mt-0.5 accent-teal-700" checked={!!form.researchMode} onChange={e => set({ researchMode: e.target.checked })} />
              <span><b>Hago estudios científicos con mis pacientes.</b> Agrega en la consulta y en la internación la "Ficha basal" y los "Datos para el estudio" (dolor, Glasgow, días de evolución…), y en Inicio el panel "Mi estudio" con el Excel anónimo. Si lo desmarca, lo cargado no se borra: solo se oculta.</span>
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Línea legal en la cabecera del certificado laboral" hint="Verifique que la normativa citada sea la que usted necesita.">
                <input className={inputCls} value={form.legalHeader} onChange={e => set({ legalHeader: e.target.value })} />
              </Field>
              <Field label="Línea legal al pie del certificado laboral">
                <input className={inputCls} value={form.legalFooter} onChange={e => set({ legalFooter: e.target.value })} />
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <ImageBox label="Logo del consultorio (opcional)" value={form.logo} k="logo" hint="Aparece arriba a la izquierda en los documentos." />
              <ImageBox label="Firma y sello escaneados (opcional)" value={form.signature} k="signature" hint="Foto o escaneo de su firma/sello sobre fondo claro. Se imprime sobre la línea de firma. Si lo deja vacío, firma a mano." />
            </div>
            <LetterStylePicker form={form} onChange={letterStyle => set({ letterStyle })} />
            <div className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-xs text-slate-800">Membretes de sanatorios / instituciones</div>
                  <p className="text-[11px] text-slate-500">Al imprimir se elige entre su membrete personal y estos. Suba el logo del sanatorio aquí.</p>
                </div>
                <button
                  onClick={() => set({ letterheads: [...(form.letterheads || []), { id: 'lh' + Date.now(), name: 'Nuevo sanatorio', title: '', lines: '', logo: '', logoRight: '' }] })}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                >+ Agregar</button>
              </div>
              {(form.letterheads || []).map(l => {
                const upd = (patch: Partial<Letterhead>) => set({ letterheads: form.letterheads.map(x => (x.id === l.id ? { ...x, ...patch } : x)) });
                const pick = async (file: File | undefined, key: 'logo' | 'logoRight') => {
                  if (!file) return;
                  try { upd({ [key]: await fileToResizedDataUrl(file, 1000) } as Partial<Letterhead>); } catch (e: any) { notify(e?.message || 'No se pudo cargar la imagen.', 'error'); }
                };
                return (
                  <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                    <div className="grid sm:grid-cols-2 gap-2">
                      <Field label="Nombre en la lista"><input className={inputCls} value={l.name} onChange={e => upd({ name: e.target.value })} /></Field>
                      <Field label="Título grande del encabezado"><input className={inputCls} value={l.title} onChange={e => upd({ title: e.target.value })} placeholder="Ej.: SANATORIO CLINIC CENTER" /></Field>
                    </div>
                    <Field label="Líneas debajo del título (una por renglón)"><textarea rows={2} className={inputCls} value={l.lines} onChange={e => upd({ lines: e.target.value })} /></Field>
                    <div className="grid grid-cols-2 gap-2">
                      {([['logo', 'Logo izquierdo / banner'], ['logoRight', 'Logo derecho']] as const).map(([k, lab]) => (
                        <div key={k} className="space-y-1">
                          <div className="text-[11px] font-bold text-slate-600">{lab}</div>
                          <div className="h-14 bg-slate-50 border border-dashed border-slate-300 rounded flex items-center justify-center overflow-hidden">
                            {l[k] ? <img src={l[k]} alt="" className="max-h-14 max-w-full object-contain" /> : <span className="text-[10px] text-slate-400">Sin imagen</span>}
                          </div>
                          <div className="flex gap-1">
                            <label className="flex-1 cursor-pointer bg-slate-900 text-white text-[11px] font-bold px-2 py-1 rounded text-center">Subir
                              <input type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0], k)} />
                            </label>
                            {l[k] ? <button onClick={() => upd({ [k]: '' } as Partial<Letterhead>)} className="px-2 border border-slate-300 rounded text-slate-600"><Trash2 size={12} /></button> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="text-right">
                      <button onClick={() => { if (window.confirm(`¿Quitar el membrete "${l.name}"?`)) set({ letterheads: form.letterheads.filter(x => x.id !== l.id) }); }} className="text-xs font-bold text-red-600">Quitar este membrete</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                onClick={saveAndClose}
                className="bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs px-5 py-2 rounded-xl flex items-center gap-1.5 shadow"
              >
                <Save size={14} /> Guardar configuración
              </button>
            </div>
          </section>

          <section className="space-y-1" data-testid="cfg-legal">
            <h3 className="font-bold text-sm text-slate-900 border-b pb-1">Privacidad y términos</h3>
            <LegalLinks className="pt-1" />
            {profile.legalAccepted ? <p className="text-xs text-slate-500">Aceptados el <span translate="no">{legalWhen(profile.legalAccepted.at)}</span></p> : null}
          </section>

          <div className="scroll-mt-32" id="cfg-ia"><AiEngineSettings notify={notify} /></div>

          <div className="scroll-mt-32" id="cfg-secretaria"><StaffSettings profile={profile} onSave={onSave} notify={notify} /></div>

          <section className="space-y-3 scroll-mt-32" id="cfg-respaldos">
            <h3 className="font-bold text-sm text-slate-900 border-b pb-1">Respaldos</h3>
            <p className="text-xs text-slate-600">
              Si conectó Google Drive, sus datos se copian solos a su cuenta. Igual conviene <b>descargar un respaldo a un pendrive al menos una vez por semana</b>. Para pasar sus pacientes desde MediGestión o desde otro equipo, use "Importar respaldo" con el archivo descargado: se une con lo que ya hay, no borra nada.
            </p>
            <p className="text-xs text-slate-500">Último respaldo descargado: <b>{lastBackupLabel}</b></p>
            <div className="flex flex-wrap gap-2">
              <button onClick={onDownloadBackup} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5">
                <Download size={14} /> Descargar respaldo ahora
              </button>
              <label className={`cursor-pointer bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 ${busy ? 'opacity-50 pointer-events-none' : ''}`}>
                <RotateCcw size={14} /> Importar respaldo (se une, no borra)…
                <input ref={restoreRef} type="file" accept=".json,application/json" className="hidden" onChange={e => handleRestoreFile(e.target.files?.[0])} />
              </label>
            </div>
          </section>

          <DeviceSettings notify={notify} onSync={onSync} onDownloadBackup={onDownloadBackup} />
        </div>
        {changed ? (
          <div className="sticky bottom-0 z-10 bg-amber-50 border-t border-amber-300 px-6 py-3 flex items-center justify-between gap-3" data-testid="cfg-sin-guardar">
            <span className="text-xs font-semibold text-amber-900">Tiene cambios sin guardar.</span>
            <button onClick={saveAndClose} className="bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs px-5 py-2 rounded-xl flex items-center gap-1.5 shadow"><Save size={14} /> Guardar configuración</button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
