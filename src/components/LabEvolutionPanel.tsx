import React, { useMemo, useState } from 'react';
import { FlaskConical, Plus, Pencil, Trash2, ArrowUp, ArrowDown, ChevronDown, ChevronUp, Target, Camera, Paperclip } from 'lucide-react';
import { getFile } from '../services/attachments';
import type { Patient } from '../types/clinical';
import {
  ALL_DEFS, LAB_DEFS, LAB_BY_KEY, LAB_GROUPS, TARGET_PRESETS, VITAL_DEFS, aStage, ageAt, ckdEpi2021, collectLabColumns, collectVitalColumns, gStage, hasTarget, level, limits, refText, shortDate, targetText,
} from '../data/labs';
import type { LabColumn, LabDef, LabResult, Level, PatientTargets, Targets } from '../data/labs';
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
  onSaveTargets: (t: PatientTargets) => void;
  notify: Notify;
  /** Abre «Leer laboratorio de una foto o PDF». */
  onReadPhoto?: () => void;
}

/**
 * Evolución del paciente: signos vitales por fecha de atención y laboratorio por fecha de toma
 * (filas = datos, columnas = fechas), con gráfico por fila y metas propias del paciente.
 */
export const LabEvolutionPanel: React.FC<Props> = ({ patient, onSave, onSaveTargets, notify, onReadPhoto }) => {
  const cols = useMemo(() => collectLabColumns(patient), [patient]);
  const vcols = useMemo(() => collectVitalColumns(patient), [patient]);
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<LabResult | null>(null);
  const [editTargets, setEditTargets] = useState(false);
  const g = patient.gender;
  const targets = patient.targets?.values;
  const nTargets = Object.keys(targets || {}).filter(k => ALL_DEFS[k] && hasTarget(ALL_DEFS[k], targets)).length;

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

  const toggle = (k: string) => setSelected(selected === k ? null : k);
  const chart = (defs: LabDef[], cs: LabColumn[]) => {
    const sel = selected ? defs.find(d => d.key === selected) : undefined;
    if (!sel) return null;
    const pts = cs.filter(c => c.values[sel.key] !== undefined).map(c => ({ date: c.date, label: shortDate(c.date), value: c.values[sel.key], color: DOT[level(sel, c.values[sel.key], g, targets)] }));
    const lim = limits(sel, g, targets);
    return (
      <div className="border border-slate-200 rounded-lg p-3">
        <div className="flex items-center justify-between mb-1">
          <b className="text-sm text-slate-900">{sel.label} <span className="font-normal text-slate-500">{sel.unit}</span></b>
          {refText(sel, g, targets) && <span className="text-[11px] text-slate-500">Franja verde: {hasTarget(sel, targets) ? 'meta del paciente ' : ''}{refText(sel, g, targets)}</span>}
        </div>
        <TrendLine points={pts} low={lim.low} high={lim.high} unit={sel.unit}
          format={n => n.toLocaleString('es-PY', { maximumFractionDigits: sel.decimals ?? 1 })} ariaLabel={`Evolución de ${sel.label}`} />
      </div>
    );
  };
  const vitalRows = VITAL_DEFS.filter(d => vcols.some(c => c.values[d.key] !== undefined));
  const labRows = LAB_DEFS.filter(d => showAll || cols.some(c => c.values[d.key] !== undefined));

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3" data-testid="lab-evolucion">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="font-bold text-slate-900 flex items-center gap-2">
          <FlaskConical size={18} className="text-teal-600" /> Evolución y laboratorio
          <span className="text-xs font-normal text-slate-500">({cols.length} {cols.length === 1 ? 'toma' : 'tomas'})</span>
          {open ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {lastEgfr && (
            <span className="text-xs rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1" title="Última filtración calculada (CKD-EPI 2021) y estadio KDIGO">
              Filtración <b>{lastEgfr.v}</b> · {shortDate(lastEgfr.date)}{stage && <> · <b>{stage}</b></>}
            </span>
          )}
          <button type="button" onClick={() => setEditTargets(true)} className="border border-teal-300 text-teal-800 hover:bg-teal-50 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Target size={15} /> Metas del paciente{nTargets > 0 && <span className="bg-teal-600 text-white rounded-full px-1.5 text-[10px]">{nTargets}</span>}</button>
          {onReadPhoto && <button type="button" onClick={onReadPhoto} className="bg-night-900 hover:bg-night-800 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Camera size={15} /> Foto o PDF del laboratorio</button>}
          <button type="button" onClick={startNew} className="bg-teal-600 hover:bg-teal-700 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5"><Plus size={15} /> Cargar a mano</button>
        </div>
      </div>

      {open && (
        <>
          {vitalRows.length > 0 && (
            <div className="space-y-2" data-testid="vitales-evolucion">
              <div className="text-xs font-bold text-slate-700">Signos vitales y medidas <span className="font-normal text-slate-500">· por fecha de consulta o ingreso</span></div>
              <EvolutionTable defs={vitalRows} cols={vcols} gender={g} targets={targets} selected={selected} onSelect={toggle} />
              {chart(VITAL_DEFS, vcols)}
            </div>
          )}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700">Laboratorio <span className="font-normal text-slate-500">· por fecha de toma de muestra</span></div>
            {cols.length === 0 ? (
              <p className="text-sm text-slate-500">Todavía no hay laboratorios con valores. Use "Foto o PDF del laboratorio" o "Cargar a mano" con la fecha de la toma; también entran los valores numéricos que cargue en cada consulta o ingreso.</p>
            ) : (
              <>
                <EvolutionTable defs={labRows} cols={cols} gender={g} targets={targets} selected={selected} onSelect={toggle} onEdit={startEdit} />
                {chart(LAB_DEFS, cols)}
              </>
            )}
          </div>
          <LabReports patient={patient} notify={notify} />
          {(vitalRows.length > 0 || cols.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-200 align-middle mr-1" />en meta
                <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-200 align-middle mx-1 ml-3" />cerca
                <span className="inline-block w-2.5 h-2.5 rounded-sm bg-rose-200 align-middle mx-1 ml-3" />lejos · <b className="text-teal-700">★</b> = meta propia del paciente · flecha = subió o bajó · toque una fila para ver el gráfico
              </span>
              {cols.length > 0 && <button type="button" onClick={() => setShowAll(!showAll)} className="font-bold text-teal-700 hover:underline">{showAll ? 'Mostrar solo los cargados' : 'Mostrar todos los análisis'}</button>}
            </div>
          )}
        </>
      )}

      {edit && <LabForm value={edit} patient={patient} isNew={!list.some(x => x.id === edit.id)} onChange={setEdit} onSave={save} onDelete={remove} onClose={() => setEdit(null)} />}
      {editTargets && <TargetsForm patient={patient} onClose={() => setEditTargets(false)} onSave={t => { onSaveTargets(t); setEditTargets(false); notify('Metas guardadas.', 'success'); }} />}
    </section>
  );
};

/** Informes guardados: fecha, laboratorio, otros resultados (serologías, orina…) y la foto o PDF. */
const LabReports: React.FC<{ patient: Patient; notify: Notify }> = ({ patient, notify }) => {
  const atts = patient.attachments || [];
  const list = (patient.labResults || []).filter(r => !r.deleted && ((r.attachmentIds || []).length || (r.extra || []).length))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return null;
  const open = async (id: string) => {
    try { const b = await getFile(id, patient.id); window.open(URL.createObjectURL(b), '_blank'); }
    catch (e: any) { notify(e?.message || 'No se pudo abrir el archivo.', 'error'); }
  };
  return (
    <div className="space-y-1.5" data-testid="lab-informes">
      <div className="text-xs font-bold text-slate-700">Informes del laboratorio</div>
      {list.map(r => (
        <div key={r.id} className="rounded-lg ring-1 ring-slate-200 p-2 flex flex-wrap items-start gap-2 text-xs">
          <b className="tabular-nums">{shortDate(r.date)}</b>
          {r.lab && <span className="text-slate-600">{r.lab}</span>}
          {(r.extra || []).length > 0 && <span className="flex-1 min-w-[12rem] text-slate-700">{(r.extra || []).map(x => `${x.name}: ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join(' · ')}</span>}
          <span className="ml-auto flex gap-1.5">
            {(r.attachmentIds || []).map(id => {
              const a = atts.find(x => x.id === id && !x.deleted);
              if (!a) return null;
              return (
                <button key={id} type="button" onClick={() => open(id)} title="Ver el informe" className="h-10 w-10 rounded-md ring-1 ring-slate-300 overflow-hidden bg-slate-50 flex items-center justify-center">
                  {a.thumb ? <img src={a.thumb} alt="" className="h-full w-full object-cover" /> : <Paperclip size={15} className="text-slate-500" />}
                </button>
              );
            })}
          </span>
        </div>
      ))}
    </div>
  );
};

/** Tabla de evolución: datos en filas, fechas en columnas. */
export const EvolutionTable: React.FC<{
  defs: LabDef[]; cols: LabColumn[]; gender?: string; targets?: Targets;
  selected?: string | null; onSelect?: (k: string) => void; onEdit?: (c: LabColumn) => void;
}> = ({ defs, cols, gender: g, targets, selected, onSelect, onEdit }) => {
  const groups = [...new Set(defs.map(d => d.group))];
  return (
    <div className="overflow-x-auto border border-slate-200 rounded-lg">
      <table className="text-xs border-collapse min-w-full">
        <thead>
          <tr className="bg-slate-50">
            <th className="sticky left-0 z-10 bg-slate-50 text-left px-2 py-1.5 border-b border-r border-slate-200 w-32 sm:w-auto sm:min-w-40">Dato</th>
            <th className="hidden sm:table-cell text-left px-2 py-1.5 border-b border-slate-200 text-slate-500 font-semibold whitespace-nowrap">Meta / ref.</th>
            {cols.map(c => (
              <th key={c.date} className="px-2 py-1 border-b border-l border-slate-200 text-center whitespace-nowrap font-semibold">
                <div className="tabular-nums">{shortDate(c.date)}</div>
                <div className="flex items-center justify-center gap-1 text-[10px] font-normal text-slate-500">
                  {c.sources.join(' + ')}
                  {onEdit && c.resultIds.length > 0 && <button type="button" onClick={() => onEdit(c)} className="text-teal-700 hover:text-teal-900" title="Editar esta carga" aria-label={`Editar laboratorio del ${shortDate(c.date)}`}><Pencil size={11} /></button>}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map(grp => (
            <React.Fragment key={grp}>
              {groups.length > 1 && <tr><td colSpan={cols.length + 2} className="sticky left-0 bg-white px-2 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-800">{grp}</td></tr>}
              {defs.filter(d => d.group === grp).map(d => {
                let prev: number | undefined;
                const own = hasTarget(d, targets);
                const ref = refText(d, g, targets);
                return (
                  <tr key={d.key} onClick={() => onSelect?.(d.key)} className={(onSelect ? 'cursor-pointer ' : '') + 'hover:bg-slate-50 ' + (selected && selected === d.key ? 'outline outline-2 outline-teal-400 -outline-offset-2' : '')}>
                    <td className="sticky left-0 z-10 bg-white px-2 py-1 border-r border-t border-slate-100 max-w-32 sm:max-w-none sm:whitespace-nowrap leading-tight" title={ref ? `${own ? 'Meta del paciente' : 'Meta / referencia'}: ${ref}` : undefined}>
                      {d.label} <span className="text-slate-400 text-[10px] sm:text-xs">{d.unit}</span>{d.auto && <span className="ml-1 text-[9px] font-bold text-teal-700">AUTO</span>}{own && <b className="ml-1 text-teal-700 sm:hidden" aria-label="meta propia">★</b>}
                    </td>
                    <td className={'hidden sm:table-cell px-2 py-1 border-t border-slate-100 whitespace-nowrap ' + (own ? 'text-teal-800 font-bold' : 'text-slate-500')}>{own && '★ '}{ref}</td>
                    {cols.map(c => {
                      const v = c.values[d.key];
                      const lv = level(d, v, g, targets);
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
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** Metas propias del paciente: un toque para las habituales, o escribir mínimo y máximo. */
const TargetsForm: React.FC<{ patient: Patient; onClose: () => void; onSave: (t: PatientTargets) => void }> = ({ patient, onClose, onSave }) => {
  const g = patient.gender;
  const [vals, setVals] = useState<Record<string, { low: string; high: string; label?: string }>>(() => {
    const t = patient.targets?.values || {};
    return Object.fromEntries(TARGET_PRESETS.map(({ key }) => [key, { low: t[key]?.low !== undefined ? String(t[key].low) : '', high: t[key]?.high !== undefined ? String(t[key].high) : '', label: t[key]?.label }]));
  });
  const setOne = (k: string, low?: number, high?: number, label?: string) => setVals({ ...vals, [k]: { low: low !== undefined ? String(low) : '', high: high !== undefined ? String(high) : '', label } });
  const submit = () => {
    const out: Targets = {};
    for (const [k, v] of Object.entries(vals)) {
      const low = num(v.low), high = num(v.high);
      if (low !== null || high !== null) out[k] = { ...(low !== null ? { low } : {}), ...(high !== null ? { high } : {}), ...(v.label ? { label: v.label } : {}) };
    }
    onSave({ values: out, editedAt: new Date().toISOString() });
  };
  return (
    <ModalShell title="Metas de este paciente" onClose={onClose}
      footer={<>
        <button type="button" onClick={() => setVals(Object.fromEntries(Object.keys(vals).map(k => [k, { low: '', high: '' }])))} className="mr-auto px-3 py-2 rounded-lg border text-sm font-bold hover:bg-slate-50">Volver a las generales</button>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold hover:bg-slate-50">Cancelar</button>
        <button type="button" onClick={submit} className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold">Guardar</button>
      </>}>
      <p className="text-[12px] text-slate-600">Elija la meta que usted indica para este paciente. Los colores de la tabla y la franja verde del gráfico siguen esta meta. Lo que deje vacío usa la referencia general.</p>
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {TARGET_PRESETS.map(({ key, options }) => {
          const d = ALL_DEFS[key];
          const v = vals[key];
          const cur = { low: num(v.low) ?? undefined, high: num(v.high) ?? undefined, label: v.label };
          const custom = cur.low !== undefined || cur.high !== undefined;
          return (
            <div key={key} className="p-3 flex flex-wrap items-center gap-2" data-testid={`meta-${key}`}>
              <div className="w-full sm:w-44">
                <div className="text-sm font-bold text-slate-800">{d.label} <span className="font-normal text-xs text-slate-500">{d.unit}</span></div>
                <div className="text-[11px] text-slate-500">General: {refText(d, g) || 'sin referencia'}</div>
              </div>
              <div className="flex flex-wrap gap-1">
                {options.map(o => {
                  const on = cur.label === o.label && cur.low === o.low && cur.high === o.high;
                  return <button key={o.label} type="button" aria-pressed={on} onClick={() => (on ? setOne(key) : setOne(key, o.low, o.high, o.label))}
                    className={'px-2.5 py-1 rounded-lg border text-xs font-bold ' + (on ? 'bg-teal-700 border-teal-700 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50')}>{o.label}</button>;
                })}
              </div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 sm:ml-auto">
                mín. <input inputMode="decimal" aria-label={`${d.label} mínimo`} className="w-16 border border-slate-300 rounded-lg px-1.5 py-1 text-sm" value={v.low} onChange={e => setVals({ ...vals, [key]: { ...v, low: e.target.value, label: undefined } })} />
                máx. <input inputMode="decimal" aria-label={`${d.label} máximo`} className="w-16 border border-slate-300 rounded-lg px-1.5 py-1 text-sm" value={v.high} onChange={e => setVals({ ...vals, [key]: { ...v, high: e.target.value, label: undefined } })} />
                {custom && <span className="text-teal-800 font-bold ml-1">= {targetText(cur)}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">Si escribe a mano, el máximo y el mínimo cuentan como dentro de la meta. Para el peso o la cintura escriba el máximo que quiere alcanzar.</p>
    </ModalShell>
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

/**
 * Tabla corta de laboratorio para el resumen de la ficha: las últimas tomas (columnas = fechas),
 * solo los análisis que tienen valor, con los mismos colores que el menú Laboratorio.
 */
export const LabSummaryTable: React.FC<{ patient: Patient; maxCols?: number; onOpenAll?: () => void }> = ({ patient, maxCols = 4, onOpenAll }) => {
  const all = useMemo(() => collectLabColumns(patient), [patient]);
  if (!all.length) return null;
  const cols = all.slice(-maxCols);
  const defs = LAB_DEFS.filter(d => cols.some(c => c.values[d.key] !== undefined));
  return (
    <div className="mt-3 space-y-1.5" data-testid="resumen-laboratorio">
      <div className="flex items-center justify-between gap-2">
        <b className="text-sm text-slate-700 flex items-center gap-1.5"><FlaskConical size={15} className="text-teal-600" /> Laboratorio</b>
        {onOpenAll && <button type="button" onClick={onOpenAll} className="text-xs font-bold text-teal-700 hover:underline">{all.length > cols.length ? `Ver las ${all.length} tomas y gráficos` : 'Ver gráficos'}</button>}
      </div>
      <EvolutionTable defs={defs} cols={cols} gender={patient.gender} targets={patient.targets?.values} />
    </div>
  );
};
