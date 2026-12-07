import {createRoot} from 'react-dom/client';
import './services/phonePhoto';
import './services/intakeInbox';
import App from './App.tsx';
import './index.css';
import { initLocale } from './i18n';
import { PatientIntakePage } from './components/PatientIntakePage';

// Idioma (español / português) y moneda guardados en este equipo; se ajustan al cargar la configuración.
initLocale();

// El paciente que abre la ficha previa desde su celular ve solo esa página (sin entrar con Google).
const intakeOnly = /[#&]previa=/.test(window.location.hash);
createRoot(document.getElementById('root')!).render(intakeOnly ? <PatientIntakePage /> : <App />);

// Para poder abrir CareApp sin internet e instalarla en el celular o la tablet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}
