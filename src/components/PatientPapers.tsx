import React, { useMemo, useState } from 'react';
import type { ClinicalDiagnosis, Medication, Patient } from '../types/clinical';
import { doseHours, doseSlots, homeTasks, planEnded, planGoalsDate, planGoalsText, planMeds } from '../data/homePlan';
import type { PlanConsult } from '../data/homePlan';
import type { DoctorProfile } from '../config/doctor';
import { useDoctor } from '../config/doctor';
import { todayStr } from '../utils/format';
import { ClinicalSummaryDocument } from './documents/ClinicalSummaryDocument';
import { clinicalSummary, currentPlan } from '../data/clinicalSummary';
import { DocHeader, PatientBox, DocFooter } from './documents/DocParts';
import { posology } from './documents/ClinicalDocument';
import { DocumentModal } from './DocumentModal';
import { todayRef } from '../config/letterhead';
import { ALL_DEFS, collectLabColumns, collectVitalColumns, fmt, level, refText, shortDate, aStage, gStage } from '../data/labs';
import type { LabColumn } from '../data/labs';
import { activePrograms, checkStatuses, contextFor, followupsOf } from '../data/programs';
import { latestPregnancy, gestationalDays } from '../data/specialtyForms';
import { antStatus } from '../data/problemStatus';
import { dxKey, isStandingAntecedent } from '../utils/episodes';
import { VACCINES_BR, VACCINES_PY, MILESTONES, ageMonths } from '../data/vaccines';
import { REFERRAL_TARGETS, referralTargetsFor } from '../data/referrals';
import type { ReferralTarget } from '../data/referrals';
import { doctorSpecialties } from '../config/specialties';
import { isMetabolicPatient } from '../data/metabolicGoals';
import { DosePlanTable, FeelingSheet, MetabolicGoalsPage, MetabolicGoalsTable } from './MetabolicGoalsDocs';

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

/** Tabla única de remedios: qué tomar, cuánto, a qué hora y para qué (sin repetir la indicación aparte). */
export const MedsPlanTable: React.FC<{ meds: Medication[]; names: Map<string, string>; minRows?: number }> = ({ meds, names, minRows = 3 }) => {
  const heads = ['☀ Mañana', 'Mediodía', 'Tarde', '☾ Noche'];
  return (
    <table style={table} data-testid="plan-remedios"><thead><tr><th style={th}>Remedio</th><th style={th}>Cuánto</th>{heads.map(h => <th key={h} style={{ ...th, textAlign: 'center' }}>{h}</th>)}<th style={th}>Horario</th><th style={th}>Para qué</th></tr></thead>
      <tbody>
        {meds.map((m, i) => {
          const s = doseSlots(m.freq);
          const hours = doseHours(m.freq);
          return (
            <tr key={i}>
              <td style={td}><b>{m.drug}</b> {m.conc}{m.duration ? <div style={{ fontSize: '8pt', color: '#555' }}>{posology({ ...m, dose: '', freq: '' })}</div> : null}</td>
              <td style={td}>{m.dose}{(!s || !hours.length) && m.freq ? <div style={{ fontSize: '8pt' }}>{m.freq}</div> : null}</td>
              {[0, 1, 2, 3].map(j => <td key={j} style={{ ...td, textAlign: 'center', fontSize: '12pt' }}>{s ? (s[j] ? '✔' : '') : ''}</td>)}
              <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap' }}>{hours.join(' · ')}</td>
              <td style={td}>{(m.forDx || []).map(k => names.get(k) || '').filter(Boolean).join(', ')}</td>
            </tr>
          );
        })}
        {blankRows(Math.max(0, minRows - meds.length), 8)}
      </tbody></table>
  );
};

/**
 * Hoja "Mi control en casa": el paciente anota sus tomas y marca cada día si cumplió.
 * Al volver, el médico le saca una foto y la app la carga en la ficha (marcado "En casa").
 */
