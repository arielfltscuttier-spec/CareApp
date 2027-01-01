import React, { useEffect, useState } from 'react';
import { logAccess } from '../services/accessLog';
import { Brain, Sparkles, Copy, Check, AlertTriangle, Plus, Settings } from 'lucide-react';
import { askEngine, clinicalEngines, engineFor, engineInfo, providerName, loadAiPrefs, runsInApp } from '../services/aiEngines';
import type { EngineId } from '../services/aiEngines';
import { AiWebButtons } from './MedicalAis';
import { AiDataNotice } from './ConsultParts';

export interface AiState { loading: boolean; analysis: any | null; source?: string; error?: string }

export interface AiMed { drug: string; conc: string; presentation: string; qty: string; dose: string; freq: string; duration: string; route: string }

/** Consulta el motor de IA elegido (o el primero de los elegidos que responde en la ficha).
 *  Solo viaja sexo, edad y el texto clínico (sin nombre, C.I. ni teléfono). */
export async function runClinicalAi(mode: 'consult' | 'admission', patient: { gender: string; age: string }, dossier: string, engine?: EngineId): Promise<AiState> {
  logAccess('Consultó a la IA (caso sin nombre ni C.I.)', { detail: engine || '' });
  const id = engine || engineFor('clinico');
  if (!id) return { loading: false, analysis: null, error: 'No hay una IA que responda dentro de la ficha. En Configuración > Motor de IA elija Gemini, Claude o ChatGPT y pegue su clave.' };
  try {
    const r = await askEngine(id, mode, patient, dossier);
    return { loading: false, analysis: r.analysis, source: r.source };
  } catch (e: any) {
    return { loading: false, analysis: null, error: e?.message || 'No se pudo consultar la IA.' };
  }
}

export const medLine = (m: AiMed) => [m.drug, m.conc, m.presentation && `(${m.presentation})`, m.qty && `cant. ${m.qty}`, m.dose, m.route && `vía ${m.route}`, m.freq, m.duration && `por ${m.duration}`].filter(Boolean).join(' ');

export function analysisToText(a: any): string {
  const L: string[] = [];
  if (a.summary) L.push('RESUMEN: ' + a.summary);
  if (a.suspicions?.length) L.push('SOSPECHAS:\n' + a.suspicions.map((s: any) => `- ${s.diagnosis}${s.cie10 ? ' (' + s.cie10 + ')' : ''} [${s.probability}] ${s.rationale || ''}`).join('\n'));
  if (a.redFlags?.length) L.push('SIGNOS DE ALARMA:\n' + a.redFlags.map((r: string) => '- ' + r).join('\n'));
  if (a.studies?.length) L.push('ESTUDIOS SUGERIDOS:\n' + a.studies.map((s: any) => `- ${s.type}: ${s.content}`).join('\n'));
  if (a.medications?.length) L.push('MEDICACIÓN SUGERIDA (revisar dosis y disponibilidad):\n' + a.medications.map((m: any) => '- ' + medLine(m) + (m.warning ? ' | ⚠ ' + m.warning : '')).join('\n'));
  if (a.guidance) L.push('ORIENTACIÓN: ' + a.guidance);
  return L.join('\n\n');
}

const levelCls: Record<string, string> = {
  none: 'bg-slate-50 border-slate-200 text-slate-600',
  caution: 'bg-amber-50 border-amber-300 text-amber-900',
  contraindicated: 'bg-red-50 border-red-300 text-red-800',
};

