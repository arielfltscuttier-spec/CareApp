// Estado de la licencia del médico que entró con Google. POST { patients } actualiza el número de pacientes.
import { json, emailFromRequest, readRecord, writeRecord, statusOf } from '../../../license-core.mjs';

async function handle(request, env, patients) {
  if (!env.LICENSES) return json(200, { mode: 'open', active: true, canAddPatients: true });
  const email = await emailFromRequest(request);
  if (!email) return json(401, { error: 'Vuelva a entrar con Google.' });
  const rec = await readRecord(env, email);
  const n = Number(patients);
  if (Number.isFinite(n) && n > (rec.patients || 0)) { rec.patients = Math.floor(n); rec.seen = new Date().toISOString(); await writeRecord(env, rec); }
  return json(200, statusOf(env, rec));
}

export const onRequestGet = ({ request, env }) => handle(request, env);
export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  return handle(request, env, body?.patients);
}
