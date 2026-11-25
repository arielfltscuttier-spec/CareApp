/**
 * Guardado local en el dispositivo (IndexedDB del navegador).
 * Cada paciente es un registro propio, así la sincronización con Google Drive
 * puede subir y bajar solo lo que cambió.
 */

export type RecordKey = string; // 'p:<id>' | 'companies' | 'settings'

export interface StoredRecord {
  key: RecordKey;
  data: any; // null si fue eliminado
  updatedAt: string; // ISO: último cambio de este registro
  deleted?: boolean;
  dirty?: boolean; // cambió en este dispositivo y falta subirlo a Drive
  syncedAt?: string; // updatedAt de la versión de Drive que vimos en la última sincronización
}

const DB_NAME = 'careapp';
const DB_VERSION = 1;
const RECORDS = 'records';
const META = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Este navegador no permite guardar datos (IndexedDB no disponible).'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RECORDS)) db.createObjectStore(RECORDS, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('No se pudo abrir el almacenamiento local.'));
    };
  });
  // Pide al navegador que no borre los datos por falta de espacio (importante en iOS).
  try {
    navigator.storage?.persist?.();
  } catch {
    /* ignorar */
  }
  return dbPromise;
}

export function patientKey(id: string): RecordKey {
  return `p:${id}`;
}

export function isPatientKey(key: RecordKey): boolean {
  return key.startsWith('p:');
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Operación cancelada.'));
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllRecords(): Promise<StoredRecord[]> {
  const db = await openDb();
  const tx = db.transaction(RECORDS, 'readonly');
  return reqToPromise(tx.objectStore(RECORDS).getAll() as IDBRequest<StoredRecord[]>);
}

export async function getMeta<T = any>(name: string): Promise<T | undefined> {
  const db = await openDb();
  const tx = db.transaction(META, 'readonly');
  return reqToPromise(tx.objectStore(META).get(name) as IDBRequest<T | undefined>);
}

export async function setMeta(name: string, value: unknown): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(META, 'readwrite');
  tx.objectStore(META).put(value, name);
  await txDone(tx);
}

/**
 * Escribe varios registros en una sola operación atómica, solo si la revisión
 * local sigue siendo `expectedRevision` (si no, otra pestaña guardó antes).
 * Devuelve la nueva revisión, o null si hubo conflicto.
 */
export async function writeRecords(
  records: StoredRecord[],
  expectedRevision: number | null,
  extraMeta: Record<string, unknown> = {},
  keepSyncedAt = false
): Promise<number | null> {
  const db = await openDb();
  const tx = db.transaction([RECORDS, META], 'readwrite');
  const meta = tx.objectStore(META);
  const store = tx.objectStore(RECORDS);
  const done = txDone(tx);
  const current = Number((await reqToPromise(meta.get('revision'))) || 0);
  if (expectedRevision !== null && current !== expectedRevision) {
    tx.abort();
    await done.catch(() => undefined);
    return null;
  }
  const next = current + 1;
  for (const r of records) {
    if (!keepSyncedAt) {
      store.put(r);
      continue;
    }
    // Conserva qué versión de Drive conocía este registro (lo usa la sincronización).
    const get = store.get(r.key);
    get.onsuccess = () => store.put({ ...r, syncedAt: (get.result as StoredRecord | undefined)?.syncedAt });
  }
  meta.put(next, 'revision');
  for (const [k, v] of Object.entries(extraMeta)) meta.put(v, k);
  await done;
  return next;
}

export async function getRevision(): Promise<number> {
  return Number((await getMeta<number>('revision')) || 0);
}

/**
 * Marca registros como ya subidos a Drive, sin cambiar sus datos ni la revisión.
 * Solo si no volvieron a cambiar mientras se subían (mismo updatedAt).
 */
export async function markSynced(entries: Array<{ key: RecordKey; updatedAt: string }>): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDb();
  const tx = db.transaction(RECORDS, 'readwrite');
  const store = tx.objectStore(RECORDS);
  const done = txDone(tx);
  for (const e of entries) {
    const get = store.get(e.key);
    get.onsuccess = () => {
      const r = get.result as StoredRecord | undefined;
      if (r && r.updatedAt === e.updatedAt) store.put({ ...r, dirty: false, syncedAt: e.updatedAt });
    };
  }
  await done;
}

/**
 * Agrega elementos a un registro que es una lista (p. ej. el registro de accesos del mes),
 * sin cambiar la revisión de la app (no choca con los guardados de la pantalla).
 */
export async function appendToRecord(key: RecordKey, items: unknown[]): Promise<void> {
  if (!items.length) return;
  const db = await openDb();
  const tx = db.transaction(RECORDS, 'readwrite');
  const store = tx.objectStore(RECORDS);
  const done = txDone(tx);
  const get = store.get(key);
  get.onsuccess = () => {
    const prev = get.result as StoredRecord | undefined;
    const data = Array.isArray(prev?.data) ? [...prev!.data, ...items] : [...items];
    store.put({ key, data, updatedAt: new Date().toISOString(), dirty: true, syncedAt: prev?.syncedAt });
  };
  await done;
}

/**
 * Agrega o reemplaza (por id) un elemento dentro de un registro que es una lista
 * (p. ej. los gastos del mes), sin cambiar la revisión de la app.
 */
export async function upsertInRecord<T extends { id: string }>(key: RecordKey, item: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(RECORDS, 'readwrite');
  const store = tx.objectStore(RECORDS);
  const done = txDone(tx);
  const get = store.get(key);
  get.onsuccess = () => {
    const prev = get.result as StoredRecord | undefined;
    const list: any[] = Array.isArray(prev?.data) ? prev!.data.filter((x: any) => x?.id !== item.id) : [];
    store.put({ key, data: [...list, item], updatedAt: new Date().toISOString(), dirty: true, syncedAt: prev?.syncedAt });
  };
  await done;
}