export const HomeControlSheet: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null }> = ({ patient: p, profile, consult }) => {
  const tasks = homeTasks(p, consult);
  const days = 7;
  return (
    <div className="doc-sheet doc-flow" data-testid="control-en-casa">
      <DocHeader profile={profile} tag="Mi control en casa" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text">Anote cada día lo que mide y marque <b>✔ si lo hizo</b> o <b>✘ si no lo hizo</b>. Traiga esta hoja a la consulta: su médico le saca una foto y queda guardada en su ficha.</p>
      <div className="doc-h">Mis mediciones</div>
      <table style={table}><thead><tr>{['Fecha', 'Hora', 'Presión (máx/mín)', 'Pulso', 'Azúcar', 'Peso (kg)', 'Cómo me sentí / notas'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{blankRows(10, 7, 22)}</tbody></table>
      <div className="doc-h">¿Lo hice? (✔ sí · ✘ no)</div>
      <table style={table}><thead>
        <tr><th style={th}>Fecha →</th>{Array.from({ length: days }).map((_, i) => <th key={i} style={{ ...th, width: '9%', textAlign: 'center', color: '#888', fontWeight: 400 }}>__/__</th>)}</tr>
      </thead>
        <tbody>
          {tasks.map(t => <tr key={t}><td style={td}>{t}</td>{Array.from({ length: days }).map((_, i) => <td key={i} style={{ ...td, height: 20 }} />)}</tr>)}
          {blankRows(2, days + 1)}
        </tbody></table>
      <p className="doc-small">Presión: sentado, después de 5 minutos de descanso, con el brazo apoyado. Azúcar: anote si fue en ayunas o después de comer. Si algún día no tomó un remedio, márquelo con ✘: ayuda a su médico a ajustar el tratamiento.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export const HealthPlanDocument: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null; withHomeSheet?: boolean }> = ({ patient: p, profile, consult, withHomeSheet = true }) => {
  const goals = goalRows(p);
  const meds = planMeds(p, consult);
  const names = dxNames(p);
  for (const d of consult?.diagnoses || []) names.set(dxKey(d), d.name);
  const next = upcoming(p);
  if (consult?.nextVisit && !next.some(n => n.what === 'Próxima consulta')) next.unshift({ what: 'Próxima consulta', when: shortDate(consult.nextVisit), late: false });
  const indications = planGoalsText(p, consult);
  const goalsDate = planGoalsDate(p, consult);
  const metab = isMetabolicPatient(p, consult);
  return (
    <>
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mi plan de salud" date={todayStr()} />
      <PatientBox patient={p} />
      <div className="doc-h">Mis metas</div>
      {metab ? <MetabolicGoalsTable patient={p} compact /> : goals.length ? (
        <table style={table}><thead><tr><th style={th}>Qué</th><th style={th}>Mi meta</th><th style={th}>Cómo estoy</th><th style={th}>Fecha</th></tr></thead>
          <tbody>{goals.map(g => (
            <tr key={g.label}><td style={td}>{g.label}</td><td style={td}>{g.goal} {g.unit}</td>
              <td style={{ ...td, background: COLOR[g.lvl], fontWeight: 700 }}>{g.last ? `${fmt(g.last.v, g.decimals)} ${g.unit}` : '—'}</td>
              <td style={td}>{g.last ? shortDate(g.last.date) : ''}</td></tr>
          ))}</tbody></table>
      ) : <p className="doc-muted">Todavía no hay metas ni valores cargados.</p>}
      {!metab && <p className="doc-small">Verde: en la meta · Amarillo: cerca · Rojo: lejos.</p>}

      <div className="doc-h">Mis remedios y cómo tomarlos</div>
      <MedsPlanTable meds={meds} names={names} />
      {metab && <DosePlanTable patient={p} consult={consult} />}

      {indications ? (<>
        <div className="doc-h">Lo que tengo que hacer</div>
        {goalsDate && goalsDate !== todayStr() ? <p className="doc-small">{`Indicado el ${goalsDate}`}</p> : null}
        <p className="doc-text" style={{ whiteSpace: 'pre-line' }}>{indications}</p>
      </>) : null}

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
            <li>Llenar la hoja "Mi control en casa" y traerla a cada consulta.</li>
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
      <DocFooter profile={profile} />
    </div>
    {withHomeSheet ? <HomeControlSheet patient={p} profile={profile} consult={consult} /> : null}
    </>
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

export interface ReferralChoice {
  target: string; otherName: string; reasons: string[]; otherReason: string; question: string; urgent: boolean;
  /** Remisión por (CIE-10). */
  reasonDx?: ClinicalDiagnosis[];
  /** Otras patologías del paciente (CIE-10). */
  otherDx?: ClinicalDiagnosis[];
  /** Resumen clínico (borrador automático o de la IA, corregido por el médico). */
  summary?: string;
  /** Estudios y resultados que se mandan, uno por línea. */
  studies?: string[];
}

const diagnosesOf = (p: Patient) => Array.from(dxNames(p).values()).filter(Boolean);

export const ReferralDocument: React.FC<{ patient: Patient; profile: DoctorProfile; choice: ReferralChoice }> = ({ patient: p, profile, choice }) => {
  const t = REFERRAL_TARGETS.find(x => x.id === choice.target) || REFERRAL_TARGETS[0];
  const name = t.id === 'otra' ? (choice.otherName.trim() || '________________') : t.label;
  const labs = collectLabColumns(p), vit = collectVitalColumns(p);
  const lv = (k: string) => lastValue(labs, k);
  const pas = lastValue(vit, 'pas'), pad = lastValue(vit, 'pad'), wt = lastValue(vit, 'weight'), pulse = lastValue(vit, 'pulse'), sat = lastValue(vit, 'sat');
  // Remedios: los de la última receta; si hoy no se recetó nada, los de la receta anterior o los tratamientos de sus antecedentes.
  let meds = currentMeds(p);
  if (!meds.length) meds = ([...(p.history || [])].sort((a, b) => Number(b.id) - Number(a.id)).find(h => (h.medications || []).some(m => m.drug))?.medications || []).filter(m => m.drug);
  const antMeds = (p.structuredAntecedents || []).filter(a => isStandingAntecedent(a) && a.treatment && a.medication).map(a => a.medication!.trim());
  const ant = (p.structuredAntecedents || []).filter(isStandingAntecedent).map(x => x.name).join(', ') || p.antecedents || '';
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
      <DocHeader profile={profile} tag={`Interconsulta a ${name}`} date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text"><b>Para:</b> Servicio de {name}{choice.urgent ? <b style={{ color: '#b91c1c' }}> · PREFERENTE / URGENTE</b> : ''}</p>
      {(choice.reasonDx || []).length > 0 && (
        <p className="doc-text" style={{ fontSize: '10.5pt' }}><b>Remisión por:</b> {(choice.reasonDx || []).map(d => (d.code ? `${d.code} - ${d.name}` : d.name)).join('; ')}</p>
      )}
      {(reasons.length > 0 || !(choice.reasonDx || []).length) && <div className="doc-h">Motivo de la derivación</div>}
      {reasons.length
        ? <ul style={{ listStyle: 'disc', margin: '2px 0 6px 18px', padding: 0, fontSize: '9.5pt' }}>{reasons.map(r => <li key={r}>{r}</li>)}</ul>
        : (choice.reasonDx || []).length ? null : <p className="doc-text">{t.reasons.map(r => `☐ ${r}`).join(' · ')}{t.reasons.length ? ' · ' : ''}☐ Otro: ________</p>}
      <p className="doc-text"><b>Lo que necesito saber:</b> {choice.question}</p>{!choice.question.trim() && box(34)}
      <div className="doc-h">Resumen clínico</div>
      {choice.summary?.trim()
        ? <p className="doc-text" style={{ whiteSpace: 'pre-wrap' }}>{choice.summary.trim()}{admTxt && !/internad/i.test(choice.summary) ? <>{'\n'}<b>Internación:</b> {admTxt}</> : null}</p>
        : (
          <p className="doc-text">
            {admTxt && <><b>Internación:</b> {admTxt}{'\n'}</>}
            {dx.length > 0 && <><b>Diagnósticos:</b> {dx.join('; ')}{'\n'}</>}
            <b>Antecedentes:</b> {ant || '—'}
            {'\n'}<b>Últimos signos:</b> {vitalsTxt || '____'}
          </p>
        )}
      {choice.otherDx !== undefined && (
        <>
          <div className="doc-h">Antecedentes patológicos (CIE-10)</div>
          {choice.otherDx.length
            ? <ul style={{ listStyle: 'disc', margin: '2px 0 6px 18px', padding: 0, fontSize: '9.5pt' }}>{choice.otherDx.map(d => <li key={d.code + d.name}>{d.code ? <b>{d.code}</b> : null}{d.code ? ' - ' : ''}{d.name}</li>)}</ul>
            : <p className="doc-text">Sin otras patologías registradas.</p>}
        </>
      )}
      {(p.allergies || stage) && (
        <p className="doc-text">
          {p.allergies ? <><b>Alergias:</b> {p.allergies}</> : null}
          {stage && <>{p.allergies ? '\n' : ''}<b>Estadio renal:</b> {stage}</>}
        </p>
      )}
      {choice.studies !== undefined ? (
        <>
          <div className="doc-h">Estudios</div>
          {choice.studies.length
            ? <ul style={{ listStyle: 'disc', margin: '2px 0 6px 18px', padding: 0, fontSize: '9.5pt' }}>{choice.studies.map((x, i) => <li key={i} style={/ANORMAL/.test(x) ? { fontWeight: 700 } : undefined}>{x}</li>)}</ul>
            : <p className="doc-text">Sin estudios cargados.</p>}
        </>
      ) : rows.length > 0 && (
        <table style={table}><thead><tr><th style={th}>Laboratorio</th><th style={th}>Último valor</th><th style={th}>Fecha</th></tr></thead>
          <tbody>{rows.map(({ k, d, x }) => <tr key={k}><td style={td}>{d.label}</td><td style={td}>{`${fmt(x!.v, d.decimals)} ${d.unit || ''}`}</td><td style={td}>{shortDate(x!.date)}</td></tr>)}</tbody></table>
      )}
      <p className="doc-text"><b>Remedios actuales:</b> {meds.length ? meds.map(m => `${m.drug} ${m.conc}`.trim() + (posology(m) ? ` (${posology(m)})` : '')).join('; ') : antMeds.length ? antMeds.join('; ') : '—'}</p>
      <DocFooter profile={profile} />
      <div className="doc-h" style={{ marginTop: 14 }}>Contrarreferencia (la completa {t.id === 'otra' ? 'el especialista' : `el servicio de ${name}`})</div>
      <table style={table}><tbody>
        {['Diagnóstico', ...t.answer, 'Estudios pedidos', 'Cambios de remedios', 'Seguimiento: ☐ vuelve conmigo ☐ control compartido ☐ sigue con usted · Próximo control __/__/__', 'Volver a derivar si'].map(l => <tr key={l}><td style={{ ...td, width: '34%', fontWeight: 700 }}>{l}</td><td style={{ ...td, height: 26 }} /></tr>)}
      </tbody></table>
      <p className="doc-text" style={{ marginTop: 18 }}>Firma y sello del especialista: ______________________ Fecha __/__/____</p>
    </div>
  );
};

export const ReferralPanel: React.FC<{ choice: ReferralChoice; setChoice: (c: ReferralChoice) => void; targets: ReferralTarget[] }> = ({ choice, setChoice, targets }) => {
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

// ---------------------------------------------------------------------------
// Hojas sueltas para adultos: metas, presión en casa, azúcar en casa, horario de remedios
// ---------------------------------------------------------------------------
const box = (border: string, bg: string): React.CSSProperties => ({ border: `1px solid ${border}`, borderRadius: 6, padding: '6px 8px', background: bg, marginTop: 6 });
const ul: React.CSSProperties = { listStyle: 'disc', margin: '4px 0 0 16px', padding: 0, fontSize: '9pt', lineHeight: 1.45 };
const blankRows = (n: number, cols: number, h = 20) => Array.from({ length: n }).map((_, i) => <tr key={`b${i}`}>{Array.from({ length: cols }).map((__, j) => <td key={j} style={{ ...td, height: h }} />)}</tr>);

/**
 * "Mis metas": con obesidad o síndrome metabólico, la hoja de metas metabólicas (gráfico del peso, logros,
 * inicio → ahora → meta, remedios de la indicación y plan de dosis). Siempre va con la hoja semanal
 * "Cómo me siento con el tratamiento", que se carga en la ficha con una foto.
 */
export const GoalsDocument: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null }> = ({ patient: p, profile, consult }) => {
  const meds = planMeds(p, consult);
  const names = dxNames(p);
  for (const d of consult?.diagnoses || []) names.set(dxKey(d), d.name);
  const medsTable = <MedsPlanTable meds={meds} names={names} minRows={meds.length ? 1 : 3} />;
  if (isMetabolicPatient(p, consult)) return (
    <>
      <MetabolicGoalsPage patient={p} profile={profile} consult={consult} meds={medsTable} />
      <FeelingSheet patient={p} profile={profile} consult={consult} />
    </>
  );
  const goals = goalRows(p);
  return (
    <>
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mis metas" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text">Estas son las metas que acordamos. Cuanto más cerca esté de ellas, más se protegen su corazón, sus riñones, sus ojos y su cerebro.</p>
      <table style={table}><thead><tr><th style={th}>Qué</th><th style={th}>Mi meta</th><th style={th}>Cómo estoy</th><th style={th}>Fecha</th><th style={th}>Próxima vez</th></tr></thead>
        <tbody>
          {goals.map(g => (
            <tr key={g.label}><td style={td}><b>{g.label}</b></td><td style={td}>{g.goal} {g.unit}</td>
              <td style={{ ...td, background: COLOR[g.lvl], fontWeight: 700 }}>{g.last ? `${fmt(g.last.v, g.decimals)} ${g.unit}` : '—'}</td>
              <td style={td}>{g.last ? shortDate(g.last.date) : ''}</td><td style={td} /></tr>
          ))}
          {blankRows(Math.max(2, 6 - goals.length), 5)}
        </tbody></table>
      <p className="doc-small">Verde: en la meta · Amarillo: cerca · Rojo: lejos. La columna "Próxima vez" es para anotar el valor del próximo control.</p>
      <div className="doc-h">Mis remedios y cómo tomarlos</div>
      {medsTable}
      <div style={box('#10b981', '#f0fdf4')}>
        <b>Lo que me acerca a mis metas</b>
        <ul style={ul}>
          <li>Tomar los remedios todos los días a la misma hora, aunque me sienta bien.</li>
          <li>Poca sal (menos de 1 cucharadita por día en total), pocos azúcares y harinas, más verduras y frutas.</li>
          <li>Moverme 30 minutos, 5 días por semana (caminar cuenta).</li>
          <li>No fumar. Alcohol: lo menos posible.</li>
          <li>Dormir 7 a 8 horas.</li>
        </ul>
      </div>
      <div style={{ ...box('#cbd5e1', '#fff'), minHeight: 60 }}><b>Mi compromiso hasta el próximo control:</b></div>
      <DocFooter profile={profile} />
    </div>
    <FeelingSheet patient={p} profile={profile} consult={consult} />
    </>
  );
};

export const HomeBpDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const t = p.targets?.values || {};
  const goal = t.pas || t.pad ? `${refText(ALL_DEFS.pas, p.gender, p.targets?.values)} / ${refText(ALL_DEFS.pad, p.gender, p.targets?.values)}` : 'menos de 135/85';
  const days = Array.from({ length: 7 }, (_, i) => `Día ${i + 1}`);
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mi presión en casa" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text"><b>Mi meta en casa:</b> {goal} mmHg. Durante 7 días, tómese la presión <b>2 veces a la mañana</b> (antes del desayuno y de los remedios) y <b>2 veces a la noche</b> (antes de cenar), con 1 minuto entre cada toma.</p>
      <table style={table}>
        <thead>
          <tr><th style={th} rowSpan={2}>Día</th><th style={th} rowSpan={2}>Fecha</th><th style={{ ...th, textAlign: 'center' }} colSpan={2}>Mañana 1ª</th><th style={{ ...th, textAlign: 'center' }} colSpan={2}>Mañana 2ª</th><th style={{ ...th, textAlign: 'center' }} colSpan={2}>Noche 1ª</th><th style={{ ...th, textAlign: 'center' }} colSpan={2}>Noche 2ª</th></tr>
          <tr>{Array.from({ length: 4 }).flatMap((_, i) => [<th key={`p${i}`} style={th}>Presión</th>, <th key={`f${i}`} style={th}>Pulso</th>])}</tr>
        </thead>
        <tbody>{days.map(d => <tr key={d}><td style={{ ...td, fontWeight: 700 }}>{d}</td>{Array.from({ length: 9 }).map((_, j) => <td key={j} style={{ ...td, height: 24 }} />)}</tr>)}</tbody>
      </table>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={box('#0ea5e9', '#f0f9ff')}>
          <b>Cómo tomarla bien</b>
          <ul style={ul}>
            <li>Sentado, espalda apoyada, piernas sin cruzar, 5 minutos de descanso antes.</li>
            <li>Brazo apoyado en la mesa a la altura del corazón, manguito sobre la piel.</li>
            <li>Sin café, mate, cigarrillo ni ejercicio 30 minutos antes. Vejiga vacía.</li>
            <li>No hablar ni mirar el celular mientras mide.</li>
            <li>Anotar lo que marca el aparato, aunque parezca raro.</li>
          </ul>
        </div>
        <div style={box('#ef4444', '#fef2f2')}>
          <b>Ir a la guardia si</b>
          <ul style={ul}>
            <li>La presión es de 180/110 o más y tengo dolor de pecho, falta de aire, dolor de cabeza fuerte, visión borrosa, confusión o debilidad de un lado.</li>
            <li>La presión es menor de 90/60 y estoy mareado o me desmayo.</li>
          </ul>
          <p style={{ fontSize: '8.5pt', margin: '4px 0 0' }}>Si está en 180/110 sin síntomas: repita en 15 minutos sentado y, si sigue igual, llame a su médico.</p>
        </div>
      </div>
      <p className="doc-small">Traiga esta hoja a la consulta o mándele una foto por WhatsApp. Su médico calcula el promedio sin contar el primer día.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export const HomeGlucoseDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const cols = ['Ayunas', '2 h desayuno', 'Antes almuerzo', '2 h almuerzo', 'Antes cena', '2 h cena', 'Al acostarse'];
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mi azúcar en casa" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text"><b>Mis metas:</b> en ayunas y antes de comer <b>80 a 130 mg/dl</b> · 2 horas después de comer <b>menos de 180 mg/dl</b>. Su médico le marca en qué momentos medir: ☐ todas ☐ solo ayunas ☐ ayunas y 2 h después de una comida ☐ otro: ________</p>
      <table style={table}>
        <thead><tr><th style={th}>Fecha</th>{cols.map(c => <th key={c} style={{ ...th, fontSize: '8pt' }}>{c}</th>)}<th style={{ ...th, fontSize: '8pt' }}>Insulina / notas</th></tr></thead>
        <tbody>{blankRows(14, 9, 22)}</tbody>
      </table>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={box('#f59e0b', '#fffbeb')}>
          <b>Si el azúcar está en menos de 70 (hipoglucemia)</b>
          <ul style={ul}>
            <li>Tomar enseguida 15 g de azúcar: ½ vaso de jugo o gaseosa común, o 3 cucharaditas de azúcar en agua.</li>
            <li>Medir de nuevo a los 15 minutos. Si sigue en menos de 70, repetir.</li>
            <li>Cuando mejore, comer algo (pan, galletitas) si falta más de 1 hora para la comida.</li>
          </ul>
        </div>
        <div style={box('#ef4444', '#fef2f2')}>
          <b>Llamar a su médico o ir a la guardia si</b>
          <ul style={ul}>
            <li>Tiene menos de 70 que no mejora, o se desmaya o está confundido.</li>
            <li>Tiene más de 300 dos veces seguidas, o más de 250 con vómitos, mucha sed o respiración rápida.</li>
            <li>Está enfermo y no puede comer: no suspenda la insulina sin consultar.</li>
          </ul>
        </div>
      </div>
      <p className="doc-small">Lávese las manos antes de pincharse. Anote también si comió distinto, hizo ejercicio o estuvo enfermo. Traiga esta hoja o el aparato a la consulta.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export const MedsScheduleDocument: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null }> = ({ patient: p, profile, consult }) => {
  const meds = planMeds(p, consult);
  const names = dxNames(p);
  const heads = ['☀ Mañana', 'Mediodía', 'Tarde', '☾ Noche'];
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Mis remedios" date={todayStr()} />
      <PatientBox patient={p} />
      <table style={table}>
        <thead><tr><th style={th}>Remedio</th><th style={th}>Para qué</th><th style={th}>Cuánto</th>{heads.map(h => <th key={h} style={{ ...th, textAlign: 'center' }}>{h}</th>)}</tr></thead>
        <tbody>
          {meds.map((m, i) => {
            const s = doseSlots(m.freq);
            return (
              <tr key={i}>
                <td style={td}><b>{m.drug}</b> {m.conc}{m.duration ? <div style={{ fontSize: '8pt', color: '#555' }}>durante {m.duration}</div> : null}</td>
                <td style={td}>{(m.forDx || []).map(k => names.get(k) || '').filter(Boolean).join(', ')}</td>
                <td style={td}>{m.dose}{!s && m.freq ? <div style={{ fontSize: '8pt' }}>{m.freq}</div> : null}</td>
                {[0, 1, 2, 3].map(j => <td key={j} style={{ ...td, textAlign: 'center', fontSize: '12pt' }}>{s ? (s[j] ? '✔' : '') : '☐'}</td>)}
              </tr>
            );
          })}
          {blankRows(Math.max(2, 8 - meds.length), 7, 24)}
        </tbody>
      </table>
      <div style={box('#0ea5e9', '#f0f9ff')}>
        <b>Para no olvidarme</b>
        <ul style={ul}>
          <li>Tomarlos siempre a la misma hora; ayuda dejarlos junto al cepillo de dientes o usar una alarma.</li>
          <li>Si me olvidé una toma, tomarla cuando me acuerde, salvo que falte poco para la siguiente. Nunca tomar doble.</li>
          <li>No dejarlos aunque me sienta bien. Si me cae mal alguno, avisar antes de suspenderlo.</li>
          <li>Traer esta hoja y las cajas de los remedios a cada consulta.</li>
        </ul>
      </div>
      <DocFooter profile={profile} />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Hojas para pediatría: carné de vacunas, desarrollo y estímulo, signos de alarma y fiebre
// ---------------------------------------------------------------------------
const dateAt = (birth: string | undefined, months: number) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birth || '');
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1 + months, +m[3]);
};
const dd = (d: Date | null) => d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : '';
const isoDd = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? `${m[3]}/${m[2]}/${m[1]}` : 'sí'; };

