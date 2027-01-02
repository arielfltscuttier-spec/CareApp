import { licenseText } from '../../config/doctor';
import { DocHeader, LetterFoot, SignatureImages } from './DocParts';
import React from 'react';
import type { Patient } from '../../types/clinical';
import { patientAgeLabel } from '../../types/clinical';
import type { OccupationalEvaluation } from '../../types/occupational';
import type { DoctorProfile } from '../../config/doctor';
import { genderLabel, isoToDisplay } from '../../utils/format';

const dash = (s: string | undefined | null, empty = 'No registrado') => (s && String(s).trim() ? s : empty);
const NOT_DONE = 'No realizado / no aportado';
const aptClassOf = (ev: OccupationalEvaluation) => (ev.aptitude === 'APTO' ? 'apto' : ev.aptitude === 'APTO CON RESTRICCIONES' || ev.aptitude === 'PENDIENTE DE REEVALUACIÓN' ? 'restr' : ev.aptitude === 'NO APTO' ? 'noapto' : 'pend');

/** Fecha en que se vuelve a evaluar («pendiente de reevaluación»). */
const ReviewLine: React.FC<{ ev: OccupationalEvaluation }> = ({ ev }) => (ev.aptitude === 'PENDIENTE DE REEVALUACIÓN' && ev.reviewDate ? <div style={{ marginBottom: 6 }}><b>Fecha de la reevaluación:</b> {isoToDisplay(ev.reviewDate)}</div> : null);
/** El certificado completo lleva diagnósticos: la empresa recibe solo su copia. */
const PrivateNote = () => <p className="doc-small" style={{ fontWeight: 700, border: '1px solid #111', padding: '3px 6px', margin: '0 0 6px' }}>Contiene datos médicos. Para el trabajador y el médico; no entregar al empleador.</p>;

