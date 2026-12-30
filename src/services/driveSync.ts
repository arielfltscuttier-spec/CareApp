/**
 * Sincronización entre equipos usando la carpeta oculta de la app en el Google Drive del médico.
 * Cada registro (un paciente, la lista de empresas, la configuración) es un archivo propio.
 * No hay servidor propio: el navegador habla directo con Google.
 */
import type { Patient } from '../types/clinical';
import { mergeById, mergePatient } from '../utils/merge';
import {
  getAllRecords, getMeta, getRevision, isPatientKey, markSynced, setMeta, writeRecords, RecordKey, StoredRecord,
} from './localStore';
import { loadDb, DbSnapshot, isAgendaKey, isLogKey, isExpenseKey, isAiKey } from './dbService';
import { fetchEmail, forgetToken, getAccessToken, NeedsLoginError, savedEmail, setSavedEmail } from './googleAuth';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export type SyncStatus =
  | { state: 'off' }
  | { state: 'needs-login'; email?: string }
  | { state: 'syncing'; email: string }
  | { state: 'ok'; email: string; at: string; pending: number }
  | { state: 'offline'; email: string; pending: number }
  | { state: 'error'; email?: string; message: string };

export interface RemoteChanges {
  snapshot: DbSnapshot;
  patientIds: Set<string>; // pacientes que cambiaron (o se borraron) desde Drive
  companies: boolean;
  settings: boolean;
  appointments: boolean;
}

export interface SyncHooks<B> {
  /** Ejecuta `fn` sin que haya un guardado de la app al mismo tiempo. */
  runExclusive<T>(fn: () => Promise<T>): Promise<T>;
  /** Foto de lo que la app tiene en pantalla al empezar a aplicar cambios. */
  capture(): B;
  /** Aplica en pantalla lo que llegó de Drive, sin pisar lo que el usuario editó mientras tanto. */
  apply(baseline: B, changes: RemoteChanges): void;
}

interface RemoteFile {
  id: string;
  name: string;
  key: RecordKey;
  updatedAt: string;
  deleted: boolean;
}

class AccountMismatchError extends Error {}

function fileName(key: RecordKey): string {
  return `r_${encodeURIComponent(key)}.json`;
}

