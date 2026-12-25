import { speechLang } from '../i18n';
/**
 * Dictado por voz con el reconocimiento del propio navegador (Chrome, Edge, Safari, Android, iPhone).
 * No necesita clave. El navegador manda el audio a su servicio (Google en Chrome, Apple en Safari)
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

export const speechSupported = () => typeof window !== 'undefined' && !!Ctor();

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

export interface DictationHandle { stop: () => void }

/**
 * Empieza a escuchar. `onFinal` recibe cada frase terminada (ya con signos), `onInterim` lo que se va oyendo.
 * Sigue escuchando aunque haya silencios, hasta que se llame a stop().
 */
export function startDictation(h: {
  onFinal: (text: string) => void;
  onInterim?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
  lang?: string;
}): DictationHandle | null {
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
  return {
    stop: () => { active = false; try { rec?.stop(); } catch { /* ya detenido */ } },
  };
}
