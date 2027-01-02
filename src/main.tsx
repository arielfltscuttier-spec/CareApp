import { lazy, Suspense, useState } from 'react';
import {createRoot} from 'react-dom/client';
import './services/phonePhoto';
import './services/intakeInbox';
import './index.css';
import { initLocale } from './i18n';
import { wipeIfRequested } from './services/deviceWipe';
import { LogoMark } from './components/Logo';
import { markKnown, shouldShowIntro } from './services/intro';

// Cada pantalla baja solo lo suyo: la presentación y las páginas del paciente no cargan el programa entero.
const Retry = () => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center bg-white text-slate-900">
    <LogoMark size={56} />
    <p>No se pudo abrir Vitafolio. Revise su conexión e intente de nuevo.</p>
    <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-teal-700 text-white font-bold px-6 py-3">Reintentar</button>
  </div>
);
const orRetry = <M,>(load: Promise<M>): Promise<M> => load.catch(() => ({ default: Retry }) as M);
const loadApp = () => import('./App.tsx');
const App = lazy(() => orRetry(loadApp()));
const PatientIntakePage = lazy(() => orRetry(import('./components/PatientIntakePage').then(m => ({ default: m.PatientIntakePage }))));
const BookingPage = lazy(() => orRetry(import('./components/BookingPage').then(m => ({ default: m.BookingPage }))));
const ReviewPage = lazy(() => orRetry(import('./components/ReviewPage').then(m => ({ default: m.ReviewPage }))));
const IntroPage = lazy(() => orRetry(import('./components/IntroPage').then(m => ({ default: m.IntroPage }))));

// Idioma (español / português) y moneda guardados en este equipo; se ajustan al cargar la configuración.
initLocale();

// El paciente que abre la ficha previa desde su celular ve solo esa página (sin entrar con Google).
// Lo mismo con la página de turnos (#turnos=) y la de opinión (#opinion=).
const h = window.location.hash;

const Loading = () => <div className="min-h-screen flex items-center justify-center bg-white"><span className="animate-pulse"><LogoMark size={56} /></span></div>;

/** La presentación se muestra a quien llega por primera vez; los demás entran directo a la app. */
function Root() {
  const [intro, setIntro] = useState(() => shouldShowIntro(h));
  if (!intro) return <App />;
  const enter = () => {
    markKnown();
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
    setIntro(false);
    window.scrollTo(0, 0);
  };
  return <IntroPage onEnter={enter} onIntent={() => void loadApp().catch(() => undefined)} />;
}

const page = /[#&]previa=/.test(h) ? <PatientIntakePage /> : /[#&]turnos=/.test(h) ? <BookingPage /> : /[#&]opinion=/.test(h) ? <ReviewPage /> : <Root />;
// Si se pidió limpiar este equipo, se borra todo antes de arrancar y la página se vuelve a cargar.
void wipeIfRequested().then(wiped => { if (!wiped) createRoot(document.getElementById('root')!).render(<Suspense fallback={<Loading />}>{page}</Suspense>); });

// Para poder abrir Vitafolio sin internet e instalarla en el celular o la tablet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}