/** Certificado de evaluación médica laboral: 2 hojas A4. */
export const OccupationalDocument: React.FC<{
  patient: Patient;
  evaluation: OccupationalEvaluation;
  profile: DoctorProfile;
}> = ({ patient, evaluation: ev, profile }) => {
  const age = patientAgeLabel(patient);
  const r = ev.riskFactors;
  const anyRisk = r.fisicos || r.quimicos || r.biologicos || r.ergonomicos || r.psicosociales;
  const aptClass = aptClassOf(ev);
  const license = profile.license ? ` • ${licenseText(profile.license)}` : '';
  const vit = ev.vitals;

  return (
    <>
      {/* ===================== HOJA 1 ===================== */}
      <div className="doc-sheet">
        <div className="doc-body">
          <DocHeader profile={profile} tag="Certificado de aptitud laboral" date={ev.date} sub={ev.examType} />
          {profile.legalHeader ? <p className="doc-small" style={{ fontWeight: 700, textTransform: 'uppercase', margin: '-4px 0 6px' }}>{profile.legalHeader}</p> : null}

          <PrivateNote />
          <div className="oc-block">
            <div className="oc-title">1. Datos de filiación del trabajador y de la empresa</div>
            <div className="oc-grid3">
              <div><b>Trabajador:</b> {patient.fullName}</div>
              <div><b>C.I. N°:</b> {patient.id}</div>
              <div>
                <b>Nacimiento:</b> {patient.birthDate ? isoToDisplay(patient.birthDate) : 'S/D'} ({age ? `${age} años` : 'edad S/D'})
              </div>
              <div><b>Empresa:</b> {dash(ev.companyName, 'S/D')}</div>
              <div><b>RUC:</b> {dash(ev.companyRuc, 'S/D')}</div>
              <div><b>Puesto:</b> {dash(ev.jobPosition, 'S/D')}</div>
              <div><b>Antigüedad:</b> {dash(ev.seniority, 'S/D')}</div>
              <div><b>Horario:</b> {dash(ev.workShift, 'S/D')}</div>
              <div><b>Sexo / Tel.:</b> {genderLabel(patient.gender)} | {patient.phone || 'S/N'}</div>
            </div>
            <div style={{ marginTop: 5, paddingTop: 4, borderTop: '1px solid #ccc' }}>
              <b>Factores de riesgo del puesto: </b>
              {r.fisicos && <span className="oc-chip">Físicos</span>}
              {r.quimicos && <span className="oc-chip">Químicos</span>}
              {r.biologicos && <span className="oc-chip">Biológicos</span>}
              {r.ergonomicos && <span className="oc-chip">Ergonómicos</span>}
              {r.psicosociales && <span className="oc-chip">Psicosociales</span>}
              {!anyRisk && <span>Sin factores de riesgo específicos declarados</span>}
              {r.observacionesRiesgo ? <div style={{ marginTop: 2 }}>{r.observacionesRiesgo}</div> : null}
            </div>
          </div>

          <div className="oc-block">
            <div className="oc-title">2. Antecedentes clínicos y laborales declarados</div>
            <div className="oc-grid2">
              <div className="oc-span2">
                <b>Diagnósticos / enfermedades de base:</b>{' '}
                <b>{ev.antecedents.basePathologies.length > 0 ? ev.antecedents.basePathologies.join(' + ') : 'Ninguna declarada'}</b>
              </div>
              <div><b>Medicación habitual:</b> {dash(ev.antecedents.regularMedication, 'Ninguna')}</div>
              <div><b>Cirugías / traumatismos:</b> {dash(ev.antecedents.surgicalTrauma, 'Sin antecedentes')}</div>
              <div><b>Accidentes de trabajo:</b> {dash(ev.antecedents.declaredWorkAccidents, 'Ninguno declarado')}</div>
              <div><b>Enfermedades profesionales:</b> {dash(ev.antecedents.declaredOccupationalDiseases, 'Ninguna declarada')}</div>
              <div><b>Alergias:</b> {patient.allergies || 'No registradas'}</div>
            </div>
          </div>

          <div className="oc-block">
            <div className="oc-title">3. Examen físico dirigido y antropometría</div>
            <div className="oc-grid4">
              <div>PA: <b>{vit.bp_systolic || '--'}/{vit.bp_diastolic || '--'} mmHg</b></div>
              <div>FC: <b>{vit.pulse || '--'} lpm</b></div>
              <div>Peso/Talla: <b>{vit.weight || '--'} kg / {vit.height || '--'} cm</b></div>
              <div>IMC: <b>{vit.bmi && vit.bmi !== '--' ? vit.bmi : '--'} kg/m²</b></div>
            </div>
            <div className="oc-grid2">
              <div>
                <b>Agudeza visual (Snellen):</b> OD {dash(ev.physicalExam.agudezaVisualOD, '--')} | OI {dash(ev.physicalExam.agudezaVisualOI, '--')}{' '}
                {ev.physicalExam.conLentes ? '(con lentes)' : '(sin lentes)'}
              </div>
              <div><b>Cabeza y cuello:</b> {dash(ev.physicalExam.cabezaCuello)}</div>
              <div><b>Cardiovascular:</b> {dash(ev.physicalExam.cardiovascular)}</div>
              <div><b>Respiratorio:</b> {dash(ev.physicalExam.respiratorio)}</div>
              <div><b>Abdomen y paredes (hernias):</b> {dash(ev.physicalExam.abdomenParedes)}</div>
              <div><b>Audición y otoscopía:</b> {dash(ev.physicalExam.audicionOtoscopia)}</div>
              <div className="oc-span2"><b>Columna y sistema osteomuscular:</b> {dash(ev.physicalExam.columnaOsteomuscular)}</div>
              <div><b>Extremidades y várices:</b> {dash(ev.physicalExam.extremidadesVarices)}</div>
              <div><b>Sistema nervioso:</b> {dash(ev.physicalExam.sistemaNervioso)}</div>
              <div><b>Piel y tegumentos:</b> {dash(ev.physicalExam.pielFaneras)}</div>
              {ev.physicalExam.hallazgosPatologicos ? (
                <div className="oc-span2"><b>Hallazgos patológicos:</b> {ev.physicalExam.hallazgosPatologicos}</div>
              ) : null}
            </div>
          </div>
        </div>
        <LetterFoot profile={profile}>
          <div className="oc-foot">
            <span>{profile.name}{license}</span>
            <b>Hoja 1 de 2 — continúa en hoja 2 (estudios y dictamen)</b>
          </div>
        </LetterFoot>
      </div>

      {/* ===================== HOJA 2 ===================== */}
      <div className="doc-sheet">
        <div className="doc-body">
          <DocHeader profile={profile} tag="Certificado laboral (hoja 2)" date={ev.date} sub={`Trabajador: ${patient.fullName} (C.I. N° ${patient.id}) • Empresa: ${dash(ev.companyName, 'S/D')}`} />

          <PrivateNote />
          <div className="oc-block">
            <div className="oc-title">4. Estudios auxiliares y paraclínicos</div>
            <div className="oc-grid2">
              <div><b>Hemograma:</b> {dash(ev.studies.hemograma, NOT_DONE)}</div>
              <div><b>Perfil lipídico:</b> {dash(ev.studies.perfilLipidico, NOT_DONE)}</div>
              <div><b>Glucemia, riñón e hígado:</b> {dash(ev.studies.quimica, NOT_DONE)}</div>
              <div><b>Orina simple:</b> {dash(ev.studies.orinaSimple, NOT_DONE)}</div>
              <div><b>Electrocardiograma:</b> {dash(ev.studies.ecgResultado, NOT_DONE)}</div>
              <div><b>Rx de tórax / imágenes:</b> {dash(ev.studies.rxTorax, NOT_DONE)}</div>
              <div><b>Evaluación visual ocupacional:</b> {dash(ev.studies.evaluacionVisual, NOT_DONE)}</div>
              <div><b>Audiometría:</b> {dash(ev.studies.audiometria, NOT_DONE)}</div>
              <div><b>Espirometría:</b> {dash(ev.studies.espirometria, NOT_DONE)}</div>
              {ev.studies.otrosEstudios ? <div><b>Otros:</b> {ev.studies.otrosEstudios}</div> : null}
            </div>
            {ev.studies.estudiosExtrasAportados ? (
              <div style={{ marginTop: 5, paddingTop: 4, borderTop: '1px solid #ccc' }}>
                <b>Estudios e informes adicionales aportados por el trabajador:</b>
                <div style={{ whiteSpace: 'pre-line', fontStyle: 'italic' }}>{ev.studies.estudiosExtrasAportados}</div>
              </div>
            ) : null}
          </div>

          <div className="oc-apt">
            <div className="oc-apt-head">
              <b style={{ textTransform: 'uppercase', fontSize: '9.5pt' }}>5. Conclusión y dictamen de aptitud médico-laboral</b>
              <span className={`oc-badge ${aptClass}`}>{ev.aptitude ? `Dictamen: ${ev.aptitude}` : 'Sin dictamen'}</span>
            </div>
            <ReviewLine ev={ev} />
            {ev.restrictionsDetail ? (
              <div style={{ border: '1px solid #111', padding: 5, marginBottom: 6, background: '#fff' }}>
                <b>Restricciones:</b>
                <div style={{ whiteSpace: 'pre-line' }}>{ev.restrictionsDetail}</div>
              </div>
            ) : null}
            <div className="oc-grid2">
              <div>
                <b>Recomendaciones para el empleador:</b>
                <div style={{ whiteSpace: 'pre-line' }}>{dash(ev.employerRecommendations, 'Sin recomendaciones específicas.')}</div>
              </div>
              <div>
                <b>Recomendaciones para el trabajador:</b>
                <div style={{ whiteSpace: 'pre-line' }}>{dash(ev.workerRecommendations, 'Sin recomendaciones específicas.')}</div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="oc-sigs">
            <div>
              <div className="oc-sigline"><SignatureImages profile={profile} /></div>
              <b>{profile.name}</b>
              <div className="doc-small">{profile.specialty}{license}</div>
              <div className="doc-small" style={{ textTransform: 'uppercase' }}>Médico evaluador</div>
            </div>
            <div>
              <div className="oc-sigline" />
              <b>{patient.fullName}</b>
              <div className="doc-small">C.I. N° {patient.id}</div>
              <div className="doc-small" style={{ textTransform: 'uppercase' }}>Trabajador evaluado (notificado del resultado)</div>
            </div>
          </div>
          <LetterFoot profile={profile}>
            <div className="oc-foot">
              <span>{profile.legalFooter}</span>
              <span>Hoja 2 de 2</span>
            </div>
          </LetterFoot>
        </div>
      </div>
    </>
  );
};

