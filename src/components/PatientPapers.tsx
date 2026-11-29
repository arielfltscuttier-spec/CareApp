import React, { useState } from 'react';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { useDoctor } from '../config/doctor';
import { todayStr } from '../utils/format';
import { DocHeader, PatientBox, DocFooter } from './documents/DocParts';
import { posology } from './documents/ClinicalDocument';
import { DocumentModal } from './DocumentModal';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, fmt, level, refText, shortDate, aStage, gStage } from '../data/labs';
import type { LabColumn } from '../data/labs';
import { activePrograms, checkStatuses, contextFor, followupsOf } from '../data/programs';
import { latestPregnancy, gestationalDays } from '../data/specialtyForms';
import { dxKey } from '../utils/episodes';
import { REFERRAL_TARGETS, referralTargetsFor } from '../data/referrals';
import type { ReferralTarget } from '../data/referrals';
import { doctorSpecialties } from '../config/specialties';

/**
 * Papeles para el paciente, armados con sus datos:
 *  - Mi plan de salud (metas, remedios, próximos controles, qué ayuda y cuándo consultar, tomas en casa)
 *  - Evolución de laboratorio y signos (tabla por fecha de toma)
 *  - Derivación / interconsulta a cualquier otra especialidad, con contrarreferencia
 *  - Signos de alarma del embarazo (si tiene un embarazo cargado)
 */

const iso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const COLOR: Record<string, string> = { ok: '#d1fae5', near: '#fef3c7', far: '#fee2e2', none: 'transparent' };
const th: React.CSSProperties = { border: '1px solid #999', padding: '3px 5px', background: '#eef2f1', fontSize: '8.5pt', textAlign: 'left' };
const td: React.CSSProperties = { border: '1px solid #bbb', padding: '3px 5px', fontSize: '9pt', verticalAlign: 'top' };
const table: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', margin: '4px 0 8px' };

const lastValue = (cols: LabColumn[], key: string) => { for (let i = cols.length - 1; i >= 0; i--) if (cols[i].values[key] !== undefined) return { v: cols[i].values[key], date: cols[i].date }; return null; };
const currentMeds = (p: Patient) => {
  const last = [...(p.history || [])].sort((a, b) => Number(b.id) - Number(a.id))[0];
  return (last?.medications || []).filter(m => m.drug);
};
const dxNames = (p: Patient) => {
  const names = new Map<string, string>();
  for (const a of p.structuredAntecedents || []) names.set(dxKey({ code: a.code || '', name: a.name }), a.name);
  for (const h of p.history || []) for (const d of h.diagnoses || []) names.set(dxKey(d), d.name);
  return names;
};

/** Metas a mostrar: las propias del paciente y, si no tiene, las básicas que tengan dato. */
function goalRows(p: Patient) {
  const labs = collectLabColumns(p), vit = collectVitalColumns(p);
  const t = p.targets?.values || {};
  const keys = Object.keys(t).length ? Object.keys(t) : ['pas', 'pad', 'hba1c', 'ldl', 'weight', 'egfr'];
  return keys.map(k => {
    const d = ALL_DEFS[k];
    if (!d) return null;
    const last = lastValue(k in { pas: 1, pad: 1, pulse: 1, weight: 1, bmi: 1, waist: 1, capglu: 1, sat: 1 } ? vit : labs, k);
    const goal = refText(d, p.gender, t);
    if (!last && !t[k]) return null;
    return { label: d.label, unit: d.unit, goal, last, lvl: last ? level(d, last.v, p.gender, t) : 'none', decimals: d.decimals };
  }).filter(Boolean) as { label: string; unit: string; goal: string; last: { v: number; date: string } | null; lvl: string; decimals?: number }[];
}

