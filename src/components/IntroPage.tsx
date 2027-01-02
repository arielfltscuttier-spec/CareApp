import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Calculator, Check, Copy, Fingerprint, HardDrive, Languages, Mail, Maximize2, Pill, RotateCcw, Signature, Stethoscope, Users, Video, WifiOff, X } from 'lucide-react';
import './intro.css';
import { LogoMark } from './Logo';
import { CONTACT_EMAIL, INTRO, type IntroShow } from '../data/presentacion';
import { getLang, setLocale, type Lang } from '../i18n';

const ICONS: Record<string, React.ElementType> = { pill: Pill, video: Video, sign: Signature, calc: Calculator, team: Users, lang: Languages };
const SAFE_ICONS = [HardDrive, WifiOff, Fingerprint, Stethoscope];

function firstLang(): Lang {
  try { if (localStorage.getItem('careapp.lang')) return getLang(); } catch { /* ignorar */ }
  return /^pt/i.test(navigator.language || '') ? 'pt' : 'es';
}

/** Medidas de cada captura: reservan el lugar para que la página no salte mientras cargan. */
const SIZE: Record<string, [number, number]> = { 'agenda': [1100, 578], 'avisos': [1400, 874], 'cara': [700, 938], 'certificado': [1400, 875], 'estadisticas': [1100, 793], 'dictado': [1400, 874], 'ficha': [1100, 749], 'imagenes': [1400, 767], 'internado': [1400, 956], 'lab': [1100, 733], 'laboral': [1400, 700], 'm-ficha': [520, 1125], 'm-foto': [520, 1125], 'm-previa': [520, 1125], 'metas': [1400, 1363], 'paquete': [1400, 875], 'previa': [1400, 875], 'qr': [1400, 982], 'recordar': [1400, 774], 'whatsapp': [1400, 1063] };
/** En la tarjeta la captura se acerca a la parte que importa: [cuánto, desde dónde]. */
const NEAR: Record<string, [number, string]> = { avisos: [1.5, '0 6%'], dictado: [1.45, '0 4%'], qr: [1.35, '0 0'], lab: [1.05, '0 0'], imagenes: [1.5, '0 0'], previa: [1.5, '0 0'], paquete: [1.7, '100% 12%'], whatsapp: [1.5, '0 100%'], recordar: [1.5, '0 0'], metas: [1.3, '0 0'], internado: [1.6, '0 0'], laboral: [1.5, '0 0'], certificado: [1.7, '60% 0'], agenda: [1.5, '0 0'], estadisticas: [1.5, '0 0'] };
const dim = (k: string) => ({ width: SIZE[k]?.[0], height: SIZE[k]?.[1] });
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

/** ¿Está a la vista? Con `once`, queda en sí desde la primera vez. */
function useSeen<E extends Element>(threshold: number, once = false) {
  const ref = useRef<E>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); if (once) io.disconnect(); } else if (!once) setSeen(false); }, { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [threshold, once]);
  return [ref, seen] as const;
}

/** Portada: la foto sale del celular y aparece en la ficha de la computadora. Se mueve una vez, con botón para repetir. */
const Stage: React.FC<{ lang: Lang; alt: string; replay: string }> = ({ lang, alt, replay }) => {
  const [ref, seen] = useSeen<HTMLDivElement>(0.45, true);
  const [run, setRun] = useState(0);
  const src = (n: string) => `/presentacion/${n}-${lang}.webp`;
  const pc = (n: string, text = '') => (
    <picture>
      <source media="(min-width: 640px)" srcSet={src(n)} width={1600} height={1125} />
      <img src={src(`${n}-m`)} width={1000} height={562} alt={text} className="w-full h-auto rounded-xl sm:rounded-2xl" />
    </picture>
  );
  return (
    <div ref={ref} className="pb-16 sm:pb-20">
      <div key={run} className={`intro-stage relative sm:mr-10 ${seen ? 'play' : ''}`}>
        <div className="relative rounded-xl sm:rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/20">
          {pc('hero1', alt)}
          <div className="intro-after intro-after-pc absolute inset-0">{pc('hero2')}</div>
        </div>
        <div className="absolute right-0 sm:-right-10 -bottom-14 sm:-bottom-10 w-[31%] sm:w-[21%] rounded-2xl sm:rounded-[2rem] border-[3px] sm:border-[6px] border-slate-950 ring-1 ring-white/30 overflow-hidden shadow-2xl shadow-black/60">
          <img src={src('m-foto0')} width={520} height={1125} alt="" className="w-full h-auto" />
          <img src={src('m-foto')} width={520} height={1125} alt="" className="intro-after intro-after-phone absolute inset-0 w-full h-full" />
          <span className="intro-tap absolute left-[38%] top-[27%] w-[24%] aspect-square rounded-full bg-white/80" />
        </div>
        <img src={src('hoja')} width={300} height={367} alt="" className="intro-fly absolute rounded-md shadow-2xl ring-2 ring-white" />
      </div>
      <button type="button" onClick={() => setRun(n => n + 1)} className="motion-reduce:hidden mt-5 inline-flex items-center gap-2 py-3 text-sm font-semibold text-slate-200 hover:text-white"><RotateCcw size={16} aria-hidden="true" />{replay}</button>
    </div>
  );
};

