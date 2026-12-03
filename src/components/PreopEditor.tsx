import React, { useState } from 'react';
import { Save, Printer, CheckCheck } from 'lucide-react';
import type { Patient, StructuredAntecedent } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import {
  PreopEvaluation, NormalRow, YesNoRow, PREOP_EXAM_KEYS, PREOP_HISTORY_KEYS, PREOP_LAB_KEYS,
} from '../types/hospital';
import { todayStr } from '../utils/format';
import { preopHistoryFromBaseline } from '../data/baseline';
import { ModalShell, AntecedentsEditor, CieTextInput, inputCls, labelCls, newId } from './HospitalShared';
import { PREOP_MEDS, medAdvice } from '../data/specialtyForms';

const NEG_ALLERGY = /^(ninguna|niega|negad|no refiere|sin alerg|no registr|s\/d)/i;

/** Llena la grilla Sí/No de antecedentes a partir de la lista de antecedentes del paciente y sus alergias. */
export function historyFromAntecedents(ants: StructuredAntecedent[], allergies: string): Record<string, YesNoRow> {
  const history: Record<string, YesNoRow> = {};
  PREOP_HISTORY_KEYS.forEach(([k]) => (history[k] = { yes: null, obs: '' }));
  const rules: [string, RegExp][] = [
    ['diabetes', /diabet|\bdm\s?(ii|2|1|i)?\b/i],
    ['hta', /hipertens|\bhta\b/i],
    ['asma', /asma/i],
    ['acv', /\bacv\b|ictus|accidente cerebro/i],
    ['cardiopatia', /isquem|infarto|\biam\b|cardiopat|coronari/i],
    ['quirurgicos', /cirug|operad|\bop\.|ectom|plast[ií]a|ces[aá]rea|laparot|hernio/i],
  ];
  const others: string[] = [];
  ants.forEach(a => {
    const text = `${a.name} ${a.code || ''}`;
    const hit = rules.find(([, re]) => re.test(text));
    const detail = [a.name, a.time ? `(${a.time})` : '', a.treatment && a.medication ? `— ${a.medication}` : '', a.adherence ? `(tratamiento ${a.adherence.toLowerCase()})` : ''].filter(Boolean).join(' ');
    if (hit) {
      const r = history[hit[0]];
      r.yes = true;
      r.obs = r.obs ? `${r.obs}; ${detail}` : detail;
    } else {
      others.push(detail);
    }
  });
  const al = (allergies).trim();
  if (al && !NEG_ALLERGY.test(al)) history.alergia = { yes: true, obs: al };
  if (others.length) history.otras = { yes: true, obs: others.join('; ') };

  return history;
}

/** Arma una evaluación nueva precargando lo que ya se sabe del paciente (diagnósticos, antecedentes, tratamiento). */
export function newPreopFor(patient: Patient): PreopEvaluation {
  const exam: Record<string, NormalRow> = {};
  PREOP_EXAM_KEYS.forEach(([k]) => (exam[k] = { abnormal: null, obs: '' }));
  const labs: Record<string, NormalRow> = {};
  PREOP_LAB_KEYS.forEach(([k]) => (labs[k] = { abnormal: null, obs: '' }));

  const history = preopHistoryFromBaseline(historyFromAntecedents(patient.structuredAntecedents || [], patient.allergies || ''), patient.baseline);
  const lastDx = patient.history && patient.history[0] ? patient.history[0].diagnoses.filter(d => d.name).map(d => (d.code ? `${d.code} - ${d.name}` : d.name)).join('; ') : '';
  return {
    id: newId(),
    date: todayStr(),
    bloodGroup: patient.bloodGroup || '',
    diagnosis: lastDx,
    procedure: '',
    history, historyOtherLabel: '',
    exam, examOtherLabel: '',
    labs, ecoLabel: '', labsOtherLabel: '',
    asa: '', rcri: '', surgicalRisk: '',
    recommendations: '',
    createdAt: new Date().toISOString(),
  };
}

