import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Loader2, Pencil, Sparkles, Trash2 } from 'lucide-react';
import type { Attachment, Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { getFile } from '../services/attachments';
import { clinicalEngines, loadAiPrefs } from '../services/aiEngines';
import { logAccess } from '../services/accessLog';
import { tr } from '../i18n';
import { todayStr } from '../utils/format';
import { STUDIES, aliveReports, checkAgainstDictation, guessStudy, notMentioned, organizeReport, reportOf, saveReport, studyLabel } from '../data/imageReport';
import type { AiCheck, ImageReport, StudyId } from '../data/imageReport';
import { anonymize } from './ConsultDictation';
import { DictateButton } from './DictateButton';
import { DocumentModal } from './DocumentModal';
import { ModalShell } from './HospitalShared';
import { openAiSettings } from './AiPanel';
import { ImageReportDocument } from './documents/ImageReportDocument';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;

const GROUPS = [...new Set(STUDIES.map(s => s.group))];
const field = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500';
const lbl = 'block text-xs font-bold text-slate-700 mb-1';
const btn = 'px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50';

function blank(a: Attachment | undefined): ImageReport {
  const now = new Date().toISOString();
  return {
    id: `inf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    attachmentIds: a ? [a.id] : [], study: guessStudy(a?.note || ''), date: a?.date || todayStr(),
    region: '', reason: '', dictation: '', findings: '', impression: '', suggestions: '',
    status: 'borrador', createdAt: now, editedAt: now,
  };
}

/** La foto del estudio, solo para que el médico la mire mientras dicta. No sale del equipo. */
const StudyImage: React.FC<{ a?: Attachment; patientId: string }> = ({ a, patientId }) => {
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!a) return;
    let alive = true, made = '';
    setUrl(''); setErr('');
    getFile(a.id, patientId)
      .then(b => { if (alive) { made = URL.createObjectURL(b); setUrl(made); } })
      .catch(e => alive && setErr((e as Error)?.message || String(e)));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [a?.id, patientId]);
  if (!a) return <p className="text-xs text-slate-500">La imagen de este informe se borró de la ficha.</p>;
  if (err) return <p className="text-xs text-red-700">{err}</p>;
  if (!url) return <div className="h-40 rounded-xl bg-slate-900 flex items-center justify-center"><Loader2 size={24} className="animate-spin text-white/70" /></div>;
  if (!/^image\//.test(a.type)) return <a href={url} target="_blank" rel="noreferrer" className={btn + ' border border-slate-300 text-slate-700 bg-white'}><FileText size={15} /> Abrir el archivo del estudio</a>;
  return (
    <button type="button" onClick={() => setBig(!big)} className="block w-full rounded-xl bg-slate-900 overflow-hidden" title={big ? 'Achicar' : 'Agrandar'} aria-label={big ? 'Achicar' : 'Agrandar'}>
      <img src={url} alt="Imagen del estudio" className={'w-full object-contain ' + (big ? '' : 'max-h-56')} />
    </button>
  );
};

/**
 * Informe de imagen: el médico mira y dicta, la IA ordena su texto (si él quiere), él corrige y confirma.
 * El borrador no se puede imprimir, bajar ni enviar.
 */
export const ImageReportModal: React.FC<{
  patient: Patient;
  attachment?: Attachment;
  /** Informe ya existente (si no, se busca el de ese adjunto). */
  reportId?: string;
  onChange: (list: ImageReport[]) => void;
  onClose: () => void;
  notify: Notify;
}> = ({ patient, attachment, reportId, onChange, onClose, notify }) => {
  const profile = useDoctor();
  const stored = reportId ? aliveReports(patient).find(r => r.id === reportId) : attachment ? reportOf(patient, attachment.id) : undefined;
  const [r, setR] = useState<ImageReport>(() => stored || blank(attachment));
  const [editing, setEditing] = useState(stored?.status !== 'confirmado');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<AiCheck | null>(null);
  const [prefs, setPrefs] = useState(loadAiPrefs);
  useEffect(() => {
    const h = () => setPrefs(loadAiPrefs());
    window.addEventListener('careapp:ai-prefs', h);
    return () => window.removeEventListener('careapp:ai-prefs', h);
  }, []);
  const engine = clinicalEngines(prefs)[0];
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const image = attachment || (patient.attachments || []).find(a => !a.deleted && r.attachmentIds.includes(a.id));
  const patch = (p: Partial<ImageReport>) => { setR(x => ({ ...x, ...p })); setDirty(true); };
  const group = STUDIES.find(s => s.id === r.study)?.group;
  const inGroup = STUDIES.filter(s => s.group === group);
  const hasText = !!(r.findings.trim() || r.impression.trim());
  const missing = useMemo(() => notMentioned(r.study, [r.dictation, r.findings, r.impression].join('\n')), [r.study, r.dictation, r.findings, r.impression]);

  const canReplace = () => !hasText || window.confirm(tr('El informe ya tiene texto. ¿Reemplazarlo por el dictado?'));

  const noStudy = () => { if (r.study !== 'otro' || r.studyName?.trim()) return false; notify('Elija el estudio o escriba su nombre.', 'error'); return true; };
  const organize = async () => {
    if (!engine || noStudy()) return;
    if (r.dictation.trim().length < 10) return notify('Dicte o escriba primero lo que ve en el estudio.', 'error');
    if (!canReplace()) return;
    setBusy(true); setCheck(null);
    const sent = r.dictation;
    try {
      const { text, source } = await organizeReport(engine, studyLabel(r), anonymize(sent, patient));
      if (!alive.current) return;
      patch({
        region: r.region.trim() || text.region, reason: r.reason.trim() || text.reason,
        findings: text.findings, impression: text.impression, suggestions: text.suggestions,
        ai: { source, at: new Date().toISOString() },
      });
      setCheck(checkAgainstDictation(anonymize(sent, patient), [text.region, text.reason, text.findings, text.impression, text.suggestions].join('\n'), studyLabel(r)));
      notify('Informe ordenado. Revíselo antes de confirmar.', 'success');
    } catch (e) {
      if (alive.current) notify((e as Error)?.message || String(e), 'error');
    } finally { if (alive.current) setBusy(false); }
  };
  const withoutAi = () => {
    if (!r.dictation.trim() || !canReplace()) return;
    patch({ findings: r.dictation.trim(), impression: '', suggestions: '', ai: undefined });
    setCheck(null);
  };

  const store = (next: ImageReport) => {
    const list = saveReport(patient.imageReports, next);
    onChange(list);
    setR(list.find(x => x.id === next.id)!);
    setDirty(false);
  };
  const saveDraft = () => {
    store({ ...r, status: 'borrador', confirmedAt: undefined, confirmedBy: undefined });
    notify('Borrador guardado en la ficha.', 'success');
    onClose();
  };
  const confirm = () => {
    if (noStudy()) return;
    if (!r.findings.trim()) return notify('Falta escribir los hallazgos.', 'error');
    store({ ...r, status: 'confirmado', confirmedAt: new Date().toISOString(), confirmedBy: profile.name });
    logAccess('Confirmó informe de imagen', { patientId: patient.id, patient: patient.fullName, detail: studyLabel(r) });
    setCheck(null); setEditing(false);
    notify('Informe confirmado y guardado en la ficha.', 'success');
  };
  const remove = () => {
    if (!window.confirm(tr('¿Borrar este borrador?'))) return;
    onChange((patient.imageReports || []).map(x => (x.id === r.id ? { ...x, deleted: true, editedAt: new Date().toISOString() } : x)));
    onClose();
  };
  const close = () => { if (!dirty || window.confirm(tr('Hay cambios sin guardar en el informe. ¿Cerrar igual?'))) onClose(); };

  if (!editing) {
    const label = `Informe - ${studyLabel(r)}`;
    return (
      <DocumentModal
        title="Informe de imagen" subtitle={patient.fullName} onClose={onClose}
        document={<ImageReportDocument patient={patient} profile={profile} report={r} />}
        fileTitle={`${label} - ${patient.fullName}`}
        sendTo={{ name: patient.fullName, phone: patient.phone, what: 'el informe de su estudio' }}
        extraActions={<button type="button" onClick={() => setEditing(true)} className={btn + ' border border-slate-300 text-slate-700 bg-white hover:bg-slate-50'}><Pencil size={14} /> Corregir</button>}
      />
    );
  }

  const area = (key: 'findings' | 'impression' | 'suggestions', label: string, rows: number, hint: string) => (
    <div>
      <div className="flex items-center justify-between"><label htmlFor={`inf-${key}`} className={lbl}>{label}</label>
        <DictateButton value={r[key]} onChange={v => patch({ [key]: v })} label={label} onError={m => notify(m, 'error')} /></div>
      <textarea id={`inf-${key}`} rows={rows} value={r[key]} placeholder={hint} onChange={e => patch({ [key]: e.target.value })} className={field} />
    </div>
  );

  return (
    <ModalShell title="Informe de imagen" onClose={close} wide footer={
      <>
        {stored?.status === 'borrador' && !stored.versions?.length ? <button type="button" onClick={remove} className={btn + ' text-red-600 hover:bg-red-50 mr-auto'}><Trash2 size={14} /> Borrar borrador</button> : null}
        <button type="button" onClick={saveDraft} disabled={busy} className={btn + ' border border-slate-300 text-slate-700 bg-white hover:bg-slate-50'}>Guardar borrador</button>
        <button type="button" onClick={confirm} disabled={busy || !r.findings.trim()} className={btn + ' bg-emerald-700 hover:bg-emerald-800 text-white'}><CheckCircle2 size={15} /> Confirmar y firmar</button>
      </>
    }>
      <p className="text-xs text-slate-500 -mt-1">{patient.fullName}</p>
      {stored?.status === 'confirmado' ? <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">Está corrigiendo un informe ya confirmado. La versión anterior queda guardada.</p> : null}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" data-testid="informe-imagen">
        <div className="space-y-4">
          <div>
            <span className={lbl}>1. Estudio</span>
            <div className="flex flex-wrap gap-1.5">
              {GROUPS.map(g => (
                <button key={g} type="button" aria-pressed={g === group} onClick={() => { if (g !== group) patch({ study: STUDIES.find(s => s.group === g)!.id }); }}
                  className={'px-3 py-2 rounded-full border text-xs font-bold ' + (g === group ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-slate-300 text-slate-700')}>{g}</button>
              ))}
            </div>
            {inGroup.length > 1 ? (
              <select aria-label="Tipo de radiografía" value={r.study} onChange={e => patch({ study: e.target.value as StudyId })} className={field + ' mt-2'}>
                {inGroup.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            ) : null}
            {r.study === 'otro' ? <input aria-label="Nombre del estudio" placeholder="Nombre del estudio" value={r.studyName || ''} onChange={e => patch({ studyName: e.target.value })} className={field + ' mt-2'} /> : null}
          </div>
          <StudyImage a={image} patientId={patient.id} />
          <div className="grid grid-cols-2 gap-3">
            <label><span className={lbl}>Zona y posición</span><input value={r.region} onChange={e => patch({ region: e.target.value })} placeholder="Ej.: frente y perfil" className={field} /></label>
            <label><span className={lbl}>Fecha del estudio</span><input value={r.date} onChange={e => patch({ date: e.target.value })} placeholder="dd/mm/aaaa" className={field} /></label>
          </div>
          <label className="block"><span className={lbl}>Motivo del pedido</span><input value={r.reason} onChange={e => patch({ reason: e.target.value })} className={field} /></label>
          <div>
            <label htmlFor="inf-dictado" className={lbl}>2. Lo que usted ve</label>
            <div className="relative">
              <textarea id="inf-dictado" rows={6} value={r.dictation} onChange={e => patch({ dictation: e.target.value })} placeholder="Toque el micrófono y dicte lo que ve, o escríbalo aquí." className={field + ' pr-12'} />
              <div className="absolute top-2 right-2"><DictateButton value={r.dictation} onChange={v => patch({ dictation: v })} label="el informe" onError={m => notify(m, 'error')} /></div>
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {engine ? (
                <button type="button" onClick={() => void organize()} disabled={busy || !r.dictation.trim()} className={btn + ' bg-violet-700 hover:bg-violet-800 text-white'}>
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {busy ? 'Ordenando…' : 'Ordenar con IA'}
                </button>
              ) : <button type="button" onClick={openAiSettings} className={btn + ' border border-violet-300 text-violet-800 bg-white'}>Elegir IA</button>}
              <button type="button" onClick={withoutAi} disabled={busy || !r.dictation.trim()} className={btn + ' border border-slate-300 text-slate-700 bg-white hover:bg-slate-50'}>Pasar sin IA</button>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">La IA recibe solo su texto, sin nombre ni C.I. No recibe la imagen ni opina sobre ella.</p>
          </div>
        </div>

        <div className="space-y-3 bg-white rounded-xl border border-slate-200 p-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm text-slate-900">3. Revise el informe</span>
            <span className="text-[11px] font-bold text-red-700 border border-dashed border-red-400 rounded px-2 py-0.5">Borrador, no válido</span>
          </div>
          {area('findings', 'Hallazgos', 7, 'Un hallazgo por renglón')}
          {area('impression', 'Impresión', 3, 'Su conclusión')}
          {area('suggestions', 'Sugerencias', 2, 'Controles u otros estudios')}
          {check && (check.added.length > 0 || check.lost.length > 0) ? (
            <div className="text-xs bg-red-50 border border-red-200 text-red-900 rounded-lg px-3 py-2 space-y-1" data-testid="informe-control">
              <div className="font-bold flex items-center gap-1"><AlertTriangle size={14} /> Compare con su dictado</div>
              {check.added.length ? <div><span>No estaba en su dictado:</span> <b>{check.added.join(' · ')}</b></div> : null}
              {check.lost.length ? <div><span>Falta en el informe:</span> <b>{check.lost.join(' · ')}</b></div> : null}
            </div>
          ) : null}
          {missing.length && (r.dictation.trim() || hasText) ? (
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2" data-testid="informe-faltan">
              <b>Usted no mencionó:</b> <span>{missing.join(' · ')}</span>
              <div className="mt-1">No se agregan al informe. Díctelos si quiere que figuren.</div>
            </div>
          ) : null}
          {r.ai ? <p className="text-[11px] text-slate-500"><span>Texto ordenado con ayuda de IA:</span> <span>{r.ai.source}</span></p> : null}
          {r.versions?.length ? (
            <details className="text-xs text-slate-700">
              <summary className="font-bold cursor-pointer">Versiones anteriores</summary>
              {[...r.versions].reverse().map((v, i) => (
                <div key={i} className="mt-2 border-l-2 border-slate-200 pl-2 whitespace-pre-wrap">
                  <div className="font-semibold">{v.confirmedAt ? new Date(v.confirmedAt).toLocaleString('es-PY') : ''} {v.confirmedBy}</div>
                  {[v.findings, v.impression, v.suggestions].filter(Boolean).join('\n')}
                </div>
              ))}
            </details>
          ) : null}
        </div>
      </div>
    </ModalShell>
  );
};
