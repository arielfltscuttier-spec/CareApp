import React from 'react';
import type { Patient } from '../types/clinical';
import type { DoctorProfile } from '../config/doctor';
import { todayStr } from '../utils/format';
import { DocHeader, PatientBox, DocFooter } from './documents/DocParts';
import { shortDate } from '../data/labs';
import type { PlanConsult } from '../data/homePlan';
import { treatmentTimeline } from '../data/metabolic';
import type { Point } from '../data/metabolic';
import { FEEL_TASKS, dosePlans, feelAlarms, feelSymptoms, fmtN, metabolicGoalRows, weightGoal, weightPoints } from '../data/metabolicGoals';
import type { GoalRow } from '../data/metabolicGoals';

/**
 * Hojas impresas para el paciente con obesidad o síndrome metabólico:
 *  1) Mis metas y cómo voy: logros, gráfico del peso, tabla de metas (inicio, antes, ahora, meta) y plan de dosis.
 *  2) Cómo me siento con el tratamiento: una columna por semana (molestias 0–3, hambre, ánimo, peso, ✔/✘)
 *     que el paciente llena y el médico carga en la ficha con una foto.
 */

const COLOR: Record<string, string> = { ok: '#d1fae5', near: '#fef3c7', far: '#fee2e2', none: 'transparent' };
const th: React.CSSProperties = { border: '1px solid #999', padding: '3px 5px', background: '#eef2f1', fontSize: '8.5pt', textAlign: 'left' };
const td: React.CSSProperties = { border: '1px solid #bbb', padding: '3px 5px', fontSize: '9pt', verticalAlign: 'top' };
const table: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', margin: '4px 0 8px' };
const TREND: Record<GoalRow['trend'], { t: string; c: string }> = {
  better: { t: '▲ Mejoró', c: '#047857' }, worse: { t: '▼ Empeoró', c: '#b00020' }, same: { t: '= Igual', c: '#555' }, none: { t: '', c: '#555' },
};

const val = (g: GoalRow, pt: Point | null) => (pt ? (g.text ? g.text(pt) : `${fmtN(pt.value, g.decimals)}`) : '');

/** Tabla de metas: inicio, anterior, ahora (color), meta y hacia dónde va. */
export const MetabolicGoalsTable: React.FC<{ patient: Patient; compact?: boolean }> = ({ patient, compact }) => {
  const rows = metabolicGoalRows(patient);
  return (
    <>
      <table style={table} data-testid="tabla-metas-metabolicas"><thead><tr>
        <th style={th}>Qué</th><th style={th}>Al empezar</th>{!compact && <th style={th}>Control anterior</th>}<th style={th}>Ahora</th><th style={th}>Mi meta</th><th style={th}>Cómo voy</th>{!compact && <th style={th}>Próximo control</th>}
      </tr></thead>
        <tbody>{rows.map(g => (
          <tr key={g.key}>
            <td style={td}><b>{g.label}</b>{g.unit ? <span style={{ color: '#666', fontSize: '8pt' }}> {g.unit}</span> : null}</td>
            <td style={td}>{val(g, g.start)}{g.start ? <div style={{ fontSize: '7.5pt', color: '#666' }}>{shortDate(g.start.date)}</div> : null}</td>
            {!compact && <td style={td}>{val(g, g.prev)}{g.prev ? <div style={{ fontSize: '7.5pt', color: '#666' }}>{shortDate(g.prev.date)}</div> : null}</td>}
            <td style={{ ...td, background: COLOR[g.lvl], fontWeight: 700 }}>{g.now ? val(g, g.now) : '—'}{g.now && g.key !== 'lost' ? <div style={{ fontSize: '7.5pt', fontWeight: 400, color: '#555' }}>{shortDate(g.now.date)}</div> : null}</td>
            <td style={td}>{g.goal}{g.suggested ? <div style={{ fontSize: '7.5pt', color: '#666' }}>(primera meta)</div> : null}</td>
            <td style={{ ...td, color: TREND[g.trend].c, fontWeight: 700, whiteSpace: 'nowrap' }}>{g.lvl === 'ok' && g.now ? '★ En la meta' : TREND[g.trend].t}</td>
            {!compact && <td style={td} />}
          </tr>
        ))}</tbody></table>
      <p className="doc-small">Verde: en la meta · Amarillo: cerca · Rojo: todavía lejos. {!compact ? 'En "Próximo control" anote el valor de la próxima medición.' : ''}</p>
    </>
  );
};

