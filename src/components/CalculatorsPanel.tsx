import React, { useEffect, useMemo, useState } from 'react';
import { Calculator as CalcIcon, X, Search, ArrowLeft, Settings2, Syringe } from 'lucide-react';
import { useDoctor } from '../config/doctor';
import type { DoctorProfile } from '../config/doctor';
import {
  CALCULATORS, Calculator, CalcResult, INFUSIONS, SPECIALTIES, Specialty, infusionDose, infusionRate,
} from '../data/calculators';

const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 bg-white';
const DEFAULT_SPECS: Specialty[] = ['clinica', 'uti'];
const INFUSION_ID = 'infusiones';

/** Abre las calculadoras desde cualquier parte de la app (por ejemplo, Internación). */
export function openCalculator(id?: string) {
  window.dispatchEvent(new CustomEvent('careapp:calc', { detail: id || '' }));
}

const levelCls: Record<string, string> = {
  ok: 'bg-teal-50 text-teal-900 border-teal-200',
  warn: 'bg-amber-50 text-amber-900 border-amber-200',
  bad: 'bg-red-50 text-red-900 border-red-200',
};

const ResultBox: React.FC<{ r: CalcResult | null }> = ({ r }) =>
  r ? (
    <div className={`border rounded-2xl p-4 ${levelCls[r.level || 'ok']}`}>
      <div className="font-display text-2xl font-extrabold tabular-nums">{r.main}</div>
      {r.detail ? <p className="text-sm mt-1 leading-relaxed">{r.detail}</p> : null}
    </div>
  ) : (
    <div className="border border-dashed border-slate-300 rounded-2xl p-4 text-sm text-slate-400">Completa los datos para ver el resultado.</div>
  );

