import React, { useMemo, useState } from 'react';
import { Sparkles, RotateCcw, X, Plus, Loader2 } from 'lucide-react';
import type { ClinicalDiagnosis, Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { doctorSpecialties } from '../config/specialties';
import { DocumentModal } from './DocumentModal';
import type { PlaceRef } from '../config/letterhead';
import { ReferralDocument, ReferralPanel } from './PatientPapers';
import type { ReferralChoice } from './PatientPapers';
import { REFERRAL_TARGETS, referralTargetsFor } from '../data/referrals';
import { CieTextInput } from './HospitalShared';
import { dxKey } from '../utils/episodes';
import {
  askReferralSummary, draftStudies, draftSummary, otherPathologies, parseDx, referralPrompt,
} from '../data/referralSummary';
import type { ReferralContext } from '../data/referralSummary';

/**
 * Interconsulta / derivación a otra especialidad, con su propio botón en la consulta y en la internación.
 *  - «Remisión por»: el diagnóstico (CIE-10) por el que se lo envía (se ofrecen los de hoy).
 *  - «Antecedentes patológicos»: el resto de sus patologías con CIE-10 (se completan solas).
 *  - Resumen clínico: se arma solo con la anamnesis de hoy; con «Resumen con IA» lo redacta la IA de la app.
 *    Siempre es un borrador: el médico lo corrige antes de imprimir o enviar.
 */
export const ReferralModal: React.FC<{
  patient: Patient;
  context: ReferralContext;
  /** Lugar de la consulta o de la internación (decide el membrete). */
  place: PlaceRef;
  onRememberPlace?: (placeId: string) => void;
  onClose: () => void;
  notify?: (m: string, t?: 'info' | 'success' | 'error') => void;
}> = ({ patient, context, place, onRememberPlace, onClose, notify }) => {
  const profile = useDoctor();
  const targets = useMemo(() => referralTargetsFor(doctorSpecialties(profile)), [profile]);
  const firstTarget = targets[0]?.id || 'otra';
  const labelOf = (c: ReferralChoice) => { const t = REFERRAL_TARGETS.find(x => x.id === c.target); return t?.id === 'otra' ? (c.otherName.trim() || 'el especialista') : t?.label || ''; };

  const [choice, setChoiceRaw] = useState<ReferralChoice>(() => {
    const reasonDx = context.todayDx.slice(0, 1);
    const base: ReferralChoice = { target: firstTarget, otherName: '', reasons: [], otherReason: '', question: '', urgent: false, reasonDx };
    return {
      ...base,
      otherDx: otherPathologies(patient, context, reasonDx),
      summary: draftSummary(patient, context, labelOf(base), reasonDx),
      studies: draftStudies(patient, context, firstTarget),
    };
  });
  const [studiesText, setStudiesText] = useState(() => (choice.studies || []).join('\n'));
  const [source, setSource] = useState<'auto' | 'edited' | string>('auto');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [dxSearch, setDxSearch] = useState('');

  /** Cambios en especialidad o «Remisión por»: si el resumen sigue siendo el automático, se rehace. */
  const setChoice = (c: ReferralChoice) => {
    const reasonChanged = c.reasonDx !== choice.reasonDx;
    const targetChanged = c.target !== choice.target || c.otherName !== choice.otherName;
    let next = c;
    if (reasonChanged) next = { ...next, otherDx: otherPathologies(patient, context, next.reasonDx || []) };
    if (source === 'auto' && (reasonChanged || targetChanged)) {
      next = { ...next, summary: draftSummary(patient, context, labelOf(next), next.reasonDx || []) };
      if (c.target !== choice.target) { const st = draftStudies(patient, context, c.target); next = { ...next, studies: st }; setStudiesText(st.join('\n')); }
    }
    setChoiceRaw(next);
  };

  const reasonKeys = new Set((choice.reasonDx || []).map(d => dxKey(d)));
  const suggestions: ClinicalDiagnosis[] = [...context.todayDx, ...(choice.otherDx || [])].filter((d, i, a) => d.name && !reasonKeys.has(dxKey(d)) && a.findIndex(x => dxKey(x) === dxKey(d)) === i);
  const addReason = (d: ClinicalDiagnosis) => { if (!d.name || reasonKeys.has(dxKey(d))) return; setChoice({ ...choice, reasonDx: [...(choice.reasonDx || []), d] }); };
  const removeReason = (d: ClinicalDiagnosis) => setChoice({ ...choice, reasonDx: (choice.reasonDx || []).filter(x => dxKey(x) !== dxKey(d)) });
  const removeOther = (d: ClinicalDiagnosis) => setChoiceRaw({ ...choice, otherDx: (choice.otherDx || []).filter(x => dxKey(x) !== dxKey(d)) });

  const remake = () => {
    const st = draftStudies(patient, context, choice.target);
    setChoiceRaw({ ...choice, summary: draftSummary(patient, context, labelOf(choice), choice.reasonDx || []), studies: st });
    setStudiesText(st.join('\n'));
    setSource('auto'); setErr('');
  };

  const runAi = async () => {
    setBusy(true); setErr('');
    try {
      const reasons = [...choice.reasons, ...(choice.otherReason.trim() ? [choice.otherReason.trim()] : [])];
      const prompt = referralPrompt(patient, context, labelOf(choice), choice.reasonDx || [], choice.otherDx || [], reasons, choice.question);
      const r = await askReferralSummary(prompt);
      const studies = r.studies.length ? r.studies : choice.studies || [];
      setChoiceRaw({ ...choice, summary: r.summary || choice.summary, studies, question: r.question || choice.question });
      setStudiesText(studies.join('\n'));
      setSource(r.source);
      notify?.('Resumen armado. Revíselo antes de imprimir o enviar.', 'success');
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally { setBusy(false); }
  };

  const chip = 'inline-flex items-center gap-1 px-2 py-1 rounded-full border text-xs';
  const panel = (
    <div className="space-y-4 text-sm" data-testid="interconsulta-panel">
      <ReferralPanel choice={choice} setChoice={setChoice} targets={targets} />

      <div className="border-t border-slate-200 pt-3 space-y-2">
        <div className="font-semibold text-slate-700">Remisión por (CIE-10)</div>
        <div className="flex flex-wrap gap-1.5">
          {(choice.reasonDx || []).map(d => (
            <span key={dxKey(d)} className={chip + ' bg-teal-600 text-white border-teal-600'}>
              {d.code && <b className="font-mono">{d.code}</b>} {d.name}
              <button type="button" onClick={() => removeReason(d)} aria-label="Quitar"><X size={12} /></button>
            </span>
          ))}
          {!(choice.reasonDx || []).length && <span className="text-xs text-slate-500">Elija el diagnóstico por el que lo envía.</span>}
        </div>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.slice(0, 8).map(d => (
              <button key={dxKey(d)} type="button" onClick={() => addReason(d)} className={chip + ' bg-white text-slate-700 border-slate-300 hover:border-teal-400'}>
                <Plus size={12} /> {d.code && <b className="font-mono">{d.code}</b>} {d.name}
              </button>
            ))}
          </div>
        )}
        <CieTextInput value={dxSearch} placeholder="Buscar otro diagnóstico o código CIE-10…" ariaLabel="Remisión por: buscar CIE-10"
          onChange={v => { const d = parseDx(v); if (d.code) { addReason(d); setDxSearch(''); } else setDxSearch(v); }} />
      </div>

      <div className="space-y-1.5">
        <div className="font-semibold text-slate-700">Antecedentes patológicos (CIE-10)</div>
        <div className="flex flex-wrap gap-1.5">
          {(choice.otherDx || []).map(d => (
            <span key={dxKey(d)} className={chip + ' bg-slate-100 text-slate-800 border-slate-200'}>
              {d.code && <b className="font-mono">{d.code}</b>} {d.name}
              <button type="button" onClick={() => removeOther(d)} aria-label="Quitar"><X size={12} /></button>
            </span>
          ))}
          {!(choice.otherDx || []).length && <span className="text-xs text-slate-500">Sin otras patologías en la ficha.</span>}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-3 space-y-2">
        <div className="space-y-1.5">
          <div className="font-semibold text-slate-700">Resumen clínico</div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={remake} className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold flex items-center gap-1 hover:bg-slate-50 whitespace-nowrap" title="Vuelve a armar el resumen con lo escrito hoy, sin IA"><RotateCcw size={12} /> Sin IA</button>
            <button type="button" onClick={runAi} disabled={busy} data-testid="interconsulta-ia"
              className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              title="La IA que usted eligió en Configuración redacta el resumen con la anamnesis de hoy, el motivo de la remisión, los antecedentes y los estudios">
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Resumen con IA
            </button>
          </div>
        </div>
        <textarea rows={8} className="w-full border border-slate-300 rounded-lg px-2 py-1.5" value={choice.summary || ''}
          onChange={e => { setChoiceRaw({ ...choice, summary: e.target.value }); if (source === 'auto') setSource('edited'); }} data-testid="interconsulta-resumen" />
        <label className="block">
          <span className="font-semibold text-slate-700">Estudios (uno por renglón)</span>
          <textarea rows={5} className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs" value={studiesText}
            onChange={e => { setStudiesText(e.target.value); setChoiceRaw({ ...choice, studies: e.target.value.split('\n').map(x => x.trim()).filter(Boolean) }); if (source === 'auto') setSource('edited'); }} />
        </label>
        {err && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1.5">{err} Queda el resumen armado sin IA.</p>}
        <p className="text-[11px] text-slate-500">
          {source === 'auto' ? `Armado sin IA con ${context.from === 'internacion' ? 'la internación' : context.from === 'ficha' ? 'la última consulta' : 'la consulta de hoy'}.`
            : source === 'edited' ? 'Corregido por usted.' : `Redactado por ${source}.`}{' '}
          Es un borrador: revíselo antes de imprimir o enviar. A la IA no se manda el nombre ni la C.I.
        </p>
      </div>
    </div>
  );

  const label = `Interconsulta a ${labelOf(choice)}`;
  return (
    <DocumentModal
      title="Interconsulta"
      subtitle={patient.fullName}
      onClose={onClose}
      document={<ReferralDocument patient={patient} profile={profile} choice={choice} />}
      place={place}
      onRememberPlace={onRememberPlace}
      sidePanel={panel}
      fileTitle={`${label} - ${patient.fullName}`}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: label }}
    />
  );
};

