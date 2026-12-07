import React from 'react';
import type { Patient } from '../../types/clinical';
import { patientAgeLabel } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { AESTHETIC_CONSENT, AESTHETIC_QUESTIONS, AESTHETIC_TEXT, AestheticRecord, FILLER_REGIONS, TOXIN_REGIONS } from '../../types/aesthetic';
import { DocFooter, DocHeader } from './DocParts';
import { isoToDisplay } from '../../utils/format';
import { FacePoints, KIND_COLOR, pointTotals } from '../FaceMap';

const stroke = { fill: 'none', stroke: '#222', strokeWidth: 1.3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Cara femenina de frente, en línea, para marcar a mano (dibujo propio). */
export const FaceFemale: React.FC<{ className?: string; children?: React.ReactNode }> = ({ className, children }) => (
  <svg viewBox="0 0 200 240" className={className} aria-label="Rostro femenino">
    <g {...stroke}>
      <path d="M100 30 C60 30 45 70 47 110 C49 150 65 185 100 205 C135 185 151 150 153 110 C155 70 140 30 100 30 Z" />
      <path d="M100 16 C52 16 32 58 36 104 C39 150 34 192 24 232" />
      <path d="M100 16 C148 16 168 58 164 104 C161 150 166 192 176 232" />
      <path d="M48 96 C56 56 82 40 112 42 C136 45 150 64 152 94" />
      <path d="M47 104 C40 104 39 124 48 130" />
      <path d="M153 104 C160 104 161 124 152 130" />
      <path d="M64 92 Q78 83 92 89" />
      <path d="M108 89 Q122 83 136 92" />
      <path d="M66 106 Q78 98 90 106 Q78 112 66 106 Z" />
      <path d="M110 106 Q122 98 134 106 Q122 112 110 106 Z" />
      <circle cx="78" cy="105.5" r="3.6" />
      <circle cx="122" cy="105.5" r="3.6" />
      <path d="M97 112 C96 122 94 131 92 138" />
      <path d="M89 140 Q94 145 100 143 Q106 145 111 140" />
      <path d="M82 162 Q91 155 100 159 Q109 155 118 162" />
      <path d="M82 162 Q100 176 118 162" />
      <path d="M84 162 Q100 165 116 162" />
      <path d="M80 196 L77 236" />
      <path d="M120 196 L123 236" />
    </g>
    {children}
  </svg>
);

/** Cara masculina de frente, en línea, para marcar a mano (dibujo propio). */
export const FaceMale: React.FC<{ className?: string; children?: React.ReactNode }> = ({ className, children }) => (
  <svg viewBox="0 0 200 240" className={className} aria-label="Rostro masculino">
    <g {...stroke}>
      <path d="M100 32 C62 32 50 65 50 105 C50 140 56 170 70 188 C80 200 90 206 100 206 C110 206 120 200 130 188 C144 170 150 140 150 105 C150 65 138 32 100 32 Z" />
      <path d="M50 102 C45 60 62 22 100 20 C138 22 155 60 150 102" />
      <path d="M52 86 C60 56 80 47 100 50 C120 47 140 56 148 86" />
      <path d="M50 104 C42 104 41 126 51 132" />
      <path d="M150 104 C158 104 159 126 149 132" />
      <path d="M64 92 L92 90" strokeWidth={2.4} />
      <path d="M108 90 L136 92" strokeWidth={2.4} />
      <path d="M68 105 Q79 99 90 105 Q79 110 68 105 Z" />
      <path d="M110 105 Q121 99 132 105 Q121 110 110 105 Z" />
      <circle cx="79" cy="104.8" r="3.2" />
      <circle cx="121" cy="104.8" r="3.2" />
      <path d="M97 110 C96 121 94 131 91 139" />
      <path d="M88 141 Q94 146 100 144 Q106 146 112 141" />
      <path d="M84 164 Q92 159 100 162 Q108 159 116 164" />
      <path d="M84 164 Q100 172 116 164" />
      <path d="M76 192 L72 236" />
      <path d="M124 192 L128 236" />
    </g>
    {children}
  </svg>
);

const cell: React.CSSProperties = { border: '1px solid #444', padding: '2px 4px', fontSize: '8pt', height: 15, verticalAlign: 'top' };
const head: React.CSSProperties = { ...cell, fontWeight: 800, background: '#eee', textAlign: 'center', fontSize: '7.5pt', textTransform: 'uppercase' };
const line: React.CSSProperties = { borderBottom: '1px solid #666', minHeight: 15, fontSize: '8.5pt', padding: '1px 2px' };
const lab: React.CSSProperties = { fontWeight: 700, fontSize: '8pt', marginRight: 4 };

const Field: React.FC<{ label: string; value?: string; flex?: number }> = ({ label, value, flex = 1 }) => (
  <div style={{ flex, display: 'flex', alignItems: 'flex-end', ...line }}>
    <span style={lab}>{label}:</span>
    <span>{value || ''}</span>
  </div>
);

export const AestheticDocument: React.FC<{ patient: Patient; profile: DoctorProfile; rec: AestheticRecord }> = ({ patient, profile, rec }) => {
  const T = AESTHETIC_TEXT[rec.lang];
  const pt = rec.lang === 'pt' ? 1 : 0;
  const date = isoToDisplay(rec.date);
  const age = patientAgeLabel(patient);
  const gender = patient.gender === 'F' ? T.female : patient.gender === 'M' ? T.male : T.other;
  const plan = Array.from({ length: 8 }, (_, i) => rec.plan[i] || '');
  const payRows = [...rec.payments, ...Array.from({ length: Math.max(0, 3 - rec.payments.length) }, () => null)];
  const fillerFor = (r: [string, string]) => rec.filler.find(f => f.region === r[0]);
  const toxinFor = (r: [string, string]) => rec.toxin.find(f => f.region === r[0]);
  const extraFiller = rec.filler.filter(f => !FILLER_REGIONS.some(r => r[0] === f.region));
  const extraToxin = rec.toxin.filter(f => !TOXIN_REGIONS.some(r => r[0] === f.region));
  const totalUnits = rec.toxin.reduce((s, r) => s + (parseFloat(String(r.units).replace(',', '.')) || 0), 0);

  return (
    <>
      <div className="doc-sheet" style={{ padding: '10mm 12mm' }}>
        <div className="doc-body">
          <DocHeader profile={profile} tag={T.title} date={date} dateLabel={T.date} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', gap: 10 }}><Field label={T.name} value={patient.fullName} flex={3} /><Field label={T.course} value={rec.course} /></div>
            <div style={{ display: 'flex', gap: 10 }}><Field label={T.address} value={rec.address} flex={3} /><Field label={T.birth} value={patient.birthDate ? `${isoToDisplay(patient.birthDate)}${age ? ` (${age})` : ''}` : age ? String(age) : ''} flex={2} /></div>
            <div style={{ display: 'flex', gap: 10 }}><Field label={T.phone} value={patient.phone} /><Field label={T.gender} value={gender} /><Field label={T.email} value={rec.email} flex={2} /></div>
            <div style={{ display: 'flex', gap: 10 }}><Field label={T.doc1} value={patient.id} /><Field label={T.doc2} value={rec.doc2} /></div>
            {rec.complaint ? <Field label={T.complaint} value={rec.complaint} /> : null}
          </div>

          <div className="doc-h">{T.plan}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 14, rowGap: 2 }}>
            {[0, 4, 1, 5, 2, 6, 3, 7].map(i => <div key={i} style={line}><b>{i + 1})</b> {plan[i]}</div>)}
          </div>

          <div className="doc-h" style={{ textAlign: 'center' }}>{T.budget}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={head}>{T.date}</th><th style={head}>{T.amount}</th><th style={head}>{T.method}</th><th style={head}>{T.receivedBy}</th><th style={head}>{T.initials}</th></tr></thead>
            <tbody>
              {payRows.map((p, i) => (
                <tr key={p?.id || `b${i}`}><td style={cell}>{p ? isoToDisplay(p.date) : ''}</td><td style={cell}>{p?.amount || ''}</td><td style={cell}>{p?.method || ''}</td><td style={cell}>{p?.receivedBy || ''}</td><td style={{ ...cell, width: '22%' }} /></tr>
              ))}
            </tbody>
          </table>

          <div style={{ border: '1px solid #444', marginTop: 8, padding: '4px 6px', breakInside: 'avoid' }}>
            <div style={{ fontWeight: 800, fontSize: '8.5pt' }}>{T.clinical}</div>
            {(rec.points || []).length ? (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 24 }}>
                {patient.gender === 'M'
                  ? <FaceMale className="aes-face"><FacePoints points={rec.points || []} /></FaceMale>
                  : <FaceFemale className="aes-face"><FacePoints points={rec.points || []} /></FaceFemale>}
                <table style={{ borderCollapse: 'collapse', fontSize: '8pt' }}>
                  <thead><tr><th style={head}>{T.product}</th><th style={head}>{pt ? 'Lote' : 'Lote'}</th><th style={head}>Total</th></tr></thead>
                  <tbody>
                    {pointTotals(rec.points || []).map((t, i) => (
                      <tr key={i}>
                        <td style={cell}><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: KIND_COLOR[t.kind], marginRight: 4 }} />{t.product || t.kind}</td>
                        <td style={cell}>{t.lot}</td>
                        <td style={cell}>{t.total ? `${String(Math.round(t.total * 100) / 100).replace('.', ',')} ${t.unit}` : t.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 30 }}>
                <FaceFemale className="aes-face" />
                <FaceMale className="aes-face" />
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 0.55fr 1.1fr', gap: 6, marginTop: 8, alignItems: 'start' }}>
            <div style={{ border: '1px solid #444', padding: 4 }}>
              <div style={{ fontWeight: 800, fontSize: '8.5pt' }}>{T.filler}</div>
              <div style={{ fontSize: '8pt', margin: '2px 0 3px' }}><b>{T.applied}:</b> {rec.fillerDate ? isoToDisplay(rec.fillerDate) : '____/____/______'}</div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={head}>{T.region}</th><th style={head}>{T.product}</th><th style={head}>{T.volume}</th></tr></thead>
                <tbody>
                  {FILLER_REGIONS.map(r => { const f = fillerFor(r); return <tr key={r[0]}><td style={cell}>{r[pt]}</td><td style={cell}>{f?.product || ''}</td><td style={cell}>{f?.volume || ''}</td></tr>; })}
                  {extraFiller.map((f, i) => <tr key={`x${i}`}><td style={cell}>{f.region}</td><td style={cell}>{f.product}</td><td style={cell}>{f.volume}</td></tr>)}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[0, 1, 2, 3].map(i => (
                <div key={i} style={{ border: '1px solid #444', height: 64, fontSize: '7pt', fontWeight: 800, textAlign: 'center', padding: 2, textTransform: 'uppercase' }}>{T.label}</div>
              ))}
            </div>
            <div style={{ border: '1px solid #444', padding: 4 }}>
              <div style={{ fontWeight: 800, fontSize: '8.5pt' }}>{T.toxin}</div>
              <div style={{ fontSize: '8pt', margin: '2px 0 1px' }}><b>{T.applied}:</b> {rec.toxinDate ? isoToDisplay(rec.toxinDate) : '____/____/______'}</div>
              <div style={{ fontSize: '8pt', margin: '0 0 3px' }}><b>{T.brand}:</b> {rec.toxinBrand || '______________________'}{rec.toxinLot ? <> · <b>{pt ? 'Lote' : 'Lote'}:</b> {rec.toxinLot}</> : null}</div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={head}>{T.region}</th><th style={head}>{T.units}</th></tr></thead>
                <tbody>
                  {TOXIN_REGIONS.map(r => { const f = toxinFor(r); return <tr key={r[0]}><td style={cell}>{r[pt]}</td><td style={{ ...cell, width: '28%' }}>{f?.units || ''}</td></tr>; })}
                  {extraToxin.map((f, i) => <tr key={`x${i}`}><td style={cell}>{f.region}</td><td style={cell}>{f.units}</td></tr>)}
                  <tr><td style={{ ...cell, fontWeight: 800 }}>{T.total.toUpperCase()}</td><td style={{ ...cell, fontWeight: 800 }}>{totalUnits ? String(totalUnits) : ''}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div style={{ marginTop: 8, ...line }}><span style={lab}>{T.notes}:</span>{rec.notes || ''}</div>
          {!rec.notes ? <div style={{ ...line, marginTop: 4 }} /> : null}
        </div>
      </div>

      <div className="doc-sheet" style={{ padding: '10mm 12mm' }}>
        <div className="doc-body">
          <DocHeader profile={profile} tag={`${T.anamnesis} (${T.page} 2)`} date={date} sub={patient.fullName} dateLabel={T.date} />
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {AESTHETIC_QUESTIONS.map(([k, es, ptq]) => {
                const a = rec.anamnesis[k] || { a: '', d: '' };
                const box = (on: boolean) => <span style={{ display: 'inline-block', width: 9, height: 9, border: '1px solid #222', marginRight: 3, verticalAlign: 'middle', background: on ? '#222' : 'transparent' }} />;
                return (
                  <tr key={k}>
                    <td style={{ ...cell, border: 'none', borderBottom: '1px solid #bbb', width: '50%' }}>{pt ? ptq : es}</td>
                    <td style={{ ...cell, border: 'none', borderBottom: '1px solid #bbb', whiteSpace: 'nowrap', width: '13%' }}>{box(a.a === 'si')}{T.yes} &nbsp;{box(a.a === 'no')}{T.no}</td>
                    <td style={{ ...cell, border: 'none', borderBottom: '1px solid #bbb' }}>{a.d}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="doc-h" style={{ marginTop: 12 }}>{T.consent}</div>
          {AESTHETIC_CONSENT[rec.lang].map((p, i) => <p key={i} style={{ fontSize: '8pt', textAlign: 'justify', margin: '0 0 4px', lineHeight: 1.35 }}>{p}</p>)}

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px 16px', marginTop: 14, fontSize: '8.5pt' }}>
            <Field label={T.patientName} value={patient.fullName} /><Field label={T.idNumber} value={patient.id} />
            <Field label={T.date} value="" /><Field label={T.signature} value="" />
          </div>

          <div style={{ marginTop: 12, borderTop: '1px dashed #999', paddingTop: 6 }}>
            <div style={{ fontWeight: 800, fontSize: '8.5pt' }}>{T.revoke}</div>
            <p style={{ fontSize: '8pt', margin: '3px 0 8px' }}>{T.revokeText}</p>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px 16px', fontSize: '8.5pt' }}>
              <Field label={T.patientName} value="" /><Field label={T.idNumber} value="" />
              <Field label={T.date} value="" /><Field label={T.signature} value="" />
            </div>
          </div>
        </div>
        <DocFooter profile={profile} note={pt ? 'Documento clínico. Válido com assinatura e carimbo do profissional.' : undefined} />
      </div>
    </>
  );
};
