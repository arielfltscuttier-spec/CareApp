import React from 'react';
import type { Patient } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import type { ImageReport } from '../../data/imageReport';
import { plain, studyDef, studyLabel } from '../../data/imageReport';
import { todayStr } from '../../utils/format';
import { DocFooter, DocHeader, PatientBox } from './DocParts';

const day = (iso?: string) => (iso ? todayStr(new Date(iso)) : '');

/** Hoja del informe de imagen. Solo se usa con informes ya confirmados por el médico. */
export const ImageReportDocument: React.FC<{ patient: Patient; profile: DoctorProfile; report: ImageReport }> = ({ patient, profile, report: r }) => {
  const last = r.versions?.at(-1);
  const region = plain(studyLabel(r)).includes(plain(r.region.trim())) ? '' : r.region.trim(); // «Rx de tórax (Tórax)» no repite
  const part = (title: string, text: string) => (text.trim() ? <><div className="doc-h">{title}</div><p className="doc-text">{text.trim()}</p></> : null);
  return (
    <div className="doc-sheet doc-flow" data-testid="hoja-informe">
      <DocHeader profile={profile} tag={studyDef(r.study).tag} date={day(r.confirmedAt)} />
      <PatientBox patient={patient} />
      <p className="doc-text"><b>Estudio:</b> <span>{studyLabel(r)}</span>{region ? <span> ({region})</span> : null}</p>
      <p className="doc-text"><b>Fecha del estudio:</b> {r.date}</p>
      {part('Motivo', r.reason)}
      {part('Hallazgos', r.findings)}
      {part('Impresión', r.impression)}
      {part('Sugerencias', r.suggestions)}
      {last ? <p className="doc-muted"><span>Informe corregido. Reemplaza al del</span> <span>{day(last.confirmedAt)}</span></p> : null}
      <DocFooter profile={profile} />
    </div>
  );
};
