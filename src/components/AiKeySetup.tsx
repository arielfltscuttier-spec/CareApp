import React, { useState } from 'react';
import { ClipboardPaste, ExternalLink, Loader2 } from 'lucide-react';
import { keyInfo, keyLooksLike, providerName, testEngine } from '../services/aiEngines';
import type { EngineId, KeyId } from '../services/aiEngines';
import { testElevenLabs } from '../services/transcribe';

/** Comprueba la clave con la empresa de esa IA, sin mandar datos de pacientes. */
export const checkKey = (id: KeyId, key: string, model?: string) =>
  id === 'elevenlabs' ? testElevenLabs(key) : testEngine(id as EngineId, key, model);

export const openKeyPage = (id: KeyId) => { window.open(keyInfo(id)?.keyUrl, '_blank', 'noopener'); };

/** Cargar una clave en dos toques: abrir la página de la IA y pegar. Se comprueba y se guarda sola. */
export const AiKeySetup: React.FC<{
  id: KeyId;
  model?: string;
  /** La página ya se abrió (al tocar «Configurar por mí»): se destaca pegar. */
  opened?: boolean;
  onReady: (key: string, message: string) => void;
}> = ({ id, model, opened: startOpened, onReady }) => {
  const [value, setValue] = useState('');
  const [opened, setOpened] = useState(!!startOpened);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = providerName(id);

  const check = async (raw: string) => {
    const key = raw.trim();
    if (!key || busy) return;
    const other = keyLooksLike(key);
    if (/\s/.test(key) || key.length < 20) return setError('Eso no parece una clave. Cópiela entera desde la página y vuelva a pegarla.');
    if (other && other !== id) return setError(`Esa clave parece de ${providerName(other)}, no de ${name}.`);
    setBusy(true); setError('');
    try {
      const msg = await checkKey(id, key, model);
      setValue('');
      onReady(key, msg);
    } catch (e: any) {
      setError(e?.message || 'No se pudo conectar.');
    } finally { setBusy(false); }
  };
  const paste = async () => {
    setError('');
    let text = '';
    try { text = await navigator.clipboard.readText(); }
    catch { return setError('El navegador no dejó leer lo copiado. Péguela en el cuadro de abajo.'); }
    if (!text.trim()) return setError('No hay nada copiado. Copie la clave en la página de la IA y vuelva aquí.');
    setValue(text.trim());
    await check(text);
  };
  const main = 'bg-violet-700 hover:bg-violet-800 text-white';
  const soft = 'bg-white border border-violet-300 text-violet-800 hover:bg-violet-50';

  return (
    <div className="space-y-2" data-testid={`clave-${id}`}>
      <div className="grid sm:grid-cols-2 gap-2">
        <button type="button" onClick={() => { openKeyPage(id); setOpened(true); }} className={`h-11 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 ${opened ? soft : main}`}>
          <span>{`1. Crear clave en ${name}`}</span> <ExternalLink size={14} />
        </button>
        <button type="button" onClick={() => void paste()} disabled={busy} className={`h-11 px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 ${opened ? main : soft}`}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <ClipboardPaste size={15} />} <span>{busy ? 'Comprobando…' : '2. Pegar la clave'}</span>
        </button>
      </div>
      <input type="password" autoComplete="off" spellCheck={false} data-no-dictation value={value} disabled={busy} aria-label={`Clave de ${name}`} placeholder="O péguela aquí"
        onChange={e => { setValue(e.target.value); setError(''); }}
        onPaste={e => { const t = e.clipboardData.getData('text'); if (t.trim()) { e.preventDefault(); setValue(t.trim()); void check(t); } }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void check(value); } }}
        onBlur={() => { if (value.trim().length >= 20 && !error) void check(value); }}
        className="w-full border border-slate-300 p-2 rounded-lg outline-none focus:ring-2 focus:ring-violet-500 text-sm font-mono" />
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <p className="text-[11px] text-slate-500">{keyInfo(id)?.keyNote}</p>
    </div>
  );
};