/** Gráfico del peso hacia la meta (SVG simple, se imprime bien en blanco y negro). */
export const WeightChart: React.FC<{ patient: Patient }> = ({ patient }) => {
  const pts = weightPoints(patient);
  const goal = weightGoal(patient)?.goal;
  if (pts.length < 1) return <p className="doc-muted">El gráfico aparece cuando haya un peso cargado.</p>;
  const W = 640, H = 170, L = 38, R = 12, T = 12, B = 26;
  const vals = [...pts.map(p => p.value), ...(goal ? [goal] : [])];
  let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const x = (i: number) => L + (pts.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (pts.length - 1));
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: 150, display: 'block' }} data-testid="grafico-peso" aria-label="Mi peso">
      {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e5e7eb" /><text x={L - 4} y={y(t) + 3} fontSize="9" textAnchor="end" fill="#666">{fmtN(t, 0)}</text></g>)}
      {goal ? <g><line x1={L} x2={W - R} y1={y(goal)} y2={y(goal)} stroke="#059669" strokeWidth="1.5" strokeDasharray="6 4" /><text x={W - R - 2} y={y(goal) - 4} fontSize="10" textAnchor="end" fill="#047857" fontWeight="700">Meta {fmtN(goal)} kg</text></g> : null}
      <polyline fill="none" stroke="#0f766e" strokeWidth="2.2" points={pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
      {pts.map((p, i) => (
        <g key={p.date}>
          <circle cx={x(i)} cy={y(p.value)} r="3.6" fill={goal && p.value <= goal ? '#059669' : '#0f766e'} />
          <text x={x(i)} y={y(p.value) - 6} fontSize="9" textAnchor="middle" fill="#111" fontWeight="700">{fmtN(p.value)}</text>
          {(pts.length <= 8 || i % Math.ceil(pts.length / 8) === 0 || i === pts.length - 1) && <text x={x(i)} y={H - 8} fontSize="8.5" textAnchor="middle" fill="#555">{shortDate(p.date)}</text>}
        </g>
      ))}
    </svg>
  );
};

/** "Mis logros": frases cortas para animar al paciente. */
function achievements(p: Patient): string[] {
  const rows = metabolicGoalRows(p);
  const out: string[] = [];
  const w = rows.find(r => r.key === 'weight');
  const g = weightGoal(p)?.goal;
  if (w?.start && w.now && w.start.date !== w.now.date) {
    const d = Math.round((w.start.value - w.now.value) * 10) / 10;
    if (d > 0) out.push(`Ya bajé ${fmtN(d)} kg desde que empecé.`);
    if (g && w.now.value > g) out.push(`Me faltan ${fmtN(Math.round((w.now.value - g) * 10) / 10)} kg para mi meta.`);
    if (g && w.now.value <= g) out.push('¡Llegué a mi meta de peso!');
  }
  for (const r of rows) {
    if (r.key === 'weight' || r.key === 'lost' || !r.start || !r.now || r.start.date === r.now.date) continue;
    const d = r.now.value - r.start.value;
    if (r.key === 'waist' && d <= -1) out.push(`Mi cintura bajó ${fmtN(-d, 0)} cm.`);
    else if (r.trend === 'better' && r.lvl === 'ok') out.push(`${r.label}: ya estoy en la meta.`);
  }
  return out.slice(0, 4);
}

