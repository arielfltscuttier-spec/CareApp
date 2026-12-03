import { licenseText } from '../../config/doctor';
import { SignatureImages } from './DocParts';
import React from 'react';
import type { Patient } from '../../types/clinical';
import { patientAgeLabel } from '../../types/clinical';
import type { OccupationalEvaluation } from '../../types/occupational';
import type { DoctorProfile } from '../../config/doctor';
import { genderLabel, isoToDisplay } from '../../utils/format';

const dash = (s: string | undefined | null, empty = 'No registrado') => (s && String(s).trim() ? s : empty);
const NOT_DONE = 'No realizado / no aportado';

/** Certificado de evaluación médica laboral: 2 hojas A4. */
export const OccupationalDocument: React.FC<{
  patient: Patient;
  evaluation: OccupationalEvaluation;
  profile: DoctorProfile;
}> = ({ patient, evaluation: ev, profile }) => {
  const age = patientAgeLabel(patient);
  const r = ev.riskFactors;
  const anyRisk = r.fisicos || r.quimicos || r.biologicos || r.ergonomicos || r.psicosociales;
  const aptClass = ev.aptitude === 'APTO' ? 'apto' : ev.aptitude === 'APTO CON RESTRICCIONES' ? 'restr' : ev.aptitude === 'NO APTO' ? 'noapto' : 'pend';
  const license = profile.license ? ` • ${licenseText(profile.license)}` : '';
  const vit = ev.vitals;

  return (
    <>
      {/* ===================== HOJA 1 ===================== */}
      <div className="doc-sheet">
        <div className="doc-body">
          <div className="doc-header">
            <div className="doc-brand">
              {profile.logo ? <img src={profile.logo} alt="Logo" className="doc-logo" /> : null}
              <div>
                <p className="doc-small" style={{ fontWeight: 700, textTransform: 'uppercase' }}>{profile.legalHeader}</p>
                <h1 className="doc-name" style={{ fontSize: '12.5pt' }}>Certificado de evaluación médica laboral y aptitud ocupacional</h1>
                <p className="doc-sub">
                  {profile.name} • {profile.occupationalTitle}
                  {license}
                </p>
                <p className="doc-small">{[profile.city, profile.address, profile.phone ? `Tel: ${profile.phone}` : ''].filter(Boolean).join(' • ')}</p>
              </div>
            </div>
            <div className="doc-right">
              <span className="doc-tag">{ev.examType}</span>
              <p className="doc-small" style={{ marginTop: 4 }}>Fecha: {ev.date}</p>
            </div>
          </div>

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
                <b>Enfermedades de base:</b>{' '}
                <b>{ev.antecedents.basePathologies.length > 0 ? ev.antecedents.basePathologies.join(' + ') : 'Ninguna declarada'}</b>
              </div>
              <div><b>Medicación habitual:</b> {dash(ev.antecedents.regularMedication, 'Ninguna')}</div>
              <div><b>Cirugías / traumatismos:</b> {dash(ev.antecedents.surgicalTrauma, 'Sin antecedentes')}</div>
              <div><b>Accidentes laborales previos:</b> {dash(ev.antecedents.declaredWorkAccidents, 'Ninguno declarado')}</div>
              <div><b>Enfermedades profesionales previas:</b> {dash(ev.antecedents.declaredOccupationalDiseases, 'Ninguna declarada')}</div>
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
        <div className="oc-foot">
          <span>{profile.name}{license}</span>
          <b>Hoja 1 de 2 — continúa en hoja 2 (estudios y dictamen)</b>
        </div>
      </div>

      {/* ===================== HOJA 2 ===================== */}
      <div className="doc-sheet">
        <div className="doc-body">
          <div className="doc-header">
            <div>
              <p className="doc-small" style={{ fontWeight: 700, textTransform: 'uppercase' }}>{profile.legalHeader} (hoja 2)</p>
              <p className="doc-sub">
                Trabajador: <b>{patient.fullName}</b> (C.I. N° {patient.id})
              </p>
            </div>
            <div className="doc-right doc-small">
              <div>Empresa: <b>{dash(ev.companyName, 'S/D')}</b></div>
              <div>Fecha: {ev.date}</div>
            </div>
          </div>

          <div className="oc-block">
            <div className="oc-title">4. Estudios auxiliares y paraclínicos</div>
            <div className="oc-grid2">
              <div><b>Hemograma:</b> {dash(ev.studies.hemograma, NOT_DONE)}</div>
              <div><b>Perfil lipídico:</b> {dash(ev.studies.perfilLipidico, NOT_DONE)}</div>
              <div><b>Orina simple:</b> {dash(ev.studies.orinaSimple, NOT_DONE)}</div>
              <div><b>Electrocardiograma:</b> {dash(ev.studies.ecgResultado, NOT_DONE)}</div>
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
            {ev.restrictionsDetail ? (
              <div style={{ border: '1px solid #111', padding: 5, marginBottom: 6, background: '#fff' }}>
                <b>Restricciones / limitaciones (temporales o permanentes):</b>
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
          <div className="oc-foot">
            <span>{profile.legalFooter}</span>
            <span>Hoja 2 de 2</span>
          </div>
        </div>
      </div>
    </>
  );
};