interface Props {
  state: AiState;
  onRun: (engine: EngineId) => void;
  runLabel?: string;
  disabledReason?: string;
  addDxLabel?: string;
  onAddDx?: (code: string, name: string) => void;
  onAddStudy?: (type: string, content: string) => void;
  onAddMed?: (m: AiMed) => void;
  addMedLabel?: string;
  addStudyLabel?: string;
  /** Resumen anónimo del caso para llevar a otras herramientas de IA (se copia y se abre la página). */
  externalCase?: () => string | null;
  notify?: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

/** Abre Configuración en la sección del motor de IA. */
export const openAiSettings = () => window.dispatchEvent(new CustomEvent('careapp:open-settings', { detail: 'ia' }));

const isDifferential = (k: unknown) => String(k || '').toLowerCase().startsWith('dif');
const levelOf = (w: unknown) => {
  const s = String(w || '').toLowerCase();
  return s.startsWith('contra') ? 'contraindicated' : s.startsWith('prec') || s.startsWith('caut') ? 'caution' : 'none';
};

export const AiPanel: React.FC<Props> = ({ state, onRun, runLabel = 'Consultar IA', addDxLabel = '+ Agregar', onAddDx, onAddStudy, onAddMed, addMedLabel = '+ Receta', addStudyLabel = '+ Solicitud', externalCase, notify }) => {
  const a = state.analysis;
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState<Record<string, 'si' | 'no' | undefined>>({});
  const mark = (k: string, v?: 'si' | 'no') => setDone(d => ({ ...d, [k]: v }));
  // Otra respuesta de la IA: se decide todo de nuevo.
  useEffect(() => setDone({}), [a]);
  const copyAll = async () => {
    try { await navigator.clipboard.writeText(analysisToText(a)); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { notify?.('No se pudo copiar al portapapeles.', 'error'); }
  };
  const decide = (k: string, label: string, add: () => void, blocked = false) => (
    <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-start gap-1 text-xs font-bold">
      {done[k] === 'si' ? <span className="min-h-9 px-2 text-emerald-700 flex items-center gap-1"><Check size={13} /> Agregado</span>
        : done[k] === 'no' ? <button type="button" onClick={() => mark(k)} className="min-h-9 px-2 text-slate-600 underline">Rechazado (deshacer)</button>
        : <>
          {!blocked && <button type="button" onClick={() => { add(); mark(k, 'si'); }} className="min-h-9 px-2.5 rounded-lg ring-1 ring-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100 whitespace-nowrap">{label}</button>}
          <button type="button" onClick={() => mark(k, 'no')} className="min-h-9 px-2.5 rounded-lg text-slate-600 hover:bg-slate-100">Rechazar</button>
        </>}
    </div>
  );
  const off = (k: string) => (done[k] === 'no' ? ' opacity-50' : '');
  const sus: any[] = a?.suspicions || [];
  const principal = sus.filter(s => !isDifferential(s.kind));
  const differential = sus.filter(s => isDifferential(s.kind));
  const [prefs, setPrefs] = useState(loadAiPrefs);
  useEffect(() => {
    const h = () => setPrefs(loadAiPrefs());
    window.addEventListener('careapp:ai-prefs', h);
    return () => window.removeEventListener('careapp:ai-prefs', h);
  }, []);
  const inApp = clinicalEngines(prefs);
  const onWeb = externalCase ? prefs.selected.filter(id => !runsInApp(id, prefs) && engineInfo(id)?.web) : [];
  const [lastEngine, setLastEngine] = useState<EngineId | null>(null);
  const run = (id: EngineId) => { setLastEngine(id); onRun(id); };
  const SusRow = (x: any, i: number, p: string) => (
    <div key={p + i} className="border rounded-lg p-2 mt-1 flex justify-between gap-2 bg-white">
      <div className={'text-xs' + off(p + i)}><b>{x.diagnosis}</b> {x.cie10 && <span className="font-mono text-slate-500">({x.cie10})</span>}
        {x.probability && <span className="ml-1 text-[10px] uppercase font-bold text-violet-700">{x.probability}</span>}
        {x.rationale && <div className="text-slate-600 mt-0.5">{x.rationale}</div>}</div>
      {onAddDx && decide(p + i, addDxLabel, () => onAddDx(x.cie10 || '', x.diagnosis))}
    </div>
  );

  return (
    <section className="bg-white rounded-xl border border-violet-200 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2"><Brain size={16} className="text-violet-600" /> Apoyo clínico con IA</h3>
        <button type="button" onClick={openAiSettings} className="text-[11px] font-semibold text-slate-500 hover:text-violet-700 flex items-center gap-1" title="Elegir qué IA usar"><Settings size={12} /> Elegir IA</button>
      </div>
      {inApp.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {inApp.map(id => (
            <button key={id} type="button" onClick={() => run(id)} disabled={state.loading} title={runLabel}
              className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50">
              <Sparkles size={14} /> {state.loading && (lastEngine ?? inApp[0]) === id ? 'Analizando… (puede tardar 1–2 min)' : `${a && (lastEngine ?? inApp[0]) === id ? 'Volver a analizar' : 'Analizar'} con ${engineInfo(id)?.name}`}
            </button>
          ))}
        </div>
      )}
      {externalCase && onWeb.length > 0 && <AiWebButtons ids={onWeb} externalCase={externalCase} notify={notify} />}
      {inApp.length === 0 && onWeb.length === 0 && (
        <div className="text-xs bg-slate-50 border rounded-lg px-3 py-2 text-slate-600">
          No tiene ninguna IA elegida para esta pantalla. <button type="button" onClick={openAiSettings} className="font-bold text-violet-700 underline">Elegir IA</button>
        </div>
      )}
      <AiDataNotice providers={inApp.map(providerName)} sends="sexo, edad, lo escrito en esta atención, alergias, antecedentes, medicación, laboratorio y atenciones anteriores." />
      <p className="text-xs text-slate-600">Todo es <b>sugerencia: revise dosis, interacciones y disponibilidad</b>; la decisión es suya.</p>
      {state.error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">{state.error}</div>}
      {a && (
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            {state.source && <p className="text-[11px] text-slate-400">Modelo: {state.source}</p>}
            <button type="button" onClick={copyAll} className="text-[11px] font-bold text-slate-600 hover:text-teal-700 flex items-center gap-1">{copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copiado' : 'Copiar todo como texto'}</button>
          </div>
          {a.summary && <div className="text-xs bg-violet-50 border border-violet-200 rounded-lg p-2">{a.summary}</div>}
          {a.redFlags?.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <b className="text-red-700 text-xs flex items-center gap-1"><AlertTriangle size={13} /> Signos de alarma</b>
              <ul className="list-disc ml-5 text-xs text-red-800">{a.redFlags.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>
            </div>
          )}
          {principal.length > 0 && <div><b className="text-xs text-slate-700">Sospechas diagnósticas (CIE-10)</b>{principal.map((x, i) => SusRow(x, i, 'p'))}</div>}
          {differential.length > 0 && <div><b className="text-xs text-slate-700">Diagnósticos diferenciales</b>{differential.map((x, i) => SusRow(x, i, 'd'))}</div>}
          {a.studies?.length > 0 && (
            <div>
              <b className="text-xs text-slate-700">Estudios sugeridos</b>
              {a.studies.map((s: any, i: number) => (
                <div key={i} className="border rounded-lg p-2 mt-1 flex justify-between gap-2 bg-white">
                  <div className={'text-xs' + off('s' + i)}><span className="text-[10px] font-bold text-slate-500 uppercase">{s.type}</span><br /><b>{s.content}</b>{s.justification && <div className="text-slate-600">{s.justification}</div>}</div>
                  {onAddStudy && decide('s' + i, addStudyLabel, () => onAddStudy(s.type, s.content))}
                </div>
              ))}
            </div>
          )}
          {a.medications?.length > 0 && (
            <div>
              <b className="text-xs text-slate-700">Medicación sugerida <span className="font-normal text-amber-700">(sugerencia: revisar dosis y disponibilidad)</span></b>
              {a.medications.map((m: any, i: number) => (
                <div key={i} className={'border rounded-lg p-2 mt-1 ' + (levelOf(m.warningLevel) === 'contraindicated' ? 'border-red-300' : 'bg-white')}>
                  <div className="flex justify-between gap-2">
                    <div className={'text-xs' + off('m' + i)}><b>{m.drug}</b> {m.conc} <span className="text-slate-500">({m.presentation})</span><br />
                      {[m.qty && `Cant.: ${m.qty}`, m.dose, m.route && `vía ${m.route}`, m.freq, m.duration && `por ${m.duration}`].filter(Boolean).join(' · ')}
                      {m.reason && <div className="text-slate-500">{m.reason}</div>}</div>
                    {onAddMed && decide('m' + i, addMedLabel, () => onAddMed(m), levelOf(m.warningLevel) === 'contraindicated')}
                  </div>
                  {m.warning && <div className={'mt-1 text-[11px] border rounded px-2 py-1 ' + (levelCls[levelOf(m.warningLevel)])}>⚠ {m.warning}</div>}
                  {(m.inCatalog === false || m.availabilityNote) && <div className="mt-1 text-[11px] text-orange-700 bg-orange-50 border border-orange-200 rounded px-2 py-1">Verificar disponibilidad en Paraguay{m.availabilityNote ? `: ${m.availabilityNote}` : ''}</div>}
                </div>
              ))}
            </div>
          )}
          {a.guidance && <div className="text-xs bg-slate-50 border rounded-lg p-2"><b>Orientación:</b> {a.guidance}</div>}
        </div>
      )}
    </section>
  );
};
