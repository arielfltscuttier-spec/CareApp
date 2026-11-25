import React from 'react';
import type { Patient } from '../types/clinical';
import type { OccupationalEvaluation } from '../types/occupational';
import { useDoctor } from '../config/doctor';
import { DocumentModal } from './DocumentModal';
import { OccupationalDocument } from './documents/OccupationalDocument';
import { safeFileName } from '../utils/format';

export const OccupationalPreviewModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  evaluation: OccupationalEvaluation | null;
}> = ({ isOpen, onClose, patient, evaluation }) => {
  const profile = useDoctor();
  if (!isOpen || !patient || !evaluation) return null;
  return (
    <DocumentModal
      accent="amber"
      letterheads={false}
      title="Vista previa — Certificado de aptitud laboral (2 hojas A4)"
      subtitle={`${patient.fullName} (C.I. ${patient.id}) • ${evaluation.examType} • ${evaluation.date}`}
      onClose={onClose}
      document={<OccupationalDocument patient={patient} evaluation={evaluation} profile={profile} />}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: 'su certificado de aptitud laboral' }}
      fileTitle={`Certificado_laboral_${safeFileName(patient.fullName)}_${safeFileName(evaluation.date)}`}
    />
  );
};
