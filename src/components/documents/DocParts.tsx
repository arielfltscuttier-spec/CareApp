import React from 'react';
import type { Patient } from '../../types/clinical';
import { patientAgeLabel } from '../../types/clinical';
import type { DoctorProfile } from '../../config/doctor';
import { useLetterhead, licenseText } from '../../config/doctor';
import { genderLabel, isoToDisplay } from '../../utils/format';
import { activeLetterStyle, FooterDeco, HeaderDeco, letterColors, letterVars, watermarkSrc } from './LetterStyles';

export const DocHeader: React.FC<{ profile: DoctorProfile; tag: string; date: string; sub?: string; dateLabel?: string }> = ({ profile, tag, date, sub, dateLabel = 'Fecha' }) => {
  const lh = useLetterhead();
  if (lh) {
    const lines = (lh.lines || '').split('\n').map(l => l.trim()).filter(Boolean);
    return (
      <div className="doc-head">
      <div className="doc-header-lh">
        <div className="doc-lh-row">
          {lh.logo ? <img src={lh.logo} alt="" className="doc-lh-logo" /> : null}
          <div className="doc-lh-center">
            {lh.title || !(lh.logo || lh.logoRight) ? <h1 className="doc-lh-title">{lh.title || lh.name}</h1> : null}
            {lines.map((l, i) => (
              <p key={i} className="doc-small">{l}</p>
            ))}
          </div>
          {lh.logoRight ? <img src={lh.logoRight} alt="" className="doc-lh-logo-r" /> : null}
        </div>
        <div className="doc-lh-tagrow">
          <span className="doc-tag">{tag}</span>
          <span className="doc-small">{sub ? sub + ' • ' : ''}{dateLabel}: {date}</span>
        </div>
      </div>
      </div>
    );
  }
  const st = activeLetterStyle(profile);
  const k = st ? letterColors(st) : null;
  // «doc-head»: en hojas largas el membrete se repite arriba de cada página (impresión y PDF).
  return (
    <div className="doc-head">
    {st && st.watermark && profile.logo ? <img src={watermarkSrc(profile.logo)} alt="" className="lhs-wm" aria-hidden="true" /> : null}
    <div className={st ? `doc-header lhs lhs-${st.id}` : 'doc-header'} style={k ? letterVars(k) : undefined}>
      {st && k ? <HeaderDeco id={st.id} k={k} /> : null}
      <div className="doc-brand">
        {profile.logo ? <img src={profile.logo} alt="Logo" className="doc-logo" /> : null}
        <div>
          <h1 className="doc-name">{profile.name}</h1>
          <p className="doc-sub">
            {profile.specialty}
            {profile.license ? ` • ${licenseText(profile.license)}` : ''}
          </p>
          <p className="doc-small">
            {[profile.city, profile.address, profile.phone ? `Tel: ${profile.phone}` : '', profile.email].filter(Boolean).join(' • ')}
          </p>
          {sub ? <p className="doc-small">{sub}</p> : null}
        </div>
      </div>
      <div className="doc-right">
        <span className="doc-tag">{tag}</span>
        <p className="doc-small" style={{ marginTop: 4 }}>
          {dateLabel}: {date}
        </p>
      </div>
    </div>
    </div>
  );
};

export const PatientBox: React.FC<{ patient: Patient }> = ({ patient }) => {
  const age = patientAgeLabel(patient);
  return (
    <div className="doc-patient">
      <div>
        <b>Paciente:</b> {patient.fullName}
      </div>
      <div>
        <b>C.I. / Documento:</b> {patient.id}
      </div>
      <div>
        <b>Edad:</b> {age ? `${age} años` : 'S/D'}
        {patient.birthDate ? ` (Nac. ${isoToDisplay(patient.birthDate)})` : ''}
      </div>
      <div>
        <b>Sexo:</b> {genderLabel(patient.gender)}
      </div>
      <div>
        <b>Teléfono:</b> {patient.phone || 'S/N'}
      </div>
      <div>
        <b>Alergias:</b> <span className={patient.allergies ? 'doc-alert' : ''}>{patient.allergies || 'No registradas'}</span>
      </div>
    </div>
  );
};

/** Firma del lugar elegido (o la personal) y, al lado, el sello personal. */
export const SignatureImages: React.FC<{ profile: DoctorProfile }> = ({ profile }) => {
  const sig = useLetterhead()?.signature || profile.signature;
  return (
    <>
      {sig ? <img src={sig} alt="Firma" /> : null}
      {profile.stamp ? <img src={profile.stamp} alt="Sello" className="doc-stamp" /> : null}
    </>
  );
};

export const DocFooter: React.FC<{ profile: DoctorProfile; note?: string }> = ({ profile, note }) => {
  const lh = useLetterhead();
  const st = lh ? null : activeLetterStyle(profile);
  const k = st ? letterColors(st) : null;
  const footer = (
  <div className="doc-footer">
    <div>{note || 'Documento médico. Válido con firma y sello del profesional.'}</div>
    <div className="doc-sign">
      <div className="doc-sign-box"><SignatureImages profile={profile} /></div>
      <b>{profile.name}</b>
      <div className="doc-small">
        {profile.specialty}
        {profile.license ? ` • ${licenseText(profile.license)}` : ''}
      </div>
    </div>
  </div>
  );
  if (!st || !k) return footer;
  return (
    <div className={`lhs-foot lhs-${st.id}`} style={letterVars(k)}>
      {footer}
      <FooterDeco id={st.id} k={k} />
    </div>
  );
};

/** Pie con el adorno del membrete elegido (para hojas que arman su propio pie, como el certificado laboral). */
export const LetterFoot: React.FC<{ profile: DoctorProfile; children: React.ReactNode }> = ({ profile, children }) => {
  const lh = useLetterhead();
  const st = lh ? null : activeLetterStyle(profile);
  const k = st ? letterColors(st) : null;
  if (!st || !k) return <>{children}</>;
  return (
    <div className={`lhs-foot lhs-${st.id}`} style={letterVars(k)}>
      {children}
      <FooterDeco id={st.id} k={k} />
    </div>
  );
};
