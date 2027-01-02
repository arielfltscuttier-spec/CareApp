import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Circle, Loader2, Mic, Settings, Sparkles, Square, Trash2 } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import { DictateButton } from './DictateButton';
import { speechSupported, spokenLayout } from '../services/speech';
import { audioProviders, openRecorder, recorderSupported, transcribe, usesAudioAi } from '../services/transcribe';
import { DATA_RULE, PRESENTATION_LIST, STUDY_TYPE_LIST, askStructured, clinicalEngines, engineInfo, loadAiPrefs, providerName } from '../services/aiEngines';
import type { AiPrompt, EngineId } from '../services/aiEngines';
import { loadCie10Full } from '../data/cie10Full';
import { openAiSettings } from './AiPanel';
import { AiDataNotice } from './ConsultParts';
import { allergyWarnings } from '../utils/allergies';

/** Lo que la IA saca del dictado. Campos vacíos = no se dijo. */
export interface DictationResult {
  motive: string;
  hpi: string;
  physicalExam: string;
  vitals: { bp_systolic: string; bp_diastolic: string; pulse: string; respRate: string; temp: string; satO2: string; glycemia: string; weight: string; height: string };
  diagnoses: { code: string; name: string }[];
  studies: { type: string; content: string }[];
  medications: { drug: string; conc: string; presentation: string; qty: string; boxes: string; dose: string; freq: string; duration: string }[];
  goals: string;
  symptomDays: string;
  eva: string;
  glasgow: string;
}

const str = { type: 'string' };
const obj = (props: Record<string, unknown>) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const SCHEMA = obj({
  motive: str,
  hpi: str,
  physicalExam: str,
  vitals: obj({ bp_systolic: str, bp_diastolic: str, pulse: str, respRate: str, temp: str, satO2: str, glycemia: str, weight: str, height: str }),
  diagnoses: { type: 'array', items: obj({ cie10: str, name: str }) },
  studies: { type: 'array', items: obj({ type: str, content: str }) },
  medications: { type: 'array', items: obj({ drug: str, conc: str, presentation: str, qty: str, boxes: str, dose: str, freq: str, duration: str }) },
  goals: str,
  symptomDays: str,
  eva: str,
  glasgow: str,
});

const VITAL_LABEL: Record<string, string> = { bp_systolic: 'PAS', bp_diastolic: 'PAD', pulse: 'FC', respRate: 'FR', temp: 'T°', satO2: 'SatO₂', glycemia: 'Glucemia', weight: 'Peso', height: 'Talla' };

/** Palabras comunes que también son nombres: solas no se tapan (sí junto al resto del nombre). */
const COMMON = new Set(['paciente', 'tres', 'rosa', 'luz', 'paz', 'blanca', 'cruz', 'dolores', 'mercedes', 'angeles', 'pilar', 'consuelo', 'socorro', 'amparo', 'esperanza', 'gloria', 'victoria', 'soledad', 'flor', 'sol', 'mar', 'leal', 'franco', 'blanco', 'moreno', 'rubio', 'bueno', 'santo', 'santa', 'del', 'los', 'las']);
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const NOTHING: DictationResult = { motive: '', hpi: '', physicalExam: '', vitals: { bp_systolic: '', bp_diastolic: '', pulse: '', respRate: '', temp: '', satO2: '', glycemia: '', weight: '', height: '' }, diagnoses: [], studies: [], medications: [], goals: '', symptomDays: '', eva: '', glasgow: '' };

