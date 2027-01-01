import React from 'react';
import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react';
import type { DoctorProfile } from '../config/doctor';
import { PERSONAL_PLACE } from '../config/practice';
import { letterheadGaps, type ResolvedLetterhead } from '../config/letterhead';

/** Abre el editor de un lugar (membrete, firma) encima de la pantalla actual. Lo atiende App. */
export const editPlace = (id: string) => window.dispatchEvent(new CustomEvent('careapp:edit-place', { detail: id }));

/** Dice con qué membrete sale el documento y por qué, avisa si no se pudo saber o si está incompleto, y permite cambiarlo. */
export const LetterheadBar: React.FC<{
  profile: DoctorProfile;
  resolved: ResolvedLetterhead;
  /** Nombre del sanatorio escrito a mano en el registro, si lo hay. */
  written?: string;
  value: string;
  manual: boolean;
  long: boolean;
  onChoose: (id: string) => void;
  /** Guarda el membrete elegido en el registro (internación, ficha…). */
  onRemember?: (id: string) => void;
}> = ({ profile, resolved, written, value, manual, long, onChoose, onRemember }) => {
  const list = profile.letterheads || [];
  const unsure = resolved.status === 'desconocido' || resolved.status === 'borrado';
  if (!list.length && resolved.status !== 'borrado') return null;
  const gaps = letterheadGaps(list.find(l => l.id === value));
  const warn = gaps.blank || (unsure && !manual);
  const canRemember = !!onRemember && (resolved.status === 'lugar' ? value !== resolved.id : true);
  const link = 'font-bold underline underline-offset-2';
  return (
    <div data-testid="barra-membrete" data-status={manual ? 'manual' : resolved.status} className={`px-4 md:px-6 py-2 border-b text-xs flex flex-wrap items-center gap-x-3 gap-y-1.5 ${warn ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-teal-50/60 border-teal-100 text-slate-700'}`}>
      {warn ? <AlertTriangle size={16} className="shrink-0 text-amber-600" /> : <CheckCircle2 size={16} className="shrink-0 text-teal-700" />}
      <label className="flex items-center gap-1.5 font-bold">
        <span>Membrete:</span>
        <select value={value} onChange={e => onChoose(e.target.value)} aria-label="Membrete" className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white text-slate-900 font-semibold max-w-[240px]">
          <option value={PERSONAL_PLACE}>Personal ({profile.name})</option>
          {list.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      {manual ? <span>Elegido por usted para este documento.</span>
        : resolved.status === 'lugar' ? <span>Es el del lugar donde se hizo la atención.</span>
        : resolved.status === 'hoy' ? <span>Es el del lugar donde trabaja hoy.</span>
        : resolved.status === 'nombre' ? <span>Es el que lleva el mismo nombre que el sanatorio escrito.</span>
        : resolved.status === 'borrado' ? <span>El lugar de este registro ya no está en su lista. Sale con el personal; si corresponde otro, elíjalo.</span>
        : written?.trim() ? <><span>No hay un membrete asignado a este sanatorio:</span> <b data-notr>{written}</b><span>Sale con el personal; si corresponde otro, elíjalo.</span></>
        : <span>No consta el lugar de la atención. Sale con el personal; si corresponde otro, elíjalo.</span>}
      {canRemember ? <button type="button" onClick={() => onRemember!(value)} className={link} data-testid="fijar-membrete">Dejar este fijo</button> : null}
      {long ? <span className="text-slate-500">Ocupa más de una hoja: el membrete se repite en cada una.</span> : null}
      {gaps.missing.length ? (
        <div className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="membrete-incompleto">
          <span><b>{gaps.blank ? 'Membrete incompleto. Falta:' : 'A este membrete le falta:'}</b></span>
          {gaps.missing.map(m => <span key={m}>{m}</span>)}
          <button type="button" onClick={() => editPlace(value)} className={link + ' inline-flex items-center gap-1'}><Pencil size={12} /> Completar membrete</button>
          {gaps.blank ? <><button type="button" onClick={() => onChoose(PERSONAL_PLACE)} className={link}>Usar el personal</button><span>Hasta entonces no se puede imprimir ni enviar.</span></> : null}
        </div>
      ) : null}
    </div>
  );
};
