import React, { useState } from 'react';
import type { Patient } from '../types/clinical';
import type { OccupationalEvaluation } from '../types/occupational';
import { useDoctor } from '../config/doctor';
import { DocumentModal } from './DocumentModal';
import { OccupationalDocument, OccupationalEmployerCopy, OccupationalWorkerSheet } from './documents/OccupationalDocument';
import { safeFileName } from '../utils/format';

type Tab = 'completo' | 'empleador' | 'trabajador';
const TABS: { id: Tab; label: string }[] = [
  { id: 'completo', label: 'Certificado completo (2 hojas)' },
  { id: 'empleador', label: 'Copia para el empleador' },
  { id: 'trabajador', label: 'Hoja para el trabajador' },
];

export const OccupationalPreviewModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  evaluation: OccupationalEvaluation | null;
  onRememberPlace?: (placeId: string) => void;
}> = ({ isOpen, onClose, patient, evaluation, onRememberPlace }) => {
  const profile = useDoctor();
  const [tab, setTab] = useState<Tab>('completo');
  if (!isOpen || !patient || !evaluation) return null;
  const doc = tab === 'empleador'
    ? <OccupationalEmployerCopy patient={patient} evaluation={evaluation} profile={profile} />
    : tab === 'trabajador'
      ? <OccupationalWorkerSheet patient={patient} evaluation={evaluation} profile={profile} />
      : <OccupationalDocument patient={patient} evaluation={evaluation} profile={profile} />;
  const what = tab === 'empleador' ? 'la constancia de aptitud laboral' : tab === 'trabajador' ? 'el resultado de su examen laboral' : 'su certificado de aptitud laboral';
  const name = tab === 'empleador' ? 'Constancia_empleador' : tab === 'trabajador' ? 'Resultado_trabajador' : 'Certificado_laboral';
  return (
    <DocumentModal
      accent="amber"
      title="Vista previa — Evaluación laboral"
      subtitle={`${patient.fullName} (C.I. ${patient.id}) • ${evaluation.examType} • ${evaluation.date}`}
      tabs={TABS}
      activeTab={tab}
      onTab={id => setTab(id as Tab)}
      onClose={onClose}
      document={doc}
      place={{ placeId: evaluation.placeId }}
      onRememberPlace={onRememberPlace}
      sendTo={{ name: patient.fullName, phone: patient.phone, what }}
      fileTitle={`${name}_${safeFileName(patient.fullName)}_${safeFileName(evaluation.date)}`}
    />
  );
};
