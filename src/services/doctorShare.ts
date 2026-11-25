/**
 * Lado del médico del consultorio compartido: cada minuto (y unos segundos después de cada cambio)
 * toma lo que cargó la secretaria y vuelve a escribir el archivo con la agenda, los datos básicos y los cobros.
 */
import type { Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import type { DoctorProfile } from '../config/doctor';
import { getAccessToken, savedEmail } from './googleAuth';
import { applyToDoctor, buildShared, modifiedTime, readShared, writeShared } from './sharedOffice';
import { importLog } from './accessLog';

export interface ShareData { patients: Patient[]; appointments: Appointment[]; settings: DoctorProfile }
export type ShareStatus = { state: 'off' } | { state: 'ok'; at: string } | { state: 'error'; message: string };

let status: ShareStatus = { state: 'off' };
export const shareStatus = () => status;
const setStatus = (s: ShareStatus) => { status = s; window.dispatchEvent(new CustomEvent('careapp:share-status', { detail: s })); };

const strip = (x: any) => JSON.stringify({ ...x, doctorSyncAt: '' });

let running = false;
export async function syncDoctorShare(get: () => ShareData, save: (patch: Partial<ShareData>) => void): Promise<void> {
  const d0 = get();
  const fileId = d0.settings.sharedFileId;
  if (!fileId || !(d0.settings.staff || []).some(s => s.active) || running || !navigator.onLine) return;
  running = true;
  try {
    let token: string;
    try { token = await getAccessToken(false); } catch { return; }
    for (let attempt = 0; attempt < 3; attempt++) {
      const readAt = new Date().toISOString();
      const { data, modified } = await readShared(token, fileId);
      const cur = get();
      const res = applyToDoctor(cur.patients, cur.appointments, data);
      await importLog((data.log || []).filter(e => e.role === 'secretaria'));
      if (res.changed) save({ ...(res.patientsChanged ? { patients: res.patients } : {}), ...(res.appointmentsChanged ? { appointments: res.appointments } : {}) });
      const next = buildShared(res.patients, res.appointments, cur.settings, savedEmail(), data.log || [], readAt);
      if (strip(next) === strip(data)) { setStatus({ state: 'ok', at: new Date().toISOString() }); return; }
      // Si la secretaria guardó mientras tanto, se vuelve a leer para no pisar lo suyo.
      if ((await modifiedTime(token, fileId)) !== modified) continue;
      await writeShared(token, fileId, next);
      setStatus({ state: 'ok', at: new Date().toISOString() });
      return;
    }
  } catch (e) {
    setStatus({ state: 'error', message: (e as Error)?.message || String(e) });
  } finally {
    running = false;
  }
}
