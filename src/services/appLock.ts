/**
 * Entrada rápida con huella, cara o PIN del equipo (WebAuthn, autenticador del propio dispositivo).
 * Es un bloqueo local de la app en este equipo: la primera entrada siempre es con la cuenta de Google.
 */

const LS_LOCK = 'careapp_lock';
const SS_UNLOCKED = 'careapp_unlocked';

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
    return sessionStorage.getItem(SS_UNLOCKED) === '1';
  } catch {
    return false;
  }
}

export function markUnlocked() {
  try {
    sessionStorage.setItem(SS_UNLOCKED, '1');
  } catch {
    /* ignorar */
  }
}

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
