import React, { useEffect, useState } from 'react';
import { ChevronDown, CircleHelp, Lightbulb, MessageCircle, Search, Send, TriangleAlert, X } from 'lucide-react';
import { HELP_TOPICS } from '../data/helpTopics';
import { loadMine, markRepliesSeen, readDraft, saveDraft, sendFeedback } from '../services/feedback';
import type { FeedbackKind, FeedbackMessage, Mailbox } from '../services/feedback';
import { tr } from '../i18n';
import { LegalLinks } from './Legal';
import { FEEDBACK_STATUS, feedbackDate } from './feedbackLabels';

const KINDS: Array<{ id: FeedbackKind; label: string; ask: string; placeholder: string; icon: typeof Lightbulb }> = [
  { id: 'mejora', label: 'Quiero sugerir una mejora', ask: '¿Qué le gustaría mejorar o agregar en la app?', placeholder: 'Ej.: me ayudaría poder…', icon: Lightbulb },
  { id: 'queja', label: 'Algo no funciona o no me gusta', ask: '¿Qué pasó? ¿En qué pantalla estaba?', placeholder: 'Ej.: en la receta, cuando toco…', icon: TriangleAlert },
  { id: 'consulta', label: 'Tengo una pregunta', ask: '¿En qué lo podemos ayudar?', placeholder: 'Ej.: ¿cómo hago para…?', icon: CircleHelp },
];
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Ayuda para el médico: preguntas frecuentes y mensajes al administrador, con sus respuestas. */
export const HelpModal: React.FC<{ name: string; specialty: string; onClose: () => void; onSeen: () => void; notify: (m: string, t: 'success' | 'error' | 'info') => void }> = ({ name, specialty, onClose, onSeen, notify }) => {
  const [draft] = useState(readDraft);
  const [tab, setTab] = useState<'faq' | 'escribir' | 'mios'>(draft.text ? 'escribir' : 'faq');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState('');
  const [kind, setKind] = useState<FeedbackKind>(draft.kind || 'mejora');
  const [text, setText] = useState(draft.text);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [box, setBox] = useState<Mailbox | null>(null);
  const [loadErr, setLoadErr] = useState('');

  const load = (interactive: boolean) => {
    setLoadErr('');
    loadMine(interactive).then(setBox).catch(() => setLoadErr('No se pudieron traer sus mensajes.'));
  };
  useEffect(() => load(false), []);
  useEffect(() => { if (tab === 'mios' && box) { markRepliesSeen(box.messages); onSeen(); } }, [tab, box]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => saveDraft({ kind, text }), [kind, text]);

  const current = KINDS.find(k => k.id === kind)!;
  const words = plain(find).split(/\s+/).filter(Boolean);
  const topics = HELP_TOPICS.filter(t => { const all = plain([t.q, ...t.a].flatMap(x => [x, tr(x)]).join(' ')); return words.every(w => all.includes(w)); });
  const closed = box !== null && !box.enabled;

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const m = await sendFeedback({ kind, text, name, specialty });
      setBox(b => ({ enabled: true, admin: !!b?.admin, contact: b?.contact, messages: [m, ...(b?.messages || [])] }));
      setText('');
      setTab('mios');
      notify('Mensaje enviado. ¡Gracias!', 'success');
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 flex items-end sm:items-center justify-center z-[62] sm:p-3 print:hidden" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Ayuda" className="bg-white w-full sm:max-w-xl h-[92dvh] sm:h-[80vh] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="bg-night-900 text-white px-5 py-4 flex items-center justify-between shrink-0">
          <h2 className="font-display font-extrabold text-lg">Ayuda</h2>
          <button onClick={onClose} className="p-1.5 text-slate-300 hover:text-white" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 p-3 border-b border-slate-200 shrink-0">
          {([['faq', 'Preguntas'], ['escribir', 'Escribir'], ['mios', 'Mis mensajes']] as const).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id} className={`h-10 rounded-full text-sm font-bold ${tab === id ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{label}</button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'faq' && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 border border-slate-300 rounded-full px-4 h-11 focus-within:ring-2 focus-within:ring-teal-500">
                <Search size={17} className="text-slate-400 shrink-0" />
                <input value={find} onChange={e => setFind(e.target.value)} placeholder="Buscar en la ayuda" aria-label="Buscar en la ayuda" data-no-dictation className="flex-1 min-w-0 outline-none text-sm bg-transparent" />
              </label>
              {topics.map(t => (
                <div key={t.q} className="border border-slate-200 rounded-xl">
                  <button onClick={() => setOpen(o => (o === t.q ? '' : t.q))} aria-expanded={open === t.q} className="w-full flex items-center gap-2 text-left px-4 py-3 text-sm font-semibold text-slate-800">
                    <span className="flex-1">{t.q}</span><ChevronDown size={18} className={`shrink-0 text-slate-400 transition ${open === t.q ? 'rotate-180' : ''}`} />
                  </button>
                  {open === t.q && <ul className="px-4 pb-3 pl-8 list-disc space-y-1 text-sm text-slate-700">{t.a.map(a => <li key={a}>{a}</li>)}</ul>}
                </div>
              ))}
              {!topics.length && <p className="text-sm text-slate-600 py-3">No encontramos esa pregunta.</p>}
              <button onClick={() => { setKind('consulta'); setTab('escribir'); }} className="w-full h-11 rounded-full border border-teal-600 text-teal-800 text-sm font-bold">No encontré lo que buscaba</button>
              <LegalLinks className="justify-center pt-2" />
            </div>
          )}

          {tab === 'escribir' && (
            <div className="space-y-3">
              <div className="space-y-2">
                {KINDS.map(({ id, label, icon: Icon }) => (
                  <button key={id} onClick={() => setKind(id)} aria-pressed={kind === id} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-bold text-left ${kind === id ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-slate-200 text-slate-700'}`}>
                    <Icon size={20} className="shrink-0" /> {label}
                  </button>
                ))}
              </div>
              {closed ? (
                <p className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3">El buzón todavía no está encendido.</p>
              ) : (
                <>
                  <label className="block text-sm font-bold text-slate-800" htmlFor="ayuda-texto">{current.ask}</label>
                  <textarea id="ayuda-texto" value={text} onChange={e => setText(e.target.value)} maxLength={3000} rows={5} placeholder={current.placeholder} className="w-full border border-slate-300 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
                  <p className="text-xs text-slate-500">No escriba nombres ni datos de pacientes.</p>
                  {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
                  <button onClick={send} disabled={busy || text.trim().length < 3} className="w-full h-12 rounded-full bg-teal-700 hover:bg-teal-800 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-40"><Send size={17} /> Enviar</button>
                </>
              )}
              {box?.contact && (
                <a href={box.contact} target="_blank" rel="noreferrer" className="w-full h-12 rounded-full border border-green-600 text-green-800 font-bold text-sm flex items-center justify-center gap-2"><MessageCircle size={18} /> Escribir por WhatsApp</a>
              )}
            </div>
          )}

          {tab === 'mios' && (
            loadErr ? (
              <div className="text-sm text-slate-700 space-y-3"><p>{loadErr}</p><button onClick={() => load(true)} className="h-10 px-4 rounded-full bg-teal-700 text-white font-bold">Reintentar</button></div>
            ) : !box ? <p className="text-sm text-slate-500">Cargando…</p>
              : !box.messages.length ? <p className="text-sm text-slate-600">Todavía no mandó mensajes.</p>
                : <div className="space-y-3">{box.messages.map(m => <MyMessage key={m.id} m={m} />)}</div>
          )}
        </div>
      </div>
    </div>
  );
};

const MyMessage: React.FC<{ m: FeedbackMessage }> = ({ m }) => {
  const st = FEEDBACK_STATUS[m.status];
  return (
    <article className="border border-slate-200 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500"><span translate="no">{feedbackDate(m.at)}</span><span className={`px-2 py-0.5 rounded-full font-bold ${st.cls}`}>{st.mine}</span></div>
      <p translate="no" className="text-sm text-slate-800 whitespace-pre-wrap break-words">{m.text}</p>
      {m.reply && <div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-950"><div className="text-xs font-bold mb-1">Respuesta de Vitafolio</div><p translate="no" className="whitespace-pre-wrap break-words">{m.reply}</p></div>}
    </article>
  );
};