/** Datos de identificación comunes a las copias cortas. */
const WorkerIdBlock: React.FC<{ patient: Patient; ev: OccupationalEvaluation }> = ({ patient, ev }) => (
  <div className="oc-block">
    <div className="oc-title">Datos del trabajador y del puesto</div>
    <div className="oc-grid3">
      <div><b>Trabajador:</b> {patient.fullName}</div>
      <div><b>C.I. N°:</b> {patient.id}</div>
      <div><b>Tipo de examen:</b> {ev.examType}</div>
      <div><b>Empresa:</b> {dash(ev.companyName, 'S/D')}</div>
      <div><b>RUC:</b> {dash(ev.companyRuc, 'S/D')}</div>
      <div><b>Puesto:</b> {dash(ev.jobPosition, 'S/D')}</div>
    </div>
  </div>
);

const SignBlock: React.FC<{ patient: Patient; profile: DoctorProfile; workerLabel: string }> = ({ patient, profile, workerLabel }) => {
  const license = profile.license ? ` • ${licenseText(profile.license)}` : '';
  return (
    <div className="oc-sigs">
      <div>
        <div className="oc-sigline"><SignatureImages profile={profile} /></div>
        <b>{profile.name}</b>
        <div className="doc-small">{profile.occupationalTitle || profile.specialty}{license}</div>
        <div className="doc-small" style={{ textTransform: 'uppercase' }}>Médico evaluador</div>
      </div>
      <div>
        <div className="oc-sigline" />
        <b>{patient.fullName}</b>
        <div className="doc-small">C.I. N° {patient.id}</div>
        <div className="doc-small" style={{ textTransform: 'uppercase' }}>{workerLabel}</div>
      </div>
    </div>
  );
};

