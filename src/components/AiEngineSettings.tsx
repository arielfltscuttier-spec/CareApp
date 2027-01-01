import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Brain, Check, CheckCircle2, ExternalLink, FlaskConical, KeyRound, Loader2, Mic, Sparkles, Wand2, X } from 'lucide-react';
import { AI_TASKS, ENGINES, MEDICAL_AIS, engineFor, engineInfo, fallbackOrder, loadAiPrefs, providerName, runsInApp, saveAiPrefs } from '../services/aiEngines';
import type { AiPrefs, EngineId, KeyId, ProviderId, TaskId, TaskInfo } from '../services/aiEngines';
import { audioReady } from '../services/transcribe';
import { AiKeySetup, checkKey, openKeyPage } from './AiKeySetup';

const inputCls = 'w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-violet-500 text-sm';
const TASK_ICON = { audio: Mic, lectura: FlaskConical, clinico: Brain };
const needsKey = (id: ProviderId): id is KeyId => id !== 'servidor' && id !== 'navegador';

/** IA que hoy hace cada tarea (la elegida o, si no eligió, la que se usa sola). */
const current = (task: TaskId, p: AiPrefs): ProviderId | undefined =>
  p.tasks[task] || (task === 'audio' ? 'navegador' : engineFor(task, p));
const ready = (id: ProviderId | undefined, p: AiPrefs) => !!id && (id === 'elevenlabs' || id === 'navegador' ? audioReady(id, p) : runsInApp(id, p));

/** Pone una IA en una tarea; si responde en la ficha, queda también entre las elegidas (botones y respaldo). */
function assign(p: AiPrefs, tasks: TaskId[], id: ProviderId): AiPrefs {
  const engine = engineInfo(id);
  return {
    ...p,
    tasks: { ...p.tasks, ...Object.fromEntries(tasks.map(t => [t, id])) },
    selected: engine && !p.selected.includes(engine.id) ? [...p.selected, engine.id] : p.selected,
  };
}

interface Step { id: KeyId; tasks: TaskInfo[] }
/** Claves que faltan para que las tres tareas anden con la cuenta del médico (una sola clave sirve para varias tareas). */
function missingSteps(p: AiPrefs): Step[] {
  const steps: Step[] = [];
  for (const t of AI_TASKS) {
    const now = current(t.id, p);
    if (now && needsKey(now) && ready(now, p)) continue;
    const id = p.tasks[t.id] && needsKey(p.tasks[t.id]!) ? p.tasks[t.id] as KeyId : t.recommended;
    const same = steps.find(s => s.id === id);
    if (same) same.tasks.push(t); else steps.push({ id, tasks: [t] });
  }
  return steps;
}

