// Límite básico de pedidos a la IA del programa por cuenta, para que un error o un abuso no gaste toda la clave.
// Por minuto: en la memoria de cada servidor de Cloudflare (aproximado).
// Por día: en Cloudflare KV ("LICENSES" o "FEEDBACK"). Sin KV queda solo el límite por minuto.
// Variables opcionales: AI_PER_MINUTE (12) y AI_PER_DAY (200).
const recent = new Map(); // correo -> horas de los pedidos del último minuto

/** Devuelve el motivo si la cuenta se pasó del límite ('' = puede seguir). */
export async function aiLimit(env, email, now = Date.now()) {
  const perMinute = Number(env.AI_PER_MINUTE) || 12;
  const perDay = Number(env.AI_PER_DAY) || 200;
  const times = (recent.get(email) || []).filter(t => now - t < 60000);
  if (times.length >= perMinute) return 'Hizo muchos pedidos seguidos a la IA. Espere un minuto y pruebe de nuevo.';
  if (recent.size > 500) recent.clear();
  recent.set(email, [...times, now]);

  const kv = env.LICENSES || env.FEEDBACK;
  if (!kv) return '';
  try {
    // El día es el de Paraguay y São Paulo (UTC-3).
    const key = `ai:${email}:${new Date(now - 3 * 3600000).toISOString().slice(0, 10)}`;
    const used = Number(await kv.get(key)) || 0;
    if (used >= perDay) return 'Llegó al límite de pedidos a la IA por hoy. Mañana se renueva; mientras tanto puede usar su propia IA.';
    await kv.put(key, String(used + 1), { expirationTtl: 2 * 86400 });
  } catch { /* si KV falla, no se le corta la IA al médico */ }
  return '';
}
