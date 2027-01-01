import React, { useMemo, useState } from 'react';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { useDoctor, useLetterhead } from '../config/doctor';
import { todayRef } from '../config/letterhead';
import { CONTROLS, PACKAGE_SECTIONS, buildPackage, dxChoices, dxText, printedDx } from '../data/homePackage';
import type { PackControl, PackDx, PackMed, PackageData, PackageDraft, PackageVisit } from '../data/homePackage';
import { GENERAL_TIPS } from '../data/homePlan';
import { metabolicGoalRows } from '../data/metabolicGoals';
import { fmt, shortDate } from '../data/labs';
import { tr } from '../i18n';
import { todayStr } from '../utils/format';
import { DocumentModal } from './DocumentModal';
import { DocHeader, LetterFoot, PatientBox } from './documents/DocParts';
import { MetabolicGoalsTable } from './MetabolicGoalsDocs';
import { COLOR, blankRows, goalRows, table, td, th } from './PatientPapers';

const NOTE = 'Hoja informativa para el paciente. No reemplaza la receta ni la indicación médica.';
const BLANK = '________';

/** Un apartado: el título no queda solo al final de una página. */
const Block: React.FC<{ title: string; id: string; children: React.ReactNode }> = ({ title, id, children }) => (
  <div className="doc-keep" data-testid={`paquete-${id}`}><div className="doc-h">{title}</div>{children}</div>
);
const DxLine: React.FC<{ label: string; list: PackDx[]; names: boolean }> = ({ label, list, names }) => (list.length ? (
  <p className="doc-text"><b>{label}:</b>{' '}{list.map((x, i) => <React.Fragment key={i}>{i ? '; ' : ''}<span>{dxText(x, names)}</span></React.Fragment>)}</p>
) : null);

const Contact: React.FC<{ profile: DoctorProfile }> = ({ profile }) => {
  const lh = useLetterhead();
  const rows = lh ? [lh.title || lh.name, ...(lh.lines || '').split('\n')] : [profile.name, [profile.address, profile.city].filter(Boolean).join(', '), profile.phone ? `Tel: ${profile.phone}` : '', profile.email];
  return <p className="doc-text">{rows.map(x => (x || '').trim()).filter(Boolean).join('\n')}</p>;
};

/** Pie sin firma ni sello: es una hoja informativa, no un documento formal. */
const Foot: React.FC<{ profile: DoctorProfile }> = ({ profile }) => (
  <LetterFoot profile={profile}><div className="doc-footer" style={{ marginTop: 10, paddingTop: 5 }}><div>{NOTE}</div><div style={{ textAlign: 'right' }}><b>{profile.name}</b></div></div></LetterFoot>
);

/** Renglones por hoja: con más de 14 sigue en otra, que lleva de nuevo los datos y los títulos de las columnas. */
const logSheets = (rows: number) => (rows > 14 ? [14, rows - 14] : [rows]);

