import React from 'react';
import { History, X, Pill, FileText, Heart } from 'lucide-react';
import { Patient } from '../types/clinical';
import { chartDiagnosesFrom, chartNotes } from '../data/occupationalAuto';
import { admissionDiagnoses, medicationList } from '../utils/problems';
import { todayStr } from '../utils/format';

const MED_KIND = { habitual: 'habitual', vigente: 'receta vigente', temporal: 'temporal', anterior: 'receta anterior', internacion: 'internación' };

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

  // Problemas activos y antecedentes de cualquier hoja (consulta, internación, preoperatorio…), con su origen.
  const detected = chartDiagnosesFrom(patient);
  const detectedPathologies = detected.map(d => d.text);
  // Lo que no se importa solo: internaciones, diagnósticos por confirmar, tratamientos temporales y recetas que terminaron.
  const notes = chartNotes(patient, todayStr());
  const admissions = patient.admissions || [];

  // «Importar todo» trae la medicación habitual y las recetas vigentes; las demás se copian una por una.
  const meds = medicationList(patient);
  const isUsual = (k: string) => k === 'habitual' || k === 'vigente';
  const usualMeds = meds.filter(m => isUsual(m.kind)).map(m => m.text);
  const allMeds = meds.filter(m => m.kind !== 'internacion');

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
      medications: usualMeds.join('; '),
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
                  Transfiere patologías ({detectedPathologies.length}), medicamentos ({usualMeds.length}) y estudios previos en 1 clic.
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
              <p className="text-slate-400 italic">No registra problemas activos confirmados en la ficha.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {detectedPathologies.map((path, idx) => (
                  <button
                    key={idx}
                    title={`Origen: ${detected[idx].origin}. Haga clic para agregar a la ficha actual`}
                    onClick={() => {
                      onImportAntecedent(path);
                      notify(`"${path}" añadida a antecedentes laborales.`, 'success');
                    }}
                    className="bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition"
                  >
                    <span>+ {path} <small className="text-slate-500">· {detected[idx].origin}</small></span>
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
                    <span className="text-slate-800 font-medium">{med.text} <small className="text-slate-500">· {MED_KIND[med.kind]}{med.date ? ` ${med.date}` : ''}</small></span>
                    <button
                      onClick={() => {
                        onImportMedication(med.text);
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

          {notes.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950" data-testid="expediente-avisos">
              <b>Para tener en cuenta (no se importa solo)</b>
              <ul className="list-disc ml-4 mt-1">{notes.map(n => <li key={n}>{n}</li>)}</ul>
            </div>
          )}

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

          {admissions.length > 0 && (
            <div className="space-y-2" data-testid="expediente-internaciones">
              <span className="font-bold text-slate-900 text-xs block border-b pb-1.5">Internaciones ({admissions.length})</span>
              {admissions.map(a => (
                <div key={String(a.id)} className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-1">
                  <div><b>{a.date}{a.status === 'active' ? ' (internado)' : a.discharge ? ` al ${a.discharge.date}` : ''}</b>{a.reason ? ` · ${a.reason}` : ''}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {admissionDiagnoses(a).map(d => <button key={d} onClick={() => { onImportAntecedent(d); notify(`"${d}" añadida a antecedentes laborales.`, 'success'); }} className="bg-white hover:bg-red-50 text-slate-800 border border-slate-300 px-2.5 py-1 rounded-md text-[11px]">+ {d}</button>)}
                  </div>
                </div>
              ))}
            </div>
          )}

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