/**
 * Copia para el empleador: solo el dictamen, las restricciones y las recomendaciones para la empresa.
 * No lleva diagnósticos ni resultados (secreto médico).
 */
export const OccupationalEmployerCopy: React.FC<{ patient: Patient; evaluation: OccupationalEvaluation; profile: DoctorProfile }> = ({ patient, evaluation: ev, profile }) => (
  <div className="doc-sheet">
    <div className="doc-body">
      <DocHeader profile={profile} tag="Constancia de aptitud laboral" date={ev.date} sub="Copia para el empleador" />
      {profile.legalHeader ? <p className="doc-small" style={{ fontWeight: 700, textTransform: 'uppercase', margin: '-4px 0 6px' }}>{profile.legalHeader}</p> : null}
      <WorkerIdBlock patient={patient} ev={ev} />
      <div className="oc-apt">
        <div className="oc-apt-head">
          <b style={{ textTransform: 'uppercase', fontSize: '9.5pt' }}>Dictamen de aptitud médico-laboral</b>
          <span className={`oc-badge ${aptClassOf(ev)}`}>{ev.aptitude || 'Sin dictamen'}</span>
        </div>
        <ReviewLine ev={ev} />
        {ev.restrictionsDetail ? (
          <div style={{ border: '1px solid #111', padding: 5, marginBottom: 6, background: '#fff' }}>
            <b>Restricciones / limitaciones para el puesto:</b>
            <div style={{ whiteSpace: 'pre-line' }}>{ev.restrictionsDetail}</div>
          </div>
        ) : null}
        <b>Recomendaciones para el empleador:</b>
        <div style={{ whiteSpace: 'pre-line' }}>{dash(ev.employerRecommendations, 'Sin recomendaciones específicas.')}</div>
      </div>
      <p className="doc-small" style={{ fontStyle: 'italic' }}>
        Por secreto médico, esta constancia no incluye diagnósticos ni resultados de estudios. El certificado completo queda en poder del trabajador y del médico evaluador.
      </p>
    </div>
    <div>
      <SignBlock patient={patient} profile={profile} workerLabel="Trabajador (notificado del resultado)" />
      <LetterFoot profile={profile}>
        <div className="oc-foot"><span>{profile.legalFooter}</span><span>Copia para el empleador</span></div>
      </LetterFoot>
    </div>
  </div>
);

