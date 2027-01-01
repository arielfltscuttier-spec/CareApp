/**
 * Inicio de sesión con Google (Google Identity Services) para guardar los datos
 * en la carpeta oculta de la app dentro del Google Drive del propio médico.
 * La app solo pide acceso a su carpeta privada (drive.appdata), no a los archivos del usuario.
 */
import { isUnlocked, lockEnabled } from './appLock';

const SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  // Solo los archivos que crea o abre Vitafolio (el archivo compartido con la secretaria). No ve el resto del Drive.
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

const SS_TOKEN = 'careapp_google_token'; // guardado en localStorage (antes sessionStorage)
const LS_EMAIL = 'careapp_google_email';

/** ID de cliente OAuth del proyecto Vitafolio en Google Cloud (no es secreto). Se puede cambiar con VITE_GOOGLE_CLIENT_ID. */
const DEFAULT_CLIENT_ID = '1092951444296-jq5alm3e1kubpa9gvsr7tdoslrfvplp3.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID: string = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID;

/** Selector de archivos de Google (para que la secretaria elija el archivo del consultorio). */
export const GOOGLE_APP_ID = DEFAULT_CLIENT_ID.split('-')[0]; // número del proyecto en Google Cloud
// Clave de navegador (no es secreta): solo sirve para Google Picker y solo desde localhost:5173 / :3000.
export const GOOGLE_PICKER_KEY: string = (import.meta as any).env?.VITE_GOOGLE_PICKER_KEY || 'AIzaSyC8K2iAhE47NIfGvTRKz_6gYiHjRCFpeoE';

export function googleConfigured(): boolean {
  return Boolean(GOOGLE_CLIENT_ID);
}

interface Token {
  access_token: string;
  expires_at: number; // ms
}

let token: Token | null = readStoredToken();
let scriptPromise: Promise<void> | null = null;

// ---------------------------------------------------------------------------
// iPhone / iPad y app instalada en la pantalla de inicio: la ventanita de Google
// no puede devolver el permiso a la app (se pierde y parece que "se desconecta").
// Ahí se usa el ingreso por redirección: se va a Google en la misma pestaña y se vuelve.
// ---------------------------------------------------------------------------
const LS_STATE = 'careapp_oauth_state';
const SS_RETURNED = 'careapp_oauth_returned';

export function usesRedirectLogin(): boolean {
  try {
    const ua = navigator.userAgent || '';
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || Boolean((navigator as any).standalone);
    return ios || standalone;
  } catch {
    return false;
  }
}

function startRedirectLogin(silent = false): void {
  const state = (silent ? 'silent-' : '') + Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { localStorage.setItem(LS_STATE, state); } catch { /* ignorar */ }
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: window.location.origin + '/',
    response_type: 'token',
    scope: SCOPES,
    include_granted_scopes: 'true',
    state,
    prompt: silent ? 'none' : savedEmail() ? 'select_account' : 'consent',
  });
  if (savedEmail()) params.set('login_hint', savedEmail());
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

const SS_UNLOCK = 'careapp_unlock_google'; // hora en que se fue a Google para desbloquear la pantalla
/** Permiso recién traído de Google para desbloquear: no se usa hasta comprobar que es la misma cuenta. */
let unlockToken: Token | null = null;

const LS_SILENT_AT = 'careapp_silent_login_at';

/**
 * iPhone / app instalada: el permiso de Google dura 1 hora. Al abrir la app sin permiso vigente,
 * se pide uno nuevo yendo y volviendo de Google sin mostrar nada (prompt=none), para que la
 * sincronización con los otros equipos siga sola. Como mucho una vez cada 15 minutos.
 * Devuelve true si la página se va a Google.
 */
