/**
 * Voz a texto con la IA de audio que eligió el médico (con su propia clave).
 * Vitafolio no guarda el audio: se manda a esa IA, vuelve el texto y se descarta.
 */
import { ELEVENLABS, callGemini, engineInfo, loadAiPrefs, providerName, askStructured } from './aiEngines';
import type { AiPrefs, KeyId, ProviderId } from './aiEngines';
import { speechTerms } from '../data/speechTerms';
import { isPt } from '../i18n';

type AudioProvider = 'elevenlabs' | 'chatgpt' | 'gemini' | 'servidor';
const KEYED: AudioProvider[] = ['elevenlabs', 'chatgpt', 'gemini'];

/** ¿Esta IA de audio está lista para usar? */
export const audioReady = (id: ProviderId, prefs: AiPrefs) =>
  id === 'navegador' || id === 'servidor' || (KEYED.includes(id as AudioProvider) && !!prefs.keys[id as KeyId]?.trim());

/** IA de audio en orden: la elegida y después las otras que el médico ya tiene con clave. */
export function audioProviders(prefs = loadAiPrefs()): AudioProvider[] {
  const chosen = prefs.tasks.audio;
  const list: AudioProvider[] = [];
  if (chosen && chosen !== 'navegador' && audioReady(chosen, prefs)) list.push(chosen as AudioProvider);
  for (const id of KEYED) if (!list.includes(id) && prefs.keys[id as KeyId]?.trim() && (id === 'elevenlabs' || prefs.selected.includes(id as any))) list.push(id);
  if (!list.includes('servidor') && prefs.selected.includes('servidor')) list.push('servidor');
  return list;
}

export const recorderSupported = () => typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

/** ¿El dictado en los campos usa la IA de audio elegida? (si no, el reconocimiento del navegador) */
export function usesAudioAi(prefs = loadAiPrefs()): boolean {
  const chosen = prefs.tasks.audio;
  return !!chosen && chosen !== 'navegador' && audioReady(chosen, prefs) && recorderSupported();
}

/** Empieza a grabar el micrófono. Pide permiso la primera vez. */
export async function openRecorder(): Promise<{ stop: () => Promise<Blob>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const free = () => stream.getTracks().forEach(t => t.stop());
  try {
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported?.(t));
    const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise<Blob>(res => { rec.onstop = () => { free(); res(new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] })); }; });
    rec.start(1000);
    return {
      stop: () => { if (rec.state !== 'inactive') rec.stop(); return done; },
      cancel: () => { rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); free(); },
    };
  } catch (e) { free(); throw e; }
}

const fileName = (mime: string) => `audio.${/mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : /mpeg|mp3/.test(mime) ? 'mp3' : 'webm'}`;

/** Texto con quién habla ("Hablante 1: …") cuando hay más de una voz. */
function withSpeakers(data: any): string {
  const words: any[] = Array.isArray(data?.words) ? data.words : [];
  const ids = [...new Set(words.filter(w => w.speaker_id && w.type === 'word').map(w => String(w.speaker_id)))];
  if (ids.length < 2) return String(data?.text || '');
  const out: string[] = [];
  let who = '';
  for (const w of words) {
    if (w.type === 'audio_event') continue;
    const id = String(w.speaker_id || who);
    if (w.type === 'word' && id !== who) { who = id; out.push(`Hablante ${ids.indexOf(id) + 1}: `); }
    if (out.length) out[out.length - 1] += String(w.text || '');
  }
  return out.map(x => x.trim()).join('\n');
}

const elevenError = (status: number, data: any) => {
  const d = data?.detail;
  const code = String(d?.status || d?.code || '');
  const msg = String(d?.message || (Array.isArray(d) ? d[0]?.msg : d) || '');
  if (/missing_permission/i.test(code + msg)) return 'La clave de ElevenLabs no tiene permiso para voz a texto (Speech to Text). Créela de nuevo con ese permiso.';
  if (/quota|credit|payment|billing/i.test(code + msg) || status === 402) return 'La cuenta de ElevenLabs no tiene saldo. Revise su plan en elevenlabs.io.';
  if (status === 401) return 'ElevenLabs no aceptó la clave. Revísela en Configuración > Motor de IA.';
  if (status === 429) return 'ElevenLabs está saturado o se alcanzó el límite de su cuenta. Pruebe de nuevo en un minuto.';
  return `ElevenLabs respondió: ${msg.slice(0, 200) || `HTTP ${status}`}`;
};

async function viaElevenLabs(key: string, blob: Blob, conversation: boolean, hints = true): Promise<string> {
  const fd = new FormData();
  fd.append('model_id', 'scribe_v3');
  fd.append('file', blob, fileName(blob.type));
  fd.append('language_code', isPt() ? 'pt' : 'es');
  fd.append('tag_audio_events', 'false');
  if (conversation) fd.append('diarize', 'true');
  if (hints) for (const t of speechTerms(isPt())) fd.append('keyterms', t);
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: fd });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return conversation ? withSpeakers(data) : String(data?.text || '');
  // Si no acepta la lista de palabras, se prueba una vez sin ella.
  if (hints && (res.status === 400 || res.status === 422)) return viaElevenLabs(key, blob, conversation, false);
  throw new Error(elevenError(res.status, data));
}

