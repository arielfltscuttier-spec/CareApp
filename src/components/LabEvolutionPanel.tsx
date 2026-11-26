import React, { useMemo, useState } from 'react';
import { FlaskConical, Plus, Pencil, Trash2, ArrowUp, ArrowDown, ChevronDown, ChevronUp } from 'lucide-react';
import type { Patient } from '../types/clinical';
import {
  LAB_DEFS, LAB_BY_KEY, LAB_GROUPS, LabColumn, LabResult, Level, aStage, ageAt, ckdEpi2021, collectLabColumns, gStage, level, limits, refText, shortDate,
} from '../data/labs';
import { num } from '../data/baseline';
import { ModalShell } from './HospitalShared';
import { TrendLine } from './charts';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const inputCls = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';
const uid = () => `lab${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const CELL: Record<Level, string> = {
  ok: 'bg-emerald-50 text-emerald-900',
  near: 'bg-amber-50 text-amber-900',
  far: 'bg-rose-50 text-rose-900 font-bold',
  none: 'text-slate-800',
};
const DOT: Record<Level, string> = { ok: '#00b894', near: '#f2a600', far: '#e5484d', none: '#257de0' };

interface Props {
  patient: Patient;
  onSave: (list: LabResult[]) => void;
  notify: Notify;
}

/** Laboratorio por fecha de toma: tabla de evolución (análisis en filas, fechas en columnas) y gráfico por análisis. */
export const LabEvolutionPanel: React.FC<Props> = ({ patient, onSave, notify }) => {
  const cols = useMemo(() => collectLabColumns(patient), [patient]);
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<LabResult | null>(null);
  const g = patient.gender;

  const rows = LAB_DEFS.filter(d => showAll || cols.some(c => c.values[d.key] !== undefined));
  const last = (k: string) => { for (let i = cols.length - 1; i >= 0; i--) if (cols[i].values[k] !== undefined) return { v: cols[i].values[k], date: cols[i].date }; return null; };
  const lastEgfr = last('egfr');
  // Estadio A con la medición de orina más reciente que haya (albúmina o proteína)
  const urine = (['acr', 'alb24', 'upcr', 'prot24'] as const).map(k => ({ k, l: last(k) })).filter(x => x.l).sort((a, b) => (b.l!.date.localeCompare(a.l!.date)))[0];
  const stage = [gStage(lastEgfr?.v ?? null), urine ? aStage({ [urine.k]: urine.l!.v }) : ''].filter(Boolean).join(' ');

  const list = patient.labResults || [];
  const startNew = () => setEdit({ id: uid(), date: isoToday(), values: {}, createdAt: new Date().toISOString(), editedAt: new Date().toISOString() });
  const startEdit = (c: LabColumn) => {
    const r = list.find(x => c.resultIds.includes(x.id) && !x.deleted);
    if (r) setEdit({ ...r, values: { ...r.values } });
  };
  const save = (r: LabResult) => {
    if (!r.date) return notify('Ponga la fecha de la toma de muestra.', 'error');
    const values = Object.fromEntries(Object.entries(r.values).filter(([, v]) => String(v).trim() !== ''));
    if (!Object.keys(values).length) return notify('Cargue al menos un valor.', 'error');
    const bad = Object.entries(values).filter(([, v]) => num(v) === null).map(([k]) => LAB_BY_KEY[k]?.label || k);
    if (bad.length) return notify(`Revise estos valores (deben ser números): ${bad.join(', ')}.`, 'error');
    const item: LabResult = { ...r, values, editedAt: new Date().toISOString() };
    const exists = list.some(x => x.id === r.id);
    onSave(exists ? list.map(x => (x.id === r.id ? item : x)) : [...list, item]);
    setEdit(null);
    notify('Laboratorio guardado.', 'success');
  };
  const remove = (r: LabResult) => {
    if (!window.confirm(`¿Eliminar el laboratorio del ${shortDate(r.date)}?`)) return;
    onSave(list.map(x => (x.id === r.id ? { ...x, deleted: true, editedAt: new Date().toISOString() } : x)));
    setEdit(null);
    notify('Laboratorio eliminado.', 'info');
  };

  const sel = selected ? LAB_BY_KEY[selected] : null;
  const selPoints = sel ? cols.filter(c => c.values[sel.key] !== undefined).map(c => ({ date: c.date, label: shortDate(c.date), value: c.values[sel.key], color: DOT[level(sel, c.values[sel.key], g)] })) : [];
  const selLim = sel ? limits(sel, g) : {};

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3" data-testid="lab-evolucion">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="font-bold text-slate-900 flex items-center gap-2">
          <FlaskConical size={18} className="text-teal-600" /> Laboratorio y evolución
          <span className="text-xs font-normal text-slate-500">({cols.length} {cols.length === 1 ? 'toma' : 'tomas'})</span>
          {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {lastEgfr && (
            <span className="text-xs rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1" title="Última filtración calculada (CKD-EPI 2021) y estadio KDIGO">
              Filtración <b>{lastEgfr.v}</b> · {shortDate(lastEgfr.date)}{stage && <> · <b>{stage}</b></>}
            </span>
          )}
          <button type="button" onClick={startNew} className="bg-teal-600 hover:bg-teal-700 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Plus size={15} /> Cargar laboratorio</button>
        </div>
      </div>

      {open && (cols.length === 0 ? (
        <p className="text-sm text-slate-500">Todavía no hay laboratorios con valores. Use "Cargar laboratorio" con la fecha de la toma; también entran los valores numéricos que cargue en cada consulta o ingreso.</p>
      ) : (
        <>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="text-xs border-collapse min-w-full">
              <thead>
                <tr className="bg-slate-50">
                  <th className="sticky left-0 z-10 bg-slate-50 text-left px-2 py-1.5 border-b border-r border-slate-200 w-32 sm:w-auto sm:min-w-40">Análisis</th>
                  <th className="hidden sm:table-cell text-left px-2 py-1.5 border-b border-slate-200 text-slate-500 font-semibold whitespace-nowrap">Meta / ref.</th>
                  {cols.map(c => (
                    <th key={c.date} className="px-2 py-1 border-b border-l border-slate-200 text-center whitespace-nowrap font-semibold">
                      <div className="tabular-nums">{shortDate(c.date)}</div>
                      <div className="flex items-center justify-center gap-1 text-[10px] font-normal text-slate-500">
                        {c.sources.join(' + ')}
                        {c.resultIds.length > 0 && <button type="button" onClick={() => startEdit(c)} className="text-teal-700 hover:text-teal-900" title="Editar esta carga" aria-label={`Editar laboratorio del ${shortDate(c.date)}`}><Pencil size={11} /></button>}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {LAB_GROUPS.map(grp => {
                  const gr = rows.filter(d => d.group === grp);
                  if (!gr.length) return null;
                  return (
                    <React.Fragment key={grp}>
                      <tr><td colSpan={cols.length + 2} className="sticky left-0 bg-white px-2 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-800">{grp}</td></tr>
                      {gr.map(d => {
                        let prev: number | undefined;
                        return (
                          <tr key={d.key} onClick={() => setSelected(selected === d.key ? null : d.key)} className={'cursor-pointer hover:bg-slate-50 ' + (selected === d.key ? 'outline outline-2 outline-teal-400 -outline-offset-2' : '')}>
                            <td className="sticky left-0 z-10 bg-white px-2 py-1 border-r border-t border-slate-100 max-w-32 sm:max-w-none sm:whitespace-nowrap leading-tight" title={refText(d, g) ? `Meta / referencia: ${refText(d, g)}` : undefined}>
                              {d.label} <span className="text-slate-400 text-[10px] sm:text-xs">{d.unit}</span>{d.auto && <span className="ml-1 text-[9px] font-bold text-teal-700">AUTO</span>}
                            </td>
                            <td className="hidden sm:table-cell px-2 py-1 border-t border-slate-100 text-slate-500 whitespace-nowrap">{refText(d, g)}</td>
                            {cols.map(c => {
                              const v = c.values[d.key];
                              const lv = level(d, v, g);
                              const arrow = v !== undefined && prev !== undefined && v !== prev ? (v > prev ? 'up' : 'down') : null;
                              if (v !== undefined) prev = v;
                              return (
                                <td key={c.date} className={`px-2 py-1 border-t border-l border-slate-100 text-center tabular-nums whitespace-nowrap ${v !== undefined ? CELL[lv] : ''}`}>
                                  {v !== undefined ? <>{v.toLocaleString('es-PY', { maximumFractionDigits: d.decimals ?? 2 })}{arrow === 'up' && <ArrowUp size={11} className="inline ml-0.5 -mt-0.5" aria-label="subió" />}{arrow === 'down' && <ArrowDown size={11} className="inline ml-0.5 -mt-0.5" aria-label="bajó" />}</> : ''}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-200 align-middle mr-1" />en rango
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-200 align-middle mx-1 ml-3" />cerca
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-rose-200 align-middle mx-1 ml-3" />lejos · flecha = subió o bajó respecto de la toma anterior · toque una fila para ver el gráfico
            </span>
            <button type="button" onClick={() => setShowAll(!showAll)} className="font-bold text-teal-700 hover:underline">{showAll ? 'Mostrar solo los cargados' : 'Mostrar todos los análisis'}</button>
          </div>
          {sel && (
            <div className="border border-slate-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-1">
                <b className="text-sm text-slate-900">{sel.label} <span className="font-normal text-slate-500">{sel.unit}</span></b>
                <span className="text-[11px] text-slate-500">Franja verde: {refText(sel, g)}</span>
              </div>
              <TrendLine points={selPoints} low={selLim.low} high={selLim.high} unit={sel.unit}
                format={n => n.toLocaleString('es-PY', { maximumFractionDigits: sel.decimals ?? 1 })} ariaLabel={`Evolución de ${sel.label}`} />
            </div>
          )}
        </>
      ))}

      {edit && <LabForm value={edit} patient={patient} isNew={!list.some(x => x.id === edit.id)} onChange={setEdit} onSave={save} onDelete={remove} onClose={() => setEdit(null)} />}
    </section>
  );
};

const LabForm: React.FC<{
  value: LabResult; patient: Patient; isNew: boolean;
  onChange: (r: LabResult) => void; onSave: (r: LabResult) => void; onDelete: (r: LabResult) => void; onClose: () => void;
}> = ({ value: r, patient, isNew, onChange, onSave, onDelete, onClose }) => {
  const setVal = (k: string, v: string) => onChange({ ...r, values: { ...r.values, [k]: v } });
  const creat = num(r.values.creat);
  const age = ageAt(patient, r.date);
  const sex = patient.gender === 'M' || patient.gender === 'F' ? patient.gender : null;
  const egfr = creat !== null && age !== null && sex ? ckdEpi2021(creat, age, sex) : null;
  return (
    <ModalShell title={isNew ? 'Cargar laboratorio' : `Laboratorio del ${shortDate(r.date)}`} onClose={onClose} wide
      footer={<>
        {!isNew && <button type="button" onClick={() => onDelete(r)} className="mr-auto px-3 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-bold flex items-center gap-1 hover:bg-red-50"><Trash2 size={15} /> Eliminar</button>}
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold hover:bg-slate-50">Cancelar</button>
        <button type="button" onClick={() => onSave(r)} className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Guardar</button>
      </>}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block"><span className={labelCls}>Fecha de la toma de muestra *</span>
          <input type="date" className={inputCls} value={r.date} max={isoToday()} onChange={e => onChange({ ...r, date: e.target.value })} aria-label="Fecha de la toma de muestra" /></label>
        <label className="block"><span className={labelCls}>Laboratorio</span>
          <input className={inputCls} value={r.lab || ''} onChange={e => onChange({ ...r, lab: e.target.value })} placeholder="opcional" /></label>
        <label className="block"><span className={labelCls}>Nota</span>
          <input className={inputCls} value={r.note || ''} onChange={e => onChange({ ...r, note: e.target.value })} placeholder="opcional (ej.: en ayunas)" /></label>
      </div>
      <p className="text-[11px] text-slate-500">Ponga la fecha en que se sacó la muestra, aunque la cargue hoy: así los estudios viejos quedan en su lugar en la evolución. Cargue solo los valores que tenga.</p>
      {LAB_GROUPS.map(grp => (
        <div key={grp} className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800 mb-2">{grp}</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {LAB_DEFS.filter(d => d.group === grp).map(d => d.auto ? (
              <div key={d.key} className="block">
                <span className="block text-[10px] text-slate-500 truncate" title={d.label}>{d.label}</span>
                <div className="border border-dashed border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-slate-50 tabular-nums" aria-label="Filtración calculada">
                  {egfr !== null ? <><b>{egfr}</b> <span className="text-[10px] text-slate-500">{gStage(egfr)}</span></> : <span className="text-slate-400 text-xs">{!sex ? 'falta el sexo' : age === null ? 'falta la edad' : 'con la creatinina'}</span>}
                </div>
              </div>
            ) : (
              <label key={d.key} className="block">
                <span className="block text-[10px] text-slate-500 truncate" title={`${d.label} (${d.unit})`}>{d.label} <span className="text-slate-400">{d.unit}</span></span>
                <input inputMode="decimal" aria-label={d.label} className={inputCls} value={r.values[d.key] || ''} onChange={e => setVal(d.key, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      ))}
    </ModalShell>
  );
};
