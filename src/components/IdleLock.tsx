import React, { useEffect, useRef, useState } from 'react';
import { enteredHere, idleTooLong, isUnlocked, lockEnabled, lockNow, touchActivity } from '../services/appLock';
import { UnlockScreen } from './EntryScreens';

/**
 * Bloquea la pantalla cuando nadie usa la app por un rato (solo si la entrada con huella está activada).
 * La app sigue abierta por debajo, oculta: no se pierde lo que se estaba escribiendo ni se corta una grabación.
 */
export const IdleLock: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locked, setLocked] = useState(false);
  const isLocked = useRef(false);

  useEffect(() => {
    let last = 0;
    const lock = () => {
      if (isLocked.current || !lockEnabled() || !enteredHere() || !idleTooLong()) return;
      isLocked.current = true;
      (document.activeElement as HTMLElement | null)?.blur?.();
      lockNow();
      setLocked(true);
    };
    const used = () => {
      if (isLocked.current) return;
      // El toque que "despierta" al equipo después de mucho rato bloquea; no cuenta como uso.
      if (lockEnabled() && enteredHere() && idleTooLong()) { lock(); return; }
      if (Date.now() - last < 5000) return;
      last = Date.now();
      touchActivity();
    };
    if (isUnlocked()) touchActivity();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, used, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', lock);
    window.addEventListener('focus', lock);
    const t = setInterval(lock, 10_000);
    return () => {
      events.forEach(e => window.removeEventListener(e, used, { capture: true }));
      document.removeEventListener('visibilitychange', lock);
      window.removeEventListener('focus', lock);
      clearInterval(t);
    };
  }, []);

  // Con la pantalla bloqueada, los atajos de la app (Esc, pegar un archivo) no hacen nada.
  useEffect(() => {
    if (!locked) return;
    const stop = (e: Event) => { if (e.type === 'paste' || (e as KeyboardEvent).key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); } };
    window.addEventListener('keydown', stop, true);
    window.addEventListener('paste', stop, true);
    return () => { window.removeEventListener('keydown', stop, true); window.removeEventListener('paste', stop, true); };
  }, [locked]);

  return (
    <>
      {children}
      {locked && (
        <div className="idle-lock fixed inset-0 z-[200] overflow-auto bg-[#f5f7fb]" data-testid="bloqueo">
          <UnlockScreen onDone={() => { isLocked.current = false; setLocked(false); }} />
        </div>
      )}
    </>
  );
};
