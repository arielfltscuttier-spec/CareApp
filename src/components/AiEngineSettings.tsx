import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ExternalLink, Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import { ENGINES, engineInfo, fallbackOrder, loadAiPrefs, saveAiPrefs, runsInApp, testEngine } from '../services/aiEngines';
import type { AiPrefs, EngineId } from '../services/aiEngines';

const inputCls = 'w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-violet-500 text-sm';

/** Sección "Motor de IA" de Configuración: el médico marca las IA que quiere ver como botones. */
export const AiEngineSettings: React.FC<{ notify: (msg: string, type?: 'info' | 'success' | 'error') => void }> = ({ notify }) => {
  const [prefs, setPrefs] = useState<AiPrefs>(loadAiPrefs);
  const [show, setShow] = useState<Partial<Record<EngineId, boolean>>>({});
  const [testing, setTesting] = useState<EngineId | null>(null);
  // Si llega la elección hecha en otro equipo (celular, tablet), se muestra al instante.
  useEffect(() => {
    const reload = () => setPrefs(loadAiPrefs());
    window.addEventListener('careapp:ai-prefs', reload);
    return () => window.removeEventListener('careapp:ai-prefs', reload);
  }, []);

  const update = (next: AiPrefs) => { setPrefs(next); saveAiPrefs(next); };
  const toggle = (id: EngineId) => {
    const on = prefs.selected.includes(id);
    // la nueva IA queda al final del orden de respaldo
    const selected = on ? prefs.selected.filter(x => x !== id) : [...prefs.selected, id];
    update({ ...prefs, selected });
  };
  /** Sube o baja una IA en el orden de respaldo (cambia su lugar entre las elegidas). */
  const move = (id: EngineId, dir: -1 | 1) => {
    const order = fallbackOrder(prefs);
    const i = order.indexOf(id);
    const other = order[i + dir];
    if (!other) return;
    const sel = [...prefs.selected];
    const a = sel.indexOf(id), b = sel.indexOf(other);
    [sel[a], sel[b]] = [sel[b], sel[a]];
    update({ ...prefs, selected: sel });
  };
  const order = fallbackOrder(prefs);
  const setKey = (id: EngineId, v: string) => update({ ...prefs, keys: { ...prefs.keys, [id]: v.trim() } });
  const setModel = (id: EngineId, v: string) => update({ ...prefs, models: { ...prefs.models, [id]: v.trim() } });

  const test = async (id: EngineId) => {
    setTesting(id);
    try {
      notify(await testEngine(id, prefs.keys[id] || '', prefs.models[id]), 'success');
    } catch (e: any) {
      notify(e?.message || 'No se pudo conectar.', 'error');
    } finally {
      setTesting(null);
    }
  };

  return (
    <section id="ajustes-ia" className="space-y-3">
      <h3 className="font-bold text-sm text-slate-900 border-b pb-1 flex items-center gap-1.5"><Sparkles size={15} className="text-violet-600" /> Motor de IA</h3>
      <p className="text-[11px] text-slate-500">
        Marque las IA que quiere usar. Cada una aparece como un botón en la consulta y en internados.
        Gemini, Claude y ChatGPT responden <b>dentro de la ficha</b> si pega su clave; sin clave, el botón copia el caso (sin nombre ni C.I.) y abre su página.
        Lo que elija aquí (y las claves) <b>pasa solo a sus otros equipos</b> (PC, celular, tablet) por su propio Google Drive, en la carpeta privada de Vitafolio. Las claves no van en los respaldos que descarga ni se comparten con la secretaria.
      </p>
      {order.length > 0 && (
        <div className="border border-violet-200 bg-violet-50/50 rounded-xl p-3" data-testid="ai-fallback-order">
          <p className="text-xs font-bold text-slate-800">Orden de respaldo</p>
          <p className="text-[11px] text-slate-500 mb-2">
            Responde la primera. Si falla (sin saldo, sin internet o error), la app pasa sola a la siguiente, sin que usted haga nada.
          </p>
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
      <div className="space-y-2">
        {ENGINES.map(e => {
          const on = prefs.selected.includes(e.id);
          const needsKey = e.api && e.id !== 'servidor';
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
              {on && needsKey && (
                <div className="mt-2 pl-6 space-y-2">
                  <div className="grid sm:grid-cols-[1fr_12rem] gap-2">
                    <label className="block text-xs">
                      <span className="font-bold text-slate-700 block mb-1">Clave de {e.name} (opcional)</span>
                      <div className="flex gap-1">
                        <input type={show[e.id] ? 'text' : 'password'} autoComplete="off" spellCheck={false} className={inputCls + ' font-mono'}
                          value={prefs.keys[e.id] || ''} onChange={ev => setKey(e.id, ev.target.value)} placeholder="Pegue aquí la clave" />
                        <button type="button" onClick={() => setShow(s => ({ ...s, [e.id]: !s[e.id] }))} className="px-2 rounded-lg border border-slate-300 text-slate-500" title={show[e.id] ? 'Ocultar' : 'Mostrar'}>
                          {show[e.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </label>
                    <label className="block text-xs">
                      <span className="font-bold text-slate-700 block mb-1">Modelo</span>
                      <input className={inputCls + ' font-mono'} value={prefs.models[e.id] || ''} onChange={ev => setModel(e.id, ev.target.value)} placeholder={e.defaultModel} />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <a href={e.keyUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-violet-700 hover:underline flex items-center gap-0.5">Conseguir clave <ExternalLink size={11} /></a>
                    <span className="text-slate-500">{e.keyNote}</span>
                    {prefs.keys[e.id] ? (
                      <button type="button" onClick={() => test(e.id)} disabled={testing === e.id} className="ml-auto px-2.5 py-1 rounded-lg border border-violet-300 text-violet-800 font-bold hover:bg-violet-50 flex items-center gap-1 disabled:opacity-50">
                        {testing === e.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Probar conexión
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