/** Sección "Motor de IA" de Configuración: una IA para cada tarea, con la cuenta del médico. */
export const AiEngineSettings: React.FC<{ notify: (msg: string, type?: 'info' | 'success' | 'error') => void }> = ({ notify }) => {
  const [prefs, setPrefs] = useState<AiPrefs>(loadAiPrefs);
  const [guide, setGuide] = useState<{ steps: Step[]; at: number } | null>(null);
  const [changing, setChanging] = useState<TaskId | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  // Si llega la elección hecha en otro equipo (celular, tablet), se muestra al instante.
  useEffect(() => {
    const reload = () => setPrefs(loadAiPrefs());
    window.addEventListener('careapp:ai-prefs', reload);
    return () => window.removeEventListener('careapp:ai-prefs', reload);
  }, []);

  /** Parte siempre de lo último guardado: comprobar una clave tarda y mientras tanto pudo cambiar algo. */
  const update = (fn: (p: AiPrefs) => AiPrefs) => { const next = fn(loadAiPrefs()); setPrefs(next); saveAiPrefs(next); };
  const withKey = (p: AiPrefs, id: KeyId, key: string): AiPrefs => ({ ...p, keys: { ...p.keys, [id]: key } });

  // ----- Configurar por mí -----
  const startGuide = () => {
    let next = loadAiPrefs();
    // Si ya tiene la clave de una IA que falta poner en una tarea, se usa sin pedir nada.
    let steps = missingSteps(next);
    for (const s of steps) if (next.keys[s.id]?.trim()) next = assign(next, s.tasks.map(t => t.id), s.id);
    steps = missingSteps(next);
    update(() => next);
    setChanging(null);
    if (!steps.length) { setGuide(null); return notify('Ya está todo configurado con su propia cuenta.', 'success'); }
    setGuide({ steps, at: 0 });
    openKeyPage(steps[0].id);
  };
  const guideStep = guide && guide.steps[guide.at];
  const guideNext = () => { if (guide) setGuide({ ...guide, at: guide.at + 1 }); };

  // ----- Orden de respaldo y lista completa -----
  const toggle = (id: EngineId) => update(p => {
    const on = p.selected.includes(id);
    // la nueva IA queda al final del orden de respaldo
    const selected = on ? p.selected.filter(x => x !== id) : [...p.selected, id];
    // si se saca una IA, deja también las tareas que tenía
    const tasks = on ? Object.fromEntries(Object.entries(p.tasks).filter(([, v]) => v !== id)) as AiPrefs['tasks'] : p.tasks;
    return { ...p, selected, tasks };
  });
  /** Sube o baja una IA en el orden de respaldo (cambia su lugar entre las elegidas). */
  const move = (id: EngineId, dir: -1 | 1) => update(p => {
    const list = fallbackOrder(p);
    const other = list[list.indexOf(id) + dir];
    if (!other) return p;
    const sel = [...p.selected];
    const a = sel.indexOf(id), b = sel.indexOf(other);
    [sel[a], sel[b]] = [sel[b], sel[a]];
    return { ...p, selected: sel };
  });
  const order = fallbackOrder(prefs);

  const test = async (id: KeyId) => {
    setTesting(id);
    try { notify(await checkKey(id, prefs.keys[id] || '', prefs.models[id as EngineId]), 'success'); }
    catch (e: any) { notify(e?.message || 'No se pudo conectar.', 'error'); }
    finally { setTesting(null); }
  };
  const removeKey = (id: KeyId) => {
    if (!window.confirm(`¿Quitar la clave de ${providerName(id)} de todos sus equipos?`)) return;
    update(p => { const keys = { ...p.keys }; delete keys[id]; return { ...p, keys }; });
  };

  return (
    <section id="ajustes-ia" className="space-y-4">
      <h3 className="font-bold text-sm text-slate-900 border-b pb-1 flex items-center gap-1.5"><Sparkles size={15} className="text-violet-600" /> Motor de IA</h3>

      <div className="rounded-2xl bg-violet-50 ring-1 ring-violet-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3" data-testid="ia-aviso-pago">
        <div className="flex-1">
          <p className="text-sm font-bold text-slate-900">Cada IA se paga con su propia cuenta</p>
          <p className="text-xs text-slate-600">La empresa de la IA le cobra a usted según el uso. Vitafolio no cobra ese gasto.</p>
        </div>
        <button type="button" onClick={startGuide} className="h-12 px-5 rounded-full bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm flex items-center justify-center gap-2 shrink-0">
          <Wand2 size={17} /> Configurar por mí
        </button>
      </div>

      {guide && (
        <div className="rounded-2xl ring-2 ring-violet-500 bg-white p-4 space-y-3" data-testid="ia-guia">
          {guideStep ? (
            <>
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <p className="text-[11px] font-bold text-violet-700">{`Clave ${guide.at + 1} de ${guide.steps.length}`}</p>
                  <p className="text-base font-bold text-slate-900">{providerName(guideStep.id)}</p>
                  <p className="text-xs text-slate-600">{guideStep.tasks.map(t => t.name).join(' · ')}</p>
                </div>
                <button type="button" onClick={() => setGuide(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={16} /></button>
              </div>
              <p className="text-xs text-slate-700">Abra la página, entre con su cuenta, cree la clave y cópiela. Después vuelva aquí y péguela.</p>
              <AiKeySetup key={guideStep.id} id={guideStep.id} opened={guide.at === 0} model={prefs.models[guideStep.id as EngineId]}
                onReady={(key, msg) => { update(p => assign(withKey(p, guideStep.id, key), guideStep.tasks.map(t => t.id), guideStep.id)); notify(msg, 'success'); guideNext(); }} />
              <button type="button" onClick={() => guideNext()} className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline">Dejar para después</button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <CheckCircle2 size={20} className="text-teal-600" />
              <p className="flex-1 text-sm font-bold text-slate-900">{missingSteps(prefs).length ? 'Quedó una clave sin cargar. Puede seguir cuando quiera.' : 'Listo. Sus tres tareas ya tienen IA.'}</p>
              <button type="button" onClick={() => setGuide(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700">Cerrar</button>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        {AI_TASKS.map(t => {
          const Icon = TASK_ICON[t.id];
          const id = current(t.id, prefs);
          const ok = ready(id, prefs);
          const keyId = id && needsKey(id) ? id : null;
          return (
            <div key={t.id} className="rounded-2xl ring-1 ring-slate-200 bg-white p-4 space-y-3" data-testid={`ia-tarea-${t.id}`}>
              <div className="flex items-start gap-3">
                <span className="h-10 w-10 shrink-0 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center"><Icon size={20} /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900">{t.name}</p>
                  <p className="text-xs text-slate-500">{t.help}</p>
                </div>
                <span className={'shrink-0 text-[11px] font-bold rounded-full px-2 py-1 ' + (id === 'servidor' ? 'bg-slate-100 text-slate-600' : ok ? 'bg-teal-50 text-teal-800' : 'bg-amber-100 text-amber-900')}>
                  {id === 'servidor' ? 'Según su cuenta' : ok ? 'En uso' : id ? 'Falta la clave' : 'Sin elegir'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2" role="radiogroup" aria-label={t.name}>
                {t.options.map(o => {
                  const on = o === id;
                  return (
                    <button key={o} type="button" role="radio" aria-checked={on} onClick={() => { setChanging(null); update(p => assign(p, [t.id], o)); }}
                      className={'min-h-11 px-3 py-1.5 rounded-xl text-sm font-bold ring-1 text-left sm:text-center ' + (on ? 'bg-violet-700 text-white ring-violet-700' : 'bg-white text-slate-700 ring-slate-300 hover:ring-violet-400')}>
                      <span className="block leading-tight">{providerName(o)}</span>
                      {o === t.recommended && <span className={'block text-[10px] font-bold ' + (on ? 'text-violet-100' : 'text-violet-700')}>{t.why}</span>}
                    </button>
                  );
                })}
              </div>
              {id === 'servidor' && <p className="text-xs text-slate-500">Funciona solo con las cuentas habilitadas por Vitafolio.</p>}
              {id === 'navegador' && <p className="text-xs text-slate-500">Gratis y sin clave, pero se equivoca más con palabras médicas. No sirve para grabar la consulta.</p>}
              {keyId && ok && changing !== t.id && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="flex items-center gap-1 text-slate-600"><KeyRound size={13} /> Clave guardada</span>
                  <button type="button" onClick={() => void test(keyId)} disabled={testing === keyId} className="px-2.5 py-1.5 rounded-lg border border-violet-300 text-violet-800 font-bold flex items-center gap-1 disabled:opacity-50">
                    {testing === keyId ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Probar conexión
                  </button>
                  <button type="button" onClick={() => setChanging(t.id)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold">Cambiar clave</button>
                  <button type="button" onClick={() => removeKey(keyId)} className="px-2.5 py-1.5 rounded-lg text-slate-500 font-semibold hover:text-red-700">Quitar</button>
                </div>
              )}
              {keyId && (!ok || changing === t.id) && !(guideStep?.id === keyId) && (
                <AiKeySetup key={keyId} id={keyId} model={prefs.models[keyId as EngineId]}
                  onReady={(key, msg) => { update(p => withKey(p, keyId, key)); setChanging(null); notify(msg, 'success'); }} />
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl ring-1 ring-slate-200 bg-white p-4 space-y-3" data-testid="ia-medicas-ajustes">
        <div>
          <p className="text-sm font-bold text-slate-900">IA médicas</p>
          <p className="text-xs text-slate-500">Se abren en su página, con la cuenta de usted. En la consulta, el botón "IA médicas" copia el caso (sin nombre ni C.I.) y las abre.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-2">
          {MEDICAL_AIS.map(e => (
            <a key={e.id} href={e.web} target="_blank" rel="noopener noreferrer" className="rounded-xl ring-1 ring-violet-200 bg-violet-50/50 hover:bg-violet-100 px-3 py-2">
              <span className="text-sm font-bold text-violet-900 flex items-center gap-1">{e.name} <ExternalLink size={12} /></span>
              <span className="block text-[11px] text-slate-600">{e.note}</span>
            </a>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-slate-500">Lo que elija y las claves pasan solos a sus otros equipos por su Google Drive. Las claves no van en los respaldos ni se comparten con la secretaria.</p>

      <details className="rounded-2xl ring-1 ring-slate-200 bg-white p-4" data-testid="ia-mas-opciones">
        <summary className="text-sm font-bold text-slate-700 cursor-pointer">Más opciones</summary>
        <div className="mt-3 space-y-4">
          {order.length > 0 && (
            <div data-testid="ai-fallback-order">
              <p className="text-xs font-bold text-slate-800">Orden de respaldo</p>
              <p className="text-[11px] text-slate-500 mb-2">Si la IA de una tarea falla (sin saldo, sin internet o error), la app pasa sola a la siguiente de esta lista.</p>
              <ol className="space-y-1">
                {order.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 text-sm bg-white border border-slate-200 rounded-lg px-2 py-1">
                    <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[11px] font-bold flex items-center justify-center">{i + 1}</span>
                    <span className="flex-1 font-bold text-slate-800">{engineInfo(id)?.name}</span>
                    <button type="button" onClick={() => move(id, -1)} disabled={i === 0} className="p-1 rounded border border-slate-300 text-slate-600 disabled:opacity-30" title="Subir" aria-label={`Subir ${engineInfo(id)?.name}`}><ArrowUp size={13} /></button>
                    <button type="button" onClick={() => move(id, 1)} disabled={i === order.length - 1} className="p-1 rounded border border-slate-300 text-slate-600 disabled:opacity-30" title="Bajar" aria-label={`Bajar ${engineInfo(id)?.name}`}><ArrowDown size={13} /></button>
                  </li>
                ))}
              </ol>
              {order.length === 1 && <p className="text-[11px] text-amber-700 mt-1">Hay una sola IA que responde en la ficha: si falla, no hay respaldo. Pegue la clave de otra IA para tener uno.</p>}
            </div>
          )}
          <div>
            <p className="text-xs font-bold text-slate-800 mb-2">Botones que aparecen en la consulta</p>
            <div className="space-y-2">
              {ENGINES.map(e => {
                const on = prefs.selected.includes(e.id);
                return (
                  <div key={e.id} className={'border rounded-xl p-3 ' + (on ? 'border-violet-300 bg-violet-50/40' : 'border-slate-200')}>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" checked={on} onChange={() => toggle(e.id)} className="mt-0.5 accent-violet-600" aria-label={e.name} />
                      <span className="flex-1">
                        <span className="text-sm font-bold text-slate-800">{e.name}</span>
                        {on && (
                          <span className={'ml-2 text-[10px] font-bold uppercase rounded px-1.5 py-0.5 ' + (runsInApp(e.id, prefs) ? 'bg-violet-600 text-white' : 'bg-slate-200 text-slate-600')}>
                            {runsInApp(e.id, prefs) ? 'Responde en la ficha' : 'Abre su página'}
                          </span>
                        )}
                        <span className="block text-[11px] text-slate-500">{e.note}</span>
                      </span>
                    </label>
                    {on && e.defaultModel && (
                      <label className="block text-xs mt-2 pl-6 max-w-xs">
                        <span className="font-bold text-slate-700 block mb-1">Modelo</span>
                        <input data-no-dictation className={inputCls + ' font-mono'} value={prefs.models[e.id] || ''} placeholder={e.defaultModel}
                          onChange={ev => { const v = ev.target.value.trim(); update(p => ({ ...p, models: { ...p.models, [e.id]: v } })); }} />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
};
