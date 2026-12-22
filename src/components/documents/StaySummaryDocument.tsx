import React from 'react';
import type { Medication, Patient } from '../../types/clinical';
import type { Admission } from '../../types/hospital';
import type { DoctorProfile } from '../../config/doctor';
import type { PlanConsult } from '../../data/homePlan';
import { ddi, dmyToIso, isoToDisplay, todayStr } from '../../utils/format';
import { dxNameOnly } from '../../utils/episodes';
import { DocFooter, DocHeader, PatientBox } from './DocParts';
import { ClinicalDocument, medQuantity, posology } from './ClinicalDocument';

const filled = (l?: Medication[]) => (l || []).filter(m => (m.drug || '').trim());
export const staysOf = (p: Patient): Admission[] => [...(p.admissions || [])].sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date)));

/**
 * Tratamiento e indicaciones vigentes después de esa internación: los del control de hoy; si no, los del último
 * control posterior al alta; si no, los del alta. Nunca los de una consulta anterior a la internación.
 */
export function treatmentAfter(p: Patient, a: Admission, consult?: PlanConsult | null) {
  const from = dmyToIso(a.discharge?.date || a.date);
  const later = (p.history || []).filter(h => dmyToIso(h.date) >= from).sort((x, y) => dmyToIso(y.date).localeCompare(dmyToIso(x.date)) || Number(y.id) - Number(x.id));
  const visits = [...(consult ? [{ ...consult, date: (consult as { date?: string }).date || todayStr() }] : []), ...later];
  const med = visits.find(v => filled(v.medications).length);
  const goal = visits.find(v => v.goals?.trim());
  return {
    meds: med ? filled(med.medications) : filled(a.discharge?.medications),
    medsFrom: med ? `control del ${med.date}` : a.discharge ? `alta del ${a.discharge.date}` : '',
    goals: goal?.goals?.trim() || a.discharge?.indications?.trim() || '',
    goalsFrom: goal ? `control del ${goal.date}` : a.discharge ? `alta del ${a.discharge.date}` : '',
    diagnoses: (visits[0]?.diagnoses || []).filter(d => d.name?.trim()),
    next: visits.find(v => v.nextVisit)?.nextVisit || '',
    followUp: visits.length ? '' : a.discharge?.followUp?.trim() || '',
    date: med?.date || a.discharge?.date || todayStr(),
  };
}

/** Resumen de una internación para el paciente: qué tuvo, cómo evolucionó, qué toma ahora, qué debe hacer y su receta. */
export const StaySummaryDocument: React.FC<{ patient: Patient; profile: DoctorProfile; admission: Admission; consult?: PlanConsult | null; summary: string; withRx: boolean }> = ({ patient, profile, admission: a, consult, summary, withRx }) => {
  const d = a.discharge;
  const t = treatmentAfter(patient, a, consult);
  const days = d ? ddi(a.date, d.date) : null;
  const dx = (d?.diagnoses.length ? d.diagnoses : a.diagnoses).map(dxNameOnly).filter(Boolean);
  return (
    <>
      <div className="doc-sheet doc-flow" data-testid="resumen-internacion">
        <DocHeader profile={profile} tag="Resumen de internación" date={todayStr()} />
        <PatientBox patient={patient} />
        <div className="doc-h">Internación</div>
        <p className="doc-text"><b>Ingreso:</b> <span>{a.date}</span>{d ? <> · <b>Alta:</b> <span>{d.date}</span>{days ? <> · <b>Días:</b> <span>{days}</span></> : null}</> : <> · <b>Sigue internado</b></>}{a.sanatorium ? <> · <b>Lugar:</b> <span>{a.sanatorium}</span></> : null}</p>
        {a.reason ? <p className="doc-text"><b>Motivo:</b> <span>{a.reason}</span></p> : null}
        {dx.length ? <p className="doc-text"><b>Diagnóstico:</b> <span>{dx.join('; ')}</span></p> : null}
        {summary.trim() ? <p className="doc-text"><b>Qué pasó durante la internación:</b>{'\n'}<span>{summary.trim()}</span></p> : null}
        {d?.condition ? <p className="doc-text"><b>Condición al alta:</b> <span>{d.condition}</span></p> : null}
        {t.diagnoses.length ? <p className="doc-text"><b>Diagnóstico en el último control:</b> <span>{t.diagnoses.map(x => x.name).join('; ')}</span></p> : null}

        <div className="doc-h">Tratamiento actual</div>
        {t.meds.length ? (
          <>
            {t.medsFrom ? <p className="doc-small">Según el {t.medsFrom}</p> : null}
            <ol className="doc-meds">
              {t.meds.map((m, i) => (
                <li key={i} className="doc-med">
                  <div className="doc-med-name">{m.drug} {m.conc}{medQuantity(m) ? <span style={{ fontWeight: 400 }}> — ({medQuantity(m)})</span> : null}</div>
                  {posology(m) ? <div className="doc-med-dose">Indicación: <b>{posology(m)}</b></div> : null}
                </li>
              ))}
            </ol>
          </>
        ) : <p className="doc-muted">Sin medicamentos indicados.</p>}

        {t.goals ? <><div className="doc-h">Indicaciones y recomendaciones</div>{t.goalsFrom && t.goalsFrom !== t.medsFrom ? <p className="doc-small">Según el {t.goalsFrom}</p> : null}<p className="doc-text">{t.goals}</p></> : null}
        {t.next || t.followUp ? <p className="doc-text"><b>Próximo control:</b> <span>{t.next ? isoToDisplay(t.next) : t.followUp}</span></p> : null}
        <DocFooter profile={profile} />
      </div>
      {withRx && t.meds.length ? <ClinicalDocument patient={patient} profile={profile} mode="rx" data={{ date: t.date, medications: t.meds }} /> : null}
    </>
  );
};
