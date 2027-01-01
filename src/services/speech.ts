import { speechLang } from '../i18n';
import { openRecorder, transcribe, usesAudioAi } from './transcribe';
/**
 * Dictado por voz. Si el médico eligió una IA de audio, se graba y al terminar se pasa a texto (más preciso).
 * Si no, se usa el reconocimiento del propio navegador (Chrome, Edge, Safari, Android, iPhone), que no necesita clave. El navegador manda el audio a su servicio (Google en Chrome, Apple en Safari)
 * y devuelve el texto; Vitafolio no guarda audio.
 */

type Rec = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null;
};

const Ctor = (): (new () => Rec) | null => {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

export const speechSupported = () => typeof window !== 'undefined' && (!!Ctor() || usesAudioAi());

/** Signos dichos en voz alta: "coma", "punto y aparte", "nueva línea"… (y en portugués: "vírgula", "ponto parágrafo"…) */
export function spokenPunctuation(t: string): string {
  let s = ` ${t} `;
  const rep: [RegExp, string][] = [
    [/\s+(ponto par[aá]grafo|novo par[aá]grafo)\s+/gi, '.\n'],
    [/\s+(nova linha|pr[oó]xima linha)\s+/gi, '\n'],
    [/\s+ponto e v[ií]rgula\s+/gi, '; '],
    [/\s+ponto final\s+/gi, '. '],
    [/\s+v[ií]rgula\s+/gi, ', '],
    [/\s+dois pontos\s+/gi, ': '],
    [/\s+ponto\s*$/i, '. '],
    [/\s+abre par[eê]nteses\s+/gi, ' ('],
    [/\s+fecha par[eê]nteses\s+/gi, ') '],
    [/\s+(punto y aparte|nuevo p[aá]rrafo|punto aparte)\s+/gi, '.\n'],
    [/\s+(nueva l[ií]nea|siguiente l[ií]nea|otra l[ií]nea)\s+/gi, '\n'],
    [/\s+(punto y seguido|punto seguido)\s+/gi, '. '],
    [/\s+dos puntos\s+/gi, ': '],
    [/\s+punto y coma\s+/gi, '; '],
    [/\s+coma\s+/gi, ', '],
    [/\s+abrir par[eé]ntesis\s+/gi, ' ('],
    [/\s+cerrar par[eé]ntesis\s+/gi, ') '],
    [/\s+punto\s*$/i, '. '],
  ];
  for (const [r, v] of rep) s = s.replace(r, v);
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ');
  // Mayúscula después de punto o salto de línea.
  s = s.replace(/(^\s*|[.!?]\s+|\n)([a-záéíóúñ])/g, (_m, a, b) => a + b.toUpperCase());
  return s.replace(/^ +| +$/g, '');
}

/** Une el texto que ya había en el campo con lo nuevo dictado. */
export function joinDictation(prev: string, add: string): string {
  const a = add.trim() ? add : '';
  if (!a) return prev;
  if (!prev.trim()) return a.charAt(0).toUpperCase() + a.slice(1);
  if (/\n$/.test(prev) || /^\n/.test(a)) return prev + a.replace(/^ +/, '');
  return prev.replace(/ +$/, '') + ' ' + a.replace(/^ +/, '');
}

export interface DictationHandle {
  /** Termina y escribe lo dictado. */
  stop: () => void;
  /** Termina sin escribir nada (se cerró la pantalla). */
  cancel: () => void;
}

/**
 * Cambia cada vez que se pasa a otro paciente o a otra pantalla. El texto de la IA de audio llega unos segundos
 * después de hablar: si mientras tanto cambió, no se escribe, para no ponerlo en la ficha de otro paciente.
 */
let scope = 0;
export const bumpDictationScope = () => { scope++; };

/** La IA de audio ya pone comas y puntos: solo se ordenan los signos dichos en voz alta, sin tocar "en coma" o "punto doloroso". */
export function spokenLayout(t: string): string {
  let s = ` ${t.trim()} `;
  s = s.replace(/[\s,.;]+(punto y aparte|nuevo p[aá]rrafo|punto aparte|ponto par[aá]grafo|novo par[aá]grafo)(?![\p{L}])[\s,.;]*/giu, '.\n');
  s = s.replace(/[\s,;]+(nueva l[ií]nea|siguiente l[ií]nea|otra l[ií]nea|nova linha|pr[oó]xima linha)(?![\p{L}])[\s,.;]*/giu, '\n');
  s = s.replace(/[\s,.;]+(punto y seguido|punto seguido|ponto final)(?![\p{L}])[\s,.;]*/giu, '. ');
  // "coma" / "vírgula" sueltas entre comas: es el signo, no el estado de coma.
  s = s.replace(/,\s*(coma|v[ií]rgula)\s*,\s*/gi, ', ');
  s = s.replace(/(^\s*|[.!?]\s+|\n)(\p{Ll})/gu, (_m, a, b) => a + b.toUpperCase());
  return s.replace(/^ +| +$/g, '');
}

const MAX_DICTATION_MS = 10 * 60_000;

/** Graba y, al terminar, la IA de audio lo pasa a texto. */
function startAiDictation(h: DictationHandlers): DictationHandle {
  const born = scope;
  let state: 'opening' | 'recording' | 'done' = 'opening';
  let wantStop = false;
  let cancelled = false;
  let rec: Awaited<ReturnType<typeof openRecorder>> | null = null;
  let timer = 0;
  const end = () => { if (!cancelled) { h.onInterim?.(''); h.onEnd?.(); } };
  const finish = async () => {
    if (state !== 'recording' || !rec) { wantStop = true; return; }
    state = 'done';
    window.clearTimeout(timer);
    h.onInterim?.('Pasando a texto');
    try {
      const { text } = await transcribe(await rec.stop());
      if (cancelled) return;
      if (born !== scope) h.onError?.('Cambió de pantalla antes de que terminara el dictado: no se escribió, para no mezclar pacientes. Dicte de nuevo.');
      else if (!text) h.onError?.('No se escuchó nada. Revise el micrófono y dicte de nuevo.');
      else h.onFinal(spokenLayout(text));
    } catch (e: any) {
      if (!cancelled) h.onError?.(e?.message || 'No se pudo pasar el audio a texto.');
    } finally { end(); }
  };
  openRecorder().then(r => {
    if (cancelled) { r.cancel(); return; }
    rec = r; state = 'recording';
    h.onInterim?.('Grabando: toque de nuevo para terminar');
    timer = window.setTimeout(() => void finish(), MAX_DICTATION_MS);
    if (wantStop) void finish();
  }).catch(() => {
    if (cancelled) return;
    h.onError?.('No se pudo usar el micrófono. Permita el micrófono para esta página e intente de nuevo.');
    end();
  });
  return {
    stop: () => void finish(),
    cancel: () => { cancelled = true; window.clearTimeout(timer); if (state === 'recording') rec?.cancel(); },
  };
}

interface DictationHandlers {
  onFinal: (text: string) => void;
  onInterim?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
  lang?: string;
}

/**
 * Empieza a escuchar. `onFinal` recibe cada frase terminada (ya con signos), `onInterim` lo que se va oyendo.
 * Sigue escuchando aunque haya silencios, hasta que se llame a stop().
 */
export function startDictation(h: DictationHandlers): DictationHandle | null {
  if (usesAudioAi()) return startAiDictation(h);
  const C = Ctor();
  if (!C) { h.onError?.('Este navegador no permite dictar. Use Chrome o Edge en la PC, o el celular.'); return null; }
  let active = true;
  let rec: Rec | null = null;
  let fails = 0;
  const begin = () => {
    rec = new C();
    rec.lang = h.lang || speechLang();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      fails = 0;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const txt = r[0]?.transcript || '';
        if (r.isFinal) { const t = spokenPunctuation(txt); if (t) h.onFinal(t); }
        else interim += txt;
      }
      h.onInterim?.(interim);
    };
    rec.onerror = (e: any) => {
      const code = e?.error || '';
      if (code === 'no-speech' || code === 'aborted') return;
      active = false;
      const msg = code === 'not-allowed' || code === 'service-not-allowed'
        ? 'El navegador no tiene permiso para usar el micrófono. Tóquelo en el candado de la barra de direcciones y permita el micrófono.'
        : code === 'audio-capture' ? 'No se encontró un micrófono conectado.'
        : code === 'network' ? 'El dictado necesita internet.'
        : code === 'language-not-supported' ? 'El navegador no reconoce el idioma elegido.'
        : `El dictado se detuvo (${code}).`;
      h.onError?.(msg);
    };
    rec.onend = () => {
      h.onInterim?.('');
      // Chrome corta solo tras un silencio: si el médico no lo detuvo, se vuelve a escuchar.
      if (active && fails < 20) { fails++; try { begin(); return; } catch { /* sigue abajo */ } }
      active = false;
      h.onEnd?.();
    };
    try { rec.start(); } catch (e) {
      // Algunos navegadores no aceptan "es-PY": se usa español latinoamericano.
      if (rec.lang.startsWith('es') && rec.lang !== 'es-419') { h.lang = 'es-419'; begin(); } else throw e;
    }
  };
  begin();
  const stop = () => { active = false; try { rec?.stop(); } catch { /* ya detenido */ } };
  return { stop, cancel: stop };
}