function upcoming(p: Patient) {
  const out: { what: string; when: string; late: boolean }[] = [];
  const today = iso();
  for (const { def } of activePrograms(p)) {
    const fus = followupsOf(p, def.key);
    const ctx = contextFor(p, fus.at(-1)?.date || today);
    const comp = def.compute ? def.compute(fus.at(-1)?.values || {}, ctx) : [];
    for (const c of checkStatuses(p, def, today, Object.fromEntries(comp.map(x => [x.key, x])))) {
      if (c.state === 'ok') continue;
      out.push({ what: `${c.label} (${def.title})`, when: c.due ? shortDate(c.due) : 'lo antes posible', late: c.state === 'late' || c.state === 'never' });
    }
  }
  const nv = [...(p.history || [])].map(h => h.nextVisit).filter(Boolean).sort().at(-1);
  if (nv && nv >= today) out.unshift({ what: 'Próxima consulta', when: shortDate(nv), late: false });
  return out.slice(0, 10);
}

export const HealthPlanDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const goals = goalRows(p);
  const meds = currentMeds(p);
  const names = dxNames(p);
  const next = upcoming(p);
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mi plan de salud" date={todayStr()} />
      <PatientBox patient={p} />
      <div className="doc-h">Mis metas</div>
      {goals.length ? (
        <table style={table}><thead><tr><th style={th}>Qué</th><th style={th}>Mi meta</th><th style={th}>Cómo estoy</th><th style={th}>Fecha</th></tr></thead>
          <tbody>{goals.map(g => (
            <tr key={g.label}><td style={td}>{g.label}</td><td style={td}>{g.goal} {g.unit}</td>
              <td style={{ ...td, background: COLOR[g.lvl], fontWeight: 700 }}>{g.last ? `${fmt(g.last.v, g.decimals)} ${g.unit}` : '—'}</td>
              <td style={td}>{g.last ? shortDate(g.last.date) : ''}</td></tr>
          ))}</tbody></table>
      ) : <p className="doc-muted">Todavía no hay metas ni valores cargados.</p>}
      <p className="doc-small">Verde: en la meta · Amarillo: cerca · Rojo: lejos.</p>

      <div className="doc-h">Mis remedios</div>
      <table style={table}><thead><tr><th style={th}>Remedio</th><th style={th}>Cómo tomarlo</th><th style={th}>Para qué</th></tr></thead>
        <tbody>
          {meds.map((m, i) => (
            <tr key={i}><td style={td}><b>{m.drug}</b> {m.conc}</td><td style={td}>{posology(m)}</td><td style={td}>{(m.forDx || []).map(k => names.get(k) || '').filter(Boolean).join(', ')}</td></tr>
          ))}
          {Array.from({ length: Math.max(0, 4 - meds.length) }).map((_, i) => <tr key={`e${i}`}><td style={{ ...td, height: 20 }} /><td style={td} /><td style={td} /></tr>)}
        </tbody></table>

      <div className="doc-h">Mis próximos controles y estudios</div>
      <table style={table}><thead><tr><th style={th}>Qué</th><th style={th}>Cuándo</th></tr></thead>
        <tbody>
          {next.map((n, i) => <tr key={i}><td style={td}>{n.what}</td><td style={{ ...td, color: n.late ? '#b00020' : undefined, fontWeight: n.late ? 700 : 400 }}>{n.late && n.when !== 'lo antes posible' ? `vencido (${n.when})` : n.when}</td></tr>)}
          {Array.from({ length: Math.max(0, 3 - next.length) }).map((_, i) => <tr key={`e${i}`}><td style={{ ...td, height: 20 }} /><td style={td} /></tr>)}
        </tbody></table>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
        <div style={{ border: '1px solid #10b981', borderRadius: 6, padding: '6px 8px', background: '#f0fdf4' }}>
          <b style={{ fontSize: '9.5pt' }}>Lo que más me ayuda</b>
          <ul style={{ listStyle: 'disc', margin: '4px 0 0 16px', padding: 0, fontSize: '8.8pt' }}>
            <li>Tomar los remedios todos los días, aunque me sienta bien.</li>
            <li>Comer con poca sal: menos de 1 cucharadita (5 g) por día en total.</li>
            <li>Caminar o moverme 30 minutos, 5 días por semana.</li>
            <li>No fumar.</li>
            <li>No tomar antiinflamatorios (ibuprofeno, diclofenac) sin preguntar.</li>
            <li>Traer a cada consulta mis tomas de presión o azúcar.</li>
          </ul>
        </div>
        <div style={{ border: '1px solid #ef4444', borderRadius: 6, padding: '6px 8px', background: '#fef2f2' }}>
          <b style={{ fontSize: '9.5pt' }}>Consultar de inmediato si tengo</b>
          <ul style={{ listStyle: 'disc', margin: '4px 0 0 16px', padding: 0, fontSize: '8.8pt' }}>
            <li>Dolor o presión en el pecho, falta de aire.</li>
            <li>Debilidad o adormecimiento de un lado, cara torcida o dificultad para hablar.</li>
            <li>Presión de 180/110 o más con dolor de cabeza fuerte, visión borrosa o confusión.</li>
            <li>Azúcar menor de 70 que no mejora, o mayor de 300.</li>
            <li>Orino muy poco o me hincho de golpe.</li>
          </ul>
        </div>
      </div>

      <div className="doc-h" style={{ marginTop: 8 }}>Mis tomas en casa</div>
      <table style={table}><thead><tr>{['Fecha', 'Hora', 'Presión', 'Pulso', 'Azúcar', 'Fecha', 'Hora', 'Presión', 'Pulso', 'Azúcar'].map((h, i) => <th key={i} style={th}>{h}</th>)}</tr></thead>
        <tbody>{Array.from({ length: 6 }).map((_, i) => <tr key={i}>{Array.from({ length: 10 }).map((__, j) => <td key={j} style={{ ...td, height: 18 }} />)}</tr>)}</tbody></table>
      <p className="doc-small">Tómese la presión sentado, después de 5 minutos de descanso, con el brazo apoyado. Puede mandar una foto de esta hoja por WhatsApp.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export const EvolutionTableDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const t = p.targets?.values || {};
  const sections: [string, LabColumn[]][] = [['Signos vitales y medidas', collectVitalColumns(p)], ['Laboratorio (por fecha de toma)', collectLabColumns(p)]];
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Evolución" date={todayStr()} />
      <PatientBox patient={p} />
      {sections.map(([title, all]) => {
        const cols = all.slice(-8);
        const keys = Object.keys(ALL_DEFS).filter(k => cols.some(c => c.values[k] !== undefined));
        return (
          <div key={title}>
            <div className="doc-h">{title}</div>
            {!keys.length ? <p className="doc-muted">Sin datos.</p> : (
              <table style={table}><thead><tr><th style={th}>Análisis</th><th style={th}>Meta</th>{cols.map(c => <th key={c.date} style={{ ...th, textAlign: 'center' }}>{shortDate(c.date)}</th>)}</tr></thead>
                <tbody>{keys.map(k => { const d = ALL_DEFS[k]; return (
                  <tr key={k}><td style={td}>{d.label} <span style={{ color: '#777', fontSize: '7.5pt' }}>{d.unit}</span></td><td style={{ ...td, fontSize: '8pt' }}>{refText(d, p.gender, t)}</td>
                    {cols.map(c => { const v = c.values[k]; return <td key={c.date} style={{ ...td, textAlign: 'center', background: COLOR[level(d, v, p.gender, t)] }}>{v !== undefined ? fmt(v, d.decimals) : ''}</td>; })}</tr>
                ); })}</tbody></table>
            )}
            {all.length > 8 && <p className="doc-small">Se muestran las últimas 8 fechas de {all.length}.</p>}
          </div>
        );
      })}
      <p className="doc-small">Verde: en la meta o en rango · Amarillo: cerca · Rojo: lejos.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export interface ReferralChoice { target: string; otherName: string; reasons: string[]; otherReason: string; question: string; urgent: boolean; }

