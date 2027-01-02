import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BedDouble, Check, ChevronDown, Copy, HeartPulse, MessageSquareText, Pill, Plus, Save, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { specialtyInfo } from '../config/specialties';
import type { SpecialtyId } from '../config/specialties';
import { guideText } from '../data/consultGuides';
import type { PhraseField, SavedPhrase } from '../data/consultGuides';
import { allergyWarnings, allergyState } from '../utils/allergies';
import { isStandingAntecedent } from '../utils/episodes';
import { lastEvolution, takingNow } from '../utils/problems';
import type { CopyItem } from '../utils/quickConsult';
import { ModalShell } from './HospitalShared';

// Piezas de la consulta rápida: barra fija con el índice, pasos plegables, contexto, copiar de la anterior y frases.

export type StepId = 'contexto' | 'ficha' | 'motivo' | 'examen' | 'diagnostico' | 'tratamiento' | 'cierre';
export interface StepInfo { id: StepId; label: string; done?: boolean; alert?: number }

/** Lleva la pantalla al comienzo de un paso, debajo de la barra fija. */
export const goToStep = (id: StepId) => requestAnimationFrame(() => document.getElementById(`paso-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));

/** Paciente, estado y «Guardar» siempre a la vista. En celular y tablet, debajo va el índice que se desliza. */
export const ConsultBar: React.FC<{
  patient: Patient; date: string; editing: boolean; state: 'nueva' | 'sin guardar' | 'guardada';
  steps: StepInfo[]; current: StepId; onStep: (id: StepId) => void; onBack: () => void; onSave: () => void;
}> = ({ patient, date, editing, state, steps, current, onStep, onBack, onSave }) => {
  const nav = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = nav.current, el = row?.querySelector<HTMLElement>(`[data-paso="${current}"]`);
    if (row && el) row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [current]);
  const allergic = allergyState(patient.allergies) === 'si';
  return (
    <div className="sticky top-[57px] sm:top-[53px] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm" data-testid="barra-consulta">
      <div className="flex items-center gap-2 py-2">
        <button type="button" onClick={onBack} aria-label="Volver al paciente" title="Volver al paciente" className="h-11 w-11 shrink-0 rounded-full hover:bg-slate-100 text-slate-700 grid place-items-center"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-slate-900 truncate leading-tight" data-notr>{patient.fullName}</div>
          <div className="text-xs text-slate-500 truncate">
            {allergic ? <b className="text-red-700" data-testid="barra-alergia">{`Alergia: ${patient.allergies}`}</b> : <>{editing ? 'Editando consulta del' : 'Consulta del'} {date}</>}
          </div>
        </div>
        <span className={`hidden sm:inline text-xs font-semibold ${state === 'sin guardar' ? 'text-amber-800' : 'text-slate-500'}`} role="status">{state === 'sin guardar' ? 'Sin guardar' : state === 'guardada' ? 'Guardada' : ''}</span>
        <button type="button" onClick={onSave} data-testid="guardar-fijo" className="h-11 px-5 shrink-0 rounded-full bg-teal-600 hover:bg-teal-800 text-white text-sm font-bold flex items-center gap-1.5">
          {state === 'guardada' ? <Check size={17} /> : <Save size={17} />} Guardar
        </button>
      </div>
      <div className="relative lg:hidden">
        <div ref={nav} className="relative flex gap-1.5 overflow-x-auto no-scrollbar pt-px pb-2 px-px pr-8" role="navigation" aria-label="Pasos de la consulta">
          {steps.map(s => <StepLink key={s.id} s={s} on={current === s.id} onClick={() => onStep(s.id)} chip />)}
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent" />
      </div>
    </div>
  );
};

const StepLink: React.FC<{ s: StepInfo; on: boolean; onClick: () => void; chip?: boolean }> = ({ s, on, onClick, chip }) => (
  <button type="button" data-paso={s.id} aria-current={on ? 'step' : undefined} onClick={onClick}
    className={chip
      ? `shrink-0 min-h-10 px-3.5 rounded-full text-[13px] font-semibold ring-1 flex items-center gap-1.5 ${on ? 'bg-night-900 text-white ring-night-900' : 'bg-white text-slate-700 ring-slate-300'}`
      : `w-full min-h-10 px-3 rounded-xl text-sm text-left font-semibold flex items-center gap-2 ${on ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-100'}`}>
    <span className={chip ? '' : 'flex-1'}>{s.label}</span>
    {s.alert ? <span className="min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold grid place-items-center" aria-label={s.alert === 1 ? '1 aviso' : `${s.alert} avisos`}>{s.alert}</span>
      : s.done ? <Check size={15} className={on && chip ? 'text-white' : 'text-emerald-700'} aria-label="Con datos" /> : null}
  </button>
);

/** Índice al costado (computadora). */
export const StepIndex: React.FC<{ steps: StepInfo[]; current: StepId; onStep: (id: StepId) => void }> = ({ steps, current, onStep }) => (
  <nav className="hidden lg:block sticky top-[140px] self-start space-y-0.5" aria-label="Pasos de la consulta" data-testid="indice-consulta">
    {steps.map(s => <StepLink key={s.id} s={s} on={current === s.id} onClick={() => onStep(s.id)} />)}
  </nav>
);

/** Un paso de la consulta. Plegado, lo de adentro sigue cargado (no se pierde nada) y se ve una línea con lo escrito. */
export const Step: React.FC<{ id: StepId; title: string; open: boolean; onToggle: () => void; summary?: string; alert?: number; children: React.ReactNode }> = ({ id, title, open, onToggle, summary, alert, children }) => (
  <section id={`paso-${id}`} data-step={id} className="scroll-mt-[170px] lg:scroll-mt-[130px]">
    <h2>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full min-h-11 flex items-center gap-2 text-left">
        <span className="text-base font-extrabold text-night-900 shrink-0">{title}</span>
        {!open && summary ? <span className="text-sm font-normal text-slate-500 truncate tracking-normal" data-notr>{summary}</span> : null}
        {!open && alert ? <span className="shrink-0 text-xs font-bold text-red-700 flex items-center gap-1"><TriangleAlert size={14} />{alert === 1 ? '1 aviso' : `${alert} avisos`}</span> : null}
        <ChevronDown size={18} className={`ml-auto shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
    </h2>
    <div className={open ? 'space-y-4' : 'hidden'}>{children}</div>
  </section>
);

/** Bloque secundario, plegado de entrada si está vacío. */
export const Fold: React.FC<{ title: string; note?: string; startOpen?: boolean; testid?: string; children: React.ReactNode }> = ({ title, note, startOpen, testid, children }) => {
  const [open, setOpen] = useState(!!startOpen);
  const [seen, setSeen] = useState(!!startOpen);
  return (
    <div data-testid={testid}>
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setSeen(true); }}
        className={`w-full min-h-12 px-4 bg-white ring-1 ring-slate-200 hover:bg-slate-50 rounded-xl flex items-center gap-2 text-left text-sm ${open ? 'mb-2' : ''}`}>
        <b className="text-slate-900 shrink-0">{title}</b>{note ? <span className="text-slate-500 truncate">{note}</span> : null}
        <ChevronDown size={17} className={`ml-auto shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {seen ? <div className={open ? 'space-y-4' : 'hidden'}>{children}</div> : null}
    </div>
  );
};

/** Lo que hay que saber antes de preguntar: problemas activos, lo que toma y si está internado. */
export const ConsultContext: React.FC<{ patient: Patient; onCopy?: () => void; copyDate?: string; onHistory: () => void; onOpenAdmission?: (id: number | string) => void }> = ({ patient, onCopy, copyDate, onHistory, onOpenAdmission }) => {
  const problems = (patient.structuredAntecedents || []).filter(a => a.name?.trim() && isStandingAntecedent(a));
  const { meds, ended } = useMemo(() => takingNow(patient), [patient]);
  const adm = (patient.admissions || []).find(a => a.status === 'active');
  const evo = adm && lastEvolution(adm);
  const head = 'flex items-center gap-1.5 text-xs font-bold text-slate-500';
  const btn = 'min-h-11 px-4 rounded-full text-sm font-bold ring-1 flex items-center gap-1.5';
  return (
    <div className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-3" data-testid="contexto-consulta">
      {adm && (
        <div className="rounded-lg bg-amber-50 text-amber-950 px-3 py-2 text-sm flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="contexto-internado">
          <BedDouble size={17} className="shrink-0" />
          <span className="flex-1 min-w-[12rem]"><b>{`Internado desde el ${adm.date}`}</b>{(adm.diagnoses || []).length || adm.reason ? <span data-notr>: {(adm.diagnoses || []).join('; ') || adm.reason}</span> : null}{evo ? <span>{` · Última evolución ${evo.date}`}</span> : null}</span>
          {onOpenAdmission && <button type="button" onClick={() => onOpenAdmission(adm.id)} className="min-h-10 px-3 font-bold underline">Abrir internación</button>}
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <div data-testid="contexto-problemas">
          <div className={head}><HeartPulse size={15} className="text-teal-600" /> Problemas activos</div>
          {problems.length ? <ul className="mt-1 space-y-0.5">{problems.map((a, i) => <li key={i} className="text-slate-900">{[a.code, a.name].filter(Boolean).join(' ')}</li>)}</ul> : <p className="mt-1 text-slate-500">Nada registrado</p>}
        </div>
        <div data-testid="contexto-medicacion">
          <div className={head}><Pill size={15} className="text-teal-600" /> Medicación vigente</div>
          {meds.length ? <ul className="mt-1 space-y-0.5" data-notr>{meds.map((m, i) => { const w = allergyWarnings(patient.allergies, [m])[0]; return <li key={i} title={w?.text} className={!w ? 'text-slate-900' : w.level === 'fuerte' ? 'font-bold text-red-700' : 'font-semibold text-amber-800'}>{w ? <TriangleAlert size={14} className="inline mr-1 -mt-0.5" aria-label={w.level === 'fuerte' ? 'Es alérgico' : 'Revisar por alergia'} /> : null}{[m.drug, m.conc].filter(Boolean).join(' ')}<span className="text-slate-500">{[m.dose, m.freq].filter(Boolean).length ? ` ${[m.dose, m.freq].filter(Boolean).join(' ')}` : ''}</span></li>; })}</ul> : <p className="mt-1 text-slate-500">Nada registrado</p>}
          {ended.length > 0 && <p className="mt-1 text-xs font-semibold text-amber-800">{`Ya terminó, preguntar si sigue: ${ended.map(e => e.med.drug).join(', ')}`}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {onCopy && <button type="button" onClick={onCopy} data-testid="copiar-anterior" className={`${btn} ring-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100`}><Copy size={16} /> {`Copiar de la atención anterior${copyDate ? ` (${copyDate})` : ''}`}</button>}
        <button type="button" onClick={onHistory} className={`${btn} ring-slate-300 text-slate-700 hover:bg-slate-50`}>Consultas anteriores</button>
      </div>
    </div>
  );
};

const KIND_TITLE: Record<CopyItem['kind'], string> = { dx: 'Diagnósticos', med: 'Medicamentos', height: 'Medidas', goals: 'Indicaciones' };

/** Muestra qué se copiaría y espera la confirmación. */
export const CopyPreviousModal: React.FC<{ items: CopyItem[]; onClose: () => void; onConfirm: (picked: CopyItem[]) => void }> = ({ items, onClose, onConfirm }) => {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map(x => [x.id, x.on])));
  const picked = items.filter(x => on[x.id]);
  return (
    <ModalShell title="Copiar de la atención anterior" onClose={onClose} footer={<>
      <button type="button" onClick={onClose} className="min-h-11 px-4 rounded-lg border border-slate-300 bg-white text-sm font-bold">Cancelar</button>
      <button type="button" disabled={!picked.length} onClick={() => onConfirm(picked)} data-testid="copiar-confirmar" className="min-h-11 px-4 rounded-lg bg-teal-600 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-bold">{`Copiar ${picked.length} a esta consulta`}</button>
    </>}>
      <p className="text-sm text-slate-600">Viene marcado lo crónico y lo que sigue vigente. El relato, los signos y el examen no se copian: son de aquel día.</p>
      {(['dx', 'med', 'height', 'goals'] as const).map(k => {
        const list = items.filter(x => x.kind === k);
        return list.length ? (
          <fieldset key={k} className="bg-white rounded-xl ring-1 ring-slate-200 divide-y divide-slate-100">
            <legend className="sr-only">{KIND_TITLE[k]}</legend>
            <div className="px-3 py-2 text-xs font-bold text-slate-500" aria-hidden>{KIND_TITLE[k]}</div>
            {list.map(x => (
              <label key={x.id} className="flex items-start gap-3 px-3 py-2.5 min-h-11 cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-5 w-5 accent-teal-700" checked={!!on[x.id]} onChange={e => setOn({ ...on, [x.id]: e.target.checked })} />
                <span className="text-sm text-slate-900"><span className="whitespace-pre-line" data-notr={x.kind === 'med' || x.kind === 'goals' ? '' : undefined}>{x.text}</span>{x.note ? <span className={`block text-xs font-semibold ${x.danger ? 'text-red-700' : 'text-amber-800'}`}>{x.note}</span> : null}</span>
              </label>
            ))}
          </fieldset>
        ) : null;
      })}
    </ModalShell>
  );
};

/** Guía por especialidad y frases propias. Nada se agrega sin pasar por el cuadro para revisarlo. */
export const PhrasePicker: React.FC<{ field: PhraseField; specialty?: SpecialtyId; current: string; clean: (t: string) => string; onAdd: (text: string) => void }> = ({ field, specialty, current, clean, onAdd }) => {
  const mine = useDoctor().phrases || [];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<{ text: string; save?: boolean; id?: string } | null>(null);
  const list = mine.filter(p => p.field === field).sort((a, b) => Number(b.specialty === specialty) - Number(a.specialty === specialty));
  const store = (next: SavedPhrase[]) => window.dispatchEvent(new CustomEvent('careapp:phrases', { detail: next }));
  const close = () => { setOpen(false); setDraft(null); };
  const chip = 'min-h-10 max-w-full px-3 rounded-full text-xs font-semibold ring-1 ring-slate-300 bg-white hover:ring-teal-400 text-slate-700 flex items-center gap-1';
  const spec = specialty && specialtyInfo(specialty)?.label;
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))} data-testid={`frases-${field}`} className="min-h-9 px-3 rounded-full text-xs font-bold text-teal-800 ring-1 ring-teal-200 bg-white hover:bg-teal-50 flex items-center gap-1"><MessageSquareText size={14} /> Frases</button>
      {open && (
        <div className="order-last basis-full rounded-xl bg-slate-50 ring-1 ring-slate-200 p-3 space-y-2">
          {!draft ? <>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chip} onClick={() => setDraft({ text: guideText(field, specialty) })} data-testid="frase-guia"><Plus size={13} /> Guía para completar{spec ? <span className="font-normal">({spec})</span> : null}</button>
              {list.map(p => <button key={p.id} type="button" className={chip} onClick={() => setDraft({ text: p.text, id: p.id })}><Plus size={13} className="shrink-0" /><span className="truncate max-w-[16rem]" data-notr>{p.text}</span></button>)}
              <button type="button" className={`${chip} border-dashed`} onClick={() => setDraft({ text: clean(current), save: true })} data-testid="frase-nueva"><Save size={13} /> Guardar una frase mía</button>
            </div>
            {!list.length && <p className="text-xs text-slate-500">Guarde aquí lo que escribe seguido, por ejemplo su examen físico habitual, y úselo con un toque.</p>}
          </> : <>
            <textarea autoFocus rows={Math.min(10, Math.max(3, draft.text.split('\n').length))} value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} aria-label="Revise el texto" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500" data-testid="frase-texto" />
            <p className="text-xs text-slate-600">{draft.save ? 'Deje solo lo que sirve para cualquier paciente, sin nombres ni datos de este.' : 'Revise antes de agregar: deje solo lo que preguntó o examinó hoy. Los títulos que queden vacíos no se guardan.'}</p>
            <div className="flex flex-wrap gap-2">
              {draft.save
                ? <button type="button" disabled={!draft.text.trim()} onClick={() => { store([...mine, { id: `fr${Date.now().toString(36)}`, field, text: draft.text.trim(), ...(specialty ? { specialty } : {}) }]); setDraft(null); }} className="min-h-10 px-4 rounded-lg bg-teal-600 disabled:opacity-50 text-white text-xs font-bold" data-testid="frase-guardar">Guardar frase</button>
                : <button type="button" disabled={!draft.text.trim()} onClick={() => { onAdd(draft.text); close(); }} className="min-h-10 px-4 rounded-lg bg-teal-600 disabled:opacity-50 text-white text-xs font-bold" data-testid="frase-agregar">Agregar a la consulta</button>}
              <button type="button" onClick={() => setDraft(null)} className="min-h-10 px-3 text-xs font-bold text-slate-600">Cancelar</button>
              {draft.id && <button type="button" onClick={() => { store(mine.filter(p => p.id !== draft.id)); setDraft(null); }} className="min-h-10 px-3 ml-auto text-xs font-bold text-red-700 flex items-center gap-1"><Trash2 size={13} /> Borrar esta frase</button>}
            </div>
          </>}
        </div>
      )}
    </>
  );
};

/** Qué sale del equipo y hacia quién, antes de tocar el botón de la IA. */
export const AiDataNotice: React.FC<{ providers: string[]; sends: string }> = ({ providers, sends }) => (providers.length ? (
  <div className="text-xs text-slate-700 bg-white ring-1 ring-violet-200 rounded-lg px-3 py-2 flex gap-2" data-testid="aviso-ia">
    <ShieldCheck size={16} className="text-violet-700 shrink-0" />
    <div>
      <p><b>{`Se envía a ${providers[0]}:`}</b> <span>{sends}</span>{providers.length > 1 ? <span>{` Si no responde, se prueba con ${providers.slice(1).join(', ')}.`}</span> : null}</p>
      <p><b>No se envía:</b> <span>nombre, C.I. ni teléfono de la ficha.</span> <span>Solo se envía cuando usted toca el botón.</span></p>
    </div>
  </div>
) : null);
