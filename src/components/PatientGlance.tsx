import React, { useMemo, useState } from 'react';
import { CalendarClock, Pill, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { nextControl, takingNow, timeline } from '../utils/problems';
import type { TimelineRow } from '../utils/problems';
import { allergyState } from '../utils/allergies';
import { isoToDisplay } from '../utils/format';
import { tr } from '../i18n';

/** Alergias siempre a la vista: las que tiene, si dijo que no tiene, o que nadie las cargó todavía. */
export const AllergyLine: React.FC<{ patient: Patient; onNone: () => void; onEdit: () => void }> = ({ patient, onNone, onEdit }) => {
  const st = allergyState(patient.allergies);
  if (st === 'si') return <div className="mt-4 bg-red-50 text-red-800 rounded-xl px-3 py-2 text-sm flex items-center gap-2" data-testid="alergias"><ShieldAlert size={16} className="shrink-0" /> <b>Alergias:</b> {patient.allergies}</div>;
  if (st === 'niega') return <div className="mt-4 bg-slate-50 text-slate-600 rounded-xl px-3 py-2 text-sm flex items-center gap-2" data-testid="alergias"><ShieldCheck size={16} className="shrink-0" /> <b>Alergias:</b> {patient.allergies}</div>;
  const btn = 'min-h-10 px-3.5 rounded-full text-xs font-bold ring-1 ring-amber-300 bg-white hover:bg-amber-100';
  return (
    <div className="mt-4 bg-amber-50 text-amber-950 ring-1 ring-amber-200 rounded-xl px-3 py-2 text-sm flex flex-wrap items-center gap-2" data-testid="alergias">
      <ShieldAlert size={16} className="shrink-0" /> <b className="mr-auto">Alergias sin cargar</b>
      <button type="button" className={btn} onClick={onEdit}>Cargar alergia</button>
      <button type="button" className={btn} onClick={onNone}>No tiene</button>
    </div>
  );
};

/** Lo que toma ahora y cuándo vuelve, apenas se abre la ficha. */
export const PatientGlance: React.FC<{ patient: Patient; onMeds: () => void }> = ({ patient, onMeds }) => {
  const { meds, ended } = useMemo(() => takingNow(patient), [patient]);
  const next = useMemo(() => nextControl(patient), [patient]);
  const MAX = 5;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-2" data-testid="de-un-vistazo">
      <button type="button" onClick={onMeds} className="text-left rounded-2xl ring-1 ring-slate-200 bg-white hover:bg-slate-50 px-3.5 py-3 text-sm" data-testid="toma-ahora">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-500"><Pill size={15} className="text-teal-600" /> Medicación vigente</span>
        {meds.length ? (
          <span className="mt-1.5 flex flex-wrap gap-1.5" data-notr>
            {meds.slice(0, MAX).map((m, i) => <span key={i} className="rounded-full bg-teal-50 text-teal-900 px-2.5 py-1 text-[13px] font-semibold">{[m.drug, m.conc].filter(Boolean).join(' ')}</span>)}
            {meds.length > MAX && <span className="px-1 py-1 text-[13px] font-bold text-teal-700">+{meds.length - MAX}</span>}
          </span>
        ) : <span className="mt-1 block text-slate-500">Nada registrado</span>}
        {ended.length > 0 && <span className="mt-1.5 block text-xs font-semibold text-amber-800">{`Ya terminó, preguntar si sigue: ${ended.map(e => e.med.drug).join(', ')}`}</span>}
      </button>
      <div className={`rounded-2xl ring-1 px-3.5 py-3 text-sm ${next?.late ? 'bg-red-50 ring-red-200' : 'bg-white ring-slate-200'}`} data-testid="proximo-control">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-500"><CalendarClock size={15} className="text-teal-600" /> Próximo control</span>
        {!next ? <span className="mt-1 block text-slate-500">Sin fecha</span> : <>
          <b className={`mt-1 block text-base ${next.late ? 'text-red-800' : 'text-slate-900'}`}>{next.iso ? isoToDisplay(next.iso) : next.text}</b>
          {next.late && <span className="block text-xs font-semibold text-red-800">Pasó la fecha y no volvió</span>}
          {next.from && <span className="block text-xs text-slate-500">{`Indicado en el alta del ${next.from}`}</span>}
        </>}
      </div>
    </div>
  );
};

const KIND: Record<TimelineRow['kind'], string> = {
  consulta: 'Consulta', internacion: 'Internación', urgencia: 'Urgencia', preoperatorio: 'Preoperatorio', laboral: 'Evaluación laboral',
  laboratorio: 'Laboratorio', cirugia: 'Cirugía', estetica: 'Estética', documento: 'Estudio o documento',
};
const PAGE = 20;
/** Todo lo del paciente en una sola lista, de lo más nuevo a lo más viejo. Cada fila abre su hoja de origen. */
export const Timeline: React.FC<{ patient: Patient; onOpen?: (r: TimelineRow) => (() => void) | undefined }> = ({ patient, onOpen }) => {
  const rows = useMemo(() => timeline(patient), [patient]);
  const [kind, setKind] = useState<TimelineRow['kind'] | null>(null);
  const [n, setN] = useState(PAGE);
  const kinds = [...new Set(rows.map(r => r.kind))];
  const list = rows.filter(r => !kind || r.kind === kind);
  const chip = (on: boolean) => `shrink-0 min-h-9 px-3 rounded-full text-xs font-bold ring-1 ${on ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`;
  return (
    <div className="text-sm text-slate-700" data-testid="historia-por-fecha">
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          <button type="button" aria-pressed={!kind} className={chip(!kind)} onClick={() => setKind(null)}>Todo</button>
          {kinds.map(k => <button key={k} type="button" aria-pressed={kind === k} className={chip(kind === k)} onClick={() => { setKind(kind === k ? null : k); setN(PAGE); }}>{KIND[k]}</button>)}
        </div>
      )}
      <ol className="divide-y divide-slate-100">
        {list.slice(0, n).map(r => {
          const open = onOpen?.(r);
          return (
            <li key={`${r.kind}${r.id}`} className="py-2 flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <b>{r.date}{r.end && r.end !== r.date ? ` ${tr('al')} ${r.end}` : ''}</b> · <span>{KIND[r.kind]}</span>{r.active ? <span> (internado)</span> : null}{r.title ? `: ${r.title}` : ''}
                {r.evos ? <div className="text-xs text-slate-500">{r.evos === 1 ? `1 evolución, del ${r.lastEvo}` : `${r.evos} evoluciones, la última del ${r.lastEvo}`}</div> : null}
                {r.dx.length > 0 && <div className="text-xs text-slate-600">{r.dx.join('; ')}</div>}
              </div>
              {open && <button type="button" onClick={open} aria-label={`Abrir ${KIND[r.kind]} ${r.date}`} className="shrink-0 min-h-9 px-3 rounded-full text-xs font-bold text-teal-700 hover:bg-teal-50">Abrir</button>}
            </li>
          );
        })}
      </ol>
      {list.length > n && <button type="button" onClick={() => setN(n + PAGE)} className="min-h-10 text-sm font-bold text-teal-700">{`Ver más (${list.length - n})`}</button>}
    </div>
  );
};
