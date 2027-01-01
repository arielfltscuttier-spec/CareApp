import React, { useState } from 'react';
import { AlertTriangle, BedDouble, ChevronDown, HardHat, HelpCircle } from 'lucide-react';
import type { Patient, StructuredAntecedent } from '../types/clinical';
import { RESOLVED_TEXT, antStatus, isUnsure } from '../data/problemStatus';
import type { ProblemStatus } from '../data/problemStatus';
import { conflictsOf, lastEvolution, medicationList, sourceText, suggestedStatus, timeline, withStatus, parseDxText } from '../utils/problems';
import type { MedEntry } from '../utils/problems';
import { adherenceText } from '../utils/episodes';
import { ddi, todayStr } from '../utils/format';

type Save = (list: StructuredAntecedent[]) => void;
const label = (a: StructuredAntecedent) => `${a.code ? `${a.code} - ` : ''}${a.name}`;
const CHOICES: [ProblemStatus, string][] = [['activo', 'Crónico / activo'], ['antecedente', 'Antecedente'], ['agudo', 'Episodio agudo'], ['resuelto', 'Ya resuelto'], ['laboral', 'Dato laboral']];

/** Elegir el estado de un problema. «Quitar» lo saca de la lista (la hoja de origen no se toca). */
const Decide: React.FC<{ a: StructuredAntecedent; onPick: (s: ProblemStatus) => void; onDrop: () => void; suggest?: ProblemStatus }> = ({ a, onPick, onDrop, suggest }) => (
  <div className="flex flex-wrap gap-1.5 mt-1.5">
    {CHOICES.map(([s, l]) => (
      <button key={s} type="button" onClick={() => onPick(s)} title={suggest === s ? 'Sugerido por el código CIE-10' : undefined} aria-label={`${l}: ${a.name}`}
        className={`min-h-9 px-3 rounded-full text-xs font-bold ring-1 ${suggest === s ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}>{l}</button>
    ))}
    <button type="button" onClick={onDrop} aria-label={`Quitar: ${a.name}`} className="min-h-9 px-3 rounded-full text-xs font-bold text-red-700 ring-1 ring-red-200 bg-white hover:bg-red-50">Quitar</button>
  </div>
);

/** Diagnósticos que esperan la decisión del médico. `only`: solo los de esa internación. */
export const PendingList: React.FC<{ list: StructuredAntecedent[]; onChange: Save; only?: string; patient?: Patient }> = ({ list, onChange, only, patient }) => {
  const rows = list.map((a, i) => ({ a, i })).filter(({ a }) => antStatus(a) === 'pendiente' && (!only || (a.sources || []).some(s => s.id === only)));
  if (!rows.length) return null;
  return (
    <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 p-3 text-sm text-amber-950" data-testid="por-confirmar">
      <div className="font-bold flex items-center gap-1.5"><HelpCircle size={16} /> {`Por confirmar (${rows.length})`}</div>
      <p className="text-xs">No figuran como problemas activos hasta que usted lo decida.</p>
      <ul className="divide-y divide-amber-200/70">
        {rows.map(({ a, i }) => {
          const sug = suggestedStatus(a);
          return (
            <li key={i} className="py-2">
              <b>{label(a)}</b> {sourceText(a) && <span className="text-xs">· {sourceText(a)}</span>}
              {patient && conflictsOf(patient, a).map(c => <div key={c} className="text-xs font-semibold">{c}</div>)}
              <Decide a={a} suggest={sug === 'pendiente' ? undefined : sug}
                onPick={s => onChange(list.map((x, k) => (k === i ? withStatus(x, s) : x)))} onDrop={() => onChange(list.filter((_, k) => k !== i))} />
            </li>
          );
        })}
      </ul>
    </div>
  );
};
export const PendingProblems: React.FC<{ patient: Patient; onChange: Save; only?: string }> = ({ patient, onChange, only }) => (
  <PendingList list={patient.structuredAntecedents || []} patient={patient} onChange={onChange} only={only} />
);

const MED_TITLE: [MedEntry['kind'], string][] = [
  ['habitual', 'Medicación habitual'], ['vigente', 'Receta vigente'], ['temporal', 'Tratamiento temporal'], ['internacion', 'Recibe en la internación'], ['anterior', 'Recetas anteriores (preguntar si sigue)'],
];
const KIND: Record<string, string> = { consulta: 'Consulta', internacion: 'Internación', urgencia: 'Urgencia', preoperatorio: 'Preoperatorio', laboral: 'Evaluación laboral' };

/** Antecedentes de la ficha: qué está activo, qué falta confirmar, de dónde salió cada dato y la historia por fecha. */
export const ProblemsPanel: React.FC<{ patient: Patient; onChange: Save; onOpenAdmission?: (id: string) => void }> = ({ patient, onChange, onOpenAdmission }) => {
  const [edit, setEdit] = useState<number | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const list = patient.structuredAntecedents || [];
  const at = (s: ProblemStatus) => list.map((a, i) => ({ a, i })).filter(x => antStatus(x.a) === s);
  const row = ({ a, i }: { a: StructuredAntecedent; i: number }) => {
    const warn = conflictsOf(patient, a);
    return (
      <li key={i} className="py-1.5">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <b className="font-semibold">{label(a)}</b>{a.time ? ` (${a.time})` : a.dxDate ? ` (desde ${a.dxDate})` : ''}
            {a.treatment && a.medication ? <> — <span className="text-teal-800">en tratamiento con {a.medication}</span></> : ''}{adherenceText(a.adherence)}
            {a.resolvedDate && a.status === 'resuelto' ? ` · resuelto el ${a.resolvedDate}` : ''}
            {sourceText(a) && <div className="text-xs text-slate-500">{sourceText(a)}</div>}
            {warn.map(c => <div key={c} className="text-xs font-semibold text-amber-800 flex items-center gap-1"><AlertTriangle size={13} className="shrink-0" /> {c}</div>)}
          </div>
          <button type="button" onClick={() => setEdit(edit === i ? null : i)} aria-expanded={edit === i} aria-label={`Cambiar estado: ${a.name}`} className="shrink-0 min-h-9 px-3 rounded-full text-xs font-semibold text-teal-700 hover:bg-teal-50">Cambiar</button>
        </div>
        {edit === i && <Decide a={a} suggest={antStatus(a)} onPick={s => { onChange(list.map((x, k) => (k === i ? withStatus(x, s) : x))); setEdit(null); }} onDrop={() => { onChange(list.filter((_, k) => k !== i)); setEdit(null); }} />}
      </li>
    );
  };
  const block = (s: ProblemStatus, title: string) => { const l = at(s); return l.length ? <div><h4 className="text-xs font-bold text-slate-500">{title}</h4><ul className="divide-y divide-slate-100">{l.map(row)}</ul></div> : null; };
  const fold = (id: string, title: string, body: React.ReactNode) => (
    <div>
      <button type="button" aria-expanded={more === id} onClick={() => setMore(more === id ? null : id)} className="min-h-10 text-sm font-semibold text-teal-700 flex items-center gap-1"><ChevronDown size={15} className={more === id ? 'rotate-180' : ''} /> {title}</button>
      {more === id && body}
    </div>
  );
  const meds = medicationList(patient);
  const work = (patient.occupationalHistory || []).filter(e => e.antecedents?.declaredWorkAccidents?.trim() || e.antecedents?.declaredOccupationalDiseases?.trim());
  const rows = timeline(patient);
  const acute = at('agudo').length, solved = at('resuelto').length;
  const b = patient.baseline;
  const habits = [b?.smoking && `Tabaco: ${b.smoking === 'activo' ? 'fuma' : b.smoking === 'ex' ? 'exfumador' : 'nunca'}`, b?.alcohol && `Alcohol: ${b.alcohol}`].filter(Boolean).join(' · ');
  return (
    <div className="text-sm text-slate-700 space-y-3" data-testid="panel-antecedentes">
      <PendingProblems patient={patient} onChange={onChange} />
      {block('activo', 'Problemas activos')}
      {block('antecedente', 'Antecedentes importantes y cirugías')}
      {!at('activo').length && !at('antecedente').length && <p className="text-slate-500">Sin problemas activos confirmados.</p>}
      {patient.antecedents && <p className="whitespace-pre-line"><b>Otros antecedentes:</b> {patient.antecedents}</p>}
      {habits && <p><b>Hábitos:</b> {habits}</p>}
      {meds.length > 0 && (
        <div data-testid="medicacion">
          {MED_TITLE.map(([k, t]) => { const l = meds.filter(m => m.kind === k); return l.length ? <p key={k}><b>{t}:</b> {l.map(m => `${m.text}${m.date ? ` (${m.date})` : ''}`).join('; ')}</p> : null; })}
        </div>
      )}
      {(at('laboral').length > 0 || work.length > 0) && (
        <div className="rounded-xl ring-1 ring-slate-200 p-3" data-testid="datos-laborales">
          <h4 className="text-xs font-bold text-slate-500 flex items-center gap-1"><HardHat size={14} /> Datos laborales (no se cuentan como enfermedad común)</h4>
          <ul className="divide-y divide-slate-100">
            {at('laboral').map(row)}
            {work.map(e => <li key={String(e.id)} className="py-1.5">{[e.antecedents.declaredWorkAccidents?.trim() && `Accidentes de trabajo: ${e.antecedents.declaredWorkAccidents.trim()}`, e.antecedents.declaredOccupationalDiseases?.trim() && `Enfermedades del trabajo: ${e.antecedents.declaredOccupationalDiseases.trim()}`].filter(Boolean).join(' · ')}<div className="text-xs text-slate-500">{`Declarado en la evaluación laboral del ${e.date}`}</div></li>)}
          </ul>
        </div>
      )}
      {solved > 0 && fold('resueltos', `Resueltos (${solved})`, <ul className="divide-y divide-slate-100">{at('resuelto').map(row)}</ul>)}
      {acute > 0 && fold('agudos', `Episodios agudos (${acute})`, <ul className="divide-y divide-slate-100">{at('agudo').map(row)}</ul>)}
      {rows.length > 0 && fold('historia', `Historia por fecha (${rows.length})`, (
        <ol className="divide-y divide-slate-100" data-testid="historia-por-fecha">
          {rows.map(r => (
            <li key={`${r.kind}${r.id}`} className="py-1.5">
              <b>{r.date}{r.end && r.end !== r.date ? ` al ${r.end}` : ''}</b> · {KIND[r.kind]}{r.active ? ' (internado)' : ''}{r.title ? `: ${r.title}` : ''}
              {r.dx.length > 0 && <div className="text-xs text-slate-600">{r.dx.join('; ')}</div>}
              {r.kind === 'internacion' && onOpenAdmission && <button type="button" onClick={() => onOpenAdmission(r.id)} className="text-xs font-bold text-teal-700 min-h-9">Abrir internación</button>}
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
};

/** Internación en curso, siempre a la vista en el resumen del paciente. */
export const ActiveAdmissionCard: React.FC<{ patient: Patient; onOpen?: (id: number | string) => void }> = ({ patient, onOpen }) => {
  const a = (patient.admissions || []).find(x => x.status === 'active');
  if (!a) return null;
  const evo = lastEvolution(a);
  const all = evo?.diagnoses?.length ? evo.diagnoses : a.diagnoses || [];
  const dx = all.filter(d => !RESOLVED_TEXT.test(d) && !isUnsure(parseDxText(d).name));
  const study = all.filter(d => !RESOLVED_TEXT.test(d) && isUnsure(parseDxText(d).name));
  const day = ddi(a.date, todayStr());
  const short = (t: string) => (t.length > 180 ? `${t.slice(0, 180).trim()}…` : t);
  const state = a.entry?.state;
  return (
    <section className="rounded-2xl bg-indigo-50 ring-1 ring-indigo-200 p-3.5 text-sm text-indigo-950" data-testid="internacion-activa">
      <div className="flex flex-wrap items-center gap-2">
        <BedDouble size={19} className="text-indigo-700" />
        <b>Internado</b>
        <span>{`ingreso ${a.date}`}{day !== null ? ` · día ${day}` : ''}{a.sanatorium ? ` · ${a.sanatorium}` : ''}{a.room ? ` · hab. ${a.room}` : ''}</span>
        {onOpen && <button type="button" onClick={() => onOpen(a.id)} className="ml-auto min-h-10 px-4 rounded-full bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold">Abrir internación</button>}
      </div>
      <p className="mt-1.5"><b>Motivo:</b> {a.reason || a.entry?.motive || 'sin cargar'}</p>
      <p><b>Diagnósticos:</b> {dx.join('; ') || 'sin cargar'}</p>
      {study.length > 0 && <p><b>En estudio:</b> {study.join('; ')}</p>}
      {evo
        ? <p><b>{`Última evolución (${evo.date}${evo.time ? ` ${evo.time}` : ''}):`}</b> {evo.evolution?.trim() ? short(evo.evolution.trim()) : 'sin texto'}</p>
        : <p><b>Evolución:</b> todavía no hay{state ? `. Estado al ingreso: ${state.toLowerCase()}` : ''}</p>}
    </section>
  );
};

