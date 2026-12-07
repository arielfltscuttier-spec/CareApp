import React, { useEffect, useState } from 'react';
import { Check, Loader2, MessageCircle, Star } from 'lucide-react';
import { decodeData, hashParam } from '../data/intake';
import { reviewAnswerLink } from '../data/booking';
import type { ReviewAnswers, ReviewInvite } from '../data/booking';
import { setLocale, tr } from '../i18n';

const chip = (on: boolean, tone = 'teal') => `px-4 py-2.5 rounded-full text-sm font-bold border-2 transition ${on ? (tone === 'red' ? 'bg-red-600 border-red-600 text-white' : 'bg-teal-700 border-teal-700 text-white') : 'bg-white border-slate-200 text-slate-700'}`;

/** Página pública (#opinion=…): el paciente cuenta cómo le fue en la consulta. */
export const ReviewPage: React.FC = () => {
  const [inv, setInv] = useState<ReviewInvite | null>(null);
  const [bad, setBad] = useState(false);
  const [a, setA] = useState<ReviewAnswers>({ stars: 0, recommend: '', price: '', care: '', wait: '', comment: '' });
  const [done, setDone] = useState('');
  useEffect(() => {
    const code = hashParam('opinion');
    if (!code) { setBad(true); return; }
    decodeData<ReviewInvite>(code).then(async v => { if (v.l === 'pt') await setLocale({ lang: 'pt' }); document.title = '¿Cómo le fue en la consulta?'; setInv(v); }).catch(() => setBad(true));
  }, []);
  const set = <K extends keyof ReviewAnswers>(k: K, v: ReviewAnswers[K]) => setA(x => ({ ...x, [k]: v }));

  if (bad) return <div className="min-h-screen bg-[#f5f7fb] p-6 text-center text-slate-600 pt-24">El enlace está incompleto.</div>;
  if (!inv) return <div className="min-h-screen bg-[#f5f7fb] flex justify-center pt-24 text-slate-500"><Loader2 className="animate-spin" /></div>;

  const send = async () => {
    const link = await reviewAnswerLink({ ...a, pid: inv.pid, name: inv.n, visit: inv.v });
    const first = inv.d ? `${tr('Hola')} ${inv.d}` : tr('Hola');
    setDone(`${first}, ${tr('le mando mi opinión sobre la consulta')}${inv.n ? ` (${inv.n})` : ''}:\n${link}`);
  };
  const q = 'font-extrabold text-slate-900 mb-2';

  return (
    <div className="min-h-screen bg-[#f5f7fb] px-3 py-6 sm:py-10">
      {done ? (
        <div className="max-w-lg mx-auto text-center space-y-4 py-8" data-testid="opinion-lista">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-100 text-green-700 flex items-center justify-center"><Check size={34} /></div>
          <h2 className="text-2xl font-extrabold text-slate-900">¡Muchas gracias!</h2>
          <p className="text-slate-600">Toque el botón verde y pulse <b>enviar</b> en WhatsApp.</p>
          <a href={`https://wa.me/${inv.w}?text=${encodeURIComponent(done)}`} target="_blank" rel="noreferrer" className="w-full py-4 rounded-full bg-green-600 text-white text-lg font-extrabold flex items-center justify-center gap-2" data-testid="opinion-enviar-wa"><MessageCircle size={22} /> Enviar mi opinión</a>
        </div>
      ) : (
        <div className="max-w-xl mx-auto space-y-4" data-testid="opinion">
          <div className="text-center">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">¿Cómo le fue en la consulta?</h1>
            {inv.d ? <p className="text-slate-600">{inv.d}</p> : null}
            <p className="text-sm text-slate-500">Su opinión ayuda a mejorar la atención. Lleva 1 minuto.</p>
          </div>
          <section className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
            <h2 className={q}>En general, ¿cuántas estrellas le da?</h2>
            <div className="flex justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map(n => (
                <button key={n} type="button" onClick={() => set('stars', n)} aria-label={`${n} estrellas`} className="p-1">
                  <Star size={40} className={n <= a.stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                </button>
              ))}
            </div>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className={q}>¿Recomendaría este consultorio a otras personas?</h2>
            <div className="flex flex-wrap gap-2">{([['si', 'Sí'], ['talvez', 'Tal vez'], ['no', 'No']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.recommend === k, k === 'no' ? 'red' : 'teal')} onClick={() => set('recommend', k)}>{l}</button>)}</div>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className={q}>La atención fue…</h2>
            <div className="flex flex-wrap gap-2">{([['muy-buena', 'Muy buena'], ['buena', 'Buena'], ['regular', 'Regular'], ['mala', 'Mala']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.care === k, k === 'mala' ? 'red' : 'teal')} onClick={() => set('care', k)}>{l}</button>)}</div>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className={q}>El precio de la consulta le pareció…</h2>
            <div className="flex flex-wrap gap-2">{([['economico', 'Económico'], ['justo', 'Justo'], ['elevado', 'Elevado']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.price === k)} onClick={() => set('price', k)}>{l}</button>)}</div>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className={q}>La espera fue…</h2>
            <div className="flex flex-wrap gap-2">{([['poca', 'Poca'], ['normal', 'Normal'], ['mucha', 'Mucha']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.wait === k)} onClick={() => set('wait', k)}>{l}</button>)}</div>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-4">
            <h2 className={q}>¿Qué podríamos mejorar? (opcional)</h2>
            <textarea rows={3} className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-base" value={a.comment} onChange={e => set('comment', e.target.value)} placeholder={tr('Escriba lo que quiera')} />
          </section>
          <button type="button" disabled={!a.stars} onClick={() => void send()} className="w-full py-4 rounded-full bg-teal-700 disabled:opacity-40 text-white text-lg font-extrabold" data-testid="opinion-terminar">Terminar</button>
          {!a.stars ? <p className="text-center text-xs text-slate-400">Elija las estrellas para poder enviar.</p> : null}
        </div>
      )}
    </div>
  );
};