export const VaccineCardDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const rec = (p.specForms || []).filter(r => !r.deleted && r.formId === 'ped-vacunas').sort((a, b) => String(b.editedAt || '').localeCompare(String(a.editedAt || '')))[0];
  const v = rec?.values || {};
  const country = (v.pais as string) || (profile.country === 'BR' ? 'BR' : 'PY');
  const list = country === 'BR' ? VACCINES_BR : VACCINES_PY;
  const age = ageMonths(p.birthDate);
  const rows = list.map(d => {
    const done = v[d.id] as string | undefined;
    const lost = !done && age !== null && d.maxMonths !== undefined && age >= d.maxMonths;
    const late = !done && !lost && age !== null && d.months + 1 <= age;
    return { d, done, lost, late, when: dateAt(p.birthDate, d.months) };
  });
  const next = rows.filter(r => !r.done && !r.lost && !r.late).sort((a, b) => a.d.months - b.d.months)[0];
  const late = rows.filter(r => r.late);
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Carné de vacunas" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text">Calendario {country === 'BR' ? 'de Brasil (PNI 2026)' : 'de Paraguay (PAI 2026)'}.
        {late.length > 0 && <><br /><b style={{ color: '#b00020' }}>Vacunas atrasadas: {late.map(r => r.d.name).join(', ')}. Llévelo/a al vacunatorio lo antes posible.</b></>}
        {next && <><br /><b>Próxima vacuna:</b> {rows.filter(r => r.d.months === next.d.months && !r.done && !r.lost).map(r => r.d.name).join(', ')} — {next.d.age}{next.when ? ` (desde el ${dd(next.when)})` : ''}.</>}
      </p>
      <table style={table}><thead><tr><th style={th}>Edad</th><th style={th}>Vacuna</th><th style={th}>Fecha sugerida</th><th style={th}>Aplicada</th></tr></thead>
        <tbody>{rows.map(({ d, done, lost, late, when }) => (
          <tr key={d.id}>
            <td style={td}>{d.age}</td>
            <td style={{ ...td, fontWeight: late ? 700 : 400, color: late ? '#b00020' : lost ? '#888' : undefined }}>{d.name}{lost ? ' (ya no corresponde por la edad)' : ''}</td>
            <td style={td}>{dd(when)}</td>
            <td style={{ ...td, background: done ? '#d1fae5' : late ? '#fee2e2' : undefined }}>{done ? `✔ ${isoDd(done)}` : late ? 'ATRASADA' : ''}</td>
          </tr>
        ))}</tbody></table>
      <p className="doc-small">La vacuna de la gripe se repite todos los años. Lleve siempre la libreta oficial del niño o la niña al vacunatorio: este carné es un resumen y no la reemplaza.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

