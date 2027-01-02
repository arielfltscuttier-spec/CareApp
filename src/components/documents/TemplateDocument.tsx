import React from 'react';
import type { Patient } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { tr } from '../../i18n';
import { DocFooter, DocHeader, PatientBox } from './DocParts';
import type { RenderedLine } from '../../data/docTemplates';

/** **negrita** dentro de un texto. */
const rich = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <React.Fragment key={i}>{part}</React.Fragment>));

export const TemplateDocument: React.FC<{ patient: Patient; profile: DoctorProfile; tag: string; date: string; lines: RenderedLine[]; patientBox?: boolean; signs?: { patient?: string; witness?: string } }> = ({ patient, profile, tag, date, lines, patientBox, signs }) => (
  <div className="doc-sheet">
    <div className="doc-body">
      <DocHeader profile={profile} tag={tag} date={date} />
      {patientBox ? <PatientBox patient={patient} /> : null}
      {lines.map((l, i) =>
        l.kind === 'title' ? <div key={i} className="doc-title" style={{ textAlign: 'center', marginTop: 14 }}>{rich(l.text)}</div>
        : l.kind === 'signs' ? (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, marginTop: 50, fontSize: '9pt' }}>
            {['Firma del paciente o representante legal', 'Firma del testigo'].map(t => (
              <div key={t} style={{ position: 'relative' }}>
                {(t.startsWith('Firma del paciente') ? signs?.patient : signs?.witness) ? <img src={(t.startsWith('Firma del paciente') ? signs?.patient : signs?.witness) as string} alt="" style={{ position: 'absolute', bottom: '100%', left: 8, maxHeight: 60, maxWidth: '85%' }} /> : null}
                <div style={{ borderTop: '1px solid #000', paddingTop: 4, fontWeight: 700 }}>{t}</div>
                <div style={{ marginTop: 6 }}>Aclaración: {t.startsWith('Firma del paciente') ? l.text.split('|')[0] : '______________________'}</div>
                <div style={{ marginTop: 4 }}>C.I. N°: {t.startsWith('Firma del paciente') && l.text.split('|')[1] ? l.text.split('|')[1] : '______________________'}</div>
              </div>
            ))}
          </div>
        )
        : l.kind === 'table' ? (
          <table key={i} style={{ width: '100%', borderCollapse: 'collapse', margin: '2px 0 10px', fontSize: '9.5pt' }}>
            <tbody>{l.text.split('\n').map((row, r) => (
              <tr key={r}>{row.split('|').map((x, k) => (
                <td key={k} style={{ border: '1px solid #999', padding: '4px 8px', width: k ? '30%' : '40%', textAlign: k ? 'center' : 'left', fontWeight: r === 0 || k === 0 ? 700 : 400, background: r === 0 ? '#eef2f1' : undefined }}>{r === 0 || k === 0 ? tr(x) : x}</td>
              ))}</tr>
            ))}</tbody>
          </table>
        )
        : l.kind === 'h' ? <div key={i} className="doc-h">{rich(l.text)}</div>
        : <p key={i} className="doc-text" style={{ marginBottom: 8, lineHeight: 1.5, textAlign: 'justify' }}>{rich(l.text)}</p>,
      )}
    </div>
    <DocFooter profile={profile} />
  </div>
);