async function viaOpenAi(key: string, blob: Blob, model = 'gpt-transcribe'): Promise<string> {
  const fd = new FormData();
  fd.append('model', model);
  fd.append('file', blob, fileName(blob.type));
  if (model === 'gpt-transcribe') {
    fd.append('languages[]', isPt() ? 'pt' : 'es');
    for (const t of speechTerms(isPt())) fd.append('keywords[]', t);
  } else fd.append('language', isPt() ? 'pt' : 'es');
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return String(data?.text || '');
  if (model === 'gpt-transcribe' && [400, 403, 404].includes(res.status)) return viaOpenAi(key, blob, 'gpt-4o-transcribe');
  if (res.status === 401) throw new Error('OpenAI no aceptó la clave. Revísela en Configuración > Motor de IA.');
  if (res.status === 429) throw new Error('Se alcanzó el límite o no hay saldo en su cuenta de OpenAI.');
  throw new Error(`OpenAI no pudo pasar el audio a texto: ${data?.error?.message || res.status}`);
}

const TEXT_SCHEMA = { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false };
const TEXT_PROMPT = 'Transcribí el audio adjunto palabra por palabra, en el idioma en que se habla, con signos de puntuación. Es un dictado o una consulta médica: escribí bien los nombres de medicamentos y los términos médicos. No resumas, no agregues ni inventes nada. Si no se entiende o no hay voz, devolvé "text" vacío.';

async function toBase64(b: Blob): Promise<string> {
  const { blobToMedia } = await import('./labReader');
  return (await blobToMedia(b)).data;
}

async function viaGemini(key: string, blob: Blob, model: string): Promise<string> {
  const data = await toBase64(blob);
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: blob.type, data } }] }],
      generationConfig: { audioTranscriptionConfig: { languageCodes: [isPt() ? 'pt-BR' : 'es-419'], customVocabulary: speechTerms(isPt()) } },
    }),
  });
  if (res.ok) {
    const d = await res.json().catch(() => ({}));
    const text = (d?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('').trim();
    if (text) return text;
  }
  // El modelo de voz no está en esa cuenta o no aceptó el pedido: se usa el modelo general, que también escucha.
  const r = await callGemini(key, model, TEXT_PROMPT, TEXT_SCHEMA, [{ mime: blob.type, data }]);
  return String(r?.text || '');
}

async function run(id: AudioProvider, blob: Blob, conversation: boolean, prefs: AiPrefs): Promise<string> {
  const key = prefs.keys[id as KeyId]?.trim() || '';
  if (id === 'elevenlabs') return viaElevenLabs(key, blob, conversation);
  if (id === 'chatgpt') return viaOpenAi(key, blob);
  if (id === 'gemini') return viaGemini(key, blob, prefs.models.gemini?.trim() || engineInfo('gemini')!.defaultModel!);
  // La IA del programa: sin respaldo propio, el orden lo maneja transcribe().
  const { data } = await askStructured('servidor', TEXT_PROMPT, TEXT_SCHEMA, 'voz_a_texto', { ...prefs, selected: [] }, [{ mime: blob.type, data: await toBase64(blob) }]);
  return String(data?.text || '');
}

/** Pasa un audio a texto. Si la IA elegida falla, prueba con las otras que el médico tenga listas. */
export async function transcribe(blob: Blob, opts: { conversation?: boolean } = {}, prefs = loadAiPrefs()): Promise<{ text: string; source: string }> {
  const order = audioProviders(prefs);
  if (!order.length) throw new Error('Para pasar audio a texto elija una IA de audio en Configuración > Motor de IA.');
  const errors: string[] = [];
  for (const id of order) {
    try {
      const text = (await run(id, blob, !!opts.conversation, prefs)).trim();
      return { text, source: providerName(id) };
    } catch (e: any) {
      errors.push(e instanceof TypeError ? `No se pudo conectar con ${providerName(id)} (revise su conexión a internet).` : String(e?.message || e));
    }
  }
  throw new Error(errors[0]);
}

/** Medio segundo de silencio en WAV: alcanza para comprobar clave, permiso y saldo sin mandar nada de un paciente. */
function silence(): Blob {
  const n = 8000, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return new Blob([buf], { type: 'audio/wav' });
}

/** Prueba corta de la clave de ElevenLabs. */
export async function testElevenLabs(key: string): Promise<string> {
  try { await viaElevenLabs(key.trim(), silence(), false, false); }
  catch (e) {
    if (e instanceof TypeError) throw new Error('No se pudo conectar (revise su conexión a internet).');
    throw e;
  }
  return `${ELEVENLABS.name} conectado.`;
}
