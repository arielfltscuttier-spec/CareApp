import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LEGAL_VERSION, acceptNow, legalDoc } from '../data/legal';
import type { LegalAcceptance, LegalDocId } from '../data/legal';
import { getLang, onLocaleChange } from '../i18n';
import type { Lang } from '../i18n';
import { isoToDisplay } from '../utils/format';

/** Idioma de la pantalla; se vuelve a dibujar si cambia. */
function useLang(): Lang {
  const [lang, setLang] = useState<Lang>(getLang());
  useEffect(() => onLocaleChange(() => setLang(getLang())), []);
  return lang;
}

/** Texto legal completo. Ya viene en los dos idiomas: no pasa por el diccionario. */
const LegalText: React.FC<{ id: LegalDocId; lang: Lang; showTitle?: boolean }> = ({ id, lang, showTitle }) => {
  const d = legalDoc(id, lang);
  return (
    <article translate="no" lang={lang} className="space-y-5 text-sm leading-relaxed text-slate-700">
      {showTitle ? <h1 className="text-2xl font-extrabold text-slate-900">{d.title}</h1> : null}
      <p className="text-base">{d.intro}</p>
      {d.sections.map(s => (
        <section key={s.h}>
          <h2 className="font-bold text-base text-slate-900 mb-1">{s.h}</h2>
          <ul className="list-disc pl-5 space-y-1">{s.items.map(x => <li key={x}>{x}</li>)}</ul>
        </section>
      ))}
      <p className="text-xs text-slate-500">{lang === 'pt' ? 'Versão' : 'Versión'}: {isoToDisplay(LEGAL_VERSION)}</p>
    </article>
  );
};

export const LegalModal: React.FC<{ id: LegalDocId; onClose: () => void }> = ({ id, onClose }) => {
  const lang = useLang();
  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/70 flex items-end sm:items-center justify-center sm:p-4" onClick={e => { e.stopPropagation(); onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={legalDoc(id, lang).title} data-testid="texto-legal" className="bg-white w-full sm:max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 translate="no" className="font-extrabold text-lg text-slate-900">{legalDoc(id, lang).title}</h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto p-5"><LegalText id={id} lang={lang} /></div>
      </div>
    </div>
  );
};

/** Botones para leer la política y los términos sin salir de la pantalla. */
export const LegalLinks: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [open, setOpen] = useState<LegalDocId | null>(null);
  const link = 'text-xs font-semibold text-teal-800 underline underline-offset-2 py-1';
  return (
    <>
      <div className={`flex flex-wrap gap-x-4 gap-y-1 ${className}`}>
        <button type="button" onClick={() => setOpen('privacidad')} className={link}>Política de privacidad</button>
        <button type="button" onClick={() => setOpen('terminos')} className={link}>Términos y condiciones</button>
      </div>
      {open ? <LegalModal id={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
};

/** Página pública: /#privacidad, /#terminos y /#paciente. No pide entrar con Google. */
export const LegalPage: React.FC<{ id: LegalDocId }> = ({ id }) => {
  const [lang, setLang] = useState<Lang>(getLang());
  useEffect(() => { document.title = `${legalDoc(id, lang).title} · Vitafolio`; }, [id, lang]);
  return (
    <div className="min-h-screen bg-[#f5f7fb] px-4 py-8">
      <main className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3 text-sm" translate="no">
          <a href="/" className="font-extrabold text-slate-900">Vitafolio</a>
          <div className="flex gap-1">
            {(['es', 'pt'] as Lang[]).map(l => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`px-3 py-1.5 rounded-full border text-xs font-semibold ${lang === l ? 'bg-teal-700 border-teal-700 text-white' : 'border-slate-300 text-slate-600'}`}>{l === 'es' ? 'Español' : 'Português'}</button>
            ))}
          </div>
        </div>
        <LegalText id={id} lang={lang} showTitle />
      </main>
    </div>
  );
};

/** Casilla de aceptación del médico, siempre sin marcar al empezar. */
export const AcceptBox: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
    <label className="flex items-start gap-2.5 cursor-pointer text-sm text-slate-700">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-teal-700" data-testid="acepto-legal" />
      <span>Leí y acepto la Política de privacidad y los Términos y condiciones.</span>
    </label>
    <LegalLinks className="pl-[30px]" />
  </div>
);

/** Médico que ya usaba la app antes de estos textos (o los aceptó en una versión anterior). */
export const LegalGate: React.FC<{ onAccept: (a: LegalAcceptance) => void; onLater: () => void }> = ({ onAccept, onLater }) => {
  const [ok, setOk] = useState(false);
  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/70 flex items-center justify-center p-4" data-testid="pedir-legal">
      <div role="dialog" aria-modal="true" aria-label="Privacidad y términos" className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4">
        <h2 className="font-extrabold text-xl text-slate-900">Privacidad y términos</h2>
        <p className="text-sm text-slate-700">Explican dónde quedan los datos de sus pacientes y qué hace la IA. Se aceptan una sola vez.</p>
        <AcceptBox checked={ok} onChange={setOk} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onLater} className="px-4 py-2.5 text-sm font-bold text-slate-600">Ahora no</button>
          <button type="button" disabled={!ok} onClick={() => onAccept(acceptNow(getLang()))} className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-sm font-bold" data-testid="aceptar-legal">Aceptar</button>
        </div>
      </div>
    </div>
  );
};
