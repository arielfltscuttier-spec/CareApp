import { formatGs } from '../config/practice';
import React, { useState } from 'react';
import { History, X, Calendar, Pill, Activity, ChevronDown, ChevronUp, Copy, Check, FileText } from 'lucide-react';
import { Patient, ConsultationRecord } from '../types/clinical';
import { ConsultationSummary } from './ConsultationSummary';

interface PreviousConsultationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  onCopyMedications?: (medications: any[]) => void;
  onCopyGoals?: (goals: string) => void;
}

export const PreviousConsultationsDrawer: React.FC<PreviousConsultationsDrawerProps> = ({
  isOpen,
  onClose,
  patient,
  onCopyMedications,
  onCopyGoals,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [copiedMedId, setCopiedMedId] = useState<number | string | null>(null);

  if (!isOpen || !patient) return null;

  const history = patient.history || [];

  const handleCopyMeds = (record: ConsultationRecord) => {
    if (onCopyMedications && record.medications && record.medications.length > 0) {
      onCopyMedications(record.medications);
      setCopiedMedId(record.id);
      setTimeout(() => setCopiedMedId(null), 2000);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex justify-end z-50 transition-opacity">
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-300">
        {/* ENCABEZADO */}
        <div className="bg-slate-900 text-white p-5 flex justify-between items-center border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-500/20 text-teal-400 rounded-lg">
              <History size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold">Consultas Anteriores</h3>
              <p className="text-xs text-slate-400">
                Historial clínico de <strong className="text-teal-400">{patient.fullName}</strong> ({history.length} visitas)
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

        {/* ALERTA INFORMATIVA */}
        <div className="bg-teal-50 border-b border-teal-100 px-5 py-2.5 text-xs text-teal-900 flex items-center justify-between">
          <span>Revise evoluciones previas sin perder los datos que está digitando.</span>
          <span className="font-bold bg-teal-200/60 px-2 py-0.5 rounded text-[11px]">
            {history.length} registros
          </span>
        </div>

        {/* LISTADO DE CONSULTAS */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50">
          {history.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <History size={48} className="mx-auto mb-3 opacity-30" />
              <h4 className="font-bold text-slate-600 text-base">Sin consultas previas</h4>
              <p className="text-xs text-slate-500 mt-1">
                Esta es la primera consulta registrada para este paciente.
              </p>
            </div>
          ) : (
            history.map((record) => {
              const isExpanded = !collapsed[String(record.id)];

              return (
                <div
                  key={record.id}
                  className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden hover:border-teal-400 transition"
                >
                  {/* CABECERA DE LA CONSULTA */}
                  <div
                    onClick={() => setCollapsed(c => ({ ...c, [String(record.id)]: isExpanded }))}
                    className="p-4 cursor-pointer flex justify-between items-start bg-white hover:bg-slate-50/80 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="bg-slate-900 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded flex items-center gap-1">
                          <Calendar size={12} /> {record.date}
                        </span>
                        {record.costTotal > 0 && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            {formatGs(record.costTotal)}
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{record.motive}</h4>

                      {/* DIAGNÓSTICOS EN LA CABECERA */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {record.diagnoses?.map((d, i) => (
                          <span
                            key={i}
                            className="text-[11px] font-semibold bg-red-50 text-red-700 border border-red-100 px-2 py-0.5 rounded"
                          >
                            {d.code} - {d.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
                      title={isExpanded ? 'Contraer' : 'Expandir'}
                    >
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>

                  {/* RESUMEN COMPLETO (visible por defecto; se puede contraer) */}
                  {isExpanded && (
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 space-y-3">
                      <ConsultationSummary record={record} />
                      <div className="flex flex-wrap gap-3 pt-1">
                        {onCopyMedications && record.medications && record.medications.length > 0 && (
                          <button
                            onClick={() => handleCopyMeds(record)}
                            className="text-[11px] font-bold text-teal-700 bg-teal-100 hover:bg-teal-200 px-2 py-1 rounded flex items-center gap-1 transition"
                            title="Copiar estos medicamentos al formulario de la consulta activa"
                          >
                            {copiedMedId === record.id ? <Check size={12} /> : <Copy size={12} />}
                            {copiedMedId === record.id ? '¡Copiados a la consulta!' : 'Copiar medicamentos a hoy'}
                          </button>
                        )}
                        {onCopyGoals && record.goals && (
                          <button onClick={() => onCopyGoals(record.goals)} className="text-[11px] text-slate-600 hover:text-teal-700 underline font-medium">Copiar indicaciones</button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* PIE DEL DRAWER */}
        <div className="p-4 bg-white border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 rounded-lg font-bold text-xs transition"
          >
            Volver a la Consulta Activa
          </button>
        </div>
      </div>
    </div>
  );
};