/** El paquete completo: una hoja que puede seguir en varias páginas y, si hay mediciones, la hoja para anotar aparte. */
export const HomePackageDocument: React.FC<{ data: PackageData; draft: PackageDraft; profile: DoctorProfile }> = ({ data, draft: d, profile }) => {
  const p = data.patient;
  const on = d.sections;
  const dx = printedDx(data, d);
  const meds = d.meds.filter(m => m.on && m.name.trim());
  const controls = d.controls.filter(c => c.on);
  const metab = data.metabolic;
  const goals = on.metas && !metab && (data.generalGoals || Object.keys(p.targets?.values || {}).length) ? goalRows(p) : [];
  const names = d.showDxNames;
  return (
    <>
      <div className="doc-sheet doc-flow" data-testid="paquete">
        <DocHeader profile={profile} tag="Para llevar a casa" date={todayStr()} />
        <PatientBox patient={p} />
        {on.resumen && (d.summary.trim() || dx.visit.length > 0) && <Block title="Resumen de la consulta" id="resumen">
          <p className="doc-text" data-notr>{d.summary.trim()}</p>
          <DxLine label="Diagnóstico" list={dx.visit} names={names} />
        </Block>}
        {dx.antecedents.length > 0 && <Block title="Mis antecedentes" id="antecedentes"><DxLine label="Antecedentes" list={dx.antecedents} names={names} /></Block>}
        {dx.stays.length > 0 && <Block title="Internaciones" id="internaciones">
          {dx.stays.map(x => <div key={x.id}><p className="doc-text">{x.text}</p><DxLine label="Diagnóstico" list={x.dx} names={names} /></div>)}
        </Block>}
        {on.remedios && meds.length > 0 && <Block title="Mis remedios" id="remedios">
          <table style={table}><thead><tr><th style={th}>Remedio</th>{d.showDose && <th style={th}>Cuánto</th>}<th style={th}>Horario</th></tr></thead>
            <tbody>{meds.map((m, i) => (
              <tr key={i}><td style={{ ...td, fontSize: '11pt', fontWeight: 700 }}>{m.name}</td>{d.showDose && <td style={{ ...td, fontSize: '11pt' }}>{m.dose}</td>}
                <td style={{ ...td, fontSize: '11pt' }}>{m.when.trim() || BLANK}</td></tr>
            ))}</tbody></table>
          <p className="doc-small">{d.showDose ? 'La concentración y por cuántos días tomarlo están en su receta.' : 'Cuánto tomar y por cuántos días está en su receta.'}</p>
        </Block>}
        {on.indicaciones && d.advice.trim() && <Block title="Lo que tengo que hacer" id="indicaciones">
          {data.adviceDate && <p className="doc-small">{`Indicado el ${data.adviceDate}`}</p>}
          <p className="doc-text" data-notr>{d.advice.trim()}</p>
        </Block>}
        {on.metas && metab && <Block title="Mis metas" id="metas"><MetabolicGoalsTable patient={p} compact /></Block>}
        {goals.length > 0 && <Block title="Mis metas" id="metas">
          <table style={table}><thead><tr><th style={th}>Qué</th><th style={th}>Mi meta</th><th style={th}>Cómo estoy</th><th style={th}>Fecha</th></tr></thead>
            <tbody>{goals.map(g => (
              <tr key={g.label}><td style={td}>{g.label}</td><td style={td}>{g.goal} {g.unit}</td>
                <td style={{ ...td, background: COLOR[g.lvl], fontWeight: 700 }}>{g.last ? `${fmt(g.last.v, g.decimals)} ${g.unit}` : '—'}</td>
                <td style={td}>{g.last ? shortDate(g.last.date) : ''}</td></tr>
            ))}</tbody></table>
          <p className="doc-small">Verde: en la meta · Amarillo: cerca · Rojo: lejos.</p>
        </Block>}
        {on.procedimientos && d.procedures.trim() && <Block title="Procedimientos realizados y cuidados" id="procedimientos"><p className="doc-text" data-notr>{d.procedures.trim()}</p></Block>}
        {/* El pie va junto con lo último: nunca queda solo en otra página. */}
        <div className="doc-keep">
        <div style={{ display: 'grid', gridTemplateColumns: on.proxima && on.contacto ? '1fr 1fr' : '1fr', gap: 16 }}>
        {on.proxima && <Block title="Próxima consulta" id="proxima"><p className="doc-text" style={{ fontSize: '12pt', fontWeight: 700 }}>{d.next.trim() || '____ / ____ / ______'}</p></Block>}
        {on.contacto && <Block title="Contacto del consultorio" id="contacto"><Contact profile={profile} /></Block>}
        </div>
        <Foot profile={profile} />
        </div>
      </div>
      {controls.length > 0 && logSheets(d.logRows).map((rows, n) => (
        <div key={n} className="doc-sheet doc-flow" data-testid="paquete-controles">
          <DocHeader profile={profile} tag="Mi control en casa" date={todayStr()} />
          <PatientBox patient={p} />
          {n === 0 && <>
            <p className="doc-text">Anote cada vez que se mide. Traiga esta hoja a la próxima consulta.</p>
            <table style={table}><thead><tr><th style={th}>Qué mido</th><th style={th}>Último valor</th><th style={th}>Mi meta</th><th style={{ ...th, width: '48%' }}>Cómo anotarlo y cuándo llamar</th></tr></thead>
              <tbody>{controls.map(c => { const measured = CONTROLS.find(x => x.id === c.id)!.keys.length > 0; return (
                <tr key={c.id}><td style={{ ...td, fontWeight: 700 }}>{c.label}</td>
                  <td style={td}>{c.last ? <>{c.last}<div style={{ fontSize: '8pt', color: '#555' }}>{c.lastDate}</div></> : '—'}</td>
                  <td style={td}>{c.goal.trim() || (measured ? BLANK : '—')}</td><td style={td}>{c.note}</td></tr>
              ); })}</tbody></table>
          </>}
          <div className="doc-h">Mis mediciones</div>
          <table className="doc-rows" style={table}><thead><tr><th style={{ ...th, width: '12%' }}>Fecha</th><th style={{ ...th, width: '9%' }}>Hora</th>{controls.map(c => <th key={c.id} style={th}>{c.id === 'otro' ? c.label : CONTROLS.find(x => x.id === c.id)!.column}</th>)}<th style={{ ...th, width: '20%' }}>Notas</th></tr></thead>
            <tbody>{blankRows(rows, controls.length + 3, 24)}</tbody></table>
          <Foot profile={profile} />
        </div>
      ))}
    </>
  );
};

