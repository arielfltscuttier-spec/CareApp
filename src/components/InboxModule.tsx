import React, { useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { loadAll, updateFeedback } from '../services/feedback';
import type { FeedbackKind, FeedbackMessage, FeedbackStatus } from '../services/feedback';
import { FEEDBACK_KIND, FEEDBACK_STATUS, feedbackDate } from './feedbackLabels';

const KIND_CLS: Record<FeedbackKind, string> = { mejora: 'bg-teal-50 text-teal-800', queja: 'bg-red-50 text-red-800', consulta: 'bg-violet-50 text-violet-800' };
const chip = (on: boolean) => `h-9 px-4 rounded-full text-sm font-bold ${on ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`;

/** Buzón del administrador: todo lo que escriben los médicos. El servidor solo se lo entrega a ADMIN_EMAILS. */
export const InboxModule: React.FC<{ onCount: (n: number) => void }> = ({ onCount }) => {
  const [list, setList] = useState<FeedbackMessage[] | null>(null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState<FeedbackKind | ''>('');
  const [pending, setPending] = useState(true);
  const load = () => { setErr(''); loadAll().then(b => setList(b.messages)).catch(e => setErr(e.message)); };
  useEffect(load, []);
  useEffect(() => { if (list) onCount(list.filter(m => m.status === 'nuevo').length); }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = async (id: string, patch: { status?: FeedbackStatus; reply?: string }) => {
    setErr('');
    try { const m = await updateFeedback(id, patch); setList(l => (l || []).map(x => (x.id === id ? m : x))); return true; } catch (e) { setErr((e as Error).message); return false; }
  };
  const base = (list || []).filter(m => !pending || m.status !== 'hecho');
  const shown = base.filter(m => !kind || m.kind === kind);

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="sm:sr-only font-display font-extrabold text-2xl text-slate-900">Mensajes de médicos</h1>
        <button onClick={load} className="ml-auto h-9 px-3 text-sm font-bold text-teal-800 flex items-center gap-1.5"><RefreshCw size={15} /> Actualizar</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setKind('')} aria-pressed={!kind} className={chip(!kind)}><span>Todos</span> <span>{base.length}</span></button>
        {(Object.keys(FEEDBACK_KIND) as FeedbackKind[]).map(k => (
          <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={chip(kind === k)}><span>{{ mejora: 'Mejoras', queja: 'Quejas', consulta: 'Preguntas' }[k]}</span> <span>{base.filter(m => m.kind === k).length}</span></button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!pending} onChange={e => setPending(!e.target.checked)} className="h-4 w-4" /> Ver también los hechos</label>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {!list ? (!err && <p className="text-sm text-slate-500">Cargando…</p>)
        : !shown.length ? <p className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">No hay mensajes para mostrar.</p>
          : shown.map(m => <InboxCard key={m.id} m={m} onChange={patch => change(m.id, patch)} />)}
    </div>
  );
};

const InboxCard: React.FC<{ m: FeedbackMessage; onChange: (p: { status?: FeedbackStatus; reply?: string }) => Promise<boolean> }> = ({ m, onChange }) => {
  const [reply, setReply] = useState('');
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (p: { status?: FeedbackStatus; reply?: string }) => {
    setBusy(true);
    const ok = await onChange(p);
    setBusy(false);
    if (ok) setWriting(false);
  };
  return (
    <article className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`px-2.5 py-1 rounded-full font-bold ${KIND_CLS[m.kind]}`}>{FEEDBACK_KIND[m.kind]}</span>
        <span className={`px-2.5 py-1 rounded-full font-bold ${FEEDBACK_STATUS[m.status].cls}`}>{FEEDBACK_STATUS[m.status].label}</span>
        <span translate="no" className="ml-auto text-slate-500">{feedbackDate(m.at)}</span>
      </div>
      <div>
        <div translate="no" className="font-bold text-slate-900 text-sm">{m.name || m.email}</div>
        <div translate="no" className="text-xs text-slate-500 break-all">{[m.specialty, m.email, m.device].filter(Boolean).join(' · ')}</div>
      </div>
      <p translate="no" className="text-sm text-slate-800 whitespace-pre-wrap break-words">{m.text}</p>
      {m.reply && !writing && <div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-950"><div className="text-xs font-bold mb-1">Su respuesta</div><p translate="no" className="whitespace-pre-wrap break-words">{m.reply}</p></div>}
      {writing ? (
        <div className="space-y-2">
          <textarea value={reply} onChange={e => setReply(e.target.value)} maxLength={3000} rows={3} aria-label="Su respuesta" placeholder="Escriba su respuesta" className="w-full border border-slate-300 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
          <div className="flex gap-2">
            <button disabled={busy || !reply.trim()} onClick={() => run({ reply, ...(m.status === 'nuevo' ? { status: 'visto' as const } : {}) })} className="h-10 px-4 rounded-full bg-teal-700 text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-40"><Send size={15} /> Enviar respuesta</button>
            <button onClick={() => setWriting(false)} className="h-10 px-4 rounded-full text-sm font-bold text-slate-600">Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setReply(m.reply || ''); setWriting(true); }} className="h-9 px-4 rounded-full bg-teal-700 text-white text-sm font-bold">{m.reply ? 'Cambiar respuesta' : 'Responder'}</button>
          {(['visto', 'en-curso', 'hecho'] as const).filter(s => s !== m.status).map(s => (
            <button key={s} disabled={busy} onClick={() => run({ status: s })} className="h-9 px-4 rounded-full border border-slate-300 text-sm font-bold text-slate-700 disabled:opacity-40">{FEEDBACK_STATUS[s].label}</button>
          ))}
        </div>
      )}
    </article>
  );
};