const diagnosesOf = (p: Patient) => Array.from(dxNames(p).values()).filter(Boolean);

export const ReferralDocument: React.FC<{ patient: Patient; profile: DoctorProfile; choice: ReferralChoice }> = ({ patient: p, profile, choice }) => {
  const t = REFERRAL_TARGETS.find(x => x.id === choice.target) || REFERRAL_TARGETS[0];
  const name = t.id === 'otra' ? (choice.otherName.trim() || '________________') : t.label;
  const labs = collectLabColumns(p), vit = collectVitalColumns(p);
  const lv = (k: string) => lastValue(labs, k);
  const pas = lastValue(vit, 'pas'), pad = lastValue(vit, 'pad'), wt = lastValue(vit, 'weight'), pulse = lastValue(vit, 'pulse'), sat = lastValue(vit, 'sat');
  const meds = currentMeds(p);
  const ant = (p.structuredAntecedents || []).map(x => x.name).join(', ') || p.antecedents || '';
  const dx = diagnosesOf(p);
  const adm = (p.admissions || []).filter(x => x.status === 'active').at(-1);
  const admTxt = adm ? `Internado/a desde el ${adm.date}${adm.sanatorium ? ` en ${adm.sanatorium}` : ''}${adm.room ? ` (${adm.room})` : ''}${adm.reason ? ` por ${adm.reason}` : ''}${adm.diagnoses?.length ? `. Diagnósticos de ingreso: ${adm.diagnoses.join('; ')}` : ''}.` : '';
  const box = (h: number) => <div style={{ border: '1px solid #cdd5dc', minHeight: h, padding: 4, fontSize: '9pt' }} />;
  const reasons = [...choice.reasons, ...(choice.otherReason.trim() ? [choice.otherReason.trim()] : [])];
  const labKeys = t.labs.filter(k => ALL_DEFS[k] && !(k in { pas: 1, pad: 1, pulse: 1, weight: 1, sat: 1 }));
  const rows = labKeys.map(k => ({ k, d: ALL_DEFS[k], x: lv(k) })).filter(r => r.x);
  // Nefrología: estadio KDIGO
  let stage = '';
  if (t.id === 'nefro') {
    const egfr = lv('egfr');
    const a = aStage({ acr: lv('acr')?.v, alb24: lv('alb24')?.v, upcr: lv('upcr')?.v, prot24: lv('prot24')?.v });
    stage = egfr ? `${gStage(egfr.v)} ${a}` : '';
  }
  const vitalsTxt = [
    pas && pad ? `PA ${fmt(pas.v, 0)}/${fmt(pad.v, 0)}` : '',
    pulse ? `FC ${fmt(pulse.v, 0)}` : '',
    sat && t.labs.includes('sat') ? `Sat ${fmt(sat.v, 0)} %` : '',
    wt ? `Peso ${fmt(wt.v, 1)} kg` : '',
  ].filter(Boolean).join(' · ');
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag={`Derivación a ${name}`} date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text"><b>Para:</b> Servicio de {name}{choice.urgent ? <b style={{ color: '#b91c1c' }}> · PREFERENTE / URGENTE</b> : ''}</p>
      <div className="doc-h">Motivo de la derivación</div>
      {reasons.length
        ? <ul style={{ listStyle: 'disc', margin: '2px 0 6px 18px', padding: 0, fontSize: '9.5pt' }}>{reasons.map(r => <li key={r}>{r}</li>)}</ul>
        : <p className="doc-text">{t.reasons.map(r => `☐ ${r}`).join(' · ')}{t.reasons.length ? ' · ' : ''}☐ Otro: ________</p>}
      <p className="doc-text"><b>Lo que necesito saber:</b> {choice.question}</p>{!choice.question.trim() && box(34)}
      <div className="doc-h">Resumen clínico</div>
      <p className="doc-text">
        {admTxt && <><b>Internación:</b> {admTxt}{'\n'}</>}
        {dx.length > 0 && <><b>Diagnósticos:</b> {dx.join('; ')}{'\n'}</>}
        <b>Antecedentes:</b> {ant || '—'}{p.allergies ? <>{'\n'}<b>Alergias:</b> {p.allergies}</> : null}
        {stage && <>{'\n'}<b>Estadio renal:</b> {stage}</>}
        {'\n'}<b>Últimos signos:</b> {vitalsTxt || '____'}
      </p>
      {rows.length > 0 && (
        <table style={table}><thead><tr><th style={th}>Laboratorio</th><th style={th}>Último valor</th><th style={th}>Fecha</th></tr></thead>
          <tbody>{rows.map(({ k, d, x }) => <tr key={k}><td style={td}>{d.label}</td><td style={td}>{`${fmt(x!.v, d.decimals)} ${d.unit || ''}`}</td><td style={td}>{shortDate(x!.date)}</td></tr>)}</tbody></table>
      )}
      <p className="doc-text"><b>Remedios actuales:</b> {meds.length ? meds.map(m => `${m.drug} ${m.conc}`.trim() + (posology(m) ? ` (${posology(m)})` : '')).join('; ') : '—'}</p>
      <DocFooter profile={profile} />
      <div className="doc-h" style={{ marginTop: 14 }}>Contrarreferencia (la completa {t.id === 'otra' ? 'el especialista' : `el servicio de ${name}`})</div>
      <table style={table}><tbody>
        {['Diagnóstico', ...t.answer, 'Estudios pedidos', 'Cambios de remedios', 'Seguimiento: ☐ vuelve conmigo ☐ control compartido ☐ sigue con usted · Próximo control __/__/__', 'Volver a derivar si'].map(l => <tr key={l}><td style={{ ...td, width: '34%', fontWeight: 700 }}>{l}</td><td style={{ ...td, height: 26 }} /></tr>)}
      </tbody></table>
      <p className="doc-text" style={{ marginTop: 18 }}>Firma y sello del especialista: ______________________ Fecha __/__/____</p>
    </div>
  );
};

