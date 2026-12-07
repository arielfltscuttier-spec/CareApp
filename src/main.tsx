import {createRoot} from 'react-dom/client';
import './services/phonePhoto';
import App from './App.tsx';
import './index.css';
import { initLocale } from './i18n';

// Idioma (español / português) y moneda guardados en este equipo; se ajustan al cargar la configuración.
initLocale();

createRoot(document.getElementById('root')!).render(<App />);

// Para poder abrir CareApp sin internet e instalarla en el celular o la tablet.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}
