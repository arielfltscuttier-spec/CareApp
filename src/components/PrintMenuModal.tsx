import React, { useEffect, useState } from 'react';
import { Check, Smartphone } from 'lucide-react';
import type { Patient, ConsultationRecord } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import { useDoctor } from '../config/doctor';
import { DocumentModal } from './DocumentModal';
import { ClinicalDocument, ClinicalDocMode, posology, medQuantity } from './documents/ClinicalDocument';
import { HistoryDocument } from './documents/HistoryDocument';
import { isoToDisplay, safeFileName, todayStr } from '../utils/format';

export type PrintTab = ClinicalDocMode | 'history';

interface PrintMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  consultation: Partial<ConsultationRecord> | null;
  initialTab?: PrintTab;
}

export const PrintMenuModal: React.FC<PrintMenuModalProps> = ({ isOpen, onClose, patient, consultation, initialTab = 'prescription' }) => {
  const profile = useDoctor();
  const [tab, setTab] = useState<PrintTab>(initialTab);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen || !patient) return null;

  const data = consultation || {};
  const hasConsultation = Boolean(consultation);
  const tabs = [
    ...(hasConsultation
      ? [
          { id: 'prescription', label: 'Receta médica' },
          { id: 'studies', label: 'Solicitud de estudios' },
          { id: 'summary', label: 'Resumen de consulta' },
          { id: 'discharge', label: 'Alta médica' },
        ]
      : []),
    { id: 'history', label: 'Historia clínica completa' },
  ];
  const activeTab: PrintTab = !hasConsultation ? 'history' : tab;

  const doc =
    activeTab === 'history' ? (
      <HistoryDocument patient={patient} profile={profile} />
    ) : (
      <ClinicalDocument patient={patient} data={data} mode={activeTab} profile={profile} />
    );

  const label = { prescription: 'Receta', studies: 'Estudios', summary: 'Resumen', discharge: 'Alta', history: 'Historia_clinica' }[activeTab];
  const fileTitle = `${label}_${safeFileName(patient.fullName)}_${safeFileName(data.date || todayStr())}`;

  const copyWhatsApp = async () => {
    const age = patientAgeLabel(patient);
    let text = `*${profile.name}*\n${profile.specialty}${profile.license ? ` • Reg. Prof. N° ${profile.license}` : ''}\n`;
    text += `----------------------\n`;
    text += `*Paciente:* ${patient.fullName}\n*C.I.:* ${patient.id}${age ? ` (${age} años)` : ''}\n*Fecha:* ${data.date || todayStr()}\n\n`;
    const meds = (data.medications || []).filter(m => m.drug);
    if (activeTab === 'prescription') {
      text += `*RECETA (Rp):*\n`;
      if (meds.length) {
        meds.forEach((m, i) => {
          text += `${i + 1}. *${m.drug}* ${m.conc}${medQuantity(m) ? ` (${medQuantity(m)})` : ''}\n   ${posology(m)}\n`;
        });
      } else text += `_Sin medicación indicada._\n`;
      if (data.goals) text += `\n*Indicaciones:*\n${data.goals}\n`;
      if (data.nextVisit) text += `\n*Próximo control:* ${isoToDisplay(data.nextVisit)}\n`;
    } else if (activeTab === 'studies') {
      text += `*ESTUDIOS SOLICITADOS:*\n`;
      const st = (data.studyRequests || []).filter(s => s.content);
      if (st.length) st.forEach(s => (text += `• *${s.type}:* ${s.content}\n`));
      else text += `_Sin estudios solicitados._\n`;
    } else {
      text += `*RESUMEN:*\n*Motivo:* ${data.motive || 'Control'}\n`;
      if (data.diagnoses?.length) text += `*Diagnóstico:* ${data.diagnoses.map(d => `${d.code} - ${d.name}`).join(', ')}\n`;
      if (data.goals) text += `*Indicaciones:* ${data.goals}\n`;
    }
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copie el texto (Ctrl+C):', text.trim());
    }
  };

  return (
    <DocumentModal
      title="Imprimir documentos"
      subtitle={`Paciente: ${patient.fullName} (C.I. ${patient.id})`}
      onClose={onClose}
      tabs={tabs}
      activeTab={activeTab}
      onTab={id => setTab(id as PrintTab)}
      document={doc}
      fileTitle={fileTitle}
      extraActions={
        activeTab !== 'history' ? (
          <button
            onClick={copyWhatsApp}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
            title="Copia el texto de la receta para pegarlo en WhatsApp"
          >
            {copied ? <Check size={15} className="text-emerald-600" /> : <Smartphone size={15} />}
            {copied ? '¡Copiado!' : 'Copiar para WhatsApp'}
          </button>
        ) : null
      }
    />
  );
};
