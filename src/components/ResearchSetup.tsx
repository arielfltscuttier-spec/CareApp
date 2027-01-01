import React, { useMemo, useState } from 'react';
import { FlaskConical, Download, X, Check } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { DoctorProfile, ResearchPlan } from '../config/doctor';
import { buildResearchWorkbook } from '../services/researchExport';

const inputCls = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const lbl = 'block text-xs font-bold text-slate-700 mb-1';

/** Pregunta única al empezar: ¿hace estudios científicos? */
export const ResearchIntro: React.FC<{ onAnswer: (yes: boolean) => void }> = ({ onAnswer }) => (
  <div className="fixed inset-0 z-[55] bg-slate-950/60 flex items-center justify-center p-3" role="dialog" aria-label="Estudios científicos">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
      <div className="h-11 w-11 bg-teal-50 text-teal-700 rounded-xl flex items-center justify-center"><FlaskConical size={22} /></div>
      <h2 className="text-lg font-extrabold text-slate-900">¿Le interesaría hacer estudios científicos con sus pacientes?</h2>
      <p className="text-sm text-slate-600">Si responde que sí, Vitafolio le muestra en cada consulta unos datos extra (ficha basal, Charlson, dolor, Glasgow…) y le ayuda a armar su estudio con unas preguntas básicas. Al final saca un Excel <b>sin nombres ni C.I.</b></p>
      <p className="text-sm text-slate-600">Si responde que no, la consulta queda más corta. Lo puede activar cuando quiera en <b>Configuración</b>.</p>
      <div className="flex flex-col sm:flex-row gap-2 pt-1">
        <button type="button" onClick={() => onAnswer(true)} className="flex-1 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl px-4 py-2.5 text-sm">Sí, me interesa</button>
        <button type="button" onClick={() => onAnswer(false)} className="flex-1 border border-slate-300 hover:bg-slate-50 font-bold rounded-xl px-4 py-2.5 text-sm text-slate-700">No por ahora</button>
      </div>
    </div>
  </div>
);

const DESIGNS: [string, string][] = [
  ['descriptivo', 'Descriptivo (serie de casos o corte transversal): cuántos, cómo son, qué tienen'],
  ['cohorte-retro', 'Cohorte retrospectiva: mira hacia atrás en las fichas ya cargadas'],
  ['cohorte-pros', 'Cohorte prospectiva: sigue a los pacientes desde hoy'],
  ['casos-controles', 'Casos y controles: compara pacientes con y sin el desenlace'],
  ['ensayo', 'Ensayo clínico: usted asigna un tratamiento (requiere comité de ética y consentimiento)'],
];
export const VARIABLE_GROUPS: [string, string][] = [
  ['basal', 'Ficha basal: edad, sexo, procedencia, escolaridad, comorbilidades, Charlson, tabaco, alcohol'],
  ['signos', 'Signos vitales y medidas: presión, pulso, peso, IMC, cintura'],
  ['lab', 'Laboratorio con fecha de toma'],
  ['encuentro', 'Datos de cada consulta: días de evolución, dolor (EVA), Glasgow, qSOFA'],
  ['dx', 'Diagnósticos CIE-10 y tratamientos'],
  ['desenlaces', 'Desenlaces de internación: UTI, ARM, complicaciones, días de estadía, alta o fallecimiento'],
];
const ETHICS: [string, string][] = [
  ['anonimo', 'Los datos salen anónimos (Vitafolio usa el código PAC-001, sin nombre ni C.I.)'],
  ['protocolo', 'Escribí el protocolo (pregunta, objetivos, métodos)'],
  ['comite', 'Lo presenté al comité de ética de mi institución'],
  ['consentimiento', 'Pido consentimiento a los pacientes (obligatorio si es prospectivo o ensayo)'],
  ['institucion', 'Tengo la autorización del lugar donde atiendo'],
];

