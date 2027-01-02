import React from 'react';
import { vitalsGroups } from '../../data/preopAuto';
import type { Patient } from '../../types/clinical';
import { patientAgeLabel } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import {
  Admission, AdmissionEntry, DayOrders, DischargeInfo, Evolution, PreopEvaluation, UrgencyRecord,
  PREOP_EXAM_KEYS, PREOP_HISTORY_KEYS, PREOP_LAB_KEYS, EVOLUTION_SYSTEM_KEYS,
} from '../../types/hospital';
import { ddi as ddiFn, genderLabel, todayStr } from '../../utils/format';
import { DocHeader, DocFooter, PatientBox } from './DocParts';
import { posology, medQuantity } from './ClinicalDocument';

const X = 'X';
const ageOf = (p: Patient) => {
  const a = patientAgeLabel(p);
  return a ? `${a} años` : 'S/D';
};

// ======================================================================
// EVALUACIÓN CLÍNICA PRE-OPERATORIA (formato de la hoja del hospital)
// ======================================================================
export const PreopDocument: React.FC<{ patient: Patient; data: PreopEvaluation; profile: DoctorProfile }> = ({ patient, data, profile }) => {
  const yn = (k: string) => data.history?.[k] || { yes: null, obs: '' };
  const nr = (src: Record<string, any>, k: string) => src?.[k] || { abnormal: null, obs: '' };
  const label = (key: string, base: string, extra: string) => (extra && extra.trim() ? `${base.replace(/\.*$/, '')}: ${extra.trim()}` : base);

  return (
    <div className="doc-sheet doc-flow fm-tight">
      <DocHeader profile={profile} tag="Evaluación pre-operatoria" date={data.date || todayStr()} />
      <table className="fm-table">
        <colgroup><col style={{ width: '36%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /><col style={{ width: '50%' }} /></colgroup>
        <tbody>
          <tr><td colSpan={4} className="fm-sec">Evaluación clínica “Pre-operatoria”</td></tr>
          <tr><td colSpan={4}><b>NOMBRE:</b> {patient.fullName} &nbsp;&nbsp; <b>C.I.:</b> {patient.id}</td></tr>
          <tr>
            <td colSpan={4}>
              <b>SEXO:</b> {genderLabel(patient.gender)} &nbsp;&nbsp;&nbsp; <b>EDAD:</b> {ageOf(patient)} &nbsp;&nbsp;&nbsp; <b>FECHA:</b> {data.date} &nbsp;&nbsp;&nbsp; <b>GRUPO SANG:</b> {data.bloodGroup || ''}
            </td>
          </tr>
          <tr><td colSpan={4}><b>DIAGNOSTICO:</b> {data.diagnosis}{data.procedure ? <span> &nbsp;•&nbsp; <b>Cirugía propuesta:</b> {data.procedure}</span> : null}</td></tr>

          <tr><td colSpan={4} className="fm-sec">Antecedentes patológicos personales</td></tr>
          <tr><th style={{ textAlign: 'left' }}>FACTORES DE RIESGO</th><th>SI</th><th>NO</th><th style={{ textAlign: 'left' }}>Observaciones: tratamiento/dosis</th></tr>
          {PREOP_HISTORY_KEYS.map(([k, l]) => {
            const r = yn(k);
            return (
              <tr key={k}>
                <td className="fm-i">{k === 'otras' ? label(k, l, data.historyOtherLabel) : l}</td>
                <td className="fm-c">{r.yes === true ? X : ''}</td>
                <td className="fm-c">{r.yes === false ? X : ''}</td>
                <td>{r.obs}</td>
              </tr>
            );
          })}

          <tr><td colSpan={4} className="fm-sec">Examen físico</td></tr>
          {vitalsGroups(data.vitals, data.vitalsOrigin).map((g, i) => <tr key={g.origin}><td colSpan={4}>{i === 0 ? <b>SIGNOS VITALES: </b> : null}{g.origin ? <b>{g.origin}: </b> : null}{g.text}</td></tr>)}
          <tr><th style={{ textAlign: 'left' }}>SISTEMAS</th><th>NORMAL</th><th>ANORMAL</th><th style={{ textAlign: 'left' }}>Observaciones</th></tr>
          {PREOP_EXAM_KEYS.map(([k, l]) => {
            const r = nr(data.exam, k);
            return (
              <tr key={k}>
                <td className="fm-i">{k === 'otros' ? label(k, l, data.examOtherLabel) : l}</td>
                <td className="fm-c">{r.abnormal === false ? X : ''}</td>
                <td className="fm-c">{r.abnormal === true ? X : ''}</td>
                <td>{r.obs}</td>
              </tr>
            );
          })}

          <tr><td colSpan={4} className="fm-sec">Exámenes auxiliares</td></tr>
          <tr><th style={{ textAlign: 'left' }}>&nbsp;</th><th>NORMAL</th><th>ANORMAL</th><th style={{ textAlign: 'left' }}>Observaciones</th></tr>
          {PREOP_LAB_KEYS.map(([k, l]) => {
            const r = nr(data.labs, k);
            const name = k === 'eco' ? label(k, l, data.ecoLabel) : k === 'otros' ? label(k, l, data.labsOtherLabel) : l;
            return (
              <tr key={k}>
                <td className="fm-i">{name}</td>
                <td className="fm-c">{r.abnormal === false ? X : ''}</td>
                <td className="fm-c">{r.abnormal === true ? X : ''}</td>
                <td>{r.obs}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p style={{ fontSize: '8.5pt', margin: '4px 0 3px' }}>
        <b>Conclusión:</b> El/la paciente se encuentra clasificado según los distintos sistemas de evaluación en los siguientes niveles de riesgo.
      </p>

      <div className="fm-head" style={{ marginTop: 4 }}>Clasificación del Status físico (Valoración pre-anestésica)</div>
      <div className="fm-asa">
        {(['I', 'II', 'III', 'IV', 'V'] as const).map(v => (
          <div key={v} className={data.asa === v ? 'sel' : ''}>ASA {v}{data.asaE && data.asa === v ? ' E' : ''}</div>
        ))}
      </div>
      <div className="fm-head">Índice de riesgo cardíaco revisado (Lee / RCRI)</div>
      <div className="fm-asa">
        {(['I', 'II', 'III', 'IV'] as const).map(v => (
          <div key={v} className={data.rcri === v ? 'sel' : ''}>CLASE {v}</div>
        ))}
      </div>
      <div className="fm-head">Riesgo relacionado a la cirugía</div>
      <div className="fm-asa">
        {(['Alto', 'Intermedio', 'Bajo'] as const).map(v => (
          <div key={v} className={data.surgicalRisk === v ? 'sel' : ''}>Riesgo {v}</div>
        ))}
      </div>

      {(data.mets || data.stopBang || data.caprini) ? (
        <p style={{ fontSize: '9pt', margin: '6px 0 0' }}>
          {data.mets ? <><b>Capacidad funcional:</b> {data.mets} &nbsp; </> : null}
          {data.stopBang ? <><b>STOP-Bang:</b> {data.stopBang}{data.stopBangRisk ? ` (riesgo ${data.stopBangRisk})` : ''} &nbsp; </> : null}
          {data.caprini ? <><b>Caprini:</b> {data.caprini} puntos</> : null}
        </p>
      ) : null}
      {/* La firma nunca queda sola en otra página. */}
      <div className="doc-keep">
        <div className="fm-box" style={{ marginTop: 6, minHeight: 44 }}>
          <b>Recomendaciones:</b>
          <div className="fm-pre">{data.recommendations}</div>
        </div>
        <DocFooter profile={profile} note="Evaluación clínica pre-operatoria. Válida con firma y sello del profesional." />
      </div>
    </div>
  );
};

// ======================================================================
// EVOLUCIÓN MÉDICA (modelo del médico)
// ======================================================================
export const EvolutionDocument: React.FC<{ patient: Patient; admission: Admission; evolution: Evolution; profile: DoctorProfile }> = ({
  patient, admission, evolution: ev, profile,
}) => {
  const ddi = ddiFn(admission.date, ev.date);
  const v = ev.vitals;
  const vitalsLine: [string, string][] = [
    ['PA', v.pa], ['Pulso', v.pulse], ['FR', v.fr], ['SO2', v.so2], ['Req. de O2', v.o2req], ['Temp', v.temp], ['HGT', v.hgt], ['Diuresis', v.diuresis ? `${v.diuresis} ml/hr` : ''], ['Catarsis', v.catarsis],
  ];
  const systems = EVOLUTION_SYSTEM_KEYS.filter(([k]) => (ev.systems?.[k] || '').trim());
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Evolución médica" date={ev.date} />
      <div className="fm-row"><div><b>Nombre y Apellido:</b> {patient.fullName}</div><div style={{ flex: '0 0 22%' }}><b>Edad:</b> {ageOf(patient)}</div><div style={{ flex: '0 0 24%' }}><b>C.I.:</b> {patient.id}</div></div>
      <div className="fm-row"><div><b>Registro:</b> {admission.registry}</div><div><b>Fecha:</b> {ev.date}{ev.time ? ` ${ev.time}` : ''}</div><div><b>Fecha de ingreso:</b> {admission.date}</div></div>
      <div className="fm-row"><div><b>DDI:</b> {ddi ?? ''}</div><div><b>DDE:</b> {ev.dde}</div><div><b>Inmunización:</b> {ev.immunization}</div></div>
      <div className="fm-row"><div><b>Familiar responsable:</b> {admission.familyContact}</div><div><b>Sala / Habitación:</b> {admission.room}</div></div>

      <div className="fm-box">
        <b>Diagnóstico de sala:</b>
        {ev.diagnoses.filter(d => d.trim()).length ? (
          <ol style={{ margin: '2px 0 0 18px', padding: 0 }}>{ev.diagnoses.filter(d => d.trim()).map((d, i) => <li key={i}>{d}</li>)}</ol>
        ) : <span> —</span>}
      </div>
      {(ev.corticoids || ev.antibiotics) ? (
        <div className="fm-box">
          <b>Medicación de uso controlado:</b>
          {ev.corticoids ? <div>1. Corticoides: {ev.corticoids}</div> : null}
          {ev.antibiotics ? <div>2. ATB: {ev.antibiotics}</div> : null}
        </div>
      ) : null}
      <div className="fm-box"><b>Evolución:</b><div className="fm-pre">{ev.evolution}</div></div>
      <div className="fm-box">
        <b>Examen físico:</b>
        <div style={{ margin: '2px 0 3px' }}>
          {vitalsLine.filter(([, val]) => String(val || '').trim()).map(([k, val]) => (
            <span key={k} style={{ marginRight: 14 }}><b>{k}:</b> {val}</span>
          ))}
        </div>
        {systems.map(([k, l]) => (
          <div key={k}><b>{l.toUpperCase()}:</b> {ev.systems[k]}</div>
        ))}
      </div>
      {(ev.labs || ev.imaging) ? (
        <div className="fm-box">
          <b>Exámenes complementarios:</b>
          {ev.labs ? <div className="fm-pre"><b>Laboratorio:</b> {ev.labs}</div> : null}
          {ev.imaging ? <div className="fm-pre"><b>Imágenes:</b> {ev.imaging}</div> : null}
        </div>
      ) : null}
      <div className="fm-box"><b>Plan:</b><div className="fm-pre">{ev.plan}</div></div>
      <DocFooter profile={profile} note="Evolución médica. Válida con firma y sello del profesional." />
    </div>
  );
};

// ======================================================================
// FICHA DE URGENCIAS
// ======================================================================
export const UrgencyDocument: React.FC<{ patient: Patient; data: UrgencyRecord; profile: DoctorProfile }> = ({ patient, data, profile }) => {
  const v = data.vitals;
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Urgencias" date={data.date} />
      <div className="fm-row"><div><b>FECHA:</b> {data.date}</div><div><b>HORA:</b> {data.time}</div><div><b>SEGURO:</b> {data.insurance}</div></div>
      <div className="fm-row"><div><b>NOMBRE:</b> {patient.fullName}</div><div style={{ flex: '0 0 20%' }}><b>EDAD:</b> {ageOf(patient)}</div><div style={{ flex: '0 0 24%' }}><b>CI.:</b> {patient.id}</div></div>
      <div className="fm-box"><b>Motivo de consulta:</b> {data.motive}</div>
      <div className="fm-head">ENFERMERÍA</div>
      <div className="fm-box">
        <b>Signos vitales:</b>{' '}
        <i>PA:</i> {v.pa} &nbsp; <i>SO2:</i> {v.so2} &nbsp; <i>Pulso:</i> {v.pulse} &nbsp; <i>T°:</i> {v.temp} &nbsp; <i>HGT:</i> {v.hgt}
      </div>
      <div className="fm-box">
        <b>Estado del paciente:</b>{' '}
        {(['Regular', 'Moderado', 'Grave'] as const).map(s => (
          <span key={s} className={`fm-state ${data.state === s ? 'on-' + s.toLowerCase() : ''}`}>{s.toUpperCase()}{data.state === s ? ' ✔' : ''}</span>
        ))}
      </div>
      <div className="fm-head">MÉDICO</div>
      <div className="fm-box" style={{ minHeight: 70 }}><b>Anamnesis:</b><div className="fm-pre">{data.anamnesis}</div></div>
      <div className="fm-box" style={{ minHeight: 70 }}><b>Examen físico:</b><div className="fm-pre">{data.exam}</div></div>
      <div className="fm-box"><b>Diagnóstico:</b><div className="fm-pre">{data.diagnosis}</div></div>
      <div className="fm-box"><b>Plan:</b><div className="fm-pre">{data.plan}</div></div>
      <div className="fm-row"><div><i>Laboratorio:</i> {data.labs}</div><div><i>Imágenes:</i> {data.imaging}</div><div><i>Interconsulta:</i> {data.consult}</div></div>
      <div className="fm-box" style={{ minHeight: 60 }}><b>Tratamiento:</b><div className="fm-pre">{data.treatment}</div></div>
      <DocFooter profile={profile} note="Ficha de urgencias. Válida con firma y sello del profesional." />
    </div>
  );
};

// ======================================================================
// CONSTANCIA DE INTERNACIÓN
// ======================================================================
export const ConstanciaDocument: React.FC<{ patient: Patient; admission: Admission; profile: DoctorProfile }> = ({ patient, admission, profile }) => {
  const f = patient.gender === 'F';
  const art = f ? 'la paciente' : 'el paciente';
  const d = admission.discharge;
  const dxs = (d && d.diagnoses.filter(x => x.trim()).length ? d.diagnoses : admission.diagnoses).filter(x => x.trim());
  const age = patientAgeLabel(patient);
  const period = d && d.date ? `entre los días ${admission.date} al ${d.date}` : `desde el día ${admission.date}`;
  const verb = d && d.date ? (f ? 'se encontró internada' : 'se encontró internado') : (f ? 'se encuentra internada' : 'se encuentra internado');
  const extra: string[] = [];
  if (d?.restDays) extra.push(`reposo por ${d.restDays} días`);
  if (d?.certificateNote?.trim()) extra.push(d.certificateNote.trim());
  return (
    <div className="doc-sheet">
      <div className="doc-body fm-const">
        <DocHeader profile={profile} tag="Constancia" date={d?.date || todayStr()} />
        <div className="fm-title">Constancia de Internación</div>
        <p>
          Hago constar que {art} <b>{patient.fullName.toUpperCase()}</b>{age ? `, de ${age} años de edad` : ''}, con cédula de identidad número <b>{patient.id}</b>, {verb} en nuestro servicio {period}
          {dxs.length ? '; por los siguientes diagnósticos:' : '.'}
        </p>
        {dxs.length ? <ol>{dxs.map((x, i) => <li key={i}>{x}</li>)}</ol> : null}
        {d && d.date && extra.length ? (
          <p>{f ? 'La misma' : 'El mismo'} al alta recibió indicación de {extra.join(' y ')}.</p>
        ) : null}
        <p>Expido el presente a pedido {f ? 'de la paciente' : 'del paciente'} para lo que diere lugar.</p>
        <p style={{ marginTop: 22 }}>Atentamente.-</p>
      </div>
      <DocFooter profile={profile} note="Constancia emitida por el profesional tratante." />
    </div>
  );
};

// ======================================================================
// EPICRISIS / INDICACIONES DE ALTA
// ======================================================================
export const EpicrisisDocument: React.FC<{ patient: Patient; admission: Admission; profile: DoctorProfile }> = ({ patient, admission, profile }) => {
  const d: DischargeInfo | undefined = admission.discharge;
  const days = d ? ddiFn(admission.date, d.date) : null;
  const meds = (d?.medications || []).filter(m => (m.drug || '').trim());
  const studies = (d?.studyRequests || []).filter(s => (s.content || '').trim());
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Epicrisis / Alta" date={d?.date || todayStr()} />
      <PatientBox patient={patient} />
      <div className="fm-row"><div><b>Ingreso:</b> {admission.date}{admission.time ? ` ${admission.time}` : ''}</div><div><b>Alta:</b> {d?.date || '—'}{d?.time ? ` ${d.time}` : ''}</div><div><b>Días de internación:</b> {days ?? '—'}</div></div>
      <div className="fm-row"><div><b>Servicio/Sanatorio:</b> {admission.sanatorium}</div><div><b>Habitación:</b> {admission.room}</div><div><b>Registro:</b> {admission.registry}</div></div>
      <div className="fm-box"><b>Motivo de internación:</b> {admission.reason}</div>
      <div className="fm-box">
        <b>Diagnósticos de ingreso:</b>
        <ol style={{ margin: '2px 0 0 18px', padding: 0 }}>{admission.diagnoses.filter(x => x.trim()).map((x, i) => <li key={i}>{x}</li>)}</ol>
      </div>
      {d ? (
        <>
          <div className="fm-box">
            <b>Diagnósticos de egreso:</b>
            <ol style={{ margin: '2px 0 0 18px', padding: 0 }}>{d.diagnoses.filter(x => x.trim()).map((x, i) => <li key={i}>{x}</li>)}</ol>
          </div>
          <div className="fm-box"><b>Resumen de la evolución:</b><div className="fm-pre">{d.summary}</div></div>
          <div className="fm-box"><b>Condición al alta:</b> {d.condition}</div>
          {meds.length > 0 ? (
            <div className="fm-box">
              <b>Medicación al alta:</b>
              {meds.map((m, i) => (
                <div key={i}>{i + 1}. <b>{m.drug} {m.conc}</b>{medQuantity(m) ? ` (${medQuantity(m)})` : ''} — {posology(m)}</div>
              ))}
            </div>
          ) : null}
          {d.restDays ? <div className="fm-box"><b>Reposo:</b> {d.restDays} días</div> : null}
          {d.indications ? <div className="fm-box"><b>Indicaciones al alta:</b><div className="fm-pre">{d.indications}</div></div> : null}
          {studies.length > 0 ? (
            <div className="fm-box">
              <b>Estudios y laboratorio solicitados al alta:</b>
              {studies.map((s, i) => <div key={i}>• <b>{s.type}:</b> {s.content}</div>)}
            </div>
          ) : null}
          {d.followUp ? <div className="fm-box"><b>Control / seguimiento:</b> {d.followUp}</div> : null}
        </>
      ) : <p className="doc-muted">Aún sin alta registrada.</p>}
      <DocFooter profile={profile} note="Epicrisis. Válida con firma y sello del profesional." />
    </div>
  );
};


// ======================================================================
// INDICACIONES MÉDICAS DEL DÍA
// ======================================================================
export const OrdersDocument: React.FC<{ patient: Patient; admission: Admission; orders: DayOrders; date: string; profile: DoctorProfile }> = ({ patient, admission, orders, date, profile }) => {
  const meds = orders.meds.filter(m => m.drug.trim());
  const hyd = orders.hydration.filter(h => h.solution.trim());
  const gen = orders.general.filter(g => g.trim());
  const day = ddiFn(admission.date, date);
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Indicaciones médicas" date={date} />
      <div className="fm-row"><div><b>Nombre y Apellido:</b> {patient.fullName}</div><div style={{ flex: '0 0 22%' }}><b>Edad:</b> {ageOf(patient)}</div><div style={{ flex: '0 0 24%' }}><b>C.I.:</b> {patient.id}</div></div>
      <div className="fm-row"><div><b>Fecha:</b> {date}</div><div><b>DDI:</b> {day ?? ''}</div><div><b>Sala / Habitación:</b> {admission.room}</div></div>
      {patient.allergies ? <div className="fm-box"><b>Alergias:</b> <span style={{ color: '#b91c1c', fontWeight: 700 }}>{patient.allergies}</span></div> : null}
      <div className="fm-head">1. MEDICACIÓN</div>
      <div className="fm-box">
        {meds.length ? (
          <table className="fm-meds">
            <tbody>
              {meds.map((m, i) => (
                <React.Fragment key={m.id}>
                  <tr>
                    <td className="n">{i + 1}.</td>
                    <td><b>{m.drug.toUpperCase()}</b></td>
                    <td>{[m.dose, m.freq].filter(x => (x || '').trim()).join(' ')}{m.note ? ` (${m.note})` : ''}</td>
                    <td className="r">{(m.route || '').toUpperCase()}</td>
                  </tr>
                  {(m.dilution || m.rate) ? (
                    <tr><td></td><td colSpan={3} style={{ fontStyle: 'italic' }}>{[m.dilution, m.rate].filter(x => (x || '').trim()).join(' — ')}</td></tr>
                  ) : null}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        ) : <i>Sin medicación.</i>}
      </div>
      <div className="fm-head">2. HIDRATACIÓN</div>
      <div className="fm-box">
        {hyd.length ? hyd.map((h, i) => (
          <div key={h.id}>{i + 1}. <b>{h.solution}</b>{h.volume ? ` ${h.volume}` : ''}{h.rate ? ` — ${h.rate}` : ''}{h.note ? ` (${h.note})` : ''}</div>
        )) : <i>Sin hidratación parenteral.</i>}
      </div>
      <div className="fm-head">3. MEDIDAS GENERALES</div>
      <div className="fm-box">
        {gen.length ? gen.map((g, i) => <div key={i}>{i + 1}. {g}</div>) : <i>—</i>}
      </div>
      <DocFooter profile={profile} note="Indicaciones médicas. Válidas con firma y sello del profesional." />
    </div>
  );
};

// ======================================================================
// HISTORIA CLÍNICA DE INGRESO
// ======================================================================
export const EntryDocument: React.FC<{ patient: Patient; admission: Admission; entry: AdmissionEntry; profile: DoctorProfile }> = ({ patient, admission, entry, profile }) => {
  const v = entry.vitals;
  const vit: [string, string][] = [['PA', v.pa], ['Pulso', v.pulse], ['FR', v.fr], ['Temp', v.temp], ['SO2', v.so2], ['HGT', v.hgt], ['Peso', v.weight ? `${v.weight} kg` : '']];
  const dx = entry.diagnoses.filter(d => d.trim());
  const rows = (entry.pathHistory || []).filter(r => r.condition.trim() || r.treatment.trim());
  const labsEtc: [string, string][] = [['Laboratorio', entry.labs], ['Imágenes', entry.imaging], ['Interconsultas', entry.consults]];
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Historia clínica de ingreso" date={admission.date} />
      <PatientBox patient={patient} />
      <div className="fm-row"><div><b>Ingreso:</b> {admission.date} {admission.time}</div><div><b>Habitación:</b> {admission.room}</div><div><b>Registro:</b> {admission.registry}</div><div><b>Seguro:</b> {admission.insurance}</div></div>
      <div className="fm-box"><b>Motivo de consulta / internación:</b> {entry.motive}</div>
      <div className="fm-box"><b>Enfermedad actual:</b><div className="fm-pre">{entry.hpi}</div></div>
      {entry.antecedents ? <div className="fm-box"><b>Antecedentes de la enfermedad actual:</b><div className="fm-pre">{entry.antecedents}</div></div> : null}
      {rows.length ? (
        <div className="fm-box">
          <b>Antecedentes patológicos previos:</b>
          <table className="fm-meds" style={{ width: '100%', marginTop: 3 }}>
            <thead><tr><th>Enfermedad</th><th>Tratamiento que recibe / recibió</th><th>Hace cuánto</th></tr></thead>
            <tbody>{rows.map(r => <tr key={r.id}><td>{r.condition}</td><td>{r.treatment}{r.adherence ? ` (cumplimiento ${r.adherence.toLowerCase()})` : ''}</td><td>{r.since}</td></tr>)}</tbody>
          </table>
        </div>
      ) : null}
      {entry.pathOther ? <div className="fm-box"><b>Otros antecedentes:</b><div className="fm-pre">{entry.pathOther}</div></div> : null}
      <div className="fm-box">
        <b>Examen físico{entry.state ? ` — Estado: ${entry.state}` : ''}:</b>
        <div style={{ margin: '2px 0 3px' }}>{vit.filter(([, x]) => String(x || '').trim()).map(([k, x]) => <span key={k} style={{ marginRight: 14 }}><b>{k}:</b> {x}</span>)}</div>
        {entry.exam ? <div className="fm-pre"><b>Estado general / cabeza y cuello:</b> {entry.exam}</div> : null}
        {EVOLUTION_SYSTEM_KEYS.filter(([k]) => (entry.systems?.[k] || '').trim()).map(([k, label]) => <div key={k} className="fm-pre"><b>{label}:</b> {entry.systems[k]}</div>)}
      </div>
      <div className="fm-box">
        <b>Diagnósticos de ingreso:</b>
        {dx.length ? <ol style={{ margin: '2px 0 0 18px', padding: 0 }}>{dx.map((d, i) => <li key={i}>{d}</li>)}</ol> : <span> —</span>}
      </div>
      {labsEtc.filter(([, x]) => x && x.trim()).map(([k, x]) => <div key={k} className="fm-box"><b>{k}:</b><div className="fm-pre">{x}</div></div>)}
      {entry.pendingStudies ? <div className="fm-box"><b>Estudios solicitados:</b><div className="fm-pre">{entry.pendingStudies}</div></div> : null}
      {entry.plan ? <div className="fm-box"><b>Plan:</b><div className="fm-pre">{entry.plan}</div></div> : null}
      <DocFooter profile={profile} note="Historia clínica de ingreso. Válida con firma y sello del profesional." />
    </div>
  );
};
