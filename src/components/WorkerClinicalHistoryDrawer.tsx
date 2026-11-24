import React from 'react';
import { History, X, Calendar, Pill, Activity, Copy, Check, FileText, ChevronRight, AlertCircle, Heart } from 'lucide-react';
import { Patient, ConsultationRecord } from '../types/clinical';
import { OccupationalEvaluation } from '../types/occupational';

interface WorkerClinicalHistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  onImportAntecedent: (pathologyName: string) => void;
  onImportMedication: (medicationText: string) => void;
  onImportStudies: (studiesText: string) => void;
  onImportAllPreviousData: (data: {
    pathologies: string[];
    medications: string;
    studies: string;
  }) => void;
  notify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export const WorkerClinicalHistoryDrawer: React.FC<WorkerClinicalHistoryDrawerProps> = ({
  isOpen,
  onClose,
  patient,
  onImportAntecedent,
  onImportMedication,
  onImportStudies,
  onImportAllPreviousData,
  notify,
}) => {
  if (!isOpen || !patient) return null;

  const clinicalHistory = patient.history || [];
  const occupationalHistory = patient.occupationalHistory || [];

  // Extraer patologías detectadas
  const detectedPathologies: string[] = [];
  if (patient.structuredAntecedents) {
    patient.structuredAntecedents.forEach(a => {
      if (a.name && !detectedPathologies.includes(a.name)) detectedPathologies.push(a.name);
    });
  }
  // Diagnósticos de consultas clínicas
  clinicalHistory.forEach(c => {
    (c.diagnoses || []).forEach(d => {
      if (d.name && !detectedPathologies.includes(d.name)) detectedPathologies.push(d.name);
    });
  });

  // Extraer medicaciones habituales
  const allMeds: string[] = [];
  clinicalHistory.forEach(c => {
    (c.medications || []).forEach(m => {
      const desc = `${m.drug} ${m.conc || ''} (${m.dose || ''} ${m.freq || ''})`.trim();
      if (!allMeds.includes(desc)) allMeds.push(desc);
    });
  });

  // Extraer estudios previos
  const allStudies: string[] = [];
  clinicalHistory.forEach(c => {
    (c.studyRequests || []).forEach(s => {
      if (s.content && !allStudies.includes(s.content)) allStudies.push(`${s.type}: ${s.content}`);
    });
  });
  occupationalHistory.forEach(o => {
    if (o.studies?.estudiosExtrasAportados && !allStudies.includes(o.studies.estudiosExtrasAportados)) {
      allStudies.push(`Laboral (${o.date}): ${o.studies.estudiosExtrasAportados}`);
    }
  });

  const handleImportAll = () => {
    onImportAllPreviousData({
      pathologies: detectedPathologies,
      medications: allMeds.join(', '),
      studies: allStudies.join('; '),
    });
    notify('Antecedentes, tratamientos y estudios anteriores importados a la ficha laboral.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-950/60 backdrop-blur-xs flex justify-end animate-in fade-in">
      <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* ENCABEZADO */}
        <div className="bg-slate-900 text-white p-5 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-teal-500 text-slate-950 rounded-xl font-black">
              <History size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                Expediente Clínico & Consultas Anteriores
              </h3>
              <p className="text-xs text-slate-400">
                {patient.fullName} • C.I. {patient.id} • {patient.age} años
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* CONTENIDO DEL DRAWER */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 text-slate-800 text-xs">
          {/* BOTÓN GENERAL DE IMPORTACIÓN RÁPIDA */}
          {(detectedPathologies.length > 0 || allMeds.length > 0 || allStudies.length > 0) && (
            <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-center justify-between gap-3 shadow-xs">
              <div>
                <span className="font-bold text-amber-900 block text-xs">
                  ⚡ Auto-Importar Historial a la Ficha Actual
                </span>
                <span className="text-[11px] text-amber-700">
                  Transfiere patologías ({detectedPathologies.length}), medicamentos ({allMeds.length}) y estudios previos en 1 clic.
                </span>
              </div>
              <button
                onClick={handleImportAll}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-2 rounded-lg text-xs transition whitespace-nowrap shadow-xs"
              >
                Importar Todo
              </button>
            </div>
          )}

          {/* 1. ANTECEDENTES Y PATOLOGÍAS CRÓNICAS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                <Heart size={15} className="text-red-500" /> Patologías de Base / Enfermedades Crónicas
              </span>
              <span className="text-slate-500 text-[11px] font-mono">
                {detectedPathologies.length} detectadas
              </span>
            </div>

            {detectedPathologies.length === 0 ? (
              <p className="text-slate-400 italic">No registra patologías crónicas previas en el sistema.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {detectedPathologies.map((path, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      onImportAntecedent(path);
                      notify(`"${path}" añadida a antecedentes laborales.`, 'success');
                    }}
                    className="bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition"
                    title="Haga clic para agregar a la ficha actual"
                  >
                    <span>+ {path}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2. MEDICACIÓN HABITUAL Y TRATAMIENTOS PREVIOS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                <Pill size={15} className="text-teal-600" /> Medicación Habitual / Tratamientos Previos
              </span>
              <span className="text-slate-500 text-[11px] font-mono">
                {allMeds.length} fármacos
              </span>
            </div>

            {allMeds.length === 0 ? (
              <p className="text-slate-400 italic">No registra medicamentos previos recetados.</p>
            ) : (
              <div className="space-y-1.5">
                {allMeds.map((med, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-slate-50 p-2 rounded-lg border border-slate-200">
                    <span className="text-slate-800 font-medium">{med}</span>
                    <button
                      onClick={() => {
                        onImportMedication(med);
                        notify('Medicación copiada a la ficha.', 'success');
                      }}
                      className="text-teal-700 hover:text-teal-900 font-bold text-[11px] ml-2"
                    >
                      Copiar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. ESTUDIOS PREVIOS */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-1.5">
              <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                <FileText size={15} className="text-blue-600" /> Estudios Anteriores & Paraclínica
              </span>
            </div>

            {allStudies.length === 0 ? (
              <p className="text-slate-400 italic">Sin estudios previos registrados.</p>
            ) : (
              <div className="space-y-1.5">
                {allStudies.map((std, idx) => (
                  <div key={idx} className="bg-blue-50/50 p-2 rounded-lg border border-blue-200 text-slate-800 flex justify-between items-center">
                    <span className="text-[11px]">{std}</span>
                    <button
                      onClick={() => {
                        onImportStudies(std);
                        notify('Estudio añadido al bloque de estudios.', 'success');
                      }}
                      className="text-blue-700 hover:text-blue-900 font-bold text-[11px] ml-2 whitespace-nowrap"
                    >
                      Usar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. CONSULTAS CLÍNICAS PREVIAS COMPLETAS */}
          <div className="space-y-3 pt-2">
            <span className="font-bold text-slate-900 text-xs block border-b pb-1.5">
              Historial Cronológico de Consultas Médicas ({clinicalHistory.length})
            </span>

            {clinicalHistory.length === 0 ? (
              <p className="text-slate-400 italic">El paciente no tiene consultas médicas previas en el consultorio.</p>
            ) : (
              clinicalHistory.map((consult, idx) => (
                <div key={consult.id || idx} className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="bg-slate-900 text-white font-mono text-[10px] px-2 py-0.5 rounded font-bold">
                      {consult.date}
                    </span>
                    {consult.vitals && (
                      <span className="text-[11px] font-mono text-slate-600">
                        PA: {consult.vitals.bp_systolic}/{consult.vitals.bp_diastolic} • FC: {consult.vitals.pulse}
                      </span>
                    )}
                  </div>
                  <div>
                    <strong className="text-slate-900">Motivo:</strong> {consult.motive}
                  </div>
                  {consult.diagnoses && consult.diagnoses.length > 0 && (
                    <div className="text-[11px] text-teal-800">
                      <strong>Diagnósticos:</strong> {consult.diagnoses.map(d => `${d.name} (${d.code})`).join(', ')}
                    </div>
                  )}
                  {consult.medications && consult.medications.length > 0 && (
                    <div className="text-[11px] text-slate-700">
                      <strong>Tratamiento:</strong> {consult.medications.map(m => m.drug).join(', ')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* PIE */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 flex justify-end">
          <button
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition"
          >
            Cerrar Expediente
          </button>
        </div>
      </div>
    </div>
  );
};