function keyFromName(name: string): RecordKey | null {
  const m = /^r_(.+)\.json$/.exec(name);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

async function gfetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    forgetToken();
    throw new NeedsLoginError();
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.json())?.error?.message || '';
    } catch {
      /* ignorar */
    }
    throw new Error(`Google Drive respondió ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res;
}

/** Hora (de Google) del archivo más nuevo visto en Drive: la revisión rápida pregunta solo por lo posterior. */
let newestRemote = '';
const seen = (t?: string) => { if (t && t > newestRemote) newestRemote = t; };

async function listRemote(token: string): Promise<{ files: Map<RecordKey, RemoteFile>; duplicates: string[] }> {
  const files = new Map<RecordKey, RemoteFile>();
  const duplicates: string[] = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      pageSize: '1000',
      fields: 'nextPageToken,files(id,name,appProperties,modifiedTime)',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await (await gfetch(token, `${API}/files?${params}`)).json();
    for (const f of data.files || []) {
      const key = keyFromName(f.name);
      if (!key) continue;
      seen(f.modifiedTime);
      const rf: RemoteFile = {
        id: f.id,
        name: f.name,
        key,
        updatedAt: String(f.appProperties?.updatedAt || ''),
        deleted: f.appProperties?.deleted === '1',
      };
      const prev = files.get(key);
      // Dos equipos crearon el mismo archivo a la vez: queda el más nuevo.
      if (prev) {
        if (rf.updatedAt > prev.updatedAt) {
          duplicates.push(prev.id);
          files.set(key, rf);
        } else duplicates.push(rf.id);
      } else files.set(key, rf);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return { files, duplicates };
}

async function download(token: string, f: RemoteFile): Promise<StoredRecord> {
  const body = await (await gfetch(token, `${API}/files/${f.id}?alt=media`)).json();
  return { key: f.key, data: f.deleted ? null : body?.data ?? null, deleted: f.deleted, updatedAt: f.updatedAt };
}

async function upload(token: string, r: StoredRecord, existing?: RemoteFile): Promise<RemoteFile> {
  const metadata: any = {
    appProperties: { updatedAt: r.updatedAt, deleted: r.deleted ? '1' : '0' },
  };
  if (!existing) {
    metadata.name = fileName(r.key);
    metadata.parents = ['appDataFolder'];
  }
  const boundary = `careapp${Math.random().toString(36).slice(2)}`;
  const content = JSON.stringify({ key: r.key, updatedAt: r.updatedAt, deleted: Boolean(r.deleted), data: r.deleted ? null : r.data });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
  const url = existing
    ? `${UPLOAD}/files/${existing.id}?uploadType=multipart&fields=id,name`
    : `${UPLOAD}/files?uploadType=multipart&fields=id,name`;
  const data = await (
    await gfetch(token, url, {
      method: existing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    })
  ).json();
  return { id: data.id, name: data.name, key: r.key, updatedAt: r.updatedAt, deleted: Boolean(r.deleted) };
}

/** Une la versión local y la de Drive de un registro que cambió en los dos lados. */
function mergeRecord(local: StoredRecord, remote: StoredRecord, now: string): StoredRecord {
  const base = { key: local.key, updatedAt: now, dirty: true, syncedAt: remote.updatedAt };
  if (local.deleted && remote.deleted) return { ...base, data: null, deleted: true };
  if (local.deleted) return { ...base, data: remote.data };
  if (remote.deleted) return { ...base, data: local.data };
  if (isPatientKey(local.key)) {
    const a: Patient = { ...local.data, updatedAt: local.updatedAt };
    const b: Patient = { ...remote.data, updatedAt: remote.updatedAt };
    return { ...base, data: mergePatient(a, b) };
  }
  if (local.key === 'companies' || isAgendaKey(local.key) || isLogKey(local.key) || isExpenseKey(local.key) || isAiKey(local.key)) {
    const localNewer = local.updatedAt >= remote.updatedAt;
    const [first, second] = localNewer ? [local.data, remote.data] : [remote.data, local.data];
    return { ...base, data: mergeById(first || [], second || []) };
  }
  if (local.key === 'settings') {
    // Gana la versión más nueva, pero un dato vacío no borra uno cargado en otro equipo
    // (ej.: un celular nuevo que todavía tiene el perfil en blanco).
    const [newer, older] = local.updatedAt >= remote.updatedAt ? [local.data, remote.data] : [remote.data, local.data];
    const out: any = { ...(older || {}), ...(newer || {}) };
    const blank = (v: any) => v == null || v === '' || v === 0 || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);
    for (const k of Object.keys(older || {})) if (blank(out[k]) && !blank(older[k])) out[k] = older[k];
    return { ...base, data: out };
  }
  return { ...base, data: local.updatedAt >= remote.updatedAt ? local.data : remote.data };
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}

export class DriveSync<B> {
  private status: SyncStatus = { state: 'off' };
  private listeners = new Set<(s: SyncStatus) => void>();
  private running: Promise<void> | null = null;
  private again = false;
  private checkedToken = ''; // permiso de Google del que ya se comprobó la cuenta

  constructor(private hooks: SyncHooks<B>) {}

  getStatus(): SyncStatus {
    return this.status;
  }

  subscribe(fn: (s: SyncStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private set(s: SyncStatus) {
    this.status = s;
    this.listeners.forEach(fn => fn(s));
  }

  /** Sincroniza ahora. Con `interactive` puede abrir la ventana de Google (solo desde un clic). */
  sync(interactive = false): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.syncOnce(interactive);
          interactive = false;
        } while (this.again);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  /**
   * Revisión rápida y liviana (para hacer cada pocos segundos): pregunta a Drive solo por los
   * archivos que cambiaron desde la última vez. Si otro equipo guardó algo, sincroniza enseguida.
   * Devuelve true si encontró cambios.
   */
  async quickCheck(): Promise<boolean> {
    if (this.running || !navigator.onLine || !newestRemote || this.status.state !== 'ok') return false;
    let token: string;
    try {
      token = await getAccessToken(false);
    } catch {
      return false;
    }
    try {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        pageSize: '100',
        q: `modifiedTime > '${newestRemote}'`,
        fields: 'files(name,appProperties,modifiedTime)',
      });
      const data = await (await gfetch(token, `${API}/files?${params}`)).json();
      const local = new Map((await getAllRecords()).map(r => [r.key, r]));
      let changed = false;
      for (const f of data.files || []) {
        seen(f.modifiedTime);
        const key = keyFromName(f.name);
        const up = String(f.appProperties?.updatedAt || '');
        if (key && up && up !== local.get(key)?.syncedAt) changed = true;
      }
      if (changed) await this.sync(false);
      return changed;
    } catch {
      return false;
    }
  }

  private async pendingCount(): Promise<number> {
    return (await getAllRecords()).filter(r => r.dirty).length;
  }

  private async syncOnce(interactive: boolean): Promise<void> {
    const knownEmail = savedEmail();
    if (!navigator.onLine) {
      if (knownEmail) this.set({ state: 'offline', email: knownEmail, pending: await this.pendingCount() });
      return;
    }
    let token: string;
    try {
      token = await getAccessToken(interactive);
    } catch (e: any) {
      if (e instanceof NeedsLoginError) this.set({ state: 'needs-login', email: knownEmail || undefined });
      else this.set({ state: 'error', email: knownEmail || undefined, message: e?.message || String(e) });
      return;
    }
    let email = knownEmail;
    try {
      const account = await getMeta<string>('account');
      // Cada permiso nuevo se comprueba una vez: en el celular se puede volver de Google con otra cuenta.
      if (!email || interactive || token !== this.checkedToken) email = await fetchEmail(token, !account);
      if (account && account !== email) {
        forgetToken();
        throw new AccountMismatchError(
          `Los datos de este equipo pertenecen a ${account}. Entre con esa cuenta de Google (está conectada ${email}).`
        );
      }
      this.checkedToken = token;
      if (account && email !== knownEmail) setSavedEmail(email); // el celular pudo haber borrado el correo recordado
      this.set({ state: 'syncing', email });
      const work = () => this.exchange(token);
      const locks = (navigator as any).locks;
      if (locks?.request) await locks.request('careapp-sync', work);
      else await work();
      if (!account) await setMeta('account', email);
      const at = new Date().toISOString();
      await setMeta('lastSync', at);
      this.set({ state: 'ok', email, at, pending: await this.pendingCount() });
    } catch (e: any) {
      if (e instanceof NeedsLoginError) this.set({ state: 'needs-login', email: email || undefined });
      else if (!navigator.onLine) this.set({ state: 'offline', email, pending: await this.pendingCount() });
      else this.set({ state: 'error', email: email || undefined, message: e?.message || String(e) });
    }
  }

  /** Baja lo nuevo de Drive, lo une con lo local y sube lo que cambió en este equipo. */
  private async exchange(token: string): Promise<void> {
    const { files: remote, duplicates } = await listRemote(token);

    // 1. Bajar los registros que cambiaron en Drive desde la última vez.
    const before = new Map((await getAllRecords()).map(r => [r.key, r]));
    const changed = [...remote.values()].filter(f => f.updatedAt && f.updatedAt !== before.get(f.key)?.syncedAt);
    const fetched = new Map<RecordKey, StoredRecord>();
    await pool(changed, 6, async f => {
      fetched.set(f.key, await download(token, f));
    });

    // 2. Guardarlos en el equipo y mostrarlos, sin chocar con un guardado de la app.
    if (fetched.size > 0) {
      await this.hooks.runExclusive(async () => {
        const baseline = this.hooks.capture();
        const local = new Map((await getAllRecords()).map(r => [r.key, r]));
        const now = new Date().toISOString();
        const writes: StoredRecord[] = [];
        for (const [key, r] of fetched) {
          const l = local.get(key);
          if (!l) writes.push({ ...r, dirty: false, syncedAt: r.updatedAt });
          else if (l.dirty) writes.push(mergeRecord(l, r, now));
          else if (l.updatedAt === r.updatedAt) writes.push({ ...l, syncedAt: r.updatedAt });
          else writes.push({ ...r, dirty: false, syncedAt: r.updatedAt });
        }
        const revision = await writeRecords(writes, await getRevision());
        if (revision === null) throw new Error('Los datos cambiaron mientras se sincronizaba; se reintenta en un momento.');
        const snapshot = await loadDb();
        const patientIds = new Set<string>();
        let companies = false;
        let settings = false;
        let appointments = false;
        for (const w of writes) {
          if (isAgendaKey(w.key)) appointments = true;
          if (isPatientKey(w.key)) patientIds.add(w.key.slice(2));
          else if (w.key === 'companies') companies = true;
          else if (w.key === 'settings') settings = true;
        }
        if (writes.some(w => isExpenseKey(w.key))) window.dispatchEvent(new CustomEvent('careapp:expenses-changed'));
        if (writes.some(w => isAiKey(w.key))) window.dispatchEvent(new CustomEvent('careapp:ai-remote'));
        this.hooks.apply(baseline, { snapshot, patientIds, companies, settings, appointments });
      });
    }

    // 3. Subir lo que cambió en este equipo (incluye lo que se acaba de unir).
    const dirty = (await getAllRecords()).filter(r => r.dirty);
    const uploaded: Array<{ key: RecordKey; updatedAt: string }> = [];
    try {
      await pool(dirty, 4, async r => {
        const f = await upload(token, r, remote.get(r.key));
        remote.set(r.key, f);
        uploaded.push({ key: r.key, updatedAt: r.updatedAt });
      });
    } finally {
      await markSynced(uploaded);
    }

    // 4. Limpiar archivos repetidos.
    for (const id of duplicates) {
      await gfetch(token, `${API}/files/${id}`, { method: 'DELETE' }).catch(() => undefined);
    }
  }
}
