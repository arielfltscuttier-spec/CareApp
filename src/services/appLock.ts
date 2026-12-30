/**
 * Entrada rápida con huella, cara o PIN del equipo (WebAuthn, autenticador del propio dispositivo).
 * Es un bloqueo local de la app en este equipo: la primera entrada siempre es con la cuenta de Google.
 */

const LS_LOCK = 'careapp_lock';
const SS_UNLOCKED = 'careapp_unlocked';
const SS_ACTIVE = 'careapp_last_active'; // hora del último toque o tecla en esta ventana
const LS_MINUTES = 'careapp_lock_minutes';
export const LOCK_MINUTES = [5, 15, 30, 60, 0] as const; // 0 = no bloquear solo
const DEFAULT_MINUTES = 15;

interface LockInfo {
  credId: string; // base64url
  email: string;
}

function b64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): ArrayBuffer {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function random(n: number): Uint8Array<ArrayBuffer> {
  const a = new Uint8Array(new ArrayBuffer(n));
  crypto.getRandomValues(a);
  return a;
}

function readLock(): LockInfo | null {
  try {
    const raw = localStorage.getItem(LS_LOCK);
    return raw ? (JSON.parse(raw) as LockInfo) : null;
  } catch {
    return null;
  }
}

/** ¿El equipo tiene huella, cara, Windows Hello o PIN para desbloquear? */
export async function biometricAvailable(): Promise<boolean> {
  try {
    const PKC = (window as any).PublicKeyCredential;
    if (!PKC?.isUserVerifyingPlatformAuthenticatorAvailable) return false;
    return Boolean(await PKC.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

export function lockEnabled(): boolean {
  return Boolean(readLock());
}

export function isUnlocked(): boolean {
  try {
    return sessionStorage.getItem(SS_UNLOCKED) === '1' && !idleTooLong();
  } catch {
    return false;
  }
}

export function markUnlocked() {
  try {
    sessionStorage.setItem(SS_UNLOCKED, '1');
    sessionStorage.setItem(SS_ACTIVE, String(Date.now()));
  } catch {
    /* ignorar */
  }
}

// ---------------------------------------------------------------
// Bloqueo solo, por falta de uso (si la entrada con huella está activada)
// ---------------------------------------------------------------
export function lockMinutes(): number {
  try {
    const raw = localStorage.getItem(LS_MINUTES);
    return raw !== null && (LOCK_MINUTES as readonly number[]).includes(Number(raw)) ? Number(raw) : DEFAULT_MINUTES;
  } catch {
    return DEFAULT_MINUTES;
  }
}

export function setLockMinutes(n: number) {
  try {
    localStorage.setItem(LS_MINUTES, String(n));
  } catch {
    /* ignorar */
  }
}

/** Anota que alguien está usando la app. */
export function touchActivity() {
  try {
    sessionStorage.setItem(SS_ACTIVE, String(Date.now()));
  } catch {
    /* ignorar */
  }
}

/** ¿Pasó el tiempo elegido sin que nadie toque la app? */
export function idleTooLong(): boolean {
  const min = lockMinutes();
  if (!min) return false;
  try {
    const last = Number(sessionStorage.getItem(SS_ACTIVE) || 0);
    return last > 0 && Date.now() - last > min * 60_000;
  } catch {
    return false;
  }
}

/** ¿Se entró en esta ventana (aunque ya haya pasado el tiempo de bloqueo)? */
export function enteredHere(): boolean {
  try {
    return sessionStorage.getItem(SS_UNLOCKED) === '1';
  } catch {
    return false;
  }
}

/** Bloquea la pantalla ahora (también si se recarga la página). */
export function lockNow() {
  try {
    sessionStorage.removeItem(SS_UNLOCKED);
  } catch {
    /* ignorar */
  }
}

/** Cuenta de Google dueña de este equipo. */
export const lockOwner = (): string => readLock()?.email || '';

/** Activa la entrada con huella en este equipo (pide la huella una vez para registrarla). */
export async function enableLock(email: string): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: 'Vitafolio' },
      user: { id: random(16), name: email || 'medico', displayName: email || 'Médico' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('No se pudo registrar la huella.');
  localStorage.setItem(LS_LOCK, JSON.stringify({ credId: b64url(cred.rawId), email } satisfies LockInfo));
  markUnlocked();
}

/** Pide la huella (o cara/PIN) del equipo. */
export async function unlockWithBiometrics(): Promise<void> {
  const lock = readLock();
  if (!lock) return;
  const res = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      allowCredentials: [{ type: 'public-key', id: fromB64url(lock.credId) }],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  if (!res) throw new Error('No se reconoció la huella.');
  markUnlocked();
}

export function disableLock() {
  try {
    localStorage.removeItem(LS_LOCK);
  } catch {
    /* ignorar */
  }
}

/** Cierra la sesión en este equipo: la próxima vez pide la cuenta de Google. */
export function clearSession() {
  disableLock();
  try {
    sessionStorage.removeItem(SS_UNLOCKED);
    sessionStorage.removeItem('careapp_workplace_today');
  } catch {
    /* ignorar */
  }
}
