import React from 'react';
import type { Patient } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { STATUS_LABEL, antStatus } from '../../data/problemStatus';
import type { ProblemStatus } from '../../data/problemStatus';
import { finalDiagnoses, sourceText } from '../../utils/problems';
import { todayStr } from '../../utils/format';
import { DocHeader, PatientBox, DocFooter } from './DocParts';
import { posology, medQuantity } from './ClinicalDocument';

const STATUS_ORDER: ProblemStatus[] = ['activo', 'antecedente', 'pendiente', 'laboral', 'resuelto', 'agudo'];

/** Historia clínica completa del paciente (todas las consultas, de la más antigua a la más reciente). */
export const HistoryDocument: React.FC<{ patient: Patient; profile: DoctorProfile }> = ({ patient, profile }) => {
  const consultations = [...(patient.history || [])].sort((a, b) => Number(a.id) - Number(b.id));
  return (
    <div className="doc-sheet doc-flow">
      <DocHeader profile={profile} tag="Historia clínica" date={todayStr()} />
      <PatientBox patient={patient} />

      <div className="doc-h">Antecedentes</div>
      {patient.structuredAntecedents && patient.structuredAntecedents.length > 0 ? (
        <p className="doc-text">
          {[...patient.structuredAntecedents].sort((a, b) => STATUS_ORDER.indexOf(antStatus(a)) - STATUS_ORDER.indexOf(antStatus(b)))
            .map(a => `• ${a.name} [${STATUS_LABEL[antStatus(a)].toLowerCase()}]${a.time ? ' (' + a.time + ')' : ''}${a.treatment ? ' — en tratamiento' + (a.medication ? ': ' + a.medication : '') : ''}${sourceText(a) ? ` — ${sourceText(a)}` : ''}`)
            .join('\n')}
        </p>
      ) : null}
      {patient.antecedents ? <p className="doc-text">{patient.antecedents}</p> : null}
      {!patient.antecedents && (!patient.structuredAntecedents || patient.structuredAntecedents.length === 0) ? (
        <p className="doc-muted">Sin antecedentes registrados.</p>
      ) : null}


      {(patient.admissions || []).length + (patient.urgencies || []).length + (patient.preopEvaluations || []).length + (patient.occupationalHistory || []).length > 0 ? (
        <>
          <div className="doc-title" style={{ marginTop: 14 }}>Internaciones, urgencias, evaluaciones pre-quirúrgicas y laborales</div>
          {(patient.admissions || []).map(a => (
            <div key={String(a.id)} className="doc-consult">
              <div className="doc-consult-head"><span>Internación {a.date}{a.discharge ? ` → alta ${a.discharge.date}` : ' (en curso)'}</span><span>{a.sanatorium}</span></div>
              {a.reason ? <p className="doc-text"><b>Motivo:</b> {a.reason}</p> : null}
              <p className="doc-text"><b>Diagnósticos:</b> {finalDiagnoses(a).join('; ') || 's/d'}</p>
              {a.discharge?.summary ? <p className="doc-text"><b>Resumen:</b> {a.discharge.summary}</p> : null}
              {a.discharge && a.discharge.medications.filter(m => m.drug).length > 0 ? (
                <p className="doc-text"><b>Medicación al alta:</b> {a.discharge.medications.filter(m => m.drug).map(m => `${m.drug} ${m.conc}`.trim()).join('; ')}</p>
              ) : null}
              {a.discharge && a.discharge.studyRequests.filter(x => x.content).length > 0 ? (
                <p className="doc-text"><b>Estudios indicados al alta:</b> {a.discharge.studyRequests.filter(x => x.content).map(x => x.content).join(' | ')}</p>
              ) : null}
              <p className="doc-muted">{a.evolutions.length} evolución(es) registrada(s).</p>
            </div>
          ))}
          {(patient.urgencies || []).map(u => (
            <div key={String(u.id)} className="doc-consult">
              <div className="doc-consult-head"><span>Urgencia {u.date} {u.time}</span><span>{u.state}</span></div>
              <p className="doc-text"><b>Diagnóstico:</b> {u.diagnosis || u.motive || 's/d'}</p>
              {u.treatment ? <p className="doc-text"><b>Tratamiento:</b> {u.treatment}</p> : null}
            </div>
          ))}
          {(patient.preopEvaluations || []).map(e => (
            <div key={String(e.id)} className="doc-consult">
              <div className="doc-consult-head"><span>Evaluación pre-quirúrgica {e.date}</span><span>{e.procedure}</span></div>
              <p className="doc-text"><b>Diagnóstico:</b> {e.diagnosis || 's/d'}{e.asa ? ` · ASA ${e.asa}` : ''}{e.surgicalRisk ? ` · Riesgo quirúrgico ${e.surgicalRisk}` : ''}</p>
              {e.recommendations ? <p className="doc-text"><b>Recomendaciones:</b> {e.recommendations}</p> : null}
            </div>
          ))}
          {(patient.occupationalHistory || []).filter(e => e.status !== 'draft').map(e => (
            <div key={String(e.id)} className="doc-consult">
              <div className="doc-consult-head"><span>Evaluación médica laboral {e.date}</span><span>{e.aptitude}</span></div>
              <p className="doc-text"><b>Patologías de base:</b> {(e.antecedents?.basePathologies || []).join('; ') || 'ninguna declarada'}{e.antecedents?.regularMedication ? ` · Medicación: ${e.antecedents.regularMedication}` : ''}</p>
            </div>
          ))}
        </>
      ) : null}

      <div className="doc-title" style={{ marginTop: 14 }}>
        Evolución clínica ({consultations.length} {consultations.length === 1 ? 'consulta' : 'consultas'})
      </div>
      {consultations.length === 0 ? <p className="doc-muted">Sin consultas registradas.</p> : null}
      {consultations.map(c => (
        <div key={c.id} className="doc-consult">
          <div className="doc-consult-head">
            <span>{c.date}</span>
            <span>{c.motive}</span>
          </div>
          {c.hpi ? <p className="doc-text">{c.hpi}</p> : null}
          {c.vitals ? (
            <div className="doc-vitals">
              <span>PA: {c.vitals.bp_systolic || '--'}/{c.vitals.bp_diastolic || '--'}</span>
              <span>FC: {c.vitals.pulse || '--'}</span>
              <span>T°: {c.vitals.temp || '--'}</span>
              <span>Peso: {c.vitals.weight || '--'} kg</span>
              <span>Talla: {c.vitals.height || '--'} cm</span>
              {c.vitals.satO2 ? <span>SatO2: {c.vitals.satO2}%</span> : null}
              {c.vitals.glycemia ? <span>Glucemia: {c.vitals.glycemia}</span> : null}
            </div>
          ) : null}
          {c.physicalExam ? (
            <p className="doc-text">
              <b>Examen físico:</b> {c.physicalExam}
            </p>
          ) : null}
          {c.diagnoses && c.diagnoses.length > 0 ? (
            <p className="doc-text">
              <b>Diagnóstico:</b> {c.diagnoses.map(d => `[${d.code}] ${d.name}`).join(' | ')}
            </p>
          ) : null}
          {c.medications && c.medications.filter(m => m.drug).length > 0 ? (
            <p className="doc-text">
              <b>Tratamiento:</b>
              {'\n'}
              {c.medications
                .filter(m => m.drug)
                .map(m => `• ${m.drug} ${m.conc}${medQuantity(m) ? ' (' + medQuantity(m) + ')' : ''}: ${posology(m)}`)
                .join('\n')}
            </p>
          ) : null}
          {c.studyRequests && c.studyRequests.filter(s => s.content).length > 0 ? (
            <p className="doc-text">
              <b>Estudios solicitados:</b>
              {'\n'}
              {c.studyRequests
                .filter(s => s.content)
                .map(s => `• ${s.type}: ${s.content}`)
                .join('\n')}
            </p>
          ) : null}
          {c.studyResults && c.studyResults.filter(s => s.content).length > 0 ? (
            <p className="doc-text">
              <b>Resultados de estudios:</b>
              {'\n'}
              {c.studyResults
                .filter(s => s.content)
                .map(s => `• ${s.type}: ${s.content}`)
                .join('\n')}
            </p>
          ) : null}
          {c.goals ? (
            <p className="doc-text">
              <b>Indicaciones:</b> {c.goals}
            </p>
          ) : null}
        </div>
      ))}
      <DocFooter profile={profile} note="Historia clínica. Documento confidencial — uso exclusivo del paciente y del médico tratante." />
    </div>
  );
};
