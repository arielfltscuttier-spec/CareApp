import React from 'react';
import type { Patient } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { DocFooter, DocHeader, PatientBox } from './DocParts';
import type { RenderedLine } from '../../data/docTemplates';

/** **negrita** dentro de un texto. */
const rich = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <React.Fragment key={i}>{part}</React.Fragment>));

export const TemplateDocument: React.FC<{ patient: Patient; profile: DoctorProfile; tag: string; date: string; lines: RenderedLine[]; patientBox?: boolean }> = ({ patient, profile, tag, date, lines, patientBox }) => (
  <div className="doc-sheet">
    <div className="doc-body">
      <DocHeader profile={profile} tag={tag} date={date} />
      {patientBox ? <PatientBox patient={patient} /> : null}
      {lines.map((l, i) =>
        l.kind === 'title' ? <div key={i} className="doc-title" style={{ textAlign: 'center', marginTop: 14 }}>{rich(l.text)}</div>
        : l.kind === 'h' ? <div key={i} className="doc-h">{rich(l.text)}</div>
        : <p key={i} className="doc-text" style={{ marginBottom: 8, lineHeight: 1.5, textAlign: 'justify' }}>{rich(l.text)}</p>,
      )}
    </div>
    <DocFooter profile={profile} />
  </div>
);
