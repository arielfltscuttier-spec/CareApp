import React from 'react';
import type { Patient } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import type { PlanConsult } from '../../data/homePlan';
import { currentPlan } from '../../data/clinicalSummary';
import { todayStr } from '../../utils/format';
import { DocFooter, DocHeader, PatientBox } from './DocParts';
import { ClinicalDocument } from './ClinicalDocument';

/** Resumen clínico redactado (el texto ya revisado por el médico) y, si quiere, la receta vigente en otra hoja. */
export const ClinicalSummaryDocument: React.FC<{ patient: Patient; profile: DoctorProfile; consult?: PlanConsult | null; text: string; withRx: boolean }> = ({ patient, profile, consult, text, withRx }) => {
  const rx = withRx ? currentPlan(patient, consult).meds : undefined;
  return (
    <>
      <div className="doc-sheet doc-flow" data-testid="resumen-clinico">
        <DocHeader profile={profile} tag="Resumen clínico" date={todayStr()} />
        <PatientBox patient={patient} />
        {text.split(/\n\s*\n/).filter(x => x.trim()).map((x, i) => <p key={i} className="doc-text" style={{ marginBottom: 10 }}>{x.trim()}</p>)}
        <DocFooter profile={profile} />
      </div>
      {rx ? <ClinicalDocument patient={patient} profile={profile} mode="rx" data={{ date: rx.date, medications: rx.meds }} /> : null}
    </>
  );
};