const ReferralPanel: React.FC<{ choice: ReferralChoice; setChoice: (c: ReferralChoice) => void; targets: ReferralTarget[] }> = ({ choice, setChoice, targets }) => {
  const t = targets.find(x => x.id === choice.target) || targets[0];
  const toggle = (r: string) => setChoice({ ...choice, reasons: choice.reasons.includes(r) ? choice.reasons.filter(x => x !== r) : [...choice.reasons, r] });
  return (
    <div className="space-y-3 text-sm">
      <label className="block">
        <span className="font-semibold text-slate-700">¿A qué especialidad?</span>
        <select className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5" value={choice.target}
          onChange={e => setChoice({ ...choice, target: e.target.value, reasons: [] })}>
          {targets.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
      {t.id === 'otra' && <input className="w-full border border-slate-300 rounded-lg px-2 py-1.5" placeholder="Nombre de la especialidad" value={choice.otherName} onChange={e => setChoice({ ...choice, otherName: e.target.value })} />}
      {t.reasons.length > 0 && (
        <div>
          <div className="font-semibold text-slate-700 mb-1">Motivo (marcá uno o más)</div>
          <div className="flex flex-wrap gap-1.5">
            {t.reasons.map(r => (
              <button key={r} type="button" onClick={() => toggle(r)}
                className={'px-2 py-1 rounded-full border text-xs ' + (choice.reasons.includes(r) ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400')}>{r}</button>
            ))}
          </div>
        </div>
      )}
      <input className="w-full border border-slate-300 rounded-lg px-2 py-1.5" placeholder="Otro motivo" value={choice.otherReason} onChange={e => setChoice({ ...choice, otherReason: e.target.value })} />
      <label className="block">
        <span className="font-semibold text-slate-700">Lo que necesito saber</span>
        <textarea rows={3} className="mt-1 w-full border border-slate-300 rounded-lg px-2 py-1.5" placeholder="Ej.: ¿ajusto la dosis? ¿puede operarse?" value={choice.question} onChange={e => setChoice({ ...choice, question: e.target.value })} />
      </label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={choice.urgent} onChange={e => setChoice({ ...choice, urgent: e.target.checked })} /> Preferente / urgente</label>
      <p className="text-xs text-slate-500">Diagnósticos, antecedentes, últimos signos, análisis útiles para esa especialidad y remedios se completan solos con la ficha. Si dejás el motivo vacío, sale con casillas para marcar a mano.</p>
    </div>
  );
};

export const PregnancyAlarmDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const preg = latestPregnancy((p.specForms || []).filter(r => !r.deleted));
  const g = preg ? gestationalDays(preg.values, new Date()) : null;
  const fpp = g ? `${String(g.fpp.getDate()).padStart(2, '0')}/${String(g.fpp.getMonth() + 1).padStart(2, '0')}/${g.fpp.getFullYear()}` : '';
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mi embarazo" date={todayStr()} />
      <PatientBox patient={p} />
      {g && <p className="doc-text" style={{ fontSize: '11pt' }}><b>Hoy estoy de {Math.floor(g.days / 7)} semanas y {Math.round(g.days % 7)} {Math.round(g.days % 7) === 1 ? "día" : "días"}.</b> Fecha probable de parto: <b>{fpp}</b></p>}
      <div style={{ border: '2px solid #ef4444', borderRadius: 8, padding: '8px 10px', background: '#fef2f2', marginTop: 6 }}>
        <b style={{ fontSize: '11pt' }}>Ir a la guardia de inmediato si tengo:</b>
        <ul style={{ listStyle: 'disc', margin: '6px 0 0 18px', padding: 0, fontSize: '10pt', lineHeight: 1.5 }}>
          <li>Sangrado por la vagina.</li>
          <li>Pérdida de líquido por la vagina.</li>
          <li>Dolor de cabeza fuerte, visión borrosa o lucecitas.</li>
          <li>Dolor fuerte en la boca del estómago.</li>
          <li>Hinchazón de golpe de la cara o las manos.</li>
          <li>El bebé se mueve menos o no se mueve.</li>
          <li>Fiebre.</li>
          <li>Contracciones dolorosas antes de las 37 semanas.</li>
        </ul>
      </div>
      <div style={{ border: '1px solid #10b981', borderRadius: 8, padding: '8px 10px', background: '#f0fdf4', marginTop: 8 }}>
        <b>Lo que me cuida</b>
        <ul style={{ listStyle: 'disc', margin: '6px 0 0 18px', padding: 0, fontSize: '9.5pt' }}>
          <li>Ir a todos los controles y traer este carné.</li>
          <li>Tomar el hierro y el ácido fólico todos los días.</li>
          <li>Vacunas: Tdpa desde las 20 semanas e influenza.</li>
          <li>No fumar ni tomar alcohol. No tomar remedios sin consultar.</li>
          <li>Comer carne bien cocida, lavar frutas y verduras.</li>
        </ul>
      </div>
      <DocFooter profile={profile} />
    </div>
  );
};

export type PaperId = 'plan' | 'evolucion' | 'derivacion' | 'embarazo';

export const PatientPapersModal: React.FC<{ patient: Patient; onClose: () => void; initialTab?: PaperId }> = ({ patient, onClose, initialTab = 'plan' }) => {
  const profile = useDoctor();
  const hasPreg = !!latestPregnancy((patient.specForms || []).filter(r => !r.deleted));
  const targets = referralTargetsFor(doctorSpecialties(profile));
  const [choice, setChoice] = useState<ReferralChoice>({ target: targets[0]?.id || 'otra', otherName: '', reasons: [], otherReason: '', question: '', urgent: false });
  const tabs = [
    { id: 'plan', label: 'Mi plan de salud' },
    { id: 'evolucion', label: 'Evolución (laboratorio y signos)' },
    { id: 'derivacion', label: 'Derivación a otra especialidad' },
    ...(hasPreg ? [{ id: 'embarazo', label: 'Mi embarazo: signos de alarma' }] : []),
  ];
  const [tab, setTab] = useState<PaperId>(initialTab);
  const doc = tab === 'plan' ? <HealthPlanDocument patient={patient} profile={profile} />
    : tab === 'evolucion' ? <EvolutionTableDocument patient={patient} profile={profile} />
    : tab === 'derivacion' ? <ReferralDocument patient={patient} profile={profile} choice={choice} />
    : <PregnancyAlarmDocument patient={patient} profile={profile} />;
  const tgt = REFERRAL_TARGETS.find(x => x.id === choice.target);
  const label = tab === 'derivacion' ? `Derivación a ${tgt?.id === 'otra' ? (choice.otherName || 'especialista') : tgt?.label || ''}` : tabs.find(t => t.id === tab)?.label || '';
  return (
    <DocumentModal
      title="Papeles para el paciente"
      subtitle={patient.fullName}
      onClose={onClose}
      tabs={tabs}
      activeTab={tab}
      onTab={id => setTab(id as PaperId)}
      document={doc}
      sidePanel={tab === 'derivacion' ? <ReferralPanel choice={choice} setChoice={setChoice} targets={targets} /> : undefined}
      fileTitle={`${label} - ${patient.fullName}`}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: label }}
    />
  );
};