/** Ideas para estimular en casa, por etapa (orientativas). */
const STIMULATE: { upTo: number; tips: string[] }[] = [
  { upTo: 3, tips: ['Hablarle y cantarle mirándolo a la cara.', 'Ratitos boca abajo despierto, siempre vigilado.', 'Responder a su llanto: no se malcría a un bebé tan chico.'] },
  { upTo: 6, tips: ['Ofrecerle juguetes para agarrar y llevar a la boca (limpios y grandes).', 'Imitar sus sonidos y esperar que "conteste".', 'Ponerlo boca abajo para que se apoye en los brazos.'] },
  { upTo: 12, tips: ['Jugar a esconderse y aparecer.', 'Sentarlo en el piso con juguetes alrededor; dejarlo gatear seguro.', 'Nombrar las cosas y las personas; leerle cuentos con dibujos.'] },
  { upTo: 24, tips: ['Dejar que camine, trepe y explore en lugares seguros.', 'Darle crayones, cubos y recipientes para llenar y vaciar.', 'Pedirle cosas simples ("traé la pelota") y festejar cuando lo hace.'] },
  { upTo: 60, tips: ['Leer juntos todos los días y preguntarle sobre el cuento.', 'Juegos de correr, saltar, patear y andar en triciclo.', 'Dejarlo vestirse y comer solo; juegos con otros niños.', 'Pantallas: lo menos posible, nunca en la comida ni antes de dormir.'] },
  { upTo: 999, tips: ['Juegos con reglas, deportes y actividades al aire libre.', 'Leer, dibujar y recortar; conversar sobre su día.', 'Rutinas de sueño, tareas y pantallas con límites claros.'] },
];
const DEV_ALARM = ['No sonríe a los 3 meses.', 'No sostiene la cabeza a los 4 meses.', 'No se sienta sin apoyo a los 9 meses.', 'No dice ninguna palabra a los 16 meses o no camina a los 18 meses.', 'No arma frases de 2 palabras a los 2 años.', 'Pierde algo que ya sabía hacer (hablar, caminar, jugar), a cualquier edad.', 'No mira a los ojos, no responde a su nombre o no señala lo que quiere.'];