/** Una función: texto y captura. `wide` ocupa toda la fila; con `phone`, el celular va encima. Al tocarla se amplía. */
const Show: React.FC<{ s: IntroShow; wide: boolean; pic: (name: string) => string; zoom: string; onZoom: (s: IntroShow) => void }> = ({ s, wide, pic, zoom, onZoom }) => {
  const face = s.img === 'cara';
  return (
    <article className={`flex flex-col rounded-3xl bg-white ring-1 ring-slate-200 overflow-hidden ${wide ? 'md:col-span-2 md:flex-row' : ''}`}>
      <div className={`p-6 sm:p-8 ${wide ? 'md:w-[34%] md:shrink-0 md:self-center' : ''}`}>
        <h4 className={`font-display font-bold leading-snug ${wide ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'}`}>{s.title}</h4>
        <p className="mt-3 text-slate-600 leading-relaxed">{s.text}</p>
      </div>
      <button type="button" onClick={() => onZoom(s)} aria-label={`${zoom}: ${s.alt}`} className={`relative block mt-auto text-left cursor-zoom-in focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-teal-700 ${wide ? 'md:flex-1 pl-6 md:pl-0 md:pt-10' : 'pl-6 sm:pl-8'}`}>
        <div className={`aspect-[16/10] overflow-hidden rounded-tl-2xl border-t border-l border-slate-200 ${face ? 'bg-white' : 'bg-[#f5f7fb]'}`}>
          <img src={face ? '/presentacion/cara.webp' : pic(s.img)} {...dim(s.img)} alt="" loading="lazy" style={NEAR[s.img] && { scale: NEAR[s.img][0], transformOrigin: NEAR[s.img][1] }} className={`w-full h-full ${face ? 'object-contain' : 'object-cover object-left-top'}`} />
        </div>
        {s.phone && <img src={pic(s.phone)} {...dim(s.phone)} alt="" loading="lazy" className={`absolute right-4 sm:right-6 -bottom-6 h-auto rounded-xl sm:rounded-2xl border-[3px] border-slate-950 shadow-2xl ${wide ? 'w-[27%]' : 'w-[29%]'}`} />}
        <span className={`absolute bottom-3 inline-flex items-center gap-1.5 rounded-full bg-night-900 text-white text-xs font-semibold p-2.5 sm:px-3 sm:py-1.5 ${wide ? 'left-9 md:left-3' : 'left-9 sm:left-11'}`}><Maximize2 size={14} aria-hidden="true" /><span className="max-sm:hidden">{zoom}</span></span>
      </button>
    </article>
  );
};