export function trySilentReconnect(): boolean {
  if (!usesRedirectLogin() || !GOOGLE_CLIENT_ID || !savedEmail() || hasValidToken()) return false;
  // Con la pantalla bloqueada no se va a Google: cortaría la huella o el desbloqueo con la cuenta.
  if (unlockToken || (lockEnabled() && !isUnlocked())) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    const last = Number(localStorage.getItem(LS_SILENT_AT) || 0);
    if (Date.now() - last < 15 * 60_000) return false;
    localStorage.setItem(LS_SILENT_AT, String(Date.now()));
  } catch {
    return false;
  }
  startRedirectLogin(true);
  return true;
}

/** Al volver de Google (redirección) guarda el permiso que viene en la dirección y la limpia. */
function consumeRedirect(): void {
  try {
    const hash = window.location.hash || '';
    if (!/access_token=|error=/.test(hash)) return;
    const q = new URLSearchParams(hash.slice(1));
    const expected = localStorage.getItem(LS_STATE);
    localStorage.removeItem(LS_STATE);
    history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!expected || q.get('state') !== expected) return;
    // Reconexión automática (sin pantalla de Google): si falla, la app muestra el aviso para conectar.
    const silent = expected.startsWith('silent-');
    const at = q.get('access_token');
    const asked = Number(sessionStorage.getItem(SS_UNLOCK) || 0);
    sessionStorage.removeItem(SS_UNLOCK);
    if (at) {
      const t = { access_token: at, expires_at: Date.now() + Number(q.get('expires_in') || 3600) * 1000 };
      if (!silent && Date.now() - asked < 10 * 60_000) { unlockToken = t; return; }
      token = t;
      localStorage.setItem(SS_TOKEN, JSON.stringify(t));
      if (!silent) sessionStorage.setItem(SS_RETURNED, '1');
    } else if (q.get('error') && !silent) {
      sessionStorage.setItem(SS_RETURNED, 'error:' + q.get('error'));
    }
  } catch {
    /* ignorar */
  }
}
consumeRedirect();

/** ¿Se acaba de volver de Google? (una sola vez). Devuelve '' si no, '1' si trajo permiso, 'error:…' si falló. */
export function takeRedirectResult(): string {
  try {
    const v = sessionStorage.getItem(SS_RETURNED) || '';
    sessionStorage.removeItem(SS_RETURNED);
    return v;
  } catch {
    return '';
  }
}

/** Carga por adelantado el script de Google, así la ventanita se abre en el mismo toque. */
export function preloadGoogle(): void {
  if (!usesRedirectLogin() && GOOGLE_CLIENT_ID) loadScript().catch(() => undefined);
}

function readStoredToken(): Token | null {
  try {
    const raw = localStorage.getItem(SS_TOKEN) || sessionStorage.getItem(SS_TOKEN);
    if (!raw) return null;
    const t = JSON.parse(raw) as Token;
    return t?.access_token && t.expires_at > Date.now() + 60_000 ? t : null;
  } catch {
    return null;
  }
}

type TokenListener = () => void;
const tokenListeners = new Set<TokenListener>();
/** Aviso cuando llega un permiso nuevo de Google (para sincronizar enseguida). */
export function onToken(fn: TokenListener): () => void {
  tokenListeners.add(fn);
  return () => tokenListeners.delete(fn);
}

function storeToken(t: Token | null) {
  token = t;
  if (t) tokenListeners.forEach(fn => {
    try {
      fn();
    } catch {
      /* ignorar */
    }
  });
  try {
    // Se guarda en el equipo (no solo en la pestaña) para que al cerrar y volver a abrir la app
    // dentro de la hora siga sincronizando sin pedir nada.
    if (t) localStorage.setItem(SS_TOKEN, JSON.stringify(t));
    else localStorage.removeItem(SS_TOKEN);
    sessionStorage.removeItem(SS_TOKEN);
  } catch {
    /* ignorar */
  }
}

export function savedEmail(): string {
  try {
    return localStorage.getItem(LS_EMAIL) || '';
  } catch {
    return '';
  }
}

export function setSavedEmail(email: string) {
  try {
    if (email) localStorage.setItem(LS_EMAIL, email);
    else localStorage.removeItem(LS_EMAIL);
  } catch {
    /* ignorar */
  }
}