export const ChildDevelopmentDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const age = ageMonths(p.birthDate);
  const idx = age === null ? 0 : Math.max(0, MILESTONES.findIndex(m => m.months > age));
  const now = MILESTONES[Math.max(0, (idx === -1 ? MILESTONES.length : idx) - 1)] || MILESTONES[0];
  const next = idx >= 0 ? MILESTONES[idx] : undefined;
  const tips = STIMULATE.find(s => (age ?? 0) < s.upTo)?.tips || [];
  const rec = (p.specForms || []).filter(r => !r.deleted && r.formId === 'ped-hitos')[0];
  const v = rec?.values || {};
  const ageTxt = age === null ? '' : age < 24 ? `${age} ${age === 1 ? 'mes' : 'meses'}` : `${Math.floor(age / 12)} años`;
  const list = (m: typeof now) => <ul style={ul}>{m.items.map(i => <li key={i}>{v[`${m.group}|${i}`] ? '✔ ' : ''}{i}</li>)}</ul>;
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Su desarrollo" date={todayStr()} />
      <PatientBox patient={p} />
      {ageTxt && <p className="doc-text" style={{ fontSize: '11pt' }}><b>Hoy tiene {ageTxt}.</b></p>}
      <div style={{ display: 'grid', gridTemplateColumns: next ? '1fr 1fr' : '1fr', gap: 8 }}>
        <div style={box('#10b981', '#f0fdf4')}><b>Lo que ya suele hacer ({now.group})</b>{list(now)}</div>
        {next && <div style={box('#0ea5e9', '#f0f9ff')}><b>Lo que viene ({next.group})</b>{list(next)}</div>}
      </div>
      <div style={box('#a855f7', '#faf5ff')}>
        <b>Cómo ayudarlo/a en casa</b>
        <ul style={ul}>{tips.map(t => <li key={t}>{t}</li>)}<li>Mucho afecto, rutinas y tiempo de juego juntos: es lo que más ayuda.</li></ul>
      </div>
      <div style={box('#ef4444', '#fef2f2')}>
        <b>Consultar si</b>
        <ul style={ul}>{DEV_ALARM.map(t => <li key={t}>{t}</li>)}</ul>
      </div>
      <p className="doc-small">Cada niño tiene su ritmo: estas edades son orientativas (Libreta de Salud del Niño y la Niña, MSPBS 2024). Ante una duda, consulte.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export const ChildAlarmDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient: p, profile }) => {
  const age = ageMonths(p.birthDate);
  const wt = lastValue(collectVitalColumns(p), 'weight');
  const kg = wt?.v;
  const para = kg ? `${Math.round(kg * 10)} a ${Math.round(kg * 15)} mg` : '10 a 15 mg por kilo';
  const ibu = kg ? `${Math.round(kg * 5)} a ${Math.round(kg * 10)} mg` : '5 a 10 mg por kilo';
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Cuándo llevarlo a la guardia" date={todayStr()} />
      <PatientBox patient={p} />
      <div style={{ border: '2px solid #ef4444', borderRadius: 8, padding: '8px 10px', background: '#fef2f2' }}>
        <b style={{ fontSize: '11pt' }}>Ir a la guardia de inmediato si:</b>
        <ul style={{ ...ul, fontSize: '10pt' }}>
          <li>No puede tomar el pecho ni beber, o vomita todo lo que toma.</li>
          <li>Tiene convulsiones, está muy dormido, no reacciona o está muy irritable.</li>
          <li>Respira rápido o con esfuerzo, se le hunden las costillas, hace ruido al respirar o se pone morado.</li>
          {(age === null || age < 3) && <li><b>Tiene fiebre (38 °C o más) y es menor de 3 meses.</b></li>}
          <li>Tiene manchitas rojas o moradas en la piel que no se borran al apretar.</li>
          <li>Ojos hundidos, boca seca, llora sin lágrimas o no orina en 8 horas.</li>
          <li>Diarrea con sangre, o dolor de panza fuerte que no se le pasa.</li>
          <li>Se golpeó la cabeza y después vomita, está dormido o se comporta raro.</li>
        </ul>
      </div>
      <div style={box('#f59e0b', '#fffbeb')}>
        <b>Si tiene fiebre</b>
        <ul style={ul}>
          <li>Ropa liviana, ofrecer líquidos seguido. No abrigarlo ni bañarlo con alcohol.</li>
          <li>Paracetamol: <b>{para}</b> por toma, cada 6 horas si hace falta (máximo 4 tomas por día).{kg ? ` Peso usado: ${fmt(kg, 1)} kg.` : ''} En mL: ________</li>
          {(age === null || age >= 6) && <li>Ibuprofeno (desde los 6 meses): <b>{ibu}</b> por toma, cada 8 horas si hace falta. En mL: ________</li>}
          <li>Consultar si la fiebre dura más de 2 días (más de 1 día si es menor de 2 años), o vuelve después de haberse ido.</li>
        </ul>
      </div>
      <div style={box('#10b981', '#f0fdf4')}>
        <b>Lo que lo protege</b>
        <ul style={ul}>
          <li>Vacunas al día y controles del niño sano.</li>
          <li>Lavarse las manos antes de darle de comer y después de cambiarlo.</li>
          <li>Pecho exclusivo hasta los 6 meses, si es posible.</li>
          <li>Dormir boca arriba, en su cuna, sin almohadas ni peluches (bebés).</li>
          <li>Sillita en el auto, remedios y productos de limpieza fuera de su alcance.</li>
        </ul>
      </div>
      <p className="doc-small">Las dosis son orientativas: confirme con su médico la presentación (gotas o jarabe) y los mL exactos.</p>
      <DocFooter profile={profile} />
    </div>
  );
};

