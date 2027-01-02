import React, { useState } from 'react';
import { ArrowRight, Calculator, HouseHeart, Languages, Mic, Pill, Signature, TriangleAlert, Video } from 'lucide-react';
import { LogoMark } from './Logo';
import { CONTACT_EMAIL, INTRO, type IntroShow } from '../data/presentacion';
import { getLang, setLocale, type Lang } from '../i18n';

const ICONS: Record<string, React.ElementType> = { mic: Mic, pill: Pill, alert: TriangleAlert, home: HouseHeart, video: Video, sign: Signature, calc: Calculator, lang: Languages };

function firstLang(): Lang {
  try { if (localStorage.getItem('careapp.lang')) return getLang(); } catch { /* ignorar */ }
  return /^pt/i.test(navigator.language || '') ? 'pt' : 'es';
}

/** Medidas de cada captura: reservan el lugar para que la página no salte mientras cargan. */
const SIZE: Record<string, [number, number]> = { 'agenda': [1100, 578], 'cara': [700, 938], 'certificado': [1400, 875], 'estadisticas': [1100, 793], 'ficha': [1100, 749], 'imagenes': [1400, 767], 'internado': [1400, 956], 'lab': [1100, 733], 'laboral': [1400, 700], 'm-ficha': [520, 1125], 'm-foto': [520, 1125], 'm-previa': [520, 1125], 'metas': [1400, 1363], 'previa': [1400, 875], 'qr': [1400, 982], 'recordar': [1400, 774], 'whatsapp': [1400, 1063] };
const dim = (k: string) => ({ width: SIZE[k]?.[0], height: SIZE[k]?.[1] });
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

/** Una función: texto y captura; con `phone`, el celular va encima de la computadora. */
const Show: React.FC<{ s: IntroShow; flip: boolean; pic: (name: string) => string }> = ({ s, flip, pic }) => {
  const face = s.img === 'cara', sheet = s.img === 'metas';
  return (
    <div className="grid md:grid-cols-12 gap-6 md:gap-12 items-center">
      <div className={`md:col-span-4 ${flip ? 'md:order-2' : ''}`}>
        <h4 className="font-display text-xl sm:text-2xl font-bold">{s.title}</h4>
        <p className="mt-3 text-slate-600 leading-relaxed">{s.text}</p>
      </div>
      <div className={`md:col-span-8 relative ${s.phone ? 'pb-10 pr-6 sm:pr-10' : ''} ${flip ? 'md:order-1' : ''}`}>
        <div className={`rounded-2xl border border-slate-200 overflow-hidden ${face ? 'bg-white' : 'bg-[#f5f7fb]'}`}>
          <img src={face ? '/presentacion/cara.webp' : pic(s.img)} {...dim(s.img)} alt={s.alt} loading="lazy" className={face ? 'mx-auto h-80 sm:h-96 w-auto' : sheet ? 'mx-auto w-full max-w-xl h-auto' : 'w-full h-auto'} />
        </div>
        {s.phone && <img src={pic(s.phone)} {...dim(s.phone)} alt="" loading="lazy" className="absolute right-0 bottom-0 w-[30%] max-w-52 h-auto rounded-xl sm:rounded-3xl border-2 sm:border-4 border-night-950 shadow-xl" />}
      </div>
    </div>
  );
};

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
          <span className="shrink-0"><LogoMark size={34} /></span>
          <span className="font-display font-extrabold text-lg hidden min-[430px]:inline">Vitafolio</span>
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
              <a href="#que-hace" onClick={e => { e.preventDefault(); goTo('que-hace'); }} className="font-semibold py-2 underline underline-offset-4 decoration-slate-500 hover:decoration-white">{t.see}</a>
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
          <nav aria-label={t.showTitle} className="mt-8 flex flex-wrap gap-2">
            {t.groups.map((g, i) => <a key={g.title} href={`#tema-${i}`} onClick={e => { e.preventDefault(); goTo(`tema-${i}`); }} className="rounded-full border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-700">{g.title}</a>)}
          </nav>
          {t.groups.map((g, gi) => (
            <section key={g.title} id={`tema-${gi}`} className="pt-16 sm:pt-24 scroll-mt-4">
              <h3 className="text-2xl sm:text-3xl font-extrabold border-b border-slate-200 pb-4">{g.title}</h3>
              <div className="mt-10 flex flex-col gap-14 sm:gap-20">
                {g.shows.map((s, i) => <Show key={s.img} s={s} flip={i % 2 === 1} pic={pic} />)}
              </div>
            </section>
          ))}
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
