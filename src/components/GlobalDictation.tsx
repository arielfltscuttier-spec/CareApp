import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { joinDictation, speechSupported, startDictation } from '../services/speech';
import type { DictationHandle } from '../services/speech';

type Field = HTMLTextAreaElement | HTMLInputElement;
const isTextField = (el: Element | null): el is Field =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && ['text', 'search', ''].includes(el.type) && !el.readOnly && !el.disabled);

/** Cambia el valor como si se hubiera tipeado, para que la pantalla (React) lo registre. */
function typeInto(el: Field, text: string) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const before = joinDictation(el.value.slice(0, start), text);
  const after = el.value.slice(end);
  const next = before + (after && !/^\s/.test(after) ? ' ' : '') + after;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, next);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  try { el.setSelectionRange(before.length, before.length); } catch { /* algunos campos no lo permiten */ }
}

/**
 * Micrófono flotante: aparece cuando se escribe en cualquier campo de texto de la app
 * (internación, salud laboral, documentos…) y dicta donde está el cursor.
 */
export const GlobalDictation: React.FC<{ notify: (m: string, t?: 'info' | 'success' | 'error') => void }> = ({ notify }) => {
  const [field, setField] = useState<Field | null>(null);
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState('');
  const target = useRef<Field | null>(null);
  const handle = useRef<DictationHandle | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      const el = e.target as Element;
      if (isTextField(el) && !el.closest('[data-no-dictation]')) {
        window.clearTimeout(hideTimer.current);
        setField(el);
        if (handle.current) target.current = el;
      }
    };
    const onOut = () => { hideTimer.current = window.setTimeout(() => { if (!handle.current) setField(null); }, 250); };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); handle.current?.cancel(); };
  }, []);

  if (!speechSupported() || (!field && !on)) return null;

  const toggle = () => {
    if (handle.current) { handle.current.stop(); return; }
    target.current = field;
    const h = startDictation({
      onFinal: t => { const el = target.current; if (el && el.isConnected) { typeInto(el, t); } },
      onInterim: setHeard,
      onError: m => notify(m, 'error'),
      onEnd: () => { handle.current = null; setOn(false); setHeard(''); if (document.activeElement !== target.current) setField(null); },
    });
    if (h) { handle.current = h; setOn(true); }
  };

  return (
    <div className="fixed z-[61] right-4 bottom-[calc(148px+env(safe-area-inset-bottom))] sm:right-6 sm:bottom-24 flex items-center gap-2 print:hidden" data-no-dictation>
      {on ? (
        <span className="bg-white border border-rose-200 shadow-lg rounded-xl px-3 py-1.5 text-xs text-rose-700 max-w-[60vw] truncate" aria-live="polite">
          {heard ? `${heard}…` : 'Escuchando… hable ahora'}
        </span>
      ) : null}
      <button
        type="button"
        onPointerDown={e => e.preventDefault()}
        onMouseDown={e => e.preventDefault()}
        onClick={toggle}
        className={`h-12 w-12 rounded-full shadow-lg flex items-center justify-center ${on ? 'bg-rose-600 text-white animate-pulse' : 'bg-white text-teal-700 border border-teal-200 hover:bg-teal-50'}`}
        title={on ? 'Detener el dictado' : 'Dictar en este campo'}
        aria-label={on ? 'Detener el dictado' : 'Dictar en este campo'}
      >
        {on ? <Square size={18} /> : <Mic size={20} />}
      </button>
    </div>
  );
};