export type PaperId = 'resumen' | 'plan' | 'metas' | 'presion' | 'azucar' | 'remedios' | 'evolucion' | 'derivacion' | 'embarazo' | 'vacunas' | 'desarrollo' | 'alarma-nino';

const PAPER_LABEL: Record<PaperId, string> = {
  resumen: 'Resumen clínico completo', plan: 'Mi plan de salud y control en casa', metas: 'Mis metas y cómo me siento', presion: 'Presión en casa', azucar: 'Azúcar en casa', remedios: 'Mis remedios (horario)',
  evolucion: 'Evolución (laboratorio y signos)', derivacion: 'Derivación a otra especialidad', embarazo: 'Mi embarazo: signos de alarma',
  vacunas: 'Carné de vacunas', desarrollo: 'Desarrollo y cómo estimularlo', 'alarma-nino': 'Signos de alarma y fiebre',
};

/** Hojas que corresponden a este paciente según su edad. */
export function papersFor(p: Patient): PaperId[] {
  const m = ageMonths(p.birthDate);
  const years = m === null ? null : m / 12;
  const preg = !!latestPregnancy((p.specForms || []).filter(r => !r.deleted));
  if (years !== null && years < 12) return ['vacunas', ...(years < 10 ? ['desarrollo' as PaperId] : []), 'alarma-nino', 'remedios', 'evolucion'];
  if (years !== null && years < 18) return ['vacunas', 'metas', 'remedios', 'evolucion', ...(preg ? ['embarazo' as PaperId] : [])];
  return ['plan', 'metas', 'presion', 'azucar', 'remedios', 'evolucion', ...(preg ? ['embarazo' as PaperId] : [])];
}