const Choice: React.FC<{ on: boolean; label: string; onClick: () => void; tone?: 'ok' | 'bad' }> = ({ on, label, onClick, tone }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-2.5 py-1 rounded-md border text-xs font-bold ${on ? (tone === 'bad' ? 'bg-red-600 text-white border-red-600' : tone === 'ok' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-indigo-600 text-white border-indigo-600') : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}`}
  >
    {label}
  </button>
);

const Radio: React.FC<{ options: readonly string[]; value: string; onChange: (v: string) => void; prefix?: string }> = ({ options, value, onChange, prefix }) => (
  <div className="flex flex-wrap gap-2">
    {options.map(o => (
      <Choice key={o} on={value === o} label={`${prefix || ''}${o}`} onClick={() => onChange(value === o ? '' : o)} />
    ))}
  </div>
);

export const PreopEditor: React.FC<{
  patient: Patient;
  initial: PreopEvaluation;
  isNew: boolean;
  onClose: () => void;
  onSave: (p: PreopEvaluation, ants: StructuredAntecedent[]) => void;
  onPrint: (p: PreopEvaluation, ants: StructuredAntecedent[]) => void;
}> = ({ patient, initial, isNew, onClose, onSave, onPrint }) => {
  const [d, setD] = useState<PreopEvaluation>(initial);
  const [ants, setAnts] = useState<StructuredAntecedent[]>(() => JSON.parse(JSON.stringify(patient.structuredAntecedents || [])));
  const patch = (p: Partial<PreopEvaluation>) => setD(prev => ({ ...prev, ...p }));
  const setHist = (k: string, p: Partial<YesNoRow>) => patch({ history: { ...d.history, [k]: { ...d.history[k], ...p } } });
  const setExam = (k: string, p: Partial<NormalRow>) => patch({ exam: { ...d.exam, [k]: { ...d.exam[k], ...p } } });
  const setLab = (k: string, p: Partial<NormalRow>) => patch({ labs: { ...d.labs, [k]: { ...d.labs[k], ...p } } });

  const markNormal = (which: 'exam' | 'labs') => {
    const src = which === 'exam' ? d.exam : d.labs;
    const next: Record<string, NormalRow> = {};
    Object.keys(src).forEach(k => (next[k] = src[k].abnormal === null && !src[k].obs ? { ...src[k], abnormal: false } : src[k]));
    patch(which === 'exam' ? { exam: next } : { labs: next });
  };

  const finalize = (): PreopEvaluation => ({ ...d, editedAt: isNew ? undefined : new Date().toISOString() });

  return (
    <ModalShell
      wide
      title={`Evaluación pre-operatoria — ${patient.fullName}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
          <button type="button" onClick={() => onSave(finalize(), ants)} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
          <button type="button" onClick={() => onPrint(finalize(), ants)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
        </>
      }
    >
      <div className="bg-white border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2"><label className={labelCls}>Paciente</label><div className="text-sm font-bold">{patient.fullName}</div><div className="text-xs text-slate-500">C.I. {patient.id}{patientAgeLabel(patient) ? ` · ${patientAgeLabel(patient)} años` : ''}</div></div>
        <div><label className={labelCls}>Fecha</label><input className={inputCls} value={d.date} onChange={e => patch({ date: e.target.value })} /></div>
        <div><label className={labelCls}>Grupo sanguíneo</label><input className={inputCls} value={d.bloodGroup} onChange={e => patch({ bloodGroup: e.target.value })} placeholder="Ej.: O Rh+" /></div>
        <div className="col-span-2 md:col-span-3"><label className={labelCls}>Diagnóstico</label><CieTextInput value={d.diagnosis} onChange={v => patch({ diagnosis: v })} placeholder="Buscar diagnóstico o código CIE-10 (varios separados por ;)" /></div>
        <div className="col-span-2 md:col-span-1"><label className={labelCls}>Cirugía propuesta (opcional)</label><input className={inputCls} value={d.procedure} onChange={e => patch({ procedure: e.target.value })} /></div>
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-sm">Antecedentes del paciente (ficha única)</h4>
          <button type="button" onClick={() => patch({ history: historyFromAntecedents(ants, patient.allergies || '') })} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-indigo-600 text-white" title="Vuelve a llenar la grilla de abajo con esta lista">Actualizar la grilla desde esta lista</button>
        </div>
        <p className="text-[11px] text-slate-500">Es la misma lista de la consulta y de la internación. Lo que agregue o elimine aquí se guarda en la ficha del paciente. Las cirugías propuestas y los diagnósticos de alta de internaciones se agregan solos.</p>
        <AntecedentsEditor value={ants} onChange={setAnts} />
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <h4 className="font-bold text-sm">Antecedentes patológicos personales (hoja impresa)</h4>
        <p className="text-[11px] text-slate-500">Se precargó lo que ya figuraba en la ficha del paciente. Revíselo y complete.</p>
        {PREOP_HISTORY_KEYS.map(([k, label]) => (
          <div key={k} className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-12 sm:col-span-3 text-sm font-semibold">
              {label}
              {k === 'otras' ? <CieTextInput className="mt-1" placeholder="especifique (busca en CIE-10)" value={d.historyOtherLabel} onChange={v => patch({ historyOtherLabel: v })} /> : null}
            </div>
            <div className="col-span-4 sm:col-span-2 flex gap-1.5">
              <Choice on={d.history[k].yes === true} label="Sí" tone="bad" onClick={() => setHist(k, { yes: d.history[k].yes === true ? null : true })} />
              <Choice on={d.history[k].yes === false} label="No" tone="ok" onClick={() => setHist(k, { yes: d.history[k].yes === false ? null : false })} />
            </div>
            <input className={inputCls + ' col-span-8 sm:col-span-7'} placeholder="Observaciones: tratamiento / dosis" value={d.history[k].obs} onChange={e => setHist(k, { obs: e.target.value })} />
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex justify-between items-center">
          <h4 className="font-bold text-sm">Examen físico</h4>
          <button type="button" onClick={() => markNormal('exam')} className="text-xs font-bold text-emerald-700 flex items-center gap-1"><CheckCheck size={14} /> Marcar los vacíos como normales</button>
        </div>
        {PREOP_EXAM_KEYS.map(([k, label]) => (
          <div key={k} className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-12 sm:col-span-3 text-sm font-semibold">
              {label}
              {k === 'otros' ? <input className={inputCls + ' mt-1'} placeholder="especifique" value={d.examOtherLabel} onChange={e => patch({ examOtherLabel: e.target.value })} /> : null}
            </div>
            <div className="col-span-5 sm:col-span-3 flex gap-1.5">
              <Choice on={d.exam[k].abnormal === false} label="Normal" tone="ok" onClick={() => setExam(k, { abnormal: d.exam[k].abnormal === false ? null : false })} />
              <Choice on={d.exam[k].abnormal === true} label="Anormal" tone="bad" onClick={() => setExam(k, { abnormal: d.exam[k].abnormal === true ? null : true })} />
            </div>
            <input className={inputCls + ' col-span-7 sm:col-span-6'} placeholder="Observaciones" value={d.exam[k].obs} onChange={e => setExam(k, { obs: e.target.value })} />
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex justify-between items-center">
          <h4 className="font-bold text-sm">Exámenes auxiliares</h4>
          <button type="button" onClick={() => markNormal('labs')} className="text-xs font-bold text-emerald-700 flex items-center gap-1"><CheckCheck size={14} /> Marcar los vacíos como normales</button>
        </div>
        {PREOP_LAB_KEYS.map(([k, label]) => (
          <div key={k} className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-12 sm:col-span-3 text-sm font-semibold">
              {label}
              {k === 'eco' ? <input className={inputCls + ' mt-1'} placeholder="ej.: abdominal" value={d.ecoLabel} onChange={e => patch({ ecoLabel: e.target.value })} /> : null}
              {k === 'otros' ? <input className={inputCls + ' mt-1'} placeholder="especifique" value={d.labsOtherLabel} onChange={e => patch({ labsOtherLabel: e.target.value })} /> : null}
            </div>
            <div className="col-span-5 sm:col-span-3 flex gap-1.5">
              <Choice on={d.labs[k].abnormal === false} label="Normal" tone="ok" onClick={() => setLab(k, { abnormal: d.labs[k].abnormal === false ? null : false })} />
              <Choice on={d.labs[k].abnormal === true} label="Anormal" tone="bad" onClick={() => setLab(k, { abnormal: d.labs[k].abnormal === true ? null : true })} />
            </div>
            <input className={inputCls + ' col-span-7 sm:col-span-6'} placeholder="Observaciones / resultado" value={d.labs[k].obs} onChange={e => setLab(k, { obs: e.target.value })} />
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <h4 className="font-bold text-sm">Conclusión: niveles de riesgo</h4>
        <div><label className={labelCls}>Status físico (valoración pre-anestésica)</label><Radio options={['I', 'II', 'III', 'IV', 'V']} prefix="ASA " value={d.asa} onChange={v => patch({ asa: v as any })} /></div>
        <div><label className={labelCls}>Índice de Lee (riesgo cardíaco revisado, RCRI): clase I = 0 factores, II = 1, III = 2, IV = 3 o más</label><Radio options={['I', 'II', 'III', 'IV']} prefix="Clase " value={d.rcri} onChange={v => patch({ rcri: v as any })} />
          <p className="text-[11px] text-slate-500 mt-1">Factores: cirugía de alto riesgo, cardiopatía isquémica, insuficiencia cardíaca, ACV/AIT, diabetes con insulina, creatinina &gt; 2. Riesgo cardíaco 3,9 % · 6 % · 10,1 % · 15 % o más.</p></div>
        <div className="grid md:grid-cols-3 gap-3">
          <div><label className={labelCls}>Capacidad funcional (¿sube 2 pisos sin parar?)</label><Radio options={['≥ 4 METs', '< 4 METs', 'No evaluable']} value={d.mets || ''} onChange={v => patch({ mets: v as any })} /></div>
          <div><label className={labelCls}>STOP-Bang (apnea del sueño, 0–8)</label><input className={inputCls} inputMode="numeric" value={d.stopBang || ''} onChange={e => patch({ stopBang: e.target.value })} placeholder="≥ 5 = riesgo alto" /></div>
          <div><label className={labelCls}>Caprini (trombosis, puntos)</label><input className={inputCls} inputMode="numeric" value={d.caprini || ''} onChange={e => patch({ caprini: e.target.value })} placeholder="≥ 5 = riesgo alto" /></div>
        </div>
        <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-3 space-y-2">
          <label className={labelCls}>Remedios que toma (le digo qué hacer antes de operar)</label>
          <div className="flex flex-wrap gap-1">
            {PREOP_MEDS.map(m => { const on = (d.meds || []).includes(m); return <button key={m} type="button" onClick={() => patch({ meds: on ? (d.meds || []).filter(x => x !== m) : [...(d.meds || []), m] })} className={`px-2 py-1 rounded-lg border text-xs font-semibold ${on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{m}</button>; })}
          </div>
          <div><label className={labelCls}>Riesgo de sangrado de la cirugía</label><Radio options={['Bajo', 'Alto']} value={d.bleedRisk || ''} onChange={v => patch({ bleedRisk: v as any })} /></div>
          {(() => {
            const adv = medAdvice({ meds: d.meds || [], high: d.bleedRisk !== 'Bajo', surgery: true });
            const extra: string[] = [];
            if (d.mets === '< 4 METs' && (d.rcri === 'III' || d.rcri === 'IV')) extra.push('Capacidad < 4 METs con Lee ≥ 2: considerar BNP/troponina o evaluación cardiológica antes de cirugía no urgente (ESC 2022 / ACC-AHA 2024).');
            if (Number(d.stopBang) >= 5) extra.push('STOP-Bang ≥ 5: alto riesgo de apnea del sueño; avisar al anestesiólogo y vigilar oximetría en el posoperatorio.');
            const cap = Number(d.caprini);
            if (d.caprini && cap >= 5) extra.push('Caprini ≥ 5: profilaxis con heparina más medidas mecánicas.');
            else if (d.caprini && cap >= 3) extra.push('Caprini 3–4: heparina o medidas mecánicas.');
            const lines = [...adv.map(a => `${a.label}: ${a.value}.`), ...extra];
            if (!lines.length) return null;
            return (
              <div className="text-xs space-y-1">
                {lines.map((l, i) => <div key={i} className="bg-white border border-amber-200 rounded-lg px-2 py-1">{l}</div>)}
                <button type="button" onClick={() => patch({ recommendations: [d.recommendations.trim(), ...lines].filter(Boolean).join('\n') })} className="text-xs font-bold text-teal-800 border border-teal-300 bg-white rounded-lg px-3 py-1.5">Agregar a las recomendaciones</button>
              </div>
            );
          })()}
        </div>
        <div><label className={labelCls}>Riesgo relacionado a la cirugía</label><Radio options={['Alto', 'Intermedio', 'Bajo']} prefix="Riesgo " value={d.surgicalRisk} onChange={v => patch({ surgicalRisk: v as any })} /></div>
        <div><label className={labelCls}>Recomendaciones</label><textarea rows={4} className={inputCls} value={d.recommendations} onChange={e => patch({ recommendations: e.target.value })} /></div>
      </div>
    </ModalShell>
  );
};