/** Captura en grande. En el celular se desliza con el dedo para leerla. */
const Zoom: React.FC<{ s: IntroShow; src: string; close: string; onClose: () => void }> = ({ s, src, close, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) ref.current?.close(); }} aria-label={s.title} className="intro-zoom m-auto p-0 w-[min(94vw,1200px)] max-w-none max-h-[92dvh] rounded-2xl bg-white text-slate-900 overflow-hidden open:flex flex-col">
      <div className="flex items-center gap-3 px-4 py-2 border-b border-slate-200 shrink-0">
        <b className="text-sm sm:text-base">{s.title}</b>
        <button type="button" autoFocus onClick={() => ref.current?.close()} aria-label={close} className="ml-auto p-2.5 rounded-full hover:bg-slate-100"><X size={20} /></button>
      </div>
      <div className="overflow-auto overscroll-contain">
        <img src={src} {...dim(s.img)} alt={s.alt} className={s.img === 'cara' ? 'mx-auto max-h-[80dvh] w-auto' : 'h-auto w-[820px] sm:w-full max-w-none'} />
      </div>
    </dialog>
  );
};

/** Cómo pedir acceso. No guarda ni envía nada: el médico escribe desde su propio correo. */
const Ask: React.FC<{ t: (typeof INTRO)['es']; mail: string; onClose: () => void }> = ({ t, mail, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(CONTACT_EMAIL); setCopied(true); } catch { setCopied(false); } };
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${CONTACT_EMAIL}&su=${encodeURIComponent(t.ask + ' - Vitafolio')}&body=${encodeURIComponent(t.mailBody)}`;
  const row = 'w-full flex items-center justify-center gap-2 rounded-full px-5 min-h-12 font-semibold';
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) ref.current?.close(); }} aria-label={t.askTitle} className="intro-zoom m-auto w-[min(92vw,27rem)] rounded-3xl bg-white text-slate-900 p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <h2 className="text-2xl font-extrabold">{t.askTitle}</h2>
        <button type="button" onClick={() => ref.current?.close()} aria-label={t.close} className="ml-auto -mt-2 -mr-2 p-3 rounded-full hover:bg-slate-100"><X size={20} /></button>
      </div>
      <p className="mt-2 text-slate-600 leading-relaxed">{t.askText}</p>
      <p className="mt-4 font-bold select-all">{CONTACT_EMAIL}</p>
      <div className="mt-5 space-y-3">
        <a href={mail} className={`${row} bg-teal-700 text-white hover:bg-teal-800`}><Mail size={18} aria-hidden="true" />{t.askMail}</a>
        <a href={gmail} target="_blank" rel="noopener noreferrer" className={`${row} ring-1 ring-slate-300 hover:bg-slate-50`}>{t.askGmail}</a>
        <button type="button" onClick={() => void copy()} className={`${row} ring-1 ring-slate-300 hover:bg-slate-50`}>{copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}<span aria-live="polite">{copied ? t.askCopied : t.askCopy}</span></button>
      </div>
    </dialog>
  );
};

/** Página de presentación: qué hace Vitafolio, cómo pedir acceso y el botón para entrar. */
export const IntroPage: React.FC<{ onEnter: () => void; onIntent?: () => void }> = ({ onEnter, onIntent }) => {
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
  useEffect(() => { document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'es'; }, [lang]);
  const [asking, setAsking] = useState(false);
  const [tab, setTab] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const pickTab = (i: number, focus = false) => {
    setTab(i);
    const el = tabs.current[i], bar = el?.parentElement;
    if (el && bar) bar.scrollTo({ left: el.offsetLeft - (bar.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
    if (focus) el?.focus({ preventScroll: true });
  };
  const tabKey = (e: React.KeyboardEvent) => {
    const n = t.groups.length, to = { ArrowRight: (tab + 1) % n, ArrowLeft: (tab + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); pickTab(to, true); }
  };
  const warm = { onPointerEnter: onIntent, onFocus: onIntent }; // empieza a bajar el programa antes del toque
  const [zoom, setZoom] = useState<IntroShow | null>(null);
  const [heroRef, inHero] = useSeen<HTMLElement>(0);
  const [endRef, inEnd] = useSeen<HTMLElement>(0);
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.ask + ' - Vitafolio')}&body=${encodeURIComponent(t.mailBody)}`;
  const ask = (light = false, extra = '') => (
    <button type="button" onClick={() => setAsking(true)} className={`inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap px-7 py-4 text-base transition-transform active:scale-[.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${light ? 'bg-white text-night-900 hover:bg-teal-50 focus-visible:outline-white' : 'bg-teal-700 text-white hover:bg-teal-800 focus-visible:outline-teal-700'} ${extra}`}>{t.ask}<ArrowRight size={18} aria-hidden="true" /></button>
  );
  const jump = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); goTo(id); };

  return (
    <div translate="no" lang={lang === 'pt' ? 'pt-BR' : 'es'} className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-[84rem] mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <span className="shrink-0"><LogoMark size={34} /></span>
          <span className="font-display font-extrabold text-lg hidden min-[350px]:inline">Vitafolio</span>
          <div className="ml-auto flex items-center gap-1" role="group" aria-label="Idioma">
            {(['es', 'pt'] as Lang[]).map(l => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} aria-label={l === 'es' ? 'Español' : 'Português'}
                className={`min-w-11 min-h-11 px-2 rounded-full text-sm font-semibold ${lang === l ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>{l.toUpperCase()}</button>
            ))}
          </div>
          <button type="button" onClick={enter} {...warm} className="rounded-full font-semibold text-sm whitespace-nowrap px-4 min-h-11 ring-1 ring-slate-300 hover:bg-slate-50">{t.enterShort}</button>
          <button type="button" onClick={() => setAsking(true)} className="hidden sm:inline-flex items-center rounded-full font-semibold text-sm whitespace-nowrap px-4 min-h-11 bg-teal-700 text-white hover:bg-teal-800">{t.ask}</button>
        </div>
      </header>

      <main>
        <section ref={heroRef} className="intro-hero text-white overflow-hidden">
          <div className="max-w-[84rem] mx-auto px-4 sm:px-6 pt-12 sm:pt-20 lg:pt-16 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-12 lg:items-center">
            <div className="lg:pb-20">
            <h1 className="intro-rise text-[2.6rem] sm:text-6xl lg:text-[3.4rem] xl:text-6xl font-extrabold max-w-3xl leading-[1.05] text-balance">{t.title}</h1>
            <p className="mt-6 text-lg text-slate-200 max-w-2xl leading-relaxed">{t.lead}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {ask(true)}
              <a href="#que-hace" onClick={jump('que-hace')} className="font-semibold py-3 underline underline-offset-4 decoration-slate-400 hover:decoration-white">{t.see}</a>
            </div>
            <p className="mt-5 text-sm text-slate-300">{t.free} <a href={mail} className="inline-block py-3 font-semibold text-white underline underline-offset-4 break-all">{CONTACT_EMAIL}</a></p>
            </div>
            <div className="mt-12 sm:mt-16 lg:mt-0"><Stage key={lang} lang={lang} alt={t.altStage} replay={t.replay} /></div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <h2 className="text-3xl sm:text-5xl font-extrabold leading-tight max-w-3xl text-balance">{t.safeTitle}</h2>
          <dl className="mt-10 grid sm:grid-cols-2 gap-8 md:gap-x-16 md:gap-y-12">
            {t.safe.map(([title, text], i) => {
              const Icon = SAFE_ICONS[i];
              return <div key={title}><dt className="font-bold text-lg flex items-center gap-3"><Icon size={26} className="text-teal-700 shrink-0" aria-hidden="true" />{title}</dt><dd className="mt-2 text-slate-600 leading-relaxed">{text}</dd></div>;
            })}
          </dl>
        </section>

        <div id="que-hace" className="bg-[#eef2fb] scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <h2 className="text-3xl sm:text-5xl font-extrabold">{t.showTitle}</h2>
            <p className="mt-3 text-slate-600">{t.sample}</p>
            <div role="tablist" aria-label={t.showTitle} onKeyDown={tabKey} className="intro-tabs relative mt-8 flex gap-2 overflow-x-auto -mx-4 px-4 py-1 sm:mx-0 sm:px-1">
              {t.groups.map((g, i) => <button key={i} ref={el => { tabs.current[i] = el; }} type="button" role="tab" id={`tab-${i}`} aria-selected={tab === i} aria-controls="tema" tabIndex={tab === i ? 0 : -1} onClick={() => pickTab(i)}
                className={`shrink-0 rounded-full px-5 min-h-12 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${tab === i ? 'bg-night-900 text-white' : 'bg-white ring-1 ring-slate-300 text-slate-700 hover:ring-teal-700 hover:text-teal-700'}`}>{g.title}</button>)}
            </div>
            <div key={tab} role="tabpanel" id="tema" aria-labelledby={`tab-${tab}`} className="intro-rise mt-6 sm:mt-8 grid md:grid-cols-2 gap-5 sm:gap-6">
              {t.groups[tab].shows.map((s, i, all) => <Show key={s.img} s={s} wide={i === 0 && all.length % 2 === 1} pic={pic} zoom={t.zoom} onZoom={setZoom} />)}
            </div>
            {tab < t.groups.length - 1 && <button type="button" onClick={() => { pickTab(tab + 1); goTo('que-hace'); }} className="mt-8 inline-flex items-center gap-2 rounded-full bg-white ring-1 ring-slate-300 hover:ring-teal-700 hover:text-teal-700 px-5 min-h-12 font-semibold">{t.next}: {t.groups[tab + 1].title}<ArrowRight size={18} aria-hidden="true" /></button>}
          </div>
        </div>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <h2 className="text-3xl sm:text-4xl font-extrabold">{t.moreTitle}</h2>
          <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-9">
            {t.more.map(([icon, title, text]) => {
              const Icon = ICONS[icon];
              return <li key={icon} className="grid grid-cols-[2.5rem_1fr] sm:block"><Icon size={26} className="text-teal-700" aria-hidden="true" /><div><h3 className="sm:mt-3 font-bold">{title}</h3><p className="mt-1 text-slate-600 leading-relaxed">{text}</p></div></li>;
            })}
          </ul>
        </section>

        <section className="bg-[#eef2fb]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <h2 className="text-3xl sm:text-4xl font-extrabold">{t.stepsTitle}</h2>
            <ol className="mt-10 grid md:grid-cols-3 gap-8 md:gap-12">
              {t.steps.map(([title, text], i) => <li key={title} className="border-t-2 border-teal-700 pt-5"><span className="font-display text-4xl font-extrabold text-teal-700">{i + 1}</span><h3 className="mt-2 text-xl font-bold">{title}</h3><p className="mt-2 text-slate-600 leading-relaxed">{text}</p></li>)}
            </ol>
            {ask(false, 'mt-10')}
          </div>
        </section>

        <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <h2 className="text-3xl sm:text-4xl font-extrabold">{t.faqTitle}</h2>
          <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
            {t.faq.map(([q, a]) => <details key={q} className="py-2"><summary className="cursor-pointer font-semibold text-lg py-2">{q}</summary><p className="mt-1 pb-3 text-slate-600 leading-relaxed">{a}</p></details>)}
          </div>
        </section>

        <section ref={endRef} className="intro-hero text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
            <h2 className="text-4xl sm:text-6xl font-extrabold max-w-3xl text-balance leading-[1.08]">{t.endTitle}</h2>
            <p className="mt-4 text-lg text-slate-200 max-w-xl leading-relaxed">{t.endText}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              {ask(true)}
              <button type="button" onClick={enter} {...warm} className="font-semibold py-3 underline underline-offset-4 decoration-slate-400 hover:decoration-white">{t.enter}</button>
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-night-950 text-slate-300 text-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap gap-x-6 gap-y-2 justify-between"><span>Vitafolio, {new Date().getFullYear()}</span><a href={mail} className="py-3 -my-3 hover:text-white">{CONTACT_EMAIL}</a></div>
      </footer>
      {!inHero && !inEnd && <div className="sm:hidden fixed inset-x-0 bottom-0 z-20 bg-white border-t border-slate-200 px-4 pt-3 pb-[calc(.75rem+env(safe-area-inset-bottom))]">{ask(false, 'w-full')}</div>}
      {asking && <Ask t={t} mail={mail} onClose={() => setAsking(false)} />}
      {zoom && <Zoom s={zoom} src={zoom.img === 'cara' ? '/presentacion/cara.webp' : pic(zoom.img)} close={t.close} onClose={() => setZoom(null)} />}
    </div>
  );
};
