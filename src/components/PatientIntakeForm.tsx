import React, { useState } from 'react';
import { Check, ClipboardList, Copy, MessageCircle, PenLine, Send } from 'lucide-react';
import { CONDITIONS, PATIENT_SOURCES, answersLink, emptyAnswers } from '../data/intake';
import type { IntakeAnswers } from '../data/intake';
import { SignaturePad } from './SignaturePad';
import { getLang, tr } from '../i18n';
import { LEGAL_VERSION } from '../data/legal';
import { LegalModal } from './Legal';

const input = 'w-full border border-slate-300 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const label = 'block text-sm font-bold text-slate-700 mb-1';
const chip = (on: boolean) => `px-3.5 py-2 rounded-full text-sm font-semibold border transition ${on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700 hover:border-teal-500'}`;

interface Props {
  doctor: string;
  /** Celular del paciente: al terminar se manda al médico por WhatsApp. Tablet: vuelve a la app. */
  mode: 'phone' | 'tablet';
  doctorWhatsApp?: string; // solo dígitos, con código de país
  seed?: Partial<IntakeAnswers>;
  onSubmit?: (a: IntakeAnswers) => void;
}

/** Ficha previa que completa el paciente (sin entrar a la app ni a Google). */
export const PatientIntakeForm: React.FC<Props> = ({ doctor, mode, doctorWhatsApp, seed, onSubmit }) => {
  const [a, setA] = useState<IntakeAnswers>(() => emptyAnswers(seed));
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState(false);
  const [signing, setSigning] = useState(false);
  const [done, setDone] = useState<{ link: string; text: string } | null>(null);
  const set = <K extends keyof IntakeAnswers>(k: K, v: IntakeAnswers[K]) => setA(x => ({ ...x, [k]: v }));
  const toggle = (k: string) => set('conditions', a.conditions.includes(k) ? a.conditions.filter(x => x !== k) : [...a.conditions, k]);

  const finish = async () => {
    if (!a.name.trim()) return setErr('Escriba su nombre completo.');
    if (!a.ci.trim()) return setErr('Escriba su número de documento.');
    if (!a.accept || !a.consent) return setErr('Marque las dos casillas del final para enviar.');
    setErr('');
    const signed: IntakeAnswers = { ...a, consentAt: new Date().toISOString(), consentVersion: LEGAL_VERSION };
    if (mode === 'tablet') { onSubmit?.(signed); return; }
    const link = await answersLink(signed);
    const first = doctor.trim() ? `${tr('Hola')} ${doctor.trim()}` : tr('Hola');
    const b = a.booking;
    const when = b ? `${new Date(`${b.date}T12:00:00`).toLocaleDateString(getLang() === 'pt' ? 'pt-BR' : 'es-PY', { weekday: 'long', day: 'numeric', month: 'numeric' })}${b.time ? ` ${tr('a las')} ${b.time}` : ` (${tr('por orden de llegada')})`}` : '';
    const text = b
      ? `${first}, ${tr('soy')} ${a.name.trim()}. ${tr('Quisiera un turno el')} ${when}, ${tr('en')} ${b.place}. ${tr('Le mando mi ficha')}:\n${link}`
      : `${first}, ${tr('soy')} ${a.name.trim()}. ${tr('Le mando mi ficha previa para la consulta')}:\n${link}`;
    setDone({ link, text });
  };

  if (done) {
    return (
      <div className="max-w-lg mx-auto text-center space-y-4 py-8" data-testid="previa-lista">
        <div className="w-16 h-16 mx-auto rounded-full bg-green-100 text-green-700 flex items-center justify-center"><Check size={34} /></div>
        <h2 className="text-2xl font-extrabold text-slate-900">¡Listo! Falta un paso</h2>
        <p className="text-slate-600">Toque el botón verde: se abre WhatsApp con el mensaje ya escrito. Solo pulse <b>enviar</b>.</p>
        {a.booking ? <p className="text-sm text-slate-500">El consultorio le confirma el turno por WhatsApp.</p> : null}
        {doctorWhatsApp ? (
          <a href={`https://wa.me/${doctorWhatsApp}?text=${encodeURIComponent(done.text)}`} target="_blank" rel="noreferrer" className="w-full py-4 rounded-full bg-green-600 hover:bg-green-700 text-white text-lg font-extrabold flex items-center justify-center gap-2" data-testid="previa-enviar-wa">
            <MessageCircle size={22} /> Enviar al médico por WhatsApp
          </a>
        ) : (
          <a href={`https://wa.me/?text=${encodeURIComponent(done.text)}`} target="_blank" rel="noreferrer" className="w-full py-4 rounded-full bg-green-600 text-white text-lg font-extrabold flex items-center justify-center gap-2"><MessageCircle size={22} /> Enviar por WhatsApp</a>
        )}
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(done.text); }} className="w-full py-3 rounded-full border font-bold text-slate-700 flex items-center justify-center gap-2"><Copy size={18} /> Copiar el mensaje</button>
        <button type="button" onClick={() => setDone(null)} className="text-sm text-slate-500 underline">Volver a la ficha</button>
        <p className="text-xs text-slate-400">Sus datos van solo dentro de su mensaje al médico. No se guardan en esta página.</p>
      </div>
    );
  }

  const fem = a.gender === 'F';
  return (
    <div className="max-w-2xl mx-auto space-y-5" data-testid="ficha-previa">
      <div className="text-center space-y-1">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center"><ClipboardList size={26} /></div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{a.booking ? 'Sus datos para el turno' : 'Ficha antes de la consulta'}</h1>
        {doctor ? <p className="text-slate-600">Para {doctor}</p> : null}
        <p className="text-sm text-slate-500">Lleva unos 3 minutos. Lo que no sepa, déjelo en blanco.</p>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="font-extrabold text-slate-900">Sus datos</h2>
        <div><label className={label}>Nombre y apellido *</label><input className={input} value={a.name} onChange={e => set('name', e.target.value)} autoComplete="name" /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={label}>N° de documento (C.I.) *</label><input className={input} inputMode="numeric" value={a.ci} onChange={e => set('ci', e.target.value)} /></div>
          <div><label className={label}>Fecha de nacimiento</label><input type="date" className={input} value={a.birth} onChange={e => set('birth', e.target.value)} /></div>
        </div>
        <div>
          <span className={label}>Sexo</span>
          <div className="flex flex-wrap gap-2">{([['F', 'Femenino'], ['M', 'Masculino'], ['O', 'Otro']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.gender === k)} onClick={() => set('gender', k)}>{l}</button>)}</div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={label}>Celular</label><input className={input} inputMode="tel" value={a.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" /></div>
          <div><label className={label}>Correo (opcional)</label><input className={input} type="email" value={a.email} onChange={e => set('email', e.target.value)} autoComplete="email" /></div>
        </div>
        <div><label className={label}>Ciudad / dirección</label><input className={input} value={a.address} onChange={e => set('address', e.target.value)} /></div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="font-extrabold text-slate-900">Su consulta</h2>
        <div><label className={label}>¿Por qué consulta?</label><textarea rows={2} className={input} value={a.motive} onChange={e => set('motive', e.target.value)} /></div>
        <div>
          <span className={label}>¿Tiene alguna de estas enfermedades?</span>
          <div className="flex flex-wrap gap-2">{CONDITIONS.map(([k, l]) => <button key={k} type="button" className={chip(a.conditions.includes(k))} onClick={() => toggle(k)}>{l}</button>)}</div>
          <input className={input + ' mt-2'} placeholder={tr('Otra enfermedad (escriba)')} value={a.otherConditions} onChange={e => set('otherConditions', e.target.value)} />
        </div>
        <div>
          <span className={label}>¿Es alérgico/a a algún remedio o alimento?</span>
          <div className="flex flex-wrap gap-2 mb-2">
            <button type="button" className={chip(!!a.noAllergies)} onClick={() => setA(x => ({ ...x, noAllergies: !x.noAllergies, allergies: x.noAllergies ? x.allergies : '' }))}>No tengo alergias</button>
          </div>
          {!a.noAllergies ? <input className={input} placeholder={tr('¿A qué? (ej.: penicilina, dipirona)')} value={a.allergies} onChange={e => set('allergies', e.target.value)} /> : null}
        </div>
        <div><label className={label}>Remedios que toma todos los días</label><textarea rows={2} className={input} placeholder={tr('Nombre y dosis, si la sabe')} value={a.meds} onChange={e => set('meds', e.target.value)} /></div>
        <div><label className={label}>Cirugías que tuvo</label><input className={input} placeholder={tr('Cuál y en qué año')} value={a.surgeries} onChange={e => set('surgeries', e.target.value)} /></div>
        <div>
          <span className={label}>¿Fuma?</span>
          <div className="flex flex-wrap gap-2">{([['no', 'No'], ['si', 'Sí'], ['ex', 'Dejé de fumar']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.smoker === k)} onClick={() => set('smoker', k)}>{l}</button>)}</div>
        </div>
        {fem ? (
          <div>
            <span className={label}>¿Está embarazada o amamantando?</span>
            <div className="flex flex-wrap gap-2">{([['no', 'No'], ['si', 'Sí']] as const).map(([k, l]) => <button key={k} type="button" className={chip(a.pregnant === k)} onClick={() => set('pregnant', k)}>{l}</button>)}</div>
          </div>
        ) : null}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="font-extrabold text-slate-900">¿Cómo nos conoció?</h2>
        <div className="flex flex-wrap gap-2">{PATIENT_SOURCES.map(s => <button key={s} type="button" className={chip(a.source === s)} onClick={() => set('source', a.source === s ? '' : s)}>{s}</button>)}</div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" className="mt-1 w-5 h-5 shrink-0 accent-teal-700" checked={a.accept} onChange={e => set('accept', e.target.checked)} data-testid="previa-acepto" />
          <span className="text-sm text-slate-700">Declaro que lo que escribí es verdad y acepto que el médico guarde estos datos en mi historia clínica.</span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" className="mt-1 w-5 h-5 shrink-0 accent-teal-700" checked={!!a.consent} onChange={e => set('consent', e.target.checked)} data-testid="previa-consiento" />
          <span className="text-sm text-slate-700">Autorizo que se usen mis datos de salud para mi atención. Sé que son datos sensibles y que darlos es voluntario. Si el paciente es menor, soy su madre, padre o responsable legal.</span>
        </label>
        <button type="button" onClick={() => setNotice(true)} className="ml-8 text-sm font-semibold text-teal-800 underline underline-offset-2">Leer el aviso de privacidad</button>
        {mode === 'tablet' ? (
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSigning(true)} className="px-4 py-2.5 rounded-full border-2 border-teal-700 text-teal-800 font-bold flex items-center gap-2"><PenLine size={18} /> {a.sign ? 'Firmar de nuevo' : 'Firmar en pantalla'}</button>
            {a.sign ? <img src={a.sign} alt="Firma" className="h-12 border-b border-slate-400" /> : null}
          </div>
        ) : null}
      </section>

      {err ? <p className="text-center text-red-600 font-bold">{err}</p> : null}
      <button type="button" onClick={() => void finish()} className="w-full py-4 rounded-full bg-teal-700 hover:bg-teal-800 text-white text-lg font-extrabold flex items-center justify-center gap-2" data-testid="previa-terminar">
        <Send size={20} /> {mode === 'tablet' ? 'Terminar y devolver al médico' : 'Terminar'}
      </button>
      {notice ? <LegalModal id="paciente" onClose={() => setNotice(false)} /> : null}
      {signing ? <SignaturePad who={a.name} onClose={() => setSigning(false)} onDone={img => { set('sign', img); setSigning(false); }} /> : null}
    </div>
  );
};
