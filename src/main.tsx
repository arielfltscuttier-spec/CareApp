import {createRoot} from 'react-dom/client';
import './services/phonePhoto';
import './services/intakeInbox';
import App from './App.tsx';
import './index.css';
import { initLocale } from './i18n';
import { wipeIfRequested } from './services/deviceWipe';
import { PatientIntakePage } from './components/PatientIntakePage';
import { BookingPage } from './components/BookingPage';
import { ReviewPage } from './components/ReviewPage';

// Idioma (español / português) y moneda guardados en este equipo; se ajustan al cargar la configuración.
initLocale();

// El paciente que abre la ficha previa desde su celular ve solo esa página (sin entrar con Google).
// Lo mismo con la página de turnos (#turnos=) y la de opinión (#opinion=).
const h = window.location.hash;
const page = /[#&]previa=/.test(h) ? <PatientIntakePage /> : /[#&]turnos=/.test(h) ? <BookingPage /> : /[#&]opinion=/.test(h) ? <ReviewPage /> : <App />;
// Si se pidió limpiar este equipo, se borra todo antes de arrancar y la página se vuelve a cargar.
void wipeIfRequested().then(wiped => { if (!wiped) createRoot(document.getElementById('root')!).render(page); });

// Para poder abrir Vitafolio sin internet e instalarla en el celular o la tablet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}
