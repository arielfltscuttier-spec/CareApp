import React from 'react';
import type { ConsultationRecord } from '../types/clinical';
import { treatmentDays, adherenceText } from '../utils/episodes';
import { tr } from '../i18n';

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="text-xs"><span className="font-bold text-slate-700">{label}: </span><span className="text-slate-700 whitespace-pre-line">{children}</span></div>
);

/** Resumen completo de una consulta: motivo, antecedentes, signos vitales, examen, estudios, resultados e indicación. */
/** labsInTable: el laboratorio ya se ve en la tabla de arriba; aquí solo se nombra. */
export const ConsultationSummary: React.FC<{ record: ConsultationRecord; labsInTable?: boolean }> = ({ record: r, labsInTable }) => {
  const v = r.vitals || ({} as ConsultationRecord['vitals']);
  const vit: [string, string | undefined, string][] = [
    ['PA', v.bp_systolic || v.bp_diastolic ? `${v.bp_systolic || '?'}/${v.bp_diastolic || '?'}` : '', 'mmHg'],
    ['FC', v.pulse, 'lpm'], ['FR', v.respRate, 'rpm'], ['Temp', v.temp, '°C'], ['SatO₂', v.satO2, '%'],
    ['Glucemia', v.glycemia, 'mg/dl'], ['Peso', v.weight, 'kg'], ['Talla', v.height, 'cm'], ['Circ. abd.', v.abdCircumference, 'cm'],
  ];
  const vitText = vit.filter(([, x]) => String(x || '').trim()).map(([k, x, u]) => `${tr(k)} ${x} ${u}`).join(' · ');
  const ants = (r.activeAntecedents || []).filter(a => a.name);
  const studies = (r.studyRequests || []).filter(s => s.content);
  const results = (r.studyResults || []).filter(s => s.content);
  const days = treatmentDays(r.medications);
  return (
    <div className="space-y-1.5">
      <Row label="Motivo de consulta">{r.motive || '—'}</Row>
      {r.hpi && <Row label="Enfermedad actual">{r.hpi}</Row>}
      {ants.length > 0 && <Row label="Antecedentes">{ants.map(a => `${a.code ? a.code + ' - ' : ''}${a.name}${a.time ? ` (${a.time})` : a.dxDate ? ` (desde ${a.dxDate})` : ''}${a.treatment && a.medication ? ` — ${a.medication}` : ''}${adherenceText(a.adherence)}`).join(' | ')}</Row>}
      {vitText && <Row label="Signos vitales">{vitText}</Row>}
      {r.physicalExam && <Row label="Examen físico">{r.physicalExam}</Row>}
      {r.diagnoses?.length > 0 && <Row label="Diagnósticos">{r.diagnoses.map(d => `${d.code ? d.code + ' - ' : ''}${d.name}`).join(' | ')}</Row>}
      {studies.length > 0 && <Row label="Estudios solicitados">{studies.map(s => `${s.type}: ${s.content}`).join(' | ')}</Row>}
      {results.length > 0 && <Row label="Resultados de estudios">{results.map(s => (labsInTable && /laborat/i.test(s.type || '') ? `${tr(s.type)} (${tr("valores en la tabla de Laboratorio")})` : `${s.type}: ${s.content}`)).join(' | ')}</Row>}
      {r.medications?.length > 0 && (
        <Row label={`Tratamiento indicado${days ? ` (${days} días)` : ''}`}>
          {r.medications.map(m => `${m.drug} ${m.conc}`.trim() + ` ${m.dose || ''} ${m.freq || ''}${m.duration ? ' x ' + m.duration : ''}`.replace(/\s+/g, ' ')).join(' | ')}
        </Row>
      )}
      {r.goals && <Row label="Indicaciones">{r.goals}</Row>}
      {r.nextVisit && <Row label="Próxima visita">{r.nextVisit}</Row>}
    </div>
  );
};
