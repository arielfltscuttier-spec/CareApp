import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { joinDictation, speechSupported, startDictation } from '../services/speech';
import type { DictationHandle } from '../services/speech';

/** Se detiene el dictado que esté activo en otro campo antes de empezar uno nuevo. */
let current: { stop: () => void } | null = null;

/**
 * Botón de micrófono para dictar en un campo de texto.
 * Lo dictado se agrega al final de lo que ya estaba escrito.
 */
export const DictateButton: React.FC<{
  value: string;
  onChange: (v: string) => void;
  label: string;          // para lectores de pantalla y la ayuda
  className?: string;
  onError?: (m: string) => void;
}> = ({ value, onChange, label, className = '', onError }) => {
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState('');
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const handle = useRef<DictationHandle | null>(null);
  const me = useRef({ stop: () => { handle.current?.stop(); } });

  useEffect(() => () => { handle.current?.cancel(); if (current === me.current) current = null; }, []);

  if (!speechSupported()) return null;

  const toggle = () => {
    if (on) { handle.current?.stop(); return; }
    if (current && current !== me.current) current.stop();
    current = me.current;
    const h = startDictation({
      onFinal: t => {
        const { value: v, onChange: set } = latest.current;
        const next = joinDictation(v, t);
        latest.current.value = next;
        set(next);
      },
      onInterim: setHeard,
      onError: m => (onError ? onError(m) : console.warn(m)),
      onEnd: () => { setOn(false); setHeard(''); if (current === me.current) current = null; },
    });
    if (h) { handle.current = h; setOn(true); }
  };

  return (
    <span className={'inline-flex items-center gap-1.5 min-w-0 ' + className}>
      {on && heard ? <span className="text-[11px] text-rose-700 italic truncate max-w-[240px]" aria-live="polite">{heard}…</span> : null}
      <button
        type="button"
        onClick={toggle}
        className={`shrink-0 rounded-full p-1.5 transition ${on ? 'bg-rose-600 text-white animate-pulse' : 'text-slate-500 hover:text-teal-700 hover:bg-teal-50'}`}
        title={on ? 'Detener el dictado' : `Dictar ${label.toLowerCase()} (hable y se escribe solo)`}
        aria-label={on ? `Detener dictado de ${label}` : `Dictar ${label}`}
        aria-pressed={on}
      >
        {on ? <Square size={14} /> : <Mic size={15} />}
      </button>
    </span>
  );
};