/** Panel de preguntas básicas para armar el estudio. */
export const ResearchPlanModal: React.FC<{
  patients: Patient[]; profile: DoctorProfile; onSave: (plan: ResearchPlan) => void; onClose: () => void; onExport: () => void;
}> = ({ patients, profile, onSave, onClose, onExport }) => {
  const [p, setP] = useState<ResearchPlan>(() => profile.researchPlan || { variables: ['basal', 'signos', 'lab', 'dx'], ethics: ['anonimo'] });
  const set = (patch: Partial<ResearchPlan>) => setP({ ...p, ...patch });
  const toggle = (k: 'variables' | 'ethics', v: string) => {
    const cur = p[k] || [];
    set({ [k]: cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v] });
  };
  const preview = useMemo(() => buildResearchWorkbook(patients, profile, { from: p.from || undefined, to: p.to || undefined, cie10: p.cie10?.trim() || undefined }), [patients, profile, p.from, p.to, p.cie10]);
  const needsCommittee = p.design === 'ensayo' || p.design === 'cohorte-pros';
  const missing = [
    !p.question?.trim() && 'la pregunta',
    !p.design && 'el tipo de estudio',
    needsCommittee && !(p.ethics || []).includes('comite') && 'el comité de ética',
    needsCommittee && !(p.ethics || []).includes('consentimiento') && 'el consentimiento de los pacientes',
  ].filter(Boolean) as string[];
  const save = () => onSave({ ...p, updatedAt: new Date().toISOString() });

  return (
    <div className="fixed inset-0 z-[55] bg-slate-950/60 flex items-start justify-center p-2 md:p-6 overflow-auto" role="dialog" aria-label="Mi estudio">
      <div className="bg-slate-50 rounded-2xl shadow-2xl w-full max-w-3xl my-2">
        <div className="flex items-center justify-between p-4 border-b bg-white rounded-t-2xl sticky top-0 z-10">
          <h3 className="font-bold text-slate-900 flex items-center gap-2"><FlaskConical size={18} className="text-teal-700" /> Mi estudio científico</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="p-4 space-y-4">
          <p className="text-xs text-slate-600">Unas preguntas básicas para que su estudio salga bien desde el principio. Nada es obligatorio y lo puede cambiar cuando quiera.</p>

          <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">1. ¿Qué quiere saber?</div>
            <label className="block"><span className={lbl}>Pregunta de investigación</span>
              <textarea rows={2} className={inputCls} value={p.question || ''} onChange={e => set({ question: e.target.value })} placeholder="ej.: ¿Qué porcentaje de mis diabéticos tipo 2 tiene la HbA1c en meta y qué se asocia a no lograrlo?" /></label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>P · Pacientes (a quiénes)</span><input className={inputCls} value={p.population || ''} onChange={e => set({ population: e.target.value })} placeholder="ej.: adultos con DM2" /></label>
              <label className="block"><span className={lbl}>I · Intervención o exposición</span><input className={inputCls} value={p.exposure || ''} onChange={e => set({ exposure: e.target.value })} placeholder="ej.: uso de insulina" /></label>
              <label className="block"><span className={lbl}>C · Comparación</span><input className={inputCls} value={p.comparison || ''} onChange={e => set({ comparison: e.target.value })} placeholder="ej.: solo pastillas" /></label>
              <label className="block"><span className={lbl}>O · Desenlace que va a medir</span><input className={inputCls} value={p.outcome || ''} onChange={e => set({ outcome: e.target.value })} placeholder="ej.: HbA1c < 7 % al año" /></label>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">2. Tipo de estudio</div>
            {DESIGNS.map(([k, t]) => (
              <label key={k} className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="radio" name="design" className="mt-1 accent-teal-700" checked={p.design === k} onChange={() => set({ design: k })} />
                <span>{t}</span>
              </label>
            ))}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">3. ¿Quiénes entran?</div>
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block"><span className={lbl}>Diagnósticos CIE-10</span><input className={inputCls} value={p.cie10 || ''} onChange={e => set({ cie10: e.target.value })} placeholder="ej.: E11, E14" /></label>
              <label className="block"><span className={lbl}>Desde</span><input type="date" className={inputCls} value={p.from || ''} onChange={e => set({ from: e.target.value })} /></label>
              <label className="block"><span className={lbl}>Hasta</span><input type="date" className={inputCls} value={p.to || ''} onChange={e => set({ to: e.target.value })} /></label>
              <label className="block sm:col-span-3"><span className={lbl}>Criterios de inclusión</span><input className={inputCls} value={p.inclusion || ''} onChange={e => set({ inclusion: e.target.value })} placeholder="ej.: 18 años o más, al menos 2 controles" /></label>
              <label className="block sm:col-span-2"><span className={lbl}>Criterios de exclusión</span><input className={inputCls} value={p.exclusion || ''} onChange={e => set({ exclusion: e.target.value })} placeholder="ej.: embarazadas, diálisis" /></label>
              <label className="block"><span className={lbl}>Pacientes que necesita</span><input inputMode="numeric" className={inputCls} value={p.sample || ''} onChange={e => set({ sample: e.target.value })} placeholder="ej.: 100" /></label>
            </div>
            <div className="bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 text-xs text-teal-900" data-testid="plan-preview">
              Hoy {preview.patients === 1 ? 'entra' : 'entran'} <b>{preview.patients}</b> {preview.patients === 1 ? 'paciente' : 'pacientes'} ({preview.consults} {preview.consults === 1 ? 'consulta' : 'consultas'} y {preview.admissions} {preview.admissions === 1 ? 'internación' : 'internaciones'}){p.sample && Number(p.sample) > 0 ? <> · le faltan <b>{Math.max(0, Number(p.sample) - preview.patients)}</b> para llegar a {p.sample}</> : null}.
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">4. ¿Qué datos va a juntar?</div>
            {VARIABLE_GROUPS.map(([k, t]) => (
              <label key={k} className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1 accent-teal-700" checked={(p.variables || []).includes(k)} onChange={() => toggle('variables', k)} />
                <span>{t}</span>
              </label>
            ))}
            <p className="text-[11px] text-slate-500">Para que el dato sirva, cárguelo siempre igual en todos los pacientes: con número y unidad, y sin dejarlo vacío si lo tiene.</p>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">5. Ética</div>
            {ETHICS.map(([k, t]) => (
              <label key={k} className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1 accent-teal-700" checked={(p.ethics || []).includes(k)} onChange={() => toggle('ethics', k)} />
                <span>{t}</span>
              </label>
            ))}
          </section>

          {missing.length > 0 ? (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg px-3 py-2 text-xs">Le falta: {missing.join(', ')}.</div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg px-3 py-2 text-xs flex items-center gap-1.5"><Check size={14} /> Lo básico está completo.</div>
          )}
        </div>
        <div className="p-4 flex flex-wrap justify-end gap-2 border-t bg-white rounded-b-2xl sticky bottom-0">
          <button type="button" onClick={() => { save(); onExport(); }} className="mr-auto px-3 py-2 rounded-lg border border-teal-300 text-teal-800 text-sm font-bold flex items-center gap-1.5 hover:bg-teal-50"><Download size={15} /> Descargar la base (Excel)</button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold hover:bg-slate-50">Cancelar</button>
          <button type="button" onClick={save} className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Guardar</button>
        </div>
      </div>
    </div>
  );
};