export interface DictationItem { key: string; label: string; text: string; /** Diagnósticos, estudios y remedios se aprueban de a uno. */ single?: boolean; part: Partial<DictationResult> }
/** El borrador de la IA separado en partes: cada una se aprueba o se rechaza sola. */
export function dictationItems(r: DictationResult): DictationItem[] {
  const vit = Object.entries(r.vitals).filter(([, v]) => v);
  const out: DictationItem[] = [
    { key: 'motive', label: 'Motivo', text: r.motive, part: { motive: r.motive } },
    { key: 'hpi', label: 'Enf. actual', text: r.hpi, part: { hpi: r.hpi } },
    { key: 'vitals', label: 'Signos vitales', text: vit.map(([k, v]) => `${VITAL_LABEL[k]} ${v}`).join(' · '), part: { vitals: r.vitals } },
    { key: 'physicalExam', label: 'Examen físico', text: r.physicalExam, part: { physicalExam: r.physicalExam } },
    ...r.diagnoses.map((d, i) => ({ key: `dx${i}`, label: 'Diagnóstico', single: true, text: [d.code, d.name].filter(Boolean).join(' - '), part: { diagnoses: [d] } })),
    ...r.studies.map((x, i) => ({ key: `st${i}`, label: 'Estudio', single: true, text: `${x.type}: ${x.content}`, part: { studies: [x] } })),
    ...r.medications.map((m, i) => ({ key: `md${i}`, label: 'Receta', single: true, part: { medications: [m] },
      text: `${[m.drug, m.conc].filter(Boolean).join(' ')} (${[m.presentation, m.boxes ? `${m.boxes} caja${m.boxes === '1' ? '' : 's'}` : m.qty ? `x${m.qty}` : ''].filter(Boolean).join(' · ')}) ${[m.dose, m.freq, m.duration].filter(Boolean).join(', ')}`.trim() })),
    { key: 'goals', label: 'Indicaciones', text: r.goals, part: { goals: r.goals } },
    { key: 'stats', label: 'Estadística', text: [r.symptomDays && `${r.symptomDays} días de evolución`, r.eva && `EVA ${r.eva}`, r.glasgow && `Glasgow ${r.glasgow}`].filter(Boolean).join(' · '), part: { symptomDays: r.symptomDays, eva: r.eva, glasgow: r.glasgow } },
  ];
  return out.filter(x => x.text);
}
export const mergeParts = (items: DictationItem[]): DictationResult => items.reduce<DictationResult>((a, x) => ({ ...a, ...x.part }), NOTHING);

/** Saca nombre y C.I. del paciente del texto antes de mandarlo a la IA. */
export function anonymize(text: string, p: Pick<Patient, 'fullName' | 'id'>): string {
  let t = text;
  const words = String(p.fullName || '').split(/\s+/).filter(w => w.length >= 3);
  if (words.length) {
    // Nombre completo y pares de palabras seguidas ("Juan Pérez"), después cada palabra rara sola.
    const word = (pat: string) => new RegExp(`(^|[^\\p{L}])${pat}(?![\\p{L}])`, 'giu');
    t = t.replace(word(words.map(esc).join('\\s+')), '$1[paciente]');
    for (let i = 0; i + 1 < words.length; i++) t = t.replace(word(`${esc(words[i])}\\s+${esc(words[i + 1])}`), '$1[paciente]');
    for (const w of words) {
      const plain = w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (w.length >= 4 && !COMMON.has(plain)) t = t.replace(word(esc(w)), '$1[paciente]');
    }
    t = t.replace(/(\[paciente\]\s*){2,}/g, '[paciente] ');
  }
  const ci = String(p.id || '').replace(/\D/g, '');
  if (ci.length >= 5) t = t.replace(new RegExp(ci.split('').join('[.\\s]?'), 'g'), '[C.I.]');
  return t;
}

/** Para la grabación: el texto es la charla entre el médico y el paciente, no un dictado. */
function buildTalkPrompt(text: string, sex: string, age: string): AiPrompt {
  const p = buildPrompt(text, sex, age);
  const system = p.system
    .replace('El médico dictó en voz alta lo ocurrido en una consulta y el reconocimiento de voz lo pasó a texto (puede tener palabras mal reconocidas).',
      'El mensaje del usuario trae, pasada a texto, la CONVERSACIÓN de una consulta entre el médico y el paciente (y a veces un acompañante). Puede tener palabras mal reconocidas y a veces indica quién habla ("Hablante 1:", "Hablante 2:"): deducí por el contexto cuál es el médico.')
    .replace('- Usá SOLO lo que el médico dijo.', '- Lo que cuenta el paciente va en enfermedad actual; examen, diagnóstico, estudios, receta e indicaciones solo si el médico los dijo en voz alta.\n- No escribas el nombre ni el documento del paciente en ningún campo.\n- Usá SOLO lo que se dijo.');
  // Solo se cambia el título: el texto dictado no se toca.
  return { system, user: p.user.replace('Dictado:', 'Conversación:') };
}