/** Plan de dosis del remedio para bajar de peso (la subida la decide el médico en cada control). */
export const DosePlanTable: React.FC<{ patient: Patient; consult?: PlanConsult | null }> = ({ patient, consult }) => {
  const plans = dosePlans(patient, consult).filter(pl => pl.showSteps);
  if (!plans.length) return null;
  return (
    <>
      <div className="doc-h">Mi plan de dosis</div>
      {plans.map(pl => (
        <div key={pl.drug.key} style={{ marginBottom: 6 }}>
          <div style={{ fontSize: '9pt' }}><b>{pl.label}</b> · {pl.drug.route}
            {pl.weekly ? <span> · <b>Mi día de aplicación:</b> ☐ Lun ☐ Mar ☐ Mié ☐ Jue ☐ Vie ☐ Sáb ☐ Dom</span> : null}</div>
          <table style={{ ...table, margin: '3px 0 4px' }} data-testid="plan-dosis"><thead><tr>
            <th style={th}>Paso</th><th style={th}>Dosis</th><th style={th}>Cuánto tiempo</th><th style={th}>Empecé el</th><th style={{ ...th, textAlign: 'center' }}>Ahora</th>
          </tr></thead>
            <tbody>{pl.steps.map((s, i) => (
              <tr key={s.dose} style={s.current ? { background: '#ecfdf5' } : undefined}>
                <td style={td}>{i + 1}</td><td style={{ ...td, fontWeight: s.current ? 700 : 400 }}>{s.dose}</td>
                <td style={td}>{s.weeks ? `al menos ${s.weeks} ${s.weeks === 1 ? 'semana' : 'semanas'}` : 'dosis de mantenimiento'}</td>
                <td style={td} /><td style={{ ...td, textAlign: 'center', fontWeight: 700 }}>{s.current ? '◀ AHORA' : ''}</td>
              </tr>
            ))}</tbody></table>
        </div>
      ))}
      <p className="doc-small">Su médico decide en cada control si sube, mantiene o baja la dosis. No suba la dosis por su cuenta.</p>
    </>
  );
};

/** Hoja 1 para obesidad / síndrome metabólico: logros, gráfico del peso, metas y plan de dosis. */
export const MetabolicGoalsPage: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null; meds: React.ReactNode }> = ({ patient: p, profile, consult, meds }) => {
  const ach = achievements(p);
  const timeline = treatmentTimeline(p);
  return (
    <div className="doc-sheet doc-flow" data-testid="hoja-metas-metabolicas">
      <DocHeader profile={profile} tag="Mis metas y cómo voy" date={todayStr()} />
      <PatientBox patient={p} />
      {ach.length ? (
        <div style={{ border: '1px solid #10b981', borderRadius: 6, padding: '5px 8px', background: '#f0fdf4', margin: '2px 0 6px' }}>
          <b style={{ fontSize: '9.5pt' }}>Mis logros</b>
          <ul style={{ listStyle: 'disc', margin: '2px 0 0 16px', padding: 0, fontSize: '9pt' }}>{ach.map(a => <li key={a}>{a}</li>)}</ul>
        </div>
      ) : <p className="doc-text">Estas son las metas que acordamos. Cada pequeño avance cuenta: bajar el 5 a 10 % del peso ya mejora el azúcar, la presión y el colesterol.</p>}
      <div className="doc-h">Mi peso</div>
      <WeightChart patient={p} />
      <div className="doc-h">Mis metas</div>
      <MetabolicGoalsTable patient={p} />
      <div className="doc-h">Mis remedios y cómo tomarlos</div>
      {meds}
      <DosePlanTable patient={p} consult={consult} />
      {timeline.length > 1 ? (
        <p className="doc-small"><b>Cómo fue mi tratamiento:</b> {timeline.map(t => `${shortDate(t.date)} ${t.text}${t.weight !== undefined ? ` (${fmtN(t.weight)} kg)` : ''}`).join(' → ')}</p>
      ) : null}
      <div style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', minHeight: 44, marginTop: 4 }}><b style={{ fontSize: '9pt' }}>Mi compromiso hasta el próximo control:</b></div>
      <DocFooter profile={profile} />
    </div>
  );
};