function loadScript(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('No se pudo cargar el inicio de sesión de Google. Revise la conexión a internet.'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** Hay un permiso vigente de Google en esta pestaña (no hace falta abrir ventana). */
export function hasValidToken(): boolean {
  return Boolean(token && token.expires_at > Date.now() + 60_000);
}

/**
 * Devuelve un permiso de acceso válido. Con `interactive` abre la ventana de Google
 * (debe llamarse desde un clic del usuario, si no el navegador la bloquea).
 */
export async function getAccessToken(interactive: boolean): Promise<string> {
  if (hasValidToken()) return token!.access_token;
  if (!interactive) throw new NeedsLoginError();
  if (!GOOGLE_CLIENT_ID) throw new Error('Falta configurar VITE_GOOGLE_CLIENT_ID (ver LEEME).');
  if (usesRedirectLogin()) {
    startRedirectLogin();
    return new Promise<string>(() => undefined); // la página se va a Google y vuelve
  }
  await loadScript();
  const t = await popupToken(savedEmail() ? '' : 'consent');
  storeToken(t);
  return t.access_token;
}

/** Abre la ventanita de Google y devuelve el permiso, sin guardarlo todavía. */
function popupToken(prompt: string): Promise<Token> {
  const google = (window as any).google;
  return new Promise<Token>((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES,
      login_hint: savedEmail() || undefined,
      callback: (resp: any) => {
        if (resp?.error || !resp?.access_token) {
          reject(new Error(resp?.error_description || resp?.error || 'Google no dio acceso.'));
          return;
        }
        resolve({ access_token: resp.access_token, expires_at: Date.now() + Number(resp.expires_in || 3600) * 1000 });
      },
      error_callback: (err: any) => reject(new Error(err?.message || 'Se cerró la ventana de Google.')),
    });
    client.requestAccessToken({ prompt });
  });
}

/**
 * Desbloquear la pantalla con Google: pide elegir la cuenta otra vez (no alcanza con el permiso que ya estaba
 * guardado en el equipo) y comprueba que sea la dueña de este equipo antes de guardar el permiso nuevo.
 */
export async function unlockWithGoogle(owner: string): Promise<void> {
  let t = unlockToken;
  unlockToken = null;
  if (!t) {
    if (!GOOGLE_CLIENT_ID) throw new Error('Falta configurar VITE_GOOGLE_CLIENT_ID (ver LEEME).');
    if (usesRedirectLogin()) {
      try { sessionStorage.setItem(SS_UNLOCK, String(Date.now())); } catch { /* ignorar */ }
      startRedirectLogin();
      return new Promise<void>(() => undefined); // la página se va a Google y vuelve
    }
    await loadScript();
    t = await popupToken('select_account');
  }
  const mail = await fetchEmail(t.access_token, false);
  if (owner && mail !== owner) throw new Error(`Este equipo es de ${owner}. Entra con esa cuenta.`);
  setSavedEmail(mail);
  storeToken(t);
}

/** ¿Se volvió de Google para desbloquear la pantalla? */
export const cameBackToUnlock = (): boolean => Boolean(unlockToken);

/** Correo de la cuenta de Google conectada. Con `remember` queda como la cuenta de este equipo. */
export async function fetchEmail(accessToken: string, remember = true): Promise<string> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google respondió ${res.status} al pedir la cuenta.`);
  const data = await res.json();
  const email = String(data?.email || '').toLowerCase();
  if (remember) setSavedEmail(email);
  return email;
}

export function forgetToken() {
  storeToken(null);
}

export function signOut() {
  const t = token?.access_token;
  storeToken(null);
  setSavedEmail('');
  try {
    if (t) (window as any).google?.accounts?.oauth2?.revoke?.(t, () => undefined);
  } catch {
    /* ignorar */
  }
}

export class NeedsLoginError extends Error {
  constructor() {
    super('Hay que volver a conectar la cuenta de Google.');
    this.name = 'NeedsLoginError';
  }
}