/** Hoja para el trabajador: su dictamen, lo que se encontró y qué tiene que hacer. */
export const OccupationalWorkerSheet: React.FC<{ patient: Patient; evaluation: OccupationalEvaluation; profile: DoctorProfile }> = ({ patient, evaluation: ev, profile }) => {
  const vit = ev.vitals;
  const findings: [string, string | undefined][] = [
    ['Hemograma', ev.studies.hemograma], ['Perfil lipídico', ev.studies.perfilLipidico], ['Glucemia, riñón e hígado', ev.studies.quimica],
    ['Orina', ev.studies.orinaSimple], ['Electrocardiograma', ev.studies.ecgResultado], ['Rx / imágenes', ev.studies.rxTorax],
    ['Audiometría', ev.studies.audiometria], ['Espirometría', ev.studies.espirometria], ['Visión', ev.studies.evaluacionVisual],
  ];
  return (
    <div className="doc-sheet">
      <div className="doc-body">
        <DocHeader profile={profile} tag="Resultado de su examen laboral" date={ev.date} sub="Hoja para el trabajador" />
        <WorkerIdBlock patient={patient} ev={ev} />
        <div className="oc-block">
          <div className="oc-title">Lo que encontramos</div>
          <div><b>Diagnósticos:</b> {ev.antecedents.basePathologies.length ? ev.antecedents.basePathologies.join(' + ') : 'Ninguno'}</div>
          <div className="oc-grid4" style={{ marginTop: 4 }}>
            <div>PA: <b>{vit.bp_systolic || '--'}/{vit.bp_diastolic || '--'}</b></div>
            <div>FC: <b>{vit.pulse || '--'}</b></div>
            <div>Peso: <b>{vit.weight || '--'} kg</b></div>
            <div>IMC: <b>{vit.bmi || '--'}</b></div>
          </div>
          {findings.filter(([, v]) => String(v || '').trim()).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
        </div>
        <div className="oc-apt">
          <div className="oc-apt-head">
            <b style={{ textTransform: 'uppercase', fontSize: '9.5pt' }}>Dictamen</b>
            <span className={`oc-badge ${aptClassOf(ev)}`}>{ev.aptitude || 'Sin dictamen'}</span>
          </div>
          <ReviewLine ev={ev} />
          {ev.restrictionsDetail ? <div style={{ whiteSpace: 'pre-line', marginBottom: 6 }}><b>Restricciones:</b> {ev.restrictionsDetail}</div> : null}
          <b>Lo que usted tiene que hacer:</b>
          <div style={{ whiteSpace: 'pre-line', fontSize: '10.5pt' }}>{dash(ev.workerRecommendations, 'Mantener hábitos saludables y su control médico anual.')}</div>
        </div>
      </div>
      <div>
        <SignBlock patient={patient} profile={profile} workerLabel="Recibí la hoja" />
        <LetterFoot profile={profile}>
          <div className="oc-foot"><span>{profile.legalFooter}</span><span>Hoja para el trabajador</span></div>
        </LetterFoot>
      </div>
    </div>
  );
};