// ---------------------------------------------------------------
const input = 'w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-sm';
const Check: React.FC<{ checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; testid?: string }> = ({ checked, onChange, children, testid }) => (
  <label className="flex items-start gap-2 py-1.5 font-semibold text-slate-800 cursor-pointer"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={checked} onChange={e => onChange(e.target.checked)} data-testid={testid} /><span className="min-w-0 break-words">{children}</span></label>
);
/** En el celular los apartados empiezan cerrados para llegar antes a la vista previa. */
const wide = () => { try { return window.matchMedia('(min-width: 768px)').matches; } catch { return true; } };
const Group: React.FC<{ title: string; open?: boolean; children: React.ReactNode }> = ({ title, open, children }) => (
  <details open={open} className="rounded-xl ring-1 ring-slate-200 bg-white"><summary className="cursor-pointer px-3 py-2.5 text-sm font-bold text-slate-900">{title}</summary><div className="px-3 pb-3 space-y-1.5">{children}</div></details>
);
const Warn: React.FC<{ children: React.ReactNode; testid?: string }> = ({ children, testid }) => <p className="text-xs text-amber-900 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2" data-testid={testid}>{children}</p>;
const Area: React.FC<{ label: string; rows?: number; value: string; onChange: (v: string) => void }> = ({ label, rows = 3, value, onChange }) => (
  <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">{label}</span><textarea rows={rows} className={input} value={value} onChange={e => onChange(e.target.value)} /></label>
);

/** Lo que el médico tiene que saber antes de entregarlo: datos que faltan o que no se imprimen. */
export function packageWarnings(data: PackageData, d: PackageDraft): { id: string; title: string; text: string }[] {
  const out: { id: string; title: string; text: string }[] = [];
  const add = (id: string, title: string, l: string[]) => { if (l.length) out.push({ id, title, text: l.join('; ') }); };
  if (data.pregnant) add('embarazo', 'La ficha indica embarazo: no se ponen metas ni avisos generales de adulto.', [tr('Escriba usted las metas que correspondan.')]);
  const choices = dxChoices(data, d).filter(c => !d.hidden.includes(c.key)).flatMap(c => c.items);
  if (!d.showDxNames) add('sin-codigo', 'Sin código CIE-10, no salen mientras no muestre el nombre:', choices.filter(x => !x.code).map(x => x.name));
  if (d.sections.antecedentes) {
    add('por-confirmar', 'No incluye lo que falta confirmar:', data.toConfirm);
    add('a-mano', 'No incluye los antecedentes escritos a mano:', data.freeText ? [data.freeText] : []);
  }
  if (d.sections.remedios) {
    add('sin-horario', 'Sin horario en la ficha, sale una línea para completar:', d.meds.filter(m => m.on && m.name.trim() && !m.when.trim()).map(m => m.name));
    if (d.showDose) add('sin-dosis', 'Sin dosis en la ficha:', d.meds.filter(m => m.on && m.name.trim() && !m.dose.trim()).map(m => m.name));
    add('terminados', 'No incluye recetas que ya terminaron:', data.ended.map(e => `${e.name} (${e.date})`));
  }
  if (d.sections.proxima && !d.next.trim()) add('sin-fecha', 'Sin fecha de próxima consulta, sale en blanco.', data.lateNext ? [`${tr('La última indicada ya pasó')}: ${data.lateNext}`] : ['']);
  // Si el médico cambió una de las dos metas de azúcar, que no salgan distintas en el mismo PDF.
  const glu = d.sections.metas && data.metabolic ? metabolicGoalRows(data.patient).find(r => r.key === 'glu') : undefined;
  const home = d.controls.find(c => c.id === 'glicemia');
  const range = (t: string) => (t.match(/\d+/g) || []).slice(0, 2).join('-');
  if (glu && home?.on && home.goal.trim() && range(glu.goal) !== range(home.goal)) add('metas-distintas', 'Revise la meta de azúcar: la tabla de metas y el control en casa usan valores distintos.', [`${glu.goal} / ${home.goal}`]);
  add('sin-meta', 'Sin meta cargada, sale una línea para completar:', d.controls.filter(c => c.on && !c.goal.trim() && CONTROLS.find(x => x.id === c.id)!.keys.length).map(c => tr(c.label)));
  return out;
}