const CalcForm: React.FC<{ calc: Calculator }> = ({ calc }) => {
  const [v, setV] = useState<Record<string, any>>({});
  const set = (id: string, val: any) => setV(x => ({ ...x, [id]: val }));
  let result: CalcResult | null = null;
  try {
    result = calc.compute(v);
  } catch {
    result = null;
  }
  return (
    <div className="flex flex-col gap-3">
      {calc.fields.map(f =>
        f.kind === 'check' ? (
          <label key={f.id} className="flex items-start gap-2.5 text-sm text-slate-800 bg-slate-50 rounded-xl px-3 py-2 cursor-pointer">
            <input type="checkbox" className="accent-teal-700 h-4 w-4 mt-0.5 shrink-0" checked={!!v[f.id]} onChange={e => set(f.id, e.target.checked)} />
            <span className="flex-1">{f.label}</span>
            {f.points !== undefined && f.points !== 1 ? <span className="text-xs font-semibold text-slate-500">{f.points > 0 ? '+' : ''}{String(f.points).replace('.', ',')}</span> : null}
          </label>
        ) : (
          <label key={f.id} className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
            {f.label}
            {f.kind === 'select' ? (
              <select className={inputCls} value={v[f.id] ?? ''} onChange={e => set(f.id, e.target.value)}>
                <option value="" disabled>Elegir…</option>
                {f.options.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
              </select>
            ) : f.kind === 'date' ? (
              <input type="date" className={inputCls} value={v[f.id] ?? ''} onChange={e => set(f.id, e.target.value)} />
            ) : (
              <div className="flex items-center gap-2">
                <input className={inputCls} inputMode="decimal" placeholder={f.placeholder} value={v[f.id] ?? ''} onChange={e => set(f.id, e.target.value)} />
                {f.unit ? <span className="text-xs font-medium text-slate-500 whitespace-nowrap min-w-12">{f.unit}</span> : null}
              </div>
            )}
          </label>
        )
      )}
      <ResultBox r={result} />
    </div>
  );
};

const num = (x: string) => {
  const n = parseFloat(String(x || '').replace(',', '.'));
  return isNaN(n) ? NaN : n;
};
const fmt = (x: number, d = 2) => (isFinite(x) ? (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('es-PY') : '');

/** Goteo de inotrópicos, vasoactivos e insulina: dosis ↔ mL/h. */
export const InfusionCalc: React.FC = () => {
  const [drugId, setDrugId] = useState(INFUSIONS[0].id);
  const base = INFUSIONS.find(d => d.id === drugId) || INFUSIONS[0];
  const [amount, setAmount] = useState(String(base.amount));
  const [ml, setMl] = useState(String(base.ml));
  const [weight, setWeight] = useState('');
  const [dose, setDose] = useState('');
  const [rate, setRate] = useState('');
  const [driver, setDriver] = useState<'dose' | 'rate'>('dose');

  const choose = (id: string) => {
    const d = INFUSIONS.find(x => x.id === id) || INFUSIONS[0];
    setDrugId(id);
    setAmount(String(d.amount));
    setMl(String(d.ml));
    setDose('');
    setRate('');
  };

  const inf = { ...base, amount: num(amount), ml: num(ml) };
  const w = num(weight);
  const needsWeight = base.dose === 'mcg/kg/min';
  const valid = inf.amount > 0 && inf.ml > 0 && (!needsWeight || w > 0);
  const conc = inf.amountUnit === 'U' ? inf.amount / inf.ml : (inf.amount * 1000) / inf.ml;
  const outRate = valid && driver === 'dose' && dose ? infusionRate(inf, num(dose), w) : NaN;
  const outDose = valid && driver === 'rate' && rate ? infusionDose(inf, num(rate), w) : NaN;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
        Fármaco
        <select className={inputCls} value={drugId} onChange={e => choose(e.target.value)}>
          {INFUSIONS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Cantidad ({base.amountUnit})<input className={inputCls} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">En (mL)<input className={inputCls} inputMode="decimal" value={ml} onChange={e => setMl(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">Peso (kg)<input className={inputCls} inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder={needsWeight ? 'Necesario' : 'Opcional'} /></label>
      </div>
      <p className="text-[11px] text-slate-500">
        Concentración: <b>{isFinite(conc) ? `${fmt(conc)} ${base.amountUnit === 'U' ? 'U/mL' : 'mcg/mL'}` : '—'}</b>. Preparación habitual editable: use la de su institución.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
          Dosis ({base.dose})
          <input className={`${inputCls} ${driver === 'dose' ? 'ring-2 ring-teal-600/30' : ''}`} inputMode="decimal" value={driver === 'dose' ? dose : fmt(outDose, 3)} onChange={e => { setDriver('dose'); setDose(e.target.value); }} placeholder="Ej.: 0,1" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
          Velocidad (mL/h)
          <input className={`${inputCls} ${driver === 'rate' ? 'ring-2 ring-teal-600/30' : ''}`} inputMode="decimal" value={driver === 'rate' ? rate : fmt(outRate, 1)} onChange={e => { setDriver('rate'); setRate(e.target.value); }} placeholder="Ej.: 5" />
        </label>
      </div>
      {base.id === 'insulina' && w > 0 ? (
        <button type="button" onClick={() => { setDriver('dose'); setDose(String(Math.round(w * 0.1 * 10) / 10).replace('.', ',')); }} className="text-left text-xs font-semibold text-teal-700">
          Usar 0,1 U/kg/h = {fmt(w * 0.1, 1)} U/h
        </button>
      ) : null}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-sm">
        <div className="font-semibold text-slate-900">{base.name}</div>
        <div className="text-slate-600 text-xs mt-0.5">Rango de referencia: {base.range}</div>
        {needsWeight && !(w > 0) ? <div className="text-amber-700 text-xs mt-1">Cargue el peso para calcular.</div> : null}
      </div>
      {valid && (driver === 'dose' ? isFinite(outRate) : isFinite(outDose)) ? (
        <ResultBox r={driver === 'dose' ? { main: `${fmt(outRate, 1)} mL/h`, detail: `${dose} ${base.dose} de ${base.name.toLowerCase()}.` } : { main: `${fmt(outDose, 3)} ${base.dose}`, detail: `${rate} mL/h de ${base.name.toLowerCase()}.` }} />
      ) : null}
    </div>
  );
};

/** Botón flotante con las calculadoras de las especialidades del médico. */
export const CalculatorsPanel: React.FC<{ onSaveProfile: (p: DoctorProfile) => void }> = ({ onSaveProfile }) => {
  const profile = useDoctor();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [editSpecs, setEditSpecs] = useState(false);
  const specs = (profile.calcSpecialties?.length ? profile.calcSpecialties : DEFAULT_SPECS) as Specialty[];

  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent).detail as string;
      setOpen(true);
      setEditSpecs(false);
      setCurrent(id || null);
    };
    window.addEventListener('careapp:calc', h);
    return () => window.removeEventListener('careapp:calc', h);
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const mine = CALCULATORS.filter(c => c.specialties.some(x => specs.includes(x)));
    const pool = s ? CALCULATORS : mine;
    return pool.filter(c => !s || (c.name + ' ' + c.short).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(s));
  }, [q, specs]);
  const showInfusions = specs.some(s => s === 'uti' || s === 'clinica') || /goteo|inotrop|insulin|vasoact|noradren|dopamin|dobutam/i.test(q);

  const calc = CALCULATORS.find(c => c.id === current);
  const toggleSpec = (s: Specialty) => {
    const next = specs.includes(s) ? specs.filter(x => x !== s) : [...specs, s];
    onSaveProfile({ ...profile, calcSpecialties: next });
  };

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        className="boton-calculadoras fixed z-[60] right-4 bottom-[calc(76px+env(safe-area-inset-bottom))] sm:right-6 sm:bottom-6 h-14 w-14 rounded-full bg-teal-700 hover:bg-teal-800 text-white shadow-lg shadow-teal-900/20 flex items-center justify-center print:hidden"
        aria-label="Calculadoras médicas"
        title="Calculadoras médicas"
      >
        {open ? <X size={24} /> : <CalcIcon size={24} />}
      </button>
      {open ? (
        <div className="fixed z-[59] inset-x-0 bottom-0 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[420px] max-h-[85vh] sm:max-h-[75vh] bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden print:hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
            {current || editSpecs ? (
              <button onClick={() => { setCurrent(null); setEditSpecs(false); }} className="p-1 -ml-1 text-slate-500 hover:text-slate-900" aria-label="Volver"><ArrowLeft size={20} /></button>
            ) : null}
            <h2 className="font-display font-bold text-slate-900 flex-1 truncate">
              {editSpecs ? 'Mis especialidades' : current === INFUSION_ID ? 'Goteo de inotrópicos e insulina' : calc ? calc.name : 'Calculadoras'}
            </h2>
            {!current && !editSpecs ? (
              <button onClick={() => setEditSpecs(true)} className="p-1 text-slate-500 hover:text-teal-700" title="Elegir especialidades" aria-label="Elegir especialidades"><Settings2 size={19} /></button>
            ) : null}
            <button onClick={() => setOpen(false)} className="p-1 text-slate-500 hover:text-slate-900 sm:hidden" aria-label="Cerrar"><X size={20} /></button>
          </div>
          <div className="overflow-auto p-4 flex-1">
            {editSpecs ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-slate-500">Se muestran las calculadoras de las especialidades que marques. El buscador encuentra todas.</p>
                {SPECIALTIES.map(([id, label]) => (
                  <label key={id} className="flex items-center gap-2.5 text-sm bg-slate-50 rounded-xl px-3 py-2.5 cursor-pointer">
                    <input type="checkbox" className="accent-teal-700 h-4 w-4" checked={specs.includes(id)} onChange={() => toggleSpec(id)} />
                    {label}
                  </label>
                ))}
              </div>
            ) : current === INFUSION_ID ? (
              <InfusionCalc />
            ) : calc ? (
              <CalcForm key={calc.id} calc={calc} />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                  <input className={inputCls + ' pl-9'} placeholder="Buscar: IMC, Wells, sodio…" value={q} onChange={e => setQ(e.target.value)} />
                </div>
                <div className="flex flex-col divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {showInfusions ? (
                    <button onClick={() => setCurrent(INFUSION_ID)} className="text-left px-3.5 py-2.5 hover:bg-teal-50/60 flex items-center gap-2">
                      <Syringe size={16} className="text-teal-700 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900">Goteo de inotrópicos, vasoactivos e insulina</span>
                    </button>
                  ) : null}
                  {list.map(c => (
                    <button key={c.id} onClick={() => setCurrent(c.id)} className="text-left px-3.5 py-2.5 hover:bg-teal-50/60">
                      <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                    </button>
                  ))}
                  {!list.length && !showInfusions ? <div className="px-3.5 py-3 text-sm text-slate-500">Sin resultados.</div> : null}
                </div>
              </div>
            )}
          </div>
          <p className="px-4 py-2 border-t border-slate-100 text-[10.5px] text-slate-400 leading-snug">Resultados orientativos con fórmulas publicadas. Verifique siempre con el criterio clínico y los protocolos de su institución.</p>
        </div>
      ) : null}
    </>
  );
};
