import React, { useState } from 'react';
import { Save, Printer, CheckCheck, Sparkles } from 'lucide-react';
import type { Patient, StructuredAntecedent } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import {
  PreopEvaluation, NormalRow, YesNoRow, PREOP_EXAM_KEYS, PREOP_HISTORY_KEYS, PREOP_LAB_KEYS,
} from '../types/hospital';
import { todayStr } from '../utils/format';
import { bmi, preopHistoryFromBaseline } from '../data/baseline';
import { isStandingAntecedent } from '../utils/episodes';
import { ModalShell, AntecedentsEditor, CieTextInput, inputCls, labelCls, newId } from './HospitalShared';
import { PREOP_MEDS, medAdvice } from '../data/specialtyForms';
import { autofillPreop, originLabel, suggestScores } from '../data/preopAuto';
import type { PreopSource } from '../data/preopAuto';
import { bangRisk, neckLimit, preopAlerts } from '../data/preopRisk';
import type { PreopVitals, RiskAnswers, VitalOrigin } from '../types/hospital';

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
    ['quirurgicos', /cirug|operad|\bop\.|ectom|plast[ií]a|ces[aá]rea|laparot|hernio|^z9[08]/i],
  ];
  const others: string[] = [];
  // Por código CIE-10 primero (I10, E11, I25…) y después por el texto sin tildes ("isquémica" = "isquemica").
  const byCode: [string, string[]][] = [['diabetes', ['E10', 'E11', 'E12', 'E13', 'E14']], ['hta', ['I10', 'I11', 'I12', 'I13', 'I15']], ['asma', ['J45', 'J46']], ['acv', ['I60', 'I61', 'I62', 'I63', 'I64', 'I69', 'G45']], ['cardiopatia', ['I20', 'I21', 'I22', 'I23', 'I24', 'I25']]];
  // Los episodios agudos, lo resuelto y lo que falta confirmar no se marcan como «Sí».
  ants.filter(isStandingAntecedent).forEach(a => {
    const text = `${a.name} ${a.code || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const code = String(a.code || '').toUpperCase();
    const hit = byCode.find(([, cs]) => code && cs.some(c => code.startsWith(c))) || rules.find(([, re]) => re.test(text));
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
export function newPreopFor(patient: Patient, src: PreopSource = { from: 'ficha' }): PreopEvaluation {
  const exam: Record<string, NormalRow> = {};
  PREOP_EXAM_KEYS.forEach(([k]) => (exam[k] = { abnormal: null, obs: '' }));
  const labs: Record<string, NormalRow> = {};
  PREOP_LAB_KEYS.forEach(([k]) => (labs[k] = { abnormal: null, obs: '' }));

  const history = preopHistoryFromBaseline(historyFromAntecedents(patient.structuredAntecedents || [], patient.allergies || ''), patient.baseline);
  const lastDx = patient.history && patient.history[0] ? patient.history[0].diagnoses.filter(d => d.name).map(d => (d.code ? `${d.code} - ${d.name}` : d.name)).join('; ') : '';
  const base: PreopEvaluation = {
    id: newId(),
    date: src.date || todayStr(),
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
  // Signos vitales, examen físico, laboratorio (normal / anormal), estudios y remedios: desde la ficha y la pantalla de origen.
  return autofillPreop(patient, base, src);
}

/** Signos que cambian de un día a otro: se avisa si no son del día de la evaluación. El peso y la talla solo muestran su fecha. */
const DAILY: (keyof PreopVitals)[] = ['pa', 'pulse', 'fr', 'temp', 'sat', 'glu'];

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
  /** `opened`: la lista de antecedentes como estaba al abrir la hoja. */
  onSave: (p: PreopEvaluation, ants: StructuredAntecedent[], opened: StructuredAntecedent[]) => void;
  onPrint: (p: PreopEvaluation, ants: StructuredAntecedent[], opened: StructuredAntecedent[]) => void;
}> = ({ patient, initial, isNew, onClose, onSave, onPrint }) => {
  const [d, setD] = useState<PreopEvaluation>(initial);
  const [opened] = useState<StructuredAntecedent[]>(() => JSON.parse(JSON.stringify(patient.structuredAntecedents || [])));
  const [ants, setAnts] = useState<StructuredAntecedent[]>(opened);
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

  // Lo que se corrige acá pasa a ser de hoy y escrito por el médico; si cambia el peso o la talla, el IMC se vuelve a calcular.
  const setVit = (k: keyof PreopVitals, v: string) => {
    const vitals = { ...(d.vitals || {}), [k]: v }, vitalsOrigin = { ...(d.vitalsOrigin || {}) };
    const mine: VitalOrigin = { date: todayStr(), from: 'mano' };
    if (v.trim()) vitalsOrigin[k] = mine; else delete vitalsOrigin[k];
    if (k === 'weight' || k === 'height') { const b = bmi(vitals.weight, vitals.height); vitals.bmi = b ? String(b) : ''; if (b) vitalsOrigin.bmi = mine; else delete vitalsOrigin.bmi; }
    patch({ vitals, vitalsOrigin });
  };
  const hints = suggestScores(patient, d, ants);
  const useAll = () => patch({
    asa: d.asa || hints.asa.value, rcri: d.rcri || hints.rcri.value,
    stopBang: d.stopBang || String(hints.stopBang.value), caprini: d.caprini || String(hints.caprini.value),
  });

  // Nivel del STOP-Bang: con el puntaje sugerido usa también las respuestas; si el médico escribió otro número, solo ese número.
  const typed = d.stopBang?.trim() ? Number(d.stopBang) : NaN;
  const bang = Number.isNaN(typed) ? null : typed === hints.stopBang.value ? hints.stopBang.risk : bangRisk(typed, 0, false);
  const answer = (p: Partial<RiskAnswers>) => patch({ riskAnswers: { ...(d.riskAnswers || {}), ...p } });
  const highRisk = d.highRiskSurgery ?? (hints.highRiskAsk ? null : hints.highRiskGuess);

  const finalize = (): PreopEvaluation => ({ ...d, stopBangRisk: bang || '', editedAt: isNew ? undefined : new Date().toISOString() });

  return (
    <ModalShell
      wide
      title={`Evaluación pre-operatoria — ${patient.fullName}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 border rounded-lg text-sm font-bold text-slate-600">Cancelar</button>
          <button type="button" onClick={() => onSave(finalize(), ants, opened)} className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm font-bold flex items-center gap-1"><Save size={15} /> Guardar</button>
          <button type="button" onClick={() => onPrint(finalize(), ants, opened)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold flex items-center gap-1"><Printer size={15} /> Guardar e imprimir</button>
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
        <p className="text-[11px] text-slate-500">Es la misma lista de la consulta y de la internación. Lo que agregue o elimine aquí se guarda en la ficha del paciente. La cirugía propuesta queda «por confirmar» hasta que se haga.</p>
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
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 bg-slate-50 rounded-lg p-2" data-testid="preop-signos">
          {([['pa', 'PA', 'mmHg'], ['pulse', 'FC', 'lpm'], ['fr', 'FR', 'rpm'], ['temp', 'Temp', '°C'], ['sat', 'SatO₂', '%'], ['glu', 'Glucemia', 'mg/dL'], ['weight', 'Peso', 'kg'], ['height', 'Talla', 'cm'], ['bmi', 'IMC', '']] as [keyof PreopVitals, string, string][]).map(([k, l, u]) => (
            <div key={k}><label className={labelCls}>{l}{u ? <span className="font-normal text-slate-400"> {u}</span> : null}</label><input className={inputCls} value={d.vitals?.[k] || ''} onChange={e => setVit(k, e.target.value)} />
              {d.vitals?.[k]?.trim() ? <div className={`text-[11px] leading-tight mt-0.5 ${DAILY.includes(k) && d.vitalsOrigin?.[k]?.date !== d.date ? 'text-amber-800 font-semibold' : 'text-slate-500'}`}>{originLabel(d.vitalsOrigin?.[k]) || 'Sin fecha'}</div> : null}</div>
          ))}
        </div>
        {(() => {
          const copied = Object.values(d.vitalsOrigin || {}).find(o => o?.copiedFrom)?.copiedFrom;
          const old = DAILY.some(k => d.vitals?.[k]?.trim() && d.vitalsOrigin?.[k]?.date !== d.date);
          return <>
            {copied ? <p className="text-xs font-semibold text-amber-800" data-testid="signos-copiados">{`La evolución repite sin cambios los signos del ${copied}: confirme que se midieron ese día.`}</p> : null}
            {old ? <p className="text-xs font-semibold text-amber-800" data-testid="signos-otro-dia">Resaltados: los signos que no son del día de esta evaluación.</p> : null}
          </>;
        })()}
        <p className="text-[11px] text-slate-500">Debajo de cada signo está su fecha y de dónde salió. El examen se trajo de {d.origin === 'internacion' ? 'la internación' : d.origin === 'consulta' ? 'la consulta' : 'la última atención'}. Revise y corrija lo que haga falta.</p>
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
            <input className={inputCls + ' col-span-7 sm:col-span-6' + (d.exam[k].abnormal ? ' border-red-400 bg-red-50 text-red-900' : '')} placeholder="Observaciones" value={d.exam[k].obs} onChange={e => setExam(k, { obs: e.target.value })} />
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-2">
        <div className="flex justify-between items-center">
          <h4 className="font-bold text-sm">Exámenes auxiliares</h4>
          <button type="button" onClick={() => markNormal('labs')} className="text-xs font-bold text-emerald-700 flex items-center gap-1"><CheckCheck size={14} /> Marcar los vacíos como normales</button>
        </div>
        <p className="text-[11px] text-slate-500">Hemograma, coagulograma y química se marcan solos con el laboratorio de los últimos 6 meses (cargado a mano o leído de la foto). Lo que está fuera de rango aparece como <b className="text-red-700">ANORMAL</b>.</p>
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
            <input className={inputCls + ' col-span-7 sm:col-span-6' + (d.labs[k].abnormal ? ' border-red-400 bg-red-50 text-red-900 font-semibold' : '')} placeholder="Observaciones / resultado" value={d.labs[k].obs} onChange={e => setLab(k, { obs: e.target.value })} />
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-xl p-4 space-y-3">
        <h4 className="font-bold text-sm">Conclusión: niveles de riesgo</h4>
        <div className="border border-sky-200 bg-sky-50/70 rounded-xl p-3 space-y-1.5 text-xs" data-testid="preop-sugerencias">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sky-900 flex items-center gap-1"><Sparkles size={14} /> Sugerencia según la ficha del paciente (no es definitiva: usted elige)</div>
            <button type="button" onClick={useAll} className="text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg px-3 py-1.5" title="Llena solo los puntajes que todavía están vacíos">Usar las sugerencias</button>
          </div>
          {([
            ['ASA', `ASA ${hints.asa.value}${d.asaE ? ' E' : ''}`, hints.asa.why, undefined, () => patch({ asa: hints.asa.value }), d.asa === hints.asa.value],
            ['Lee (Goldman revisado)', `Clase ${hints.rcri.value}`, hints.rcri.why, hints.rcri.missing, () => patch({ rcri: hints.rcri.value }), d.rcri === hints.rcri.value],
            ['STOP-Bang', `${hints.stopBang.missing?.length ? 'al menos ' : ''}${hints.stopBang.value} de 8${hints.stopBang.risk !== 'bajo' || !hints.stopBang.missing?.length ? ` · riesgo ${hints.stopBang.risk}` : ''}`, hints.stopBang.why, hints.stopBang.missing, () => patch({ stopBang: String(hints.stopBang.value) }), d.stopBang === String(hints.stopBang.value)],
            ['Caprini', `al menos ${hints.caprini.value} puntos`, hints.caprini.why, hints.caprini.missing, () => patch({ caprini: String(hints.caprini.value) }), d.caprini === String(hints.caprini.value)],
          ] as [string, string, string[], string[] | undefined, () => void, boolean][]).map(([name, val, why, missing, use, on]) => (
            <div key={name} className="bg-white border border-sky-100 rounded-lg px-2 py-1.5 flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-[12rem]">
                <b>{name}: {val}</b> <span className="text-slate-600">— {why.join(', ')}</span>
                {missing && missing.length ? <div className="text-[11px] text-slate-500">Falta: {missing.join(' · ')}</div> : null}
              </div>
              <button type="button" onClick={use} className={`text-[11px] font-bold rounded-md px-2 py-1 border ${on ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-sky-300 text-sky-800 hover:bg-sky-100'}`}>{on ? 'Elegido' : 'Usar'}</button>
            </div>
          ))}
          <div className="bg-white border border-sky-100 rounded-lg px-2 py-1.5 space-y-1" data-testid="preop-preguntas">
            <b>Preguntas que completan los puntajes</b>
            {([
              ['¿La cirugía es de alto riesgo? (dentro del abdomen o del tórax, o vascular por encima de la ingle)', highRisk, (v?: boolean) => patch({ highRiskSurgery: v })],
              ['¿Ronca fuerte?', d.riskAnswers?.snore, v => answer({ snore: v })],
              ['¿Está cansado o con sueño durante el día?', d.riskAnswers?.tired, v => answer({ tired: v })],
              ['¿Alguien le vio dejar de respirar dormido?', d.riskAnswers?.observed, v => answer({ observed: v })],
              [`¿El cuello mide ${neckLimit(patient)} cm o más?`, d.riskAnswers?.neck, v => answer({ neck: v })],
              ['¿Algún familiar tuvo trombosis?', d.riskAnswers?.familyVte, v => answer({ familyVte: v })],
              ['¿Fractura de cadera, pelvis o pierna en el último mes?', d.riskAnswers?.fracture, v => answer({ fracture: v })],
              ...(hints.asks.hormones ? [['¿Toma anticonceptivos u hormonas, está embarazada o en el posparto?', d.riskAnswers?.hormones ?? (hints.asks.onHormones || undefined), (v?: boolean) => answer({ hormones: v })]] : []),
              ...(hints.asks.icc ? [['¿La insuficiencia cardíaca fue o se descompensó en el último mes?', d.riskAnswers?.iccMonth, (v?: boolean) => answer({ iccMonth: v })]] : []),
            ] as [string, boolean | null | undefined, (v?: boolean) => void][]).map(([q, v, set]) => (
              <div key={q} className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-50 pt-1">
                <span className="flex-1 min-w-[12rem]">{q}</span>
                <span className="flex gap-1.5" role="group" aria-label={q}><Choice on={v === true} label="Sí" tone="bad" onClick={() => set(v === true ? undefined : true)} /><Choice on={v === false} label="No" tone="ok" onClick={() => set(v === false ? undefined : false)} /></span>
              </div>
            ))}
            {hints.asks.stroke ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-50 pt-1" data-testid="preop-acv">
                <span className="flex-1 min-w-[12rem]">¿Cuándo fue el último ACV o AIT?{hints.strokeDate ? <span className="text-slate-500"> {`En la ficha: ${hints.strokeDate}. Confirme.`}</span> : null}</span>
                <span className="flex flex-wrap gap-1.5">{([['<1', 'Menos de 1 mes'], ['1-3', '1 a 3 meses'], ['>3', 'Más de 3 meses']] as const).map(([k, l]) => <Choice key={k} on={d.riskAnswers?.stroke === k} label={l} onClick={() => answer({ stroke: d.riskAnswers?.stroke === k ? undefined : k })} />)}</span>
              </div>
            ) : null}
          </div>
        </div>
        <div><label className={labelCls}>Status físico (valoración pre-anestésica)</label><Radio options={['I', 'II', 'III', 'IV', 'V']} prefix="ASA " value={d.asa} onChange={v => patch({ asa: v as any })} />
          <label className="flex items-center gap-2 text-xs text-slate-700 mt-2"><input type="checkbox" checked={!!d.asaE} onChange={e => patch({ asaE: e.target.checked })} /> Cirugía de urgencia (agrega la letra E)</label></div>
        <div><label className={labelCls}>Índice de Lee (riesgo cardíaco revisado, RCRI): clase I = 0 factores, II = 1, III = 2, IV = 3 o más</label><Radio options={['I', 'II', 'III', 'IV']} prefix="Clase " value={d.rcri} onChange={v => patch({ rcri: v as any })} />
          <p className="text-[11px] text-slate-500 mt-1">Factores: cirugía de alto riesgo, cardiopatía isquémica, insuficiencia cardíaca, ACV/AIT, diabetes con insulina, creatinina &gt; 2. Riesgo cardíaco 3,9 % · 6 % · 10,1 % · 15 % o más.</p></div>
        <div className="grid md:grid-cols-3 gap-3">
          <div><label className={labelCls}>Capacidad funcional (¿sube 2 pisos sin parar?)</label><Radio options={['≥ 4 METs', '< 4 METs', 'No evaluable']} value={d.mets || ''} onChange={v => patch({ mets: v as any })} /></div>
          <div><label className={labelCls}>STOP-Bang (apnea del sueño, 0–8)</label><input className={inputCls} inputMode="numeric" value={d.stopBang || ''} onChange={e => patch({ stopBang: e.target.value })} placeholder="0–2 bajo, 3–4 intermedio, 5–8 alto" />{bang ? <p className="text-xs font-semibold text-slate-700 mt-1" data-testid="preop-bang">{`Riesgo ${bang}`}</p> : null}</div>
          <div><label className={labelCls}>Caprini (trombosis, puntos)</label><input className={inputCls} inputMode="numeric" value={d.caprini || ''} onChange={e => patch({ caprini: e.target.value })} placeholder="≥ 5 = riesgo alto" /></div>
        </div>
        <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-3 space-y-2">
          <label className={labelCls}>Remedios que toma (le digo qué hacer antes de operar)</label>
          <div className="flex flex-wrap gap-1">
            {PREOP_MEDS.map(m => { const on = (d.meds || []).includes(m); return <button key={m} type="button" onClick={() => patch({ meds: on ? (d.meds || []).filter(x => x !== m) : [...(d.meds || []), m] })} className={`px-2 py-1 rounded-lg border text-xs font-semibold ${on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{m}</button>; })}
          </div>
          <p className="text-[11px] text-slate-600">Estos botones son solo para revisar antes de la cirugía: no cambian la medicación habitual de la ficha.</p>
          {(d.meds || []).some(m => d.medsOrigin?.[m]) && <ul className="text-[11px] text-slate-700">{(d.meds || []).filter(m => d.medsOrigin?.[m]).map(m => <li key={m}><b>{m}</b>: {d.medsOrigin![m]}</li>)}</ul>}
          {(d.medsAsk || []).length > 0 && <div className="text-xs bg-white border border-amber-300 rounded-lg px-2 py-1" data-testid="preop-preguntar"><b>Recetas anteriores: pregunte si los sigue tomando</b><ul>{d.medsAsk!.map(m => <li key={m}>{m}</li>)}</ul></div>}
          <div><label className={labelCls}>Riesgo de sangrado de la cirugía</label><Radio options={['Bajo', 'Alto']} value={d.bleedRisk || ''} onChange={v => patch({ bleedRisk: v as any })} /></div>
          {(() => {
            const adv = medAdvice({ meds: d.meds || [], high: d.bleedRisk !== 'Bajo', surgery: true });
            const extra = preopAlerts(d, { bang, highRisk, strokeMonths: hints.strokeMonths });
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