function buildPrompt(text: string, sex: string, age: string): AiPrompt {
  const system = `Sos un asistente de un médico de Paraguay. El médico dictó en voz alta lo ocurrido en una consulta y el reconocimiento de voz lo pasó a texto (puede tener palabras mal reconocidas).
${DATA_RULE}

Ordená el dictado en los campos de la historia clínica, en español, con redacción clínica breve y en tercera persona.
Reglas:
- Usá SOLO lo que el médico dijo. No inventes datos, hallazgos, diagnósticos, estudios ni medicamentos. Si algo no se dijo, dejá el campo vacío ("") o la lista vacía.
- Corregí palabras médicas mal reconocidas por el dictado cuando sea evidente (ej.: "amoxi silina" → "amoxicilina").
- motive: motivo de consulta corto (pocas palabras).
- hpi: enfermedad actual (inicio, evolución, síntomas, lo que ya tomó).
- physicalExam: examen físico tal como lo describió, sin los signos vitales.
- vitals: solo números (sin unidades). Presión "120 80" → bp_systolic "120", bp_diastolic "80". Peso en kg, talla en cm, temperatura en °C.
- diagnoses: cada diagnóstico que el médico dijo, con su código CIE-10 más probable (ej. "J02.9") y el nombre.
- studies: estudios que pidió. type debe ser uno de: ${STUDY_TYPE_LIST.join(', ')}. content: el detalle (ej. "Hemograma, PCR").
- medications: medicamentos que indicó. presentation debe ser una de: ${PRESENTATION_LIST.join(', ')}. dose (ej. "1 comp"), freq (ej. "cada 8 horas"), duration (ej. "7 días"), qty: cantidad total si la dijo, boxes: cantidad de cajas si la dijo (solo el número).
- goals: indicaciones y recomendaciones para el paciente (reposo, dieta, signos de alarma, próximo control).
- symptomDays: días desde el inicio de los síntomas, como número, si se puede saber. eva: dolor 0 a 10 si lo dijo. glasgow: 3 a 15 si lo dijo.`;
  return { system, user: `Paciente: ${sex}, ${age || 'edad no indicada'}.\n\nDictado:\n"""\n${text}\n"""` };
}

function normalize(r: any, cie: Map<string, string>): DictationResult {
  const s = (v: unknown) => String(v ?? '').trim();
  const numStr = (v: unknown) => { const m = /-?\d+(?:[.,]\d+)?/.exec(s(v)); return m ? m[0].replace(',', '.') : ''; };
  const vit = r?.vitals || {};
  return {
    motive: s(r?.motive), hpi: s(r?.hpi), physicalExam: s(r?.physicalExam), goals: s(r?.goals),
    vitals: Object.fromEntries(Object.keys(VITAL_LABEL).map(k => [k, numStr(vit[k])])) as DictationResult['vitals'],
    diagnoses: (Array.isArray(r?.diagnoses) ? r.diagnoses : []).map((d: any) => {
      const code = s(d?.cie10).toUpperCase().replace(/[^A-Z0-9.]/g, '');
      const official = cie.get(code);
      return { code: official ? code : '', name: official || s(d?.name) };
    }).filter((d: any) => d.name),
    studies: (Array.isArray(r?.studies) ? r.studies : []).map((x: any) => ({ type: STUDY_TYPE_LIST.includes(s(x?.type)) ? s(x?.type) : 'Otros', content: s(x?.content) })).filter((x: any) => x.content),
    medications: (Array.isArray(r?.medications) ? r.medications : []).map((m: any) => ({
      drug: s(m?.drug), conc: s(m?.conc), presentation: PRESENTATION_LIST.includes(s(m?.presentation)) ? s(m?.presentation) : 'Otro',
      qty: s(m?.qty), boxes: numStr(m?.boxes), dose: s(m?.dose), freq: s(m?.freq), duration: s(m?.duration),
    })).filter((m: any) => m.drug),
    symptomDays: numStr(r?.symptomDays), eva: numStr(r?.eva), glasgow: numStr(r?.glasgow),
  };
}

