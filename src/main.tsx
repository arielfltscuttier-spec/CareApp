import {createRoot} from 'react-dom/client';
import './services/phonePhoto';
import './services/intakeInbox';
import App from './App.tsx';
import './index.css';
import { initLocale } from './i18n';
import { PatientIntakePage } from './components/PatientIntakePage';
import { BookingPage } from './components/BookingPage';
import { ReviewPage } from './components/ReviewPage';
import { LegalPage } from './components/Legal';
import { legalFromHash } from './data/legal';

// Idioma (español / português) y moneda guardados en este equipo; se ajustan al cargar la configuración.
initLocale();

// El paciente que abre la ficha previa desde su celular ve solo esa página (sin entrar con Google).
// Lo mismo con la página de turnos (#turnos=) y la de opinión (#opinion=).
const h = window.location.hash;
// Política de privacidad y términos: páginas públicas (#privacidad, #terminos, #paciente).
const legal = legalFromHash(h);
const page = legal ? <LegalPage id={legal} /> : /[#&]previa=/.test(h) ? <PatientIntakePage /> : /[#&]turnos=/.test(h) ? <BookingPage /> : /[#&]opinion=/.test(h) ? <ReviewPage /> : <App />;
createRoot(document.getElementById('root')!).render(page);

// Para poder abrir Vitafolio sin internet e instalarla en el celular o la tablet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}