export const HomePackagePanel: React.FC<{ data: PackageData; draft: PackageDraft; onChange: (d: PackageDraft) => void }> = ({ data, draft: d, onChange }) => {
  const set = (x: Partial<PackageDraft>) => onChange({ ...d, ...x });
  const setMed = (i: number, x: Partial<PackMed>) => set({ meds: d.meds.map((m, j) => (j === i ? { ...m, ...x } : m)) });
  const setControl = (i: number, x: Partial<PackControl>) => set({ controls: d.controls.map((c, j) => (j === i ? { ...c, ...x } : c)) });
  const flip = (l: string[], x: string) => (l.includes(x) ? l.filter(y => y !== x) : [...l, x]);
  const choices = dxChoices(data, d);
  const warns = packageWarnings(data, d);
  return (
    <div className="space-y-2.5 text-sm" data-testid="panel-paquete">
      <Group title="¿Qué mostrar?" open>
        {PACKAGE_SECTIONS.map(x => <Check key={x.id} checked={d.sections[x.id]} onChange={v => set({ sections: { ...d.sections, [x.id]: v } })} testid={`casilla-${x.id}`}>{x.label}</Check>)}
        <p className="text-xs text-slate-500">Lo que no tiene datos no se imprime.</p>
      </Group>
      {warns.length > 0 && <div className="space-y-1.5" data-testid="paquete-avisos">{warns.map(w => <Warn key={w.id} testid={`aviso-${w.id}`}><b>{w.title}</b> <span>{w.text}</span></Warn>)}</div>}
      {d.sections.remedios && <Group title="Medicamentos" open={wide()}>
        {!d.meds.length && <p className="text-slate-500">Nada registrado</p>}
        {d.meds.map((m, i) => (
          <div key={i} className="border-b border-slate-100 pb-2 last:border-0" data-testid="paquete-remedio">
            <Check checked={m.on} onChange={on => setMed(i, { on })}>{m.name}</Check>
            {m.ask && <p className="text-xs text-amber-900 mb-1">{m.ask}</p>}
            {m.on && <div className="grid grid-cols-2 gap-1.5">
              <input className={input} aria-label="Nombre del medicamento" value={m.name} onChange={e => setMed(i, { name: e.target.value })} />
              <input className={input} aria-label="Horario" placeholder="Horario" value={m.when} onChange={e => setMed(i, { when: e.target.value })} />
              {d.showDose && <input className={input + ' col-span-2'} aria-label="Cuánto tomar" placeholder="Cuánto tomar" value={m.dose} onChange={e => setMed(i, { dose: e.target.value })} />}
            </div>}
          </div>
        ))}
        {d.meds.length > 0 && <Check checked={d.showDose} onChange={showDose => set({ showDose })} testid="mostrar-dosis">Mostrar cuánto tomar</Check>}
      </Group>}
      <Group title="Controles en casa" open={wide()}>
        {d.controls.map((c, i) => (
          <div key={c.id} className="border-b border-slate-100 pb-1.5 last:border-0">
            <Check checked={c.on} onChange={on => setControl(i, { on })} testid={`control-${c.id}`}>{CONTROLS[i].label}</Check>
            {c.on && <div className="space-y-1.5">
              {c.id === 'otro' && <input className={input} aria-label="Nombre del control" value={c.label} onChange={e => setControl(i, { label: e.target.value })} />}
              {CONTROLS[i].keys.length > 0 && <>
                <p className="text-xs text-slate-500"><span>Último valor</span>{': '}<span>{c.last ? `${c.last} (${c.lastDate})` : '—'}</span></p>
                <input className={input} aria-label="Meta" placeholder="Meta" value={c.goal} onChange={e => setControl(i, { goal: e.target.value })} /></>}
              <textarea rows={2} className={input} aria-label="Cómo anotarlo y cuándo llamar" placeholder="Cómo anotarlo y cuándo llamar" value={c.note} onChange={e => setControl(i, { note: e.target.value })} />
            </div>}
          </div>
        ))}
        {d.controls.some(c => c.on) && <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><span>Renglones para anotar</span>
          <select className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white" value={d.logRows} onChange={e => set({ logRows: Number(e.target.value) })}>{[7, 14, 21, 30].map(n => <option key={n}>{n}</option>)}</select></label>}
      </Group>
      {(choices.length > 0 || data.stays.length > 0) && <Group title="Diagnósticos e internaciones" open={wide()}>
        {choices.length > 0 && <Check checked={d.showDxNames} onChange={showDxNames => set({ showDxNames })} testid="mostrar-nombres">Mostrar nombre completo</Check>}
        {choices.map(c => <Check key={c.key} checked={!d.hidden.includes(c.key)} onChange={() => set({ hidden: flip(d.hidden, c.key) })}>{c.items.map((x, i) => <React.Fragment key={i}>{i ? '; ' : ''}<span>{dxText(x, true)}</span></React.Fragment>)}</Check>)}
        {choices.length > 0 && <p className="text-xs text-slate-500">El código no oculta del todo el diagnóstico: cualquiera puede buscarlo. Desmarque el que no deba salir.</p>}
        {data.stays.map(x => <Check key={x.id} checked={d.stays.includes(x.id)} onChange={() => set({ stays: flip(d.stays, x.id) })} testid="paquete-internacion"><span>Internación</span>{': '}<span>{x.text}</span></Check>)}
      </Group>}
      <Group title="Textos" open={wide()}>
        {d.sections.resumen && <Area label="Resumen de la consulta" rows={4} value={d.summary} onChange={summary => set({ summary })} />}
        {d.sections.indicaciones && <><Area label="Indicación higiénico-dietética" rows={5} value={d.advice} onChange={advice => set({ advice })} />
          {data.generalGoals && !GENERAL_TIPS.every(t => d.advice.includes(tr(t))) && <button type="button" className="text-xs font-bold text-blue-700 underline" onClick={() => set({ advice: [d.advice.trim(), ...GENERAL_TIPS.map(t => tr(t)).filter(t => !d.advice.includes(t))].filter(Boolean).join('\n') })}>Agregar consejos generales</button>}</>}
        {d.sections.procedimientos && <Area label="Procedimientos realizados y cuidados" value={d.procedures} onChange={procedures => set({ procedures })} />}
        {d.sections.proxima && <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Próxima consulta</span><input className={input} value={d.next} onChange={e => set({ next: e.target.value })} /></label>}
      </Group>
      <p className="text-xs text-slate-500">Sale de la ficha. Los cambios valen solo para este paquete. La receta, la indicación, los certificados y los consentimientos se imprimen aparte.</p>
    </div>
  );
};

export const HomePackageModal: React.FC<{ patient: Patient; consult?: PackageVisit | null; onClose: () => void }> = ({ patient, consult, onClose }) => {
  const profile = useDoctor();
  // Se arma una vez al abrir: lo que el médico corrige no se pierde si la ficha se sincroniza por detrás.
  const first = useMemo(() => buildPackage(patient, consult), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(first.draft);
  return (
    <DocumentModal
      title="Paquete para el paciente"
      subtitle={patient.fullName}
      onClose={onClose}
      document={<HomePackageDocument data={first.data} draft={draft} profile={profile} />}
      place={first.data.visit ? { placeId: first.data.visit.placeId } : todayRef()}
      sidePanel={<HomePackagePanel data={first.data} draft={draft} onChange={setDraft} />}
      fileTitle={`Para llevar a casa - ${patient.fullName}`}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: 'sus indicaciones para llevar a casa' }}
    />
  );
};