export const PatientPapersModal: React.FC<{ patient: Patient; onClose: () => void; initialTab?: PaperId; consult?: PlanConsult | null }> = ({ patient, onClose, initialTab, consult }) => {
  const profile = useDoctor();
  const targets = referralTargetsFor(doctorSpecialties(profile));
  const [choice, setChoice] = useState<ReferralChoice>({ target: targets[0]?.id || 'otra', otherName: '', reasons: [], otherReason: '', question: '', urgent: false });
  // Primero las hojas de la especialidad del médico
  const mine = doctorSpecialties(profile);
  const first: PaperId[] = [...(mine.includes('gineco') ? ['embarazo' as PaperId] : []), ...(mine.includes('cardio') ? ['presion' as PaperId] : []), ...(mine.includes('pediatria') ? ['vacunas' as PaperId] : [])];
  const base = papersFor(patient);
  const ids: PaperId[] = ['resumen', ...first.filter(id => base.includes(id)), ...base.filter(id => !first.includes(id))];
  const toConfirm = (patient.structuredAntecedents || []).filter(a => antStatus(a) === 'pendiente');
  const autoText = useMemo(() => clinicalSummary(patient, consult), [patient, consult]);
  const [edited, setEdited] = useState<string | null>(null);
  const summary = edited ?? autoText;
  const hasRx = !!currentPlan(patient, consult).meds;
  const [withRx, setWithRx] = useState(true);
  const tabs = ids.map(id => ({ id, label: PAPER_LABEL[id] }));
  const [tab, setTab] = useState<PaperId>(initialTab && ids.includes(initialTab) ? initialTab : initialTab === 'derivacion' ? 'derivacion' : ids[0]);
  const ended = tab === 'plan' || tab === 'remedios' || tab === 'metas' ? planEnded(patient, consult) : [];
  const P = { patient, profile };
  const doc = tab === 'resumen' ? <ClinicalSummaryDocument {...P} consult={consult} text={summary} withRx={withRx} />
    : tab === 'plan' ? <HealthPlanDocument {...P} consult={consult} />
    : tab === 'metas' ? <GoalsDocument {...P} consult={consult} />
    : tab === 'presion' ? <HomeBpDocument {...P} />
    : tab === 'azucar' ? <HomeGlucoseDocument {...P} />
    : tab === 'remedios' ? <MedsScheduleDocument {...P} consult={consult} />
    : tab === 'evolucion' ? <EvolutionTableDocument {...P} />
    : tab === 'derivacion' ? <ReferralDocument {...P} choice={choice} />
    : tab === 'vacunas' ? <VaccineCardDocument {...P} />
    : tab === 'desarrollo' ? <ChildDevelopmentDocument {...P} />
    : tab === 'alarma-nino' ? <ChildAlarmDocument {...P} />
    : <PregnancyAlarmDocument {...P} />;
  const tgt = REFERRAL_TARGETS.find(x => x.id === choice.target);
  const label = tab === 'derivacion' ? `Derivación a ${tgt?.id === 'otra' ? (choice.otherName || 'especialista') : tgt?.label || ''}` : PAPER_LABEL[tab].replace(' y control en casa', '').replace(' (horario)', '');
  return (
    <DocumentModal
      title="Papeles para el paciente"
      subtitle={patient.fullName}
      onClose={onClose}
      tabs={tabs}
      activeTab={tab}
      onTab={id => setTab(id as PaperId)}
      document={doc}
      place={consult?.placeId ? { placeId: consult.placeId } : todayRef()}
      sidePanel={tab === 'derivacion' ? <ReferralPanel choice={choice} setChoice={setChoice} targets={targets} />
        : tab === 'resumen' ? (
          <div className="space-y-3 text-sm" data-testid="panel-resumen">
            <label className="block"><span className="block text-xs font-bold text-slate-600 mb-1">Texto del resumen</span>
              <textarea rows={14} className="w-full border border-slate-300 rounded-lg px-2 py-2 bg-white" value={summary} onChange={e => setEdited(e.target.value)} /></label>
            <p className="text-xs text-slate-500">Sale de la ficha. Revíselo y corríjalo antes de enviarlo: los cambios valen solo para este envío.</p>
            {toConfirm.length > 0 && <p className="text-xs text-amber-900 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-2.5 py-2" data-testid="resumen-no-incluye"><b>No incluye lo que falta confirmar:</b> {toConfirm.map(a => a.name).join('; ')}</p>}
            {edited !== null ? <button type="button" className="text-xs font-bold text-blue-700 underline" onClick={() => setEdited(null)}>Volver al texto de la ficha</button> : null}
            {hasRx ? <label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="h-4 w-4" checked={withRx} onChange={e => setWithRx(e.target.checked)} /> <span>Agregar la receta</span></label> : null}
          </div>
        ) : ended.length ? (
          <div className="text-sm text-amber-900 bg-amber-50 ring-1 ring-amber-200 rounded-lg px-3 py-2.5 space-y-1" data-testid="recetas-terminadas">
            <b>No incluye recetas que ya terminaron</b>
            <ul className="list-disc ml-4">{ended.map((e, i) => <li key={i}>{[e.med.drug, e.med.conc].filter(Boolean).join(' ')} ({e.date})</li>)}</ul>
            <p className="text-xs">Si todavía lo toma, recételo en la consulta de hoy o anótelo como tratamiento en sus antecedentes.</p>
          </div>
        ) : undefined}
      fileTitle={`${label} - ${patient.fullName}`}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: label }}
    />
  );
};
