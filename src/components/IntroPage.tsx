import React, { useState } from 'react';
import { ArrowRight, BedDouble, Calculator, HardHat, HouseHeart, Languages, Mic, Pill, TriangleAlert } from 'lucide-react';
import { LogoMark } from './Logo';
import { CONTACT_EMAIL, INTRO } from '../data/presentacion';
import { getLang, setLocale, type Lang } from '../i18n';

const ICONS: Record<string, React.ElementType> = { mic: Mic, pill: Pill, alert: TriangleAlert, bed: BedDouble, home: HouseHeart, work: HardHat, calc: Calculator, lang: Languages };

function firstLang(): Lang {
  try { if (localStorage.getItem('careapp.lang')) return getLang(); } catch { /* ignorar */ }
  return /^pt/i.test(navigator.language || '') ? 'pt' : 'es';
}

/** Página de presentación: qué hace Vitafolio y el botón para entrar. */
export const IntroPage: React.FC<{ onEnter: () => void }> = ({ onEnter }) => {
  const [lang, setLang] = useState<Lang>(firstLang);
  const t = INTRO[lang];
  const pic = (name: string) => `/presentacion/${name}-${lang}.webp`;
  // El idioma elegido acá sigue en la app. Igual que en el ingreso: portugués con reales, español con guaraníes.
  const enter = () => {
    let saved = false;
    try { saved = localStorage.getItem('careapp.lang') === lang; } catch { /* ignorar */ }
    if (!saved) void setLocale({ lang, currency: lang === 'pt' ? 'BRL' : 'PYG' });
    onEnter();
  };
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.write + ' - Vitafolio')}`;
  const Enter: React.FC<{ small?: boolean; light?: boolean }> = ({ small, light }) => (
    <button type="button" onClick={enter} className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 ${light ? 'bg-white text-night-900 hover:bg-teal-50 focus-visible:outline-white' : 'bg-teal-700 text-white hover:bg-teal-800 focus-visible:outline-teal-700'} ${small ? 'px-4 py-2.5 text-sm' : 'px-6 py-3.5 text-base'}`}>
      {t.enter}{small ? null : <ArrowRight size={18} aria-hidden="true" />}
    </button>
  );

  return (
    <div translate="no" lang={lang === 'pt' ? 'pt-BR' : 'es'} className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 bg-white/95 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <LogoMark size={34} />
          <span className="font-display font-extrabold text-lg hidden min-[380px]:inline">Vitafolio</span>
          <div className="ml-auto flex items-center gap-1" role="group" aria-label="Idioma">
            {(['es', 'pt'] as Lang[]).map(l => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} aria-label={l === 'es' ? 'Español' : 'Português'}
                className={`min-w-10 px-2.5 py-2 rounded-full text-sm font-semibold ${lang === l ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>{l.toUpperCase()}</button>
            ))}
          </div>
          <Enter small />
        </div>
      </header>

      <main>
        <section className="bg-night-900 text-white overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold max-w-3xl leading-[1.08]">{t.title}</h1>
            <p className="mt-5 text-lg text-slate-300 max-w-2xl leading-relaxed">{t.lead}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Enter light />
              <a href="#que-hace" onClick={e => { e.preventDefault(); document.getElementById('que-hace')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} className="font-semibold py-2 underline underline-offset-4 decoration-slate-500 hover:decoration-white">{t.see}</a>
            </div>
            <p className="mt-6 text-sm text-slate-300">{t.free} <a href={mail} className="font-semibold text-white underline underline-offset-4 break-all">{CONTACT_EMAIL}</a>.</p>
            <div className="relative mt-12 sm:mt-16 sm:pr-24">
              <img src={pic('inicio')} width={1400} height={875} alt={t.altHome} className="w-full h-auto rounded-t-2xl hidden sm:block" />
              <img src={pic('m-inicio')} width={640} height={1385} alt={t.altPhone} className="mx-auto w-60 h-72 object-cover object-top rounded-t-3xl border-x-4 border-t-4 border-night-950 sm:absolute sm:mx-0 sm:right-0 sm:bottom-0 sm:w-52 sm:h-[78%] lg:w-60" />
            </div>
          </div>
        </section>

        <section id="que-hace" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold">{t.showTitle}</h2>
          <p className="mt-2 text-slate-500">{t.sample}</p>
          <div className="mt-12 flex flex-col gap-16 sm:gap-20">
            {t.shows.map((s, i) => (
              <div key={s.img} className="grid md:grid-cols-12 gap-6 md:gap-12 items-center">
                <div className={`md:col-span-4 ${i % 2 ? 'md:order-2' : ''}`}>
                  <h3 className="text-2xl font-bold">{s.title}</h3>
                  <p className="mt-3 text-slate-600 leading-relaxed">{s.text}</p>
                </div>
                <div className={`md:col-span-8 rounded-2xl border border-slate-200 ${s.img === 'cara' ? 'bg-white' : 'bg-[#f5f7fb]'} overflow-hidden ${i % 2 ? 'md:order-1' : ''}`}>
                  <img src={s.img === 'cara' ? '/presentacion/cara.webp' : pic(s.img)} alt={s.alt} loading="lazy" className={s.img === 'cara' ? 'mx-auto h-80 sm:h-96 w-auto' : 'w-full h-auto'} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#f5f7fb] border-y border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <h2 className="text-3xl font-extrabold">{t.moreTitle}</h2>
            <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-9">
              {t.more.map(([icon, title, text]) => {
                const Icon = ICONS[icon];
                return <li key={icon}><Icon size={24} className="text-teal-700" aria-hidden="true" /><h3 className="mt-3 font-bold">{title}</h3><p className="mt-1 text-sm text-slate-600 leading-relaxed">{text}</p></li>;
              })}
            </ul>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight">{t.safeTitle}</h2>
          <dl className="divide-y divide-slate-200">
            {t.safe.map(([title, text]) => <div key={title} className="py-5 first:pt-0 last:pb-0"><dt className="font-bold">{title}</dt><dd className="mt-1 text-slate-600 leading-relaxed">{text}</dd></div>)}
          </dl>
        </section>

        <section className="max-w-3xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
          <h2 className="text-3xl font-extrabold">{t.faqTitle}</h2>
          <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
            {t.faq.map(([q, a]) => <details key={q} className="py-4"><summary className="cursor-pointer font-semibold py-1">{q}</summary><p className="mt-2 text-slate-600 leading-relaxed">{a}</p></details>)}
          </div>
        </section>

        <section className="bg-night-900 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <h2 className="text-3xl sm:text-4xl font-extrabold">{t.endTitle}</h2>
            <p className="mt-3 text-slate-300 max-w-xl leading-relaxed">{t.endText}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
              <a href={mail} className="inline-flex items-center rounded-full bg-white text-night-900 hover:bg-teal-50 font-semibold px-6 py-3.5">{t.write}</a>
              <button type="button" onClick={enter} className="font-semibold py-2 underline underline-offset-4 decoration-slate-500 hover:decoration-white">{t.enter}</button>
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-night-950 text-slate-300 text-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap gap-x-6 gap-y-2 justify-between"><span>Vitafolio, {new Date().getFullYear()}</span><a href={mail} className="hover:text-white">{CONTACT_EMAIL}</a></div>
      </footer>
    </div>
  );
};