/** Hoja 2: "Cómo me siento con el tratamiento" (una columna por semana). */
export const FeelingSheet: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null }> = ({ patient: p, profile, consult }) => {
  const symptoms = feelSymptoms(p, consult);
  const alarms = feelAlarms(p, consult);
  const weeks = 8;
  const cols = Array.from({ length: weeks });
  const tdc: React.CSSProperties = { ...td, padding: '1px 5px', fontSize: '8.5pt' };
  const cell = (h = 17): React.CSSProperties => ({ ...tdc, height: h, width: `${70 / weeks}%`, textAlign: 'center' });
  const sec: React.CSSProperties = { ...tdc, background: '#f1f5f9', fontWeight: 700, fontSize: '8.5pt' };
  return (
    <div className="doc-sheet doc-flow fm-tight" data-testid="hoja-como-me-siento">
      <DocHeader profile={profile} tag="Cómo me siento con el tratamiento" date={todayStr()} />
      <PatientBox patient={p} />
      <p className="doc-text">Una vez por semana (por ejemplo, el día de la aplicación) llene una columna. En cada molestia escriba un número: <b>0 nada · 1 poco · 2 bastante · 3 mucho</b>. Traiga esta hoja a la consulta: su médico le saca una foto y queda guardada en su ficha.</p>
      <table style={table} data-testid="tabla-semanas"><thead>
        <tr><th style={{ ...th, width: '30%' }}>Semana</th>{cols.map((_, i) => <th key={i} style={{ ...th, textAlign: 'center' }}>{i + 1}</th>)}</tr>
      </thead>
        <tbody>
          <tr><td style={tdc}><b>Fecha</b></td>{cols.map((_, i) => <td key={i} style={{ ...cell(), color: '#999', fontSize: '8pt' }}>__/__</td>)}</tr>
          <tr><td style={tdc}><b>Dosis</b> que me apliqué / tomé</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>
          <tr><td style={tdc}><b>Peso</b> (kg)</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>
          <tr><td colSpan={weeks + 1} style={sec}>Molestias (0 nada · 1 poco · 2 bastante · 3 mucho)</td></tr>
          {symptoms.map(s => <tr key={s}><td style={tdc}>{s}</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>)}
          <tr><td style={tdc}>Otra: ____________</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>
          <tr><td colSpan={weeks + 1} style={sec}>Cómo estoy</td></tr>
          <tr><td style={tdc}><b>Hambre</b> (0 nada … 10 muchísima)</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>
          <tr><td style={tdc}><b>Ánimo</b> (1 ☹ … 5 ☺)</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>
          <tr><td colSpan={weeks + 1} style={sec}>¿Lo hice? (✔ sí · ✘ no)</td></tr>
          {FEEL_TASKS.map(t => <tr key={t}><td style={tdc}>{t}</td>{cols.map((_, i) => <td key={i} style={cell()} />)}</tr>)}
        </tbody></table>
      <div className="doc-h">Con mis palabras: cómo me sentí</div>
      <table style={table}><tbody>
        {Array.from({ length: weeks / 2 }).map((_, i) => (
          <tr key={i}>
            <td style={{ ...td, width: '10%', whiteSpace: 'nowrap' }}>Semana {2 * i + 1}</td><td style={{ ...td, height: 30, width: '40%' }} />
            <td style={{ ...td, width: '10%', whiteSpace: 'nowrap' }}>Semana {2 * i + 2}</td><td style={{ ...td, width: '40%' }} />
          </tr>
        ))}
      </tbody></table>
      <div style={{ border: '1px solid #ef4444', borderRadius: 6, padding: '5px 8px', background: '#fef2f2' }}>
        <b style={{ fontSize: '9.5pt' }}>Consultar de inmediato si tengo</b>
        <ul style={{ listStyle: 'disc', margin: '2px 0 0 16px', padding: 0, fontSize: '8.8pt' }}>{alarms.map(a => <li key={a}>{a}</li>)}</ul>
      </div>
      <DocFooter profile={profile} />
    </div>
  );
};