export const ConsultDictation: React.FC<{
  patient: Patient;
  onApply: (r: DictationResult) => void;
  notify: (m: string, t?: 'info' | 'success' | 'error') => void;
  startOpen?: boolean;
}> = ({ patient, onApply, notify, startOpen }) => {
  const [open, setOpen] = useState(!!startOpen);
  const [text, setText] = useState('');
  const [prefs, setPrefs] = useState(loadAiPrefs);
  const engines = clinicalEngines(prefs);
  const [engine, setEngine] = useState<EngineId | ''>('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<DictationResult | null>(null);
  const [source, setSource] = useState('');

  useEffect(() => {
    const h = () => setPrefs(loadAiPrefs());
    window.addEventListener('careapp:ai-prefs', h);
    return () => window.removeEventListener('careapp:ai-prefs', h);
  }, []);
  const chosen = engine && engines.includes(engine) ? engine : engines[0];

  // El paciente puede cambiar mientras la IA responde: lo que llega tarde no se muestra en otra ficha.
  const patientId = useRef(patient.id);
  patientId.current = patient.id;

  const [talk, setTalk] = useState(false);           // el texto es una charla grabada, no un dictado
  const organize = async (source = text, isTalk = talk) => {
    if (!chosen) return;
    if (source.trim().length < 15) return notify('Dicte o escriba primero lo ocurrido en la consulta.', 'error');
    const born = patient.id;
    setBusy('Ordenando…'); setResult(null);
    try {
      const sex = patient.gender === 'M' ? 'masculino' : patient.gender === 'F' ? 'femenino' : 'sexo no indicado';
      const age = patientAgeLabel(patient) ? `${patientAgeLabel(patient)} años` : '';
      const [r, cie] = await Promise.all([
        askStructured(chosen, (isTalk ? buildTalkPrompt : buildPrompt)(anonymize(source, patient), sex, age), SCHEMA, isTalk ? 'grabacion_consulta' : 'dictado_consulta'),
        loadCie10Full().then(l => new Map(l.map(e => [e.code, e.name]))).catch(() => new Map<string, string>()),
      ]);
      if (patientId.current !== born) return;
      setResult(normalize(r.data, cie));
      setSource(r.source);
    } catch (e) {
      notify((e as Error)?.message || String(e), 'error');
    } finally { setBusy(''); }
  };

  // ----- Grabar la consulta (audio → texto → IA → campos) -----
  const rec = useRef<Awaited<ReturnType<typeof openRecorder>> | null>(null);
  const [recSecs, setRecSecs] = useState<number | null>(null);
  /** Grabación que no se pudo pasar a texto: queda solo en memoria para reintentar. */
  const [pending, setPending] = useState<Blob | null>(null);
  const timer = useRef<number>(0);
  const listener = audioProviders(prefs)[0];
  const startRec = async () => {
    try {
      const r = await openRecorder();
      rec.current = r;
      setPending(null);
      setRecSecs(0);
      const t0 = Date.now();
      timer.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - t0) / 1000);
        setRecSecs(secs);
        if (secs >= 40 * 60) void stopRec();          // tope: 40 minutos
      }, 1000);
    } catch {
      notify('No se pudo usar el micrófono. Permita el micrófono para esta página e intente de nuevo.', 'error');
    }
  };
  const stopRec = async () => {
    window.clearInterval(timer.current);
    setRecSecs(null);
    const r = rec.current;
    rec.current = null;
    if (r) await sendAudio(await r.stop());
  };
  useEffect(() => () => { window.clearInterval(timer.current); rec.current?.cancel(); rec.current = null; }, []);
  const sendAudio = async (blob: Blob) => {
    if (blob.size < 2000) return notify('La grabación quedó vacía. Revise el micrófono.', 'error');
    const born = patient.id;
    setBusy('Pasando a texto…'); setResult(null);
    try {
      const heard = await transcribe(blob, { conversation: true });
      if (patientId.current !== born) return;
      setPending(null);
      if (!heard.text) return notify('No se escuchó nada. Revise el micrófono y dicte de nuevo.', 'error');
      const next = spokenLayout(heard.text);
      const all = text.trim() ? `${text.trim()}\n${next}` : next;
      setText(all); setTalk(true);
      await organize(all, true);
    } catch (e) {
      if (patientId.current === born) setPending(blob);
      notify((e as Error)?.message || String(e), 'error');
    } finally { setBusy(''); }
  };
  const mmss = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

  const [decided, setDecided] = useState<Record<string, 'si' | 'no' | undefined>>({});
  useEffect(() => setDecided({}), [result]);
  const items = result ? dictationItems(result) : [];
  const waiting = items.filter(x => !decided[x.key]);
  const quick = waiting.filter(x => !x.single);
  const approve = (list: DictationItem[]) => {
    onApply(list.length === 1 ? { ...NOTHING, ...list[0].part } : mergeParts(list));
    setDecided(d => ({ ...d, ...Object.fromEntries(list.map(x => [x.key, 'si' as const])) }));
  };
  const finish = () => {
    setResult(null); setText(''); setTalk(false); setOpen(false);
  };

  return (
    <section className="bg-gradient-to-br from-violet-50 to-white rounded-xl border border-violet-200" data-testid="dictado-consulta">
      <button type="button" onClick={() => setOpen(!open)} className="w-full px-4 py-3 flex items-center gap-2 text-left">
        <Mic size={17} className="text-violet-700" />
        <span className="font-bold text-slate-900 text-sm">Grabar o dictar la consulta</span>
        <span className="text-xs text-slate-500 hidden sm:inline">La IA completa motivo, examen, diagnóstico, receta e indicaciones</span>
        <ChevronDown size={16} className={`ml-auto text-slate-500 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <div className="px-4 pb-4 space-y-3">
          {recorderSupported() && engines.length > 0 && (
            <div className="rounded-xl bg-white ring-1 ring-rose-200 p-3 flex flex-wrap items-center gap-3" data-testid="grabar-consulta">
              {recSecs === null ? (
                <button type="button" onClick={startRec} disabled={!!busy || !listener} className="h-12 px-5 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold flex items-center gap-2">
                  <Circle size={16} fill="currentColor" /> Grabar la consulta
                </button>
              ) : (
                <button type="button" onClick={() => void stopRec()} className="h-12 px-5 rounded-full bg-night-900 text-white font-bold flex items-center gap-2 animate-pulse">
                  <Square size={15} fill="currentColor" /> Terminar · {mmss(recSecs)}
                </button>
              )}
              <p className="flex-1 min-w-[14rem] text-xs text-slate-600">
                {listener
                  ? <>Graba la charla con el paciente. Al terminar, la IA llena la consulta y usted revisa antes de pasarla. <b>Avísele al paciente que se graba.</b> El audio no se guarda.</>
                  : <>Para grabar elija una IA de audio en Configuración.</>}
                {listener ? <span className="block text-slate-500">{`Pasa el audio a texto: ${providerName(listener)}.`}</span> : null}
              </p>
              {pending && !busy && recSecs === null ? (
                <button type="button" onClick={() => void sendAudio(pending)} className="px-3 py-2 rounded-lg border border-rose-300 text-rose-800 text-xs font-bold">Reintentar con la misma grabación</button>
              ) : null}
            </div>
          )}
          <p className="text-xs text-slate-600">
            O toque el micrófono y cuente la consulta como se la contaría a un colega: motivo, desde cuándo, signos vitales, examen, diagnóstico, estudios, receta e indicaciones.{' '}
            {usesAudioAi(prefs) ? <>Toque de nuevo el micrófono para terminar; las comas y los puntos se ponen solos. </> : <>Puede decir <b>"coma"</b>, <b>"punto"</b> o <b>"punto y aparte"</b>. </>}Antes de enviar a la IA se quitan el nombre y la C.I. del paciente.
          </p>
          <AiDataNotice providers={engines.length ? [chosen, ...engines.filter(x => x !== chosen)].map(providerName) : []} sends="el texto dictado, sexo y edad." />
          <div className="relative">
            <textarea rows={6} value={text} onChange={e => setText(e.target.value)} aria-label="Texto dictado"
              placeholder={speechSupported() ? 'Toque el micrófono y hable… (o escriba aquí)' : 'Este navegador no permite dictar: escriba aquí o use Chrome / Edge / el celular.'}
              className="w-full border border-violet-200 rounded-xl px-3 py-2 pr-12 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500" />
            <div className="absolute top-2 right-2"><DictateButton value={text} onChange={setText} label="la consulta" onError={m => notify(m, 'error')} /></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {engines.length ? (
              <>
                {engines.length > 1 ? (
                  <select value={chosen} onChange={e => setEngine(e.target.value as EngineId)} className="border border-slate-300 rounded-lg px-2 py-2 text-xs bg-white font-semibold" aria-label="IA para ordenar">
                    {engines.map(id => <option key={id} value={id}>{engineInfo(id)?.name}</option>)}
                  </select>
                ) : null}
                <button type="button" onClick={() => void organize()} disabled={!!busy || !text.trim()} className="bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {busy ? busy : `Ordenar con ${engineInfo(chosen)?.name || 'IA'}`}
                </button>
              </>
            ) : (
              <span className="text-xs text-slate-600">Para ordenar el dictado elija una IA que responda en la ficha (Gemini, Claude o ChatGPT con su clave, o la IA del programa en la PC). <button type="button" onClick={openAiSettings} className="font-bold text-violet-700 underline">Elegir IA</button></span>
            )}
            {text ? <button type="button" onClick={() => { setText(''); setTalk(false); setResult(null); }} className="text-xs font-semibold text-slate-500 hover:text-red-600 flex items-center gap-1 ml-auto"><Trash2 size={13} /> Borrar dictado</button> : null}
            {engines.length ? <button type="button" onClick={openAiSettings} className="text-[11px] font-semibold text-slate-500 hover:text-violet-700 flex items-center gap-1" title="Elegir qué IA usar"><Settings size={12} /> Elegir IA</button> : null}
          </div>

          {result ? (
            <div className="bg-white border border-violet-200 rounded-xl p-3" data-testid="dictado-resultado">
              <p className="text-xs text-slate-600 mb-1">{`Borrador de la IA (${source}).`} <span>Apruebe o rechace cada parte: solo lo aprobado pasa a la consulta. Lo que ya escribió no se borra.</span></p>
              {items.length === 0 && <p className="py-2 text-sm text-slate-600">No se encontró ningún dato de consulta en el texto.</p>}
              {items.map(x => {
                const st = decided[x.key];
                const allergy = x.part.medications ? allergyWarnings(patient.allergies, x.part.medications as any)[0] : undefined;
                return (
                  <div key={x.key} data-testid={`borrador-${x.key}`} className="flex flex-wrap sm:flex-nowrap items-start gap-x-3 gap-y-1 py-2 border-b border-slate-100 last:border-0">
                    <span className="w-full sm:w-28 shrink-0 text-xs font-bold text-slate-600 sm:pt-2">{x.label}</span>
                    <div className={`flex-1 min-w-[12rem] text-sm text-slate-900 whitespace-pre-wrap sm:pt-1.5 ${st === 'no' ? 'opacity-50 line-through' : ''}`}><span data-notr>{x.text}</span>{allergy ? <b className={`block text-xs ${allergy.level === 'fuerte' ? 'text-red-700' : 'text-amber-800'}`}>{`Alergia: ${allergy.text}`}</b> : null}</div>
                    {st === 'si' ? <span className="min-h-10 px-2 text-xs font-bold text-emerald-700 flex items-center gap-1"><Check size={14} /> Agregado</span>
                      : st === 'no' ? <button type="button" onClick={() => setDecided(d => ({ ...d, [x.key]: undefined }))} className="min-h-10 px-2 text-xs font-bold text-slate-600 underline">Rechazado (deshacer)</button>
                      : <span className="flex gap-1.5">
                          <button type="button" onClick={() => approve([x])} className="min-h-10 px-3 rounded-lg bg-teal-50 ring-1 ring-teal-300 text-teal-800 text-xs font-bold hover:bg-teal-100">Aprobar</button>
                          <button type="button" onClick={() => setDecided(d => ({ ...d, [x.key]: 'no' }))} className="min-h-10 px-3 rounded-lg text-slate-600 text-xs font-bold hover:bg-slate-100">Rechazar</button>
                        </span>}
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center gap-2 pt-3">
                {quick.length > 1 ? <button type="button" onClick={() => approve(quick)} className="min-h-11 bg-teal-700 hover:bg-teal-800 text-white px-4 rounded-xl text-xs font-bold" data-testid="aprobar-textos">Aprobar textos y signos</button> : null}
                <button type="button" onClick={finish} className="min-h-11 px-4 text-xs font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 rounded-xl">{waiting.length ? 'Cerrar y descartar lo demás' : 'Listo'}</button>
                {waiting.some(x => x.single) ? <span className="text-xs text-slate-600">Diagnósticos, estudios y receta se aprueban de a uno.</span> : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
