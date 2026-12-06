import React from 'react';
import type { Patient, ConsultationRecord, Medication } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { isoToDisplay, todayStr } from '../../utils/format';
import { DocHeader, PatientBox, DocFooter } from './DocParts';

export type ClinicalDocMode = 'prescription' | 'studies' | 'summary' | 'discharge';

export function posology(m: Medication): string {
  return [m.dose, m.freq, m.duration ? (/^\s*(uso|cr[oó]nic|indefinid|permanente|continu|contínu|hasta|até|sos\b|si |se )/i.test(m.duration) ? m.duration : `durante ${m.duration}`) : ''].filter(s => String(s || '').trim()).join(', ');
}

export function medQuantity(m: Medication): string {
  const q = String(m.qty ?? '').trim();
  const p = String(m.presentation ?? '').trim();
  return [q, p].filter(Boolean).join(' ');
}

const TAGS: Record<ClinicalDocMode, string> = {
  prescription: 'Receta médica',
  studies: 'Solicitud de estudios',
  summary: 'Resumen de consulta',
  discharge: 'Alta médica',
};

export const ClinicalDocument: React.FC<{
  patient: Patient;
  data: Partial<ConsultationRecord>;
  mode: ClinicalDocMode;
  profile: DoctorProfile;
}> = ({ patient, data, mode, profile }) => {
  const meds = (data.medications || []).filter(m => (m.drug || '').trim());
  const studies = (data.studyRequests || []).filter(s => (s.content || '').trim());
  const v = data.vitals;
  const date = data.date || todayStr();

  return (
    <div className="doc-sheet">
      <div className="doc-body">
        <DocHeader profile={profile} tag={TAGS[mode]} date={date} />
        <PatientBox patient={patient} />

        {mode === 'prescription' && (
          <div>
            <div className="doc-title">Rp. / Prescripción</div>
            {meds.length > 0 ? (
              <ol className="doc-meds">
                {meds.map((m, i) => (
                  <li key={i} className="doc-med">
                    <div className="doc-med-name">
                      {m.drug} {m.conc}
                      {medQuantity(m) ? <span style={{ fontWeight: 400 }}> — ({medQuantity(m)})</span> : null}
                    </div>
                    {posology(m) ? <div className="doc-med-dose">Indicación: <b>{posology(m)}</b></div> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="doc-muted">Sin medicamentos indicados.</p>
            )}
            {data.goals ? (
              <div>
                <div className="doc-h">Indicaciones generales y signos de alarma</div>
                <p className="doc-text">{data.goals}</p>
              </div>
            ) : null}
            {data.nextVisit ? (
              <p className="doc-text" style={{ marginTop: 8 }}>
                <b>Próximo control:</b> {isoToDisplay(data.nextVisit)}
              </p>
            ) : null}
          </div>
        )}

        {mode === 'studies' && (
          <div>
            <div className="doc-title">Solicitud de exámenes y estudios auxiliares</div>
            {studies.length > 0 ? (
              studies.map((s, i) => (
                <div key={s.id ?? i} className="doc-study">
                  <b>{s.type}</b>
                  <p className="doc-text">{s.content}</p>
                </div>
              ))
            ) : (
              <p className="doc-muted">No se indicaron estudios.</p>
            )}
            {data.diagnoses && data.diagnoses.length > 0 ? (
              <div>
                <div className="doc-h">Diagnóstico presuntivo</div>
                <p className="doc-text">{data.diagnoses.map(d => `[${d.code}] ${d.name}`).join(' | ')}</p>
              </div>
            ) : null}
          </div>
        )}

        {mode === 'discharge' && (
          <div>
            <div className="doc-title">Alta médica e indicaciones</div>
            <div className="doc-h">Diagnóstico</div>
            <p className="doc-text">{data.diagnoses && data.diagnoses.length ? data.diagnoses.map(d => `${d.code ? '[' + d.code + '] ' : ''}${d.name}`).join(' | ') : '—'}</p>
            {meds.length > 0 ? (
              <div>
                <div className="doc-h">Medicación</div>
                <ol className="doc-meds">
                  {meds.map((m, i) => (
                    <li key={i} className="doc-med">
                      <div className="doc-med-name">{m.drug} {m.conc}{medQuantity(m) ? <span style={{ fontWeight: 400 }}> — ({medQuantity(m)})</span> : null}</div>
                      {posology(m) ? <div className="doc-med-dose">Indicación: <b>{posology(m)}</b></div> : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            <div className="doc-h">Indicaciones al alta</div>
            <p className="doc-text">{data.goals || '—'}</p>
            {studies.length > 0 ? (
              <div>
                <div className="doc-h">Estudios y métodos diagnósticos a realizar</div>
                {studies.map((x, i) => <p key={x.id ?? i} className="doc-text">• <b>{x.type}:</b> {x.content}</p>)}
              </div>
            ) : null}
            {data.nextVisit ? <p className="doc-text" style={{ marginTop: 8 }}><b>Próximo control:</b> {isoToDisplay(data.nextVisit)}</p> : null}
          </div>
        )}

        {mode === 'summary' && (
          <div>
            <div className="doc-title">Resumen de la consulta</div>
            <div className="doc-h">1. Motivo y enfermedad actual</div>
            <p className="doc-text">
              <b>{data.motive || 'Control'}</b>
            </p>
            {data.hpi ? <p className="doc-text">{data.hpi}</p> : null}
            <div className="doc-h">2. Signos vitales y examen físico</div>
            {v ? (
              <div className="doc-vitals">
                <span>PA: {v.bp_systolic || '--'}/{v.bp_diastolic || '--'} mmHg</span>
                <span>FC: {v.pulse || '--'} lpm</span>
                <span>T°: {v.temp || '--'} °C</span>
                {v.respRate ? <span>FR: {v.respRate} rpm</span> : null}
                {v.satO2 ? <span>SatO2: {v.satO2} %</span> : null}
                {v.glycemia ? <span>Glucemia: {v.glycemia} mg/dL</span> : null}
                <span>Peso: {v.weight || '--'} kg</span>
                <span>Talla: {v.height || '--'} cm</span>
                {v.abdCircumference ? <span>Perím. abd.: {v.abdCircumference} cm</span> : null}
              </div>
            ) : null}
            {data.physicalExam ? <p className="doc-text">{data.physicalExam}</p> : null}
            <div className="doc-h">3. Diagnósticos (CIE-10)</div>
            {data.diagnoses && data.diagnoses.length > 0 ? (
              <p className="doc-text">{data.diagnoses.map(d => `[${d.code}] ${d.name}`).join('\n')}</p>
            ) : (
              <p className="doc-muted">Sin diagnósticos asignados.</p>
            )}
            <div className="doc-h">4. Tratamiento e indicaciones</div>
            {meds.length > 0 ? (
              <p className="doc-text">
                {meds.map(m => `• ${m.drug} ${m.conc}${medQuantity(m) ? ' (' + medQuantity(m) + ')' : ''}: ${posology(m)}`).join('\n')}
              </p>
            ) : null}
            {data.goals ? <p className="doc-text">{data.goals}</p> : null}
            {data.nextVisit ? (
              <p className="doc-text">
                <b>Próximo control:</b> {isoToDisplay(data.nextVisit)}
              </p>
            ) : null}
          </div>
        )}
      </div>
      <DocFooter profile={profile} />
    </div>
  );
};
